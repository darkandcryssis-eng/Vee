// ===== Уровни монтажа KantHUB =====
export type SkillTier = 'novice' | 'master'
export type OrderLanguage = 'ru' | 'en'
export type SourceType = 'marketplace' | 'telegram'

export interface TierMeta {
  id: SkillTier
  rank: number
  name: string
  tagline: string
  /** Минимальный «справедливый» бюджет заказа для этого уровня */
  minFairBudget: number
  color: string
}

export const TIERS: Record<SkillTier, TierMeta> = {
  novice: {
    id: 'novice',
    rank: 1,
    name: 'Новичок',
    tagline: 'Простой монтаж: нарезки, субтитры, Reels и Shorts',
    minFairBudget: 1500,
    color: '#8a90a6',
  },
  master: {
    id: 'master',
    rank: 2,
    name: 'Мастер',
    tagline: 'Сложный монтаж: motion, VFX, 3D, цветокор, продакшн',
    minFairBudget: 12000,
    color: '#3b82f6',
  },
}

export const TIER_LIST = Object.values(TIERS).sort((a, b) => a.rank - b.rank)

/** Безопасный доступ к уровню: старые/неизвестные id откатываются на «Новичка». */
export function tierMeta(id: string): TierMeta {
  return TIERS[id as SkillTier] ?? TIERS.novice
}

// ===== Статус по опыту работы (8 ступеней: Новичок → Эксперт) =====
export interface ExperienceStatus {
  name: string
  minYears: number
}

export const EXPERIENCE_STATUSES: ExperienceStatus[] = [
  { name: 'Новичок', minYears: 0 },
  { name: 'Ученик', minYears: 1 },
  { name: 'Монтажёр', minYears: 2 },
  { name: 'Уверенный монтажёр', minYears: 3 },
  { name: 'Профи', minYears: 5 },
  { name: 'Специалист', minYears: 8 },
  { name: 'Мастер', minYears: 12 },
  { name: 'Эксперт', minYears: 16 },
]

/** Статус по годам опыта + индекс ступени и прогресс до следующей. */
export function experienceStatus(years: number) {
  let index = 0
  for (let i = 0; i < EXPERIENCE_STATUSES.length; i++) {
    if (years >= EXPERIENCE_STATUSES[i].minYears) index = i
  }
  const current = EXPERIENCE_STATUSES[index]
  const next = EXPERIENCE_STATUSES[index + 1]
  return { ...current, index, total: EXPERIENCE_STATUSES.length, next }
}

// ===== Источники =====
export interface Exchange {
  id: string
  name: string
  color: string
  short: string
  type: SourceType
  url: string
  parserSlug?: string
}

