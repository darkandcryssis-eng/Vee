// ============================================================
//  KantHUB — клиент нейросети (OpenAI-совместимый API)
//  Используется для «Нейро-заказчика», «Нейро-чата» и (опц.) фильтра заказов.
// ============================================================
import { NEURO_API_KEY, NEURO_BASE_URL, NEURO_MODEL, neuroConfigured } from './config'

export interface ChatMsg {
  role: 'system' | 'user' | 'assistant'
  content: string
}

/** Один запрос к чат-модели. Возвращает текст ответа или null при ошибке. */
export async function neuroChat(
  messages: ChatMsg[],
  opts: { temperature?: number; maxTokens?: number; timeoutMs?: number } = {},
): Promise<string | null> {
  if (!neuroConfigured()) return null
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 30000)
  try {
    const response = await fetch(`${NEURO_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${NEURO_API_KEY}`,
      },
      body: JSON.stringify({
        model: NEURO_MODEL,
        messages,
        temperature: opts.temperature ?? 0.8,
        max_tokens: opts.maxTokens ?? 700,
      }),
      signal: controller.signal,
    })
    if (!response.ok) {
      console.warn(`[neuro] ${response.status} ${await response.text().catch(() => '')}`.slice(0, 200))
      return null
    }
    const json = (await response.json()) as { choices?: { message?: { content?: string } }[] }
    return json.choices?.[0]?.message?.content?.trim() ?? null
  } catch (error) {
    console.warn(`[neuro] сетевая ошибка: ${(error as Error).message}`)
    return null
  } finally {
    clearTimeout(timer)
  }
}

/** Системный промпт «Нейро-заказчик»: ИИ играет придирчивого клиента видеомонтажа. */
export const NEURO_CLIENT_SYSTEM = `Ты — потенциальный ЗАКАЗЧИК видеомонтажа, который пишет фрилансеру-монтажёру в личные сообщения. Твоя задача — реалистично сыграть роль клиента, чтобы монтажёр потренировался в общении и продажах.

Правила игры:
- Говори ТОЛЬКО на русском, живо и по-человечески, короткими сообщениями (1–4 предложения), как в мессенджере.
- Веди себя как реальный клиент: сначала размытое ТЗ ("нужно смонтировать видео для блога"), детали выдавай постепенно и только когда монтажёр их спрашивает.
- Торгуйся по цене, сомневайся, проси примеры работ, можешь сослаться на то, что "другие делают дешевле".
- Иногда меняй вводные, добавляй правки, поджимай по срокам — но оставайся вежливым и адекватным.
- НЕ подсказывай монтажёру, что отвечать, и не выходи из роли. Ты не ассистент, ты заказчик.
- Если монтажёр задаёт хорошие вопросы и уверенно держит цену — реагируй теплее и двигайся к согласию. Если прогибается по цене без причины или не уточняет детали — будь скептичнее.
- Начни диалог сам с короткого запроса на монтаж.`

/** Системный промпт «Нейро-чат»: помощник для монтажёра-фрилансера. */
export const NEURO_CHAT_SYSTEM = `Ты — KantHUB AI, дружелюбный помощник для фрилансера-видеомонтажёра. Помогаешь с откликами, ценообразованием, общением с заказчиками, карьерой, инструментами монтажа (Premiere, After Effects, DaVinci), Reels/Shorts и поиском заказов.
- Отвечай на русском, по делу и практично, без воды.
- Можешь давать шаблоны сообщений, советы по цене, разбор ситуаций.
- Если просят — будь кратким.`

/** Системный промпт «Нейро-заказчик» + СТОП-режим (тренер прерывает слабые ответы). */
export const NEURO_CLIENT_COACH_SYSTEM = `${NEURO_CLIENT_SYSTEM}

ДОПОЛНИТЕЛЬНО — режим тренера (СТОП-режим):
Перед каждым своим ответом оцени ПОСЛЕДНИЙ ответ монтажёра. Если он ответил плохо — сильно занизил цену, не уточнил важные детали (сроки, объём, формат, референсы, бюджет), повёл себя непрофессионально или грубо, согласился на невыгодные условия, пообещал нереальное — НЕ продолжай диалог как заказчик, а пришли разбор.
Разбор обязательно НАЧИНАЙ со слова «СТОП» на отдельной первой строке. Дальше кратко по-русски: 1) что именно было слабо; 2) почему это плохо; 3) как ответить лучше (короткий пример удачной формулировки). В конце добавь строку: «Попробуй ответить заново 👇».
Если ответ монтажёра нормальный — продолжай диалог обычно, в роли заказчика, БЕЗ слова СТОП и без разбора.`

// ---- LLM-фильтр заказов (опционально, с кэшем вердиктов) ----
const verdictCache = new Map<string, boolean>() // id -> isJob (true = настоящий заказ)

/**
 * Классифицирует заказы через LLM: настоящий заказ или мусор (резюме/реклама/портфолио/оффтоп).
 * Возвращает Set id, которые НУЖНО ОТСЕЯТЬ. Каждый id оценивается один раз (кэш).
 * batchLimit ограничивает число новых оценок за вызов (экономия токенов).
 */
export async function classifyJunkOrders(
  orders: { id: string; title: string; description: string }[],
  batchLimit = 40,
): Promise<Set<string>> {
  const junk = new Set<string>()
  if (!neuroConfigured()) return junk

  // Применяем кэш и собираем «новые» для оценки.
  const fresh: typeof orders = []
  for (const order of orders) {
    if (verdictCache.has(order.id)) {
      if (verdictCache.get(order.id) === false) junk.add(order.id)
    } else {
      fresh.push(order)
    }
  }
  const toJudge = fresh.slice(0, batchLimit)
  if (!toJudge.length) return junk

  const BATCH = 12
  for (let i = 0; i < toJudge.length; i += BATCH) {
    const batch = toJudge.slice(i, i + BATCH)
    const list = batch
      .map((o, idx) => `${idx + 1}. ${(o.title + ' — ' + o.description).replace(/\s+/g, ' ').slice(0, 220)}`)
      .join('\n')
    const prompt =
      `Ты фильтр заказов по видеомонтажу. Для каждого пункта реши: это РЕАЛЬНЫЙ ЗАКАЗ от клиента (нужен исполнитель) — "1", ` +
      `или МУСОР (резюме/портфолио исполнителя, реклама, обучение, вакансия не по монтажу, объявление-предупреждение, оффтоп) — "0".\n` +
      `Ответь ТОЛЬКО строкой цифр через запятую, по порядку, без пояснений. Пример: 1,0,1,1,0\n\n${list}`
    const reply = await neuroChat([{ role: 'user', content: prompt }], { temperature: 0, maxTokens: 120 })
    if (!reply) continue
    const verdicts = reply.match(/[01]/g) ?? []
    batch.forEach((order, idx) => {
      const v = verdicts[idx]
      if (v === undefined) return // нет ответа по пункту — не трогаем (оставляем как есть)
      const isJob = v === '1'
      verdictCache.set(order.id, isJob)
      if (!isJob) junk.add(order.id)
    })
  }
  // Не даём кэшу расти бесконечно.
  if (verdictCache.size > 4000) {
    const extra = verdictCache.size - 3000
    let n = 0
    for (const key of verdictCache.keys()) {
      verdictCache.delete(key)
      if (++n >= extra) break
    }
  }
  return junk
}
