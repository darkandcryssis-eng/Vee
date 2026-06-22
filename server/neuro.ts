// ============================================================
//  KantHUB — клиент нейросети (OpenAI-совместимый API)
//  Используется для «Нейро-заказчика», «Нейро-чата» и (опц.) фильтра заказов.
// ============================================================
import { NEURO_API_KEY, NEURO_BASE_URL, NEURO_MODEL, neuroConfigured } from './config'
import { DATA_DIR } from './config'
import fs from 'node:fs'
import path from 'node:path'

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

// ---- LLM-анализ заказов: мусор + рекомендованная цена (опционально, с кэшем) ----
interface OrderVerdict {
  job: boolean
  price: number // рекомендованная цена в ₽ (0 — если мусор/не определено)
}
const verdictCache = new Map<string, OrderVerdict>()

// Персист кэша вердиктов на диск — чтобы после рестарта сервера ИИ не переоценивал ленту заново.
const VERDICT_FILE = path.join(DATA_DIR, 'neuro-verdicts.json')
let cacheLoaded = false

function loadVerdictCache() {
  if (cacheLoaded) return
  cacheLoaded = true
  try {
    const raw = JSON.parse(fs.readFileSync(VERDICT_FILE, 'utf8')) as Record<string, OrderVerdict>
    for (const [id, v] of Object.entries(raw)) {
      if (v && typeof v.job === 'boolean' && typeof v.price === 'number') verdictCache.set(id, v)
    }
  } catch {
    // файла ещё нет — это нормально
  }
}

function saveVerdictCache() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true })
    fs.writeFileSync(VERDICT_FILE, JSON.stringify(Object.fromEntries(verdictCache)), 'utf8')
  } catch {
    // диск недоступен — продолжаем в памяти
  }
}

/**
 * За один батч-запрос LLM решает по каждому заказу: мусор это или реальный заказ,
 * и какую цену рекомендовать. Кэшируется по id (каждый заказ оценивается один раз),
 * новые — пачками с лимитом, чтобы беречь токены.
 * Возвращает Map id -> { job, price }.
 */
export async function analyzeOrdersAI(
  orders: { id: string; title: string; description: string }[],
  batchLimit = 40,
): Promise<Map<string, OrderVerdict>> {
  const out = new Map<string, OrderVerdict>()
  if (!neuroConfigured()) return out
  loadVerdictCache()

  const fresh: typeof orders = []
  for (const order of orders) {
    const cached = verdictCache.get(order.id)
    if (cached) out.set(order.id, cached)
    else fresh.push(order)
  }
  const toJudge = fresh.slice(0, batchLimit)
  if (!toJudge.length) return out

  let judged = 0
  const BATCH = 12
  for (let i = 0; i < toJudge.length; i += BATCH) {
    const batch = toJudge.slice(i, i + BATCH)
    const list = batch
      .map((o, idx) => `${idx + 1}. ${(o.title + ' — ' + o.description).replace(/\s+/g, ' ').slice(0, 240)}`)
      .join('\n')
    const prompt =
      `Ты оцениваешь заказы по видеомонтажу. Для каждого пункта ответь одним значением:\n` +
      `— "0", если это НЕ реальный заказ от клиента (резюме/портфолио исполнителя, реклама, обучение, вакансия не по монтажу, объявление-предупреждение, оффтоп);\n` +
      `— иначе ЦЕЛОЕ число — рекомендуемую цену в рублях, которую монтажёру стоит запросить за эту работу, исходя из объёма, сложности и рынка РФ (обычно 1500–60000).\n` +
      `Ответь ТОЛЬКО значениями через запятую по порядку, без пояснений. Пример: 0,8000,5000,0,15000\n\n${list}`
    const reply = await neuroChat([{ role: 'user', content: prompt }], { temperature: 0, maxTokens: 200 })
    if (!reply) continue
    const tokens = reply.split(/[,\n]/).map((s) => s.trim()).filter(Boolean)
    batch.forEach((order, idx) => {
      const raw = tokens[idx]
      if (raw === undefined) return
      const num = Number(raw.replace(/[^\d]/g, ''))
      const isJunk = raw === '0' || num === 0
      const verdict: OrderVerdict = isJunk
        ? { job: false, price: 0 }
        : { job: true, price: Number.isFinite(num) ? Math.min(2_000_000, Math.max(500, num)) : 0 }
      verdictCache.set(order.id, verdict)
      out.set(order.id, verdict)
      judged++
    })
  }
  if (verdictCache.size > 4000) {
    const extra = verdictCache.size - 3000
    let n = 0
    for (const key of verdictCache.keys()) {
      verdictCache.delete(key)
      if (++n >= extra) break
    }
  }
  if (judged > 0) saveVerdictCache()
  return out
}