export const EXCHANGES: Exchange[] = [
  { id: 'tg-vktvru', name: 'VKTV Работа', color: '#0ea5e9', short: 'TG', type: 'telegram', url: 'https://t.me/vktvru', parserSlug: 'vktvru' },
  { id: 'tg-cgfreelance', name: 'CG Freelance', color: '#06b6d4', short: 'CG', type: 'telegram', url: 'https://t.me/cgfreelance', parserSlug: 'cgfreelance' },
  { id: 'tg-prodjob', name: 'ProdJob', color: '#22c55e', short: 'PJ', type: 'telegram', url: 'https://t.me/prodjob', parserSlug: 'prodjob' },
  { id: 'tg-montage', name: 'ru_montage_pins', color: '#38bdf8', short: 'RM', type: 'telegram', url: 'https://t.me/ru_montage_pins', parserSlug: 'ru_montage_pins' },
  { id: 'tg-cgworker', name: 'CG Worker', color: '#f472b6', short: 'CW', type: 'telegram', url: 'https://t.me/cg_worker', parserSlug: 'cg_worker' },
  { id: 'tg-motionhunter', name: 'Motion Hunter', color: '#fb7185', short: 'MH', type: 'telegram', url: 'https://t.me/motionhunter', parserSlug: 'motionhunter' },
  { id: 'tg-jetlag', name: 'JetLag Chat', color: '#38bdf8', short: 'JL', type: 'telegram', url: 'https://t.me/jetlagchat', parserSlug: 'jetlagchat' },
  { id: 'tg-kinomastery', name: 'Кино | Мастер', color: '#f59e0b', short: 'KM', type: 'telegram', url: 'https://t.me/KinoMastery', parserSlug: 'KinoMastery' },
  { id: 'tg-frilanser', name: 'ФРИЛАНСЕР вакансии', color: '#f97316', short: 'FRL', type: 'telegram', url: 'https://t.me/frilanser_vacansii', parserSlug: 'frilanser_vacansii' },
  { id: 'tg-videojobs', name: 'Video Jobs', color: '#ef4444', short: 'VJ', type: 'telegram', url: 'https://t.me/videojobs', parserSlug: 'videojobs' },
  { id: 'tg-montagework', name: 'Montage Work', color: '#14b8a6', short: 'MW', type: 'telegram', url: 'https://t.me/montage_work', parserSlug: 'montage_work' },
  { id: 'tg-mediajobs', name: 'Media Jobs', color: '#eab308', short: 'MJ', type: 'telegram', url: 'https://t.me/mediajobs_ru', parserSlug: 'mediajobs_ru' },
  { id: 'tg-videoorders', name: 'Video Orders', color: '#f97316', short: 'VO', type: 'telegram', url: 'https://t.me/videoorders', parserSlug: 'videoorders' },
  { id: 'tg-searcheditor', name: 'Search Editor', color: '#60a5fa', short: 'SE', type: 'telegram', url: 'https://t.me/SearchEditorr', parserSlug: 'SearchEditorr' },
  { id: 'tg-pixeldesign', name: 'Pixel Design', color: '#34d399', short: 'PX', type: 'telegram', url: 'https://t.me/free_Design1', parserSlug: 'free_Design1' },
  { id: 'tg-getjob', name: 'GetJob', color: '#f59e0b', short: 'GJ', type: 'telegram', url: 'https://t.me/GetJob_videoedit', parserSlug: 'GetJob_videoedit' },
  { id: 'tg-reelstinder', name: 'Reels Tinder', color: '#fb7185', short: 'RT', type: 'telegram', url: 'https://t.me/reelsmaker_tinder', parserSlug: 'reelsmaker_tinder' },
  { id: 'tg-panteon', name: 'Пантеон', color: '#10b981', short: 'PN', type: 'telegram', url: 'https://t.me/Panteon_WORK', parserSlug: 'Panteon_WORK' },
  { id: 'tg-reelstavern', name: 'Таверна Reels', color: '#22d3ee', short: 'TR', type: 'telegram', url: 'https://t.me/vakansii_reelsmaker', parserSlug: 'vakansii_reelsmaker' },
  { id: 'tg-montajzakazy', name: 'Заказы Монтаж', color: '#f59e0b', short: 'ЗМ', type: 'telegram', url: 'https://t.me/montaj_zakazy', parserSlug: 'montaj_zakazy' },
  { id: 'tg-videojob', name: 'Video Job', color: '#06b6d4', short: 'VJB', type: 'telegram', url: 'https://t.me/videojob', parserSlug: 'videojob' },
  { id: 'tg-reelsjob', name: 'Reels Job', color: '#22c55e', short: 'RJ', type: 'telegram', url: 'https://t.me/reelsjob', parserSlug: 'reelsjob' },
  { id: 'tg-reelsexpert', name: 'Reels Эксперт', color: '#ec4899', short: 'RE', type: 'telegram', url: 'https://t.me/reelsexpertreels', parserSlug: 'reelsexpertreels' },
  { id: 'tg-editorsvideo', name: 'Монтажёры/Рилс', color: '#0ea5e9', short: 'МР', type: 'telegram', url: 'https://t.me/editors_video', parserSlug: 'editors_video' },
  { id: 'tg-realvideoclient', name: 'Видеомонтаж · Вакансии', color: '#f43f5e', short: 'ВВ', type: 'telegram', url: 'https://t.me/real_video_client', parserSlug: 'real_video_client' },
  { id: 'tg-distantsiya', name: 'Дистанция · Фриланс', color: '#0ea5e9', short: 'ДС', type: 'telegram', url: 'https://t.me/distantsiya', parserSlug: 'distantsiya' },
  { id: 'fl', name: 'FL.ru', color: '#ff6a3d', short: 'FL', type: 'marketplace', url: 'https://fl.ru' },
  { id: 'hh', name: 'hh.ru', color: '#d6001c', short: 'HH', type: 'marketplace', url: 'https://hh.ru' },
  { id: 'freelanceru', name: 'Freelance.ru', color: '#2563eb', short: 'FR', type: 'marketplace', url: 'https://freelance.ru/task?q=&a=1&v=1&c%5B%5D=565' },
  { id: 'kwork', name: 'Kwork', color: '#2563eb', short: 'KW', type: 'marketplace', url: 'https://kwork.ru' },
]

