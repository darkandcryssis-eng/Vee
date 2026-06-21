// ============================================================
//  KantHUB — кастомные (премиум) эмодзи из набора Telegram
// ============================================================
//  Бот может слать кастом-эмодзи, если у ВЛАДЕЛЬЦА бота есть Telegram Premium
//  (Bot API: «custom emoji in messages directly sent by the bot ... if the
//  owner of the bot has a Telegram Premium subscription»).
//  Мы тянем набор через getStickerSet и подменяем обычные эмодзи на кастомные
//  через HTML-тег <tg-emoji emoji-id="...">. Если что-то не так — мягкий фолбэк
//  на обычные эмодзи (Telegram отрендерит базовый символ).
// ============================================================

interface StickerSetLike {
  stickers?: { emoji?: string; custom_emoji_id?: string }[]
}

let emojiMap = new Map<string, string>()
/** Карта «базовый эмодзи без вариационного селектора → {точный ключ набора, id}». */
let emojiByBase = new Map<string, { key: string; id: string }>()
let ready = false

/** Убирает вариационный селектор U+FE0F, чтобы ⚡ и ⚡️ считались одним эмодзи. */
function stripVS(value: string): string {
  return value.replace(/\uFE0F/g, '')
}

/** Загружает набор кастом-эмодзи и строит карты подстановки. */
export async function loadKantEmoji(
  getStickerSet: (name: string) => Promise<StickerSetLike | null>,
  setName: string,
): Promise<boolean> {
  try {
    const set = await getStickerSet(setName)
    const map = new Map<string, string>()
    const byBase = new Map<string, { key: string; id: string }>()
    for (const sticker of set?.stickers ?? []) {
      if (sticker.custom_emoji_id && sticker.emoji) {
        if (!map.has(sticker.emoji)) map.set(sticker.emoji, sticker.custom_emoji_id)
        const base = stripVS(sticker.emoji)
        if (!byBase.has(base)) byBase.set(base, { key: sticker.emoji, id: sticker.custom_emoji_id })
      }
    }
    emojiMap = map
    emojiByBase = byBase
    ready = map.size > 0
    console.log(`[kant-emoji] набор «${setName}»: загружено ${map.size} кастом-эмодзи`)
  } catch {
    ready = false
  }
  return ready
}

export function customEmojiReady(): boolean {
  return ready
}

/** Список покрытых базовых эмодзи (для диагностики). */
export function coveredEmojis(): string[] {
  return [...emojiMap.keys()]
}

/**
 * Возвращает HTML с кастом-эмодзи для переданного базового эмодзи (по смыслу).
 * Если набор не загружен или эмодзи нет — возвращает сам эмодзи без изменений.
 * Результат нужно слать с parse_mode: 'HTML'.
 */
export function ce(base: string): string {
  if (!ready) return base
  const hit = emojiByBase.get(stripVS(base))
  return hit ? `<tg-emoji emoji-id="${hit.id}">${hit.key}</tg-emoji>` : base
}

/** custom_emoji_id для базового эмодзи (для icon_custom_emoji_id на кнопках). undefined — если нет. */
export function ceId(base: string): string | undefined {
  if (!ready) return undefined
  return emojiByBase.get(stripVS(base))?.id
}

/**
 * Заменяет в готовом тексте обычные эмодзи на кастомные (массово). Использовать
 * только для текста, который ещё не обработан ce(), иначе будет двойная обёртка.
 */
export function decorate(text: string): string {
  if (!ready || !text) return text
  let out = text
  for (const [emoji, id] of emojiMap) {
    if (out.includes(emoji)) {
      out = out.split(emoji).join(`<tg-emoji emoji-id="${id}">${emoji}</tg-emoji>`)
    }
  }
  return out
}