export const TELEGRAM_SOURCES = EXCHANGES.filter((e) => e.type === 'telegram')

export const VIDEO_ORDER_KEYWORDS = [
  'монтаж',
  'смонтировать',
  'видеомонтаж',
  'видео',
  'анимация',
  'моушн',
  'motion',
  'after effects',
  'premiere',
  'davinci',
  'рилс',
  'reels',
  'рилсмейкер',
  'shorts',
  'tiktok',
  'субтитры',
  'цветокор',
  'vfx',
  'ролик',
  'клип',
  'video editor',
  'editor',
  'видеомонтажер',
  'видеомонтажёр',
  'режиссер монтажа',
  'режиссёр монтажа',
  'монтажер видео',
  'монтажёр видео',
  'эдитор',
  'видеомейкер',
  'рилсмейкер',
  'клипмейкер',
  'шортсмейкер',
  'мобилограф',
  'контент-креатор',
  'контент креатор',
  'мувимейкер',
  'монтажист',
  'постобработка',
  'постобработке',
  'видеооператор-монтажер',
  'видеооператор-монтажёр',
  'режиссер-монтажер',
  'режиссёр-монтажёр',
  'моушн-дизайнер',
  'колорист',
  'цветокорректор',
  'каттер',
  'склейщик',
  'нарезчик',
]

export interface Order {
  id: string
  title: string
  description: string
  budget: number
  currency: 'RUB'
  tier: SkillTier
  exchangeId: string
  tags: string[]
  postedMinutesAgo: number
  deadlineDays: number
  responses: number
  customerRating: number
  customerName: string
  verified: boolean
  url: string
  language: OrderLanguage
  niche: string
  marketFloor?: number
  responseRate?: number
  hot?: boolean
  /** Помечен пользователями как скам (репорт-система, видно всем). */
  scam?: boolean
  /** Когда заказ впервые попал в приложение (ставится стором) — для честного старения. */
  discoveredAt?: number
}

/**
 * Реальный возраст заказа в минутах: возраст на момент парсинга + время,
 * прошедшее с момента обнаружения. Без этого «4 мин назад» зависало бы навсегда.
 */
export function orderAgeMinutes(order: Order): number {
  const base = order.postedMinutesAgo
  if (!order.discoveredAt) return base
  return base + Math.max(0, Math.round((Date.now() - order.discoveredAt) / 60000))
}

export const exchangeById = (id: string): Exchange =>
  EXCHANGES.find((e) => e.id === id) ?? EXCHANGES[0]

export function isVideoOrderText(text: string) {
  const haystack = text.toLowerCase()
  return VIDEO_ORDER_KEYWORDS.some((keyword) => haystack.includes(keyword))
}

export function isVideoOrder(order: Pick<Order, 'title' | 'description' | 'tags'>) {
  return isVideoOrderText(`${order.title} ${order.description} ${order.tags.join(' ')}`)
}

function percentile(values: number[], p: number) {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const index = Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * p)))
  return sorted[index]
}

/** Рекомендованная цена по похожим реальным заказам (ниша/язык/уровень). */
export function analyzeMarketFloor(order: Order, orders: Order[]) {
  const similar = orders.filter(
    (candidate) =>
      candidate.id !== order.id &&
      candidate.tier === order.tier &&
      (candidate.niche === order.niche || candidate.language === order.language),
  )
  const budgets = similar.map((candidate) => candidate.marketFloor ?? candidate.budget).filter((value) => value > 0)
  const marketBase = Math.max(order.marketFloor ?? 0, percentile(budgets, 0.45))
  const fairFloor = tierMeta(order.tier).minFairBudget
  const suggested = Math.round(Math.max(fairFloor, marketBase, order.budget * 0.72) / 100) * 100

  return {
    suggested,
    sampleSize: similar.length,
    label: similar.length >= 3 ? 'по похожим заказам' : 'по уровню и рынку',
  }
}
