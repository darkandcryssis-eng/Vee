// ===== Уровни монтажа Scout =====
export type SkillTier = 'novice' | 'master'
export type OrderLanguage = 'ru' | 'en'
export type SourceType = 'marketplace' | 'telegram'
export type OrderCurrency = 'RUB' | 'USD'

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
    color: '#8f887a',
  },
  master: {
    id: 'master',
    rank: 2,
    name: 'Мастер',
    tagline: 'Сложный монтаж: motion, VFX, 3D, цветокор, продакшн',
    minFairBudget: 12000,
    color: '#3155ff',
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
  { id: 'tg-vktvru', name: 'VKTV Работа', color: '#3155ff', short: 'TG', type: 'telegram', url: 'https://t.me/vktvru', parserSlug: 'vktvru' },
  { id: 'tg-cgfreelance', name: 'CG Freelance', color: '#c51654', short: 'CG', type: 'telegram', url: 'https://t.me/cgfreelance', parserSlug: 'cgfreelance' },
  { id: 'tg-prodjob', name: 'ProdJob', color: '#22c55e', short: 'PJ', type: 'telegram', url: 'https://t.me/prodjob', parserSlug: 'prodjob' },
  { id: 'tg-montage', name: 'ru_montage_pins', color: '#7657e8', short: 'RM', type: 'telegram', url: 'https://t.me/ru_montage_pins', parserSlug: 'ru_montage_pins' },
  { id: 'tg-cgworker', name: 'CG Worker', color: '#f472b6', short: 'CW', type: 'telegram', url: 'https://t.me/cg_worker', parserSlug: 'cg_worker' },
  { id: 'tg-motionhunter', name: 'Motion Hunter', color: '#fb7185', short: 'MH', type: 'telegram', url: 'https://t.me/motionhunter', parserSlug: 'motionhunter' },
  { id: 'tg-jetlag', name: 'JetLag Chat', color: '#7657e8', short: 'JL', type: 'telegram', url: 'https://t.me/jetlagchat', parserSlug: 'jetlagchat' },
  { id: 'tg-kinomastery', name: 'Кино | Мастер', color: '#3155ff', short: 'KM', type: 'telegram', url: 'https://t.me/KinoMastery', parserSlug: 'KinoMastery' },
  { id: 'tg-frilanser', name: 'ФРИЛАНСЕР вакансии', color: '#c51654', short: 'FRL', type: 'telegram', url: 'https://t.me/frilanser_vacansii', parserSlug: 'frilanser_vacansii' },
  { id: 'tg-videojobs', name: 'Video Jobs', color: '#ef4444', short: 'VJ', type: 'telegram', url: 'https://t.me/videojobs', parserSlug: 'videojobs' },
  { id: 'tg-montagework', name: 'Montage Work', color: '#5568e8', short: 'MW', type: 'telegram', url: 'https://t.me/montage_work', parserSlug: 'montage_work' },
  { id: 'tg-mediajobs', name: 'Media Jobs', color: '#7657e8', short: 'MJ', type: 'telegram', url: 'https://t.me/mediajobs_ru', parserSlug: 'mediajobs_ru' },
  { id: 'tg-videoorders', name: 'Video Orders', color: '#c51654', short: 'VO', type: 'telegram', url: 'https://t.me/videoorders', parserSlug: 'videoorders' },
  { id: 'tg-searcheditor', name: 'Search Editor', color: '#7657e8', short: 'SE', type: 'telegram', url: 'https://t.me/SearchEditorr', parserSlug: 'SearchEditorr' },
  { id: 'tg-pixeldesign', name: 'Pixel Design', color: '#34d399', short: 'PX', type: 'telegram', url: 'https://t.me/free_Design1', parserSlug: 'free_Design1' },
  { id: 'tg-getjob', name: 'GetJob', color: '#3155ff', short: 'GJ', type: 'telegram', url: 'https://t.me/GetJob_videoedit', parserSlug: 'GetJob_videoedit' },
  { id: 'tg-reelstinder', name: 'Reels Tinder', color: '#fb7185', short: 'RT', type: 'telegram', url: 'https://t.me/reelsmaker_tinder', parserSlug: 'reelsmaker_tinder' },
  { id: 'tg-panteon', name: 'Пантеон', color: '#10b981', short: 'PN', type: 'telegram', url: 'https://t.me/Panteon_WORK', parserSlug: 'Panteon_WORK' },
  { id: 'tg-reelstavern', name: 'Таверна Reels', color: '#177e55', short: 'TR', type: 'telegram', url: 'https://t.me/vakansii_reelsmaker', parserSlug: 'vakansii_reelsmaker' },
  { id: 'tg-montajzakazy', name: 'Заказы Монтаж', color: '#3155ff', short: 'ЗМ', type: 'telegram', url: 'https://t.me/montaj_zakazy', parserSlug: 'montaj_zakazy' },
  { id: 'tg-videojob', name: 'Video Job', color: '#c51654', short: 'VJB', type: 'telegram', url: 'https://t.me/videojob', parserSlug: 'videojob' },
  { id: 'tg-reelsjob', name: 'Reels Job', color: '#22c55e', short: 'RJ', type: 'telegram', url: 'https://t.me/reelsjob', parserSlug: 'reelsjob' },
  { id: 'tg-reelsexpert', name: 'Reels Эксперт', color: '#ec4899', short: 'RE', type: 'telegram', url: 'https://t.me/reelsexpertreels', parserSlug: 'reelsexpertreels' },
  { id: 'tg-editorsvideo', name: 'Монтажёры/Рилс', color: '#3155ff', short: 'МР', type: 'telegram', url: 'https://t.me/editors_video', parserSlug: 'editors_video' },
  { id: 'tg-realvideoclient', name: 'Видеомонтаж · Вакансии', color: '#f43f5e', short: 'ВВ', type: 'telegram', url: 'https://t.me/real_video_client', parserSlug: 'real_video_client' },
  { id: 'tg-distantsiya', name: 'Дистанция · Фриланс', color: '#3155ff', short: 'ДС', type: 'telegram', url: 'https://t.me/distantsiya', parserSlug: 'distantsiya' },
  { id: 'tg-freelancebay', name: 'Бухта Фриланса', color: '#2b2620', short: 'FB', type: 'telegram', url: 'https://t.me/FreelanceBay', parserSlug: 'FreelanceBay' },
  { id: 'tg-freelancetaverna', name: 'Фриланс Таверна', color: '#3a352d', short: 'FT', type: 'telegram', url: 'https://t.me/freelancetaverna', parserSlug: 'freelancetaverna' },
  { id: 'tg-udafrii', name: 'Удалённо · Вакансии', color: '#3155ff', short: 'UD', type: 'telegram', url: 'https://t.me/udafrii', parserSlug: 'udafrii' },
  { id: 'tg-rueventjob', name: 'Удаленка · Creative', color: '#6b6355', short: 'RU', type: 'telegram', url: 'https://t.me/rueventjob', parserSlug: 'rueventjob' },
  { id: 'tg-smmlancer', name: 'SMMLANCER', color: '#5568e8', short: 'SM', type: 'telegram', url: 'https://t.me/smmlancer', parserSlug: 'smmlancer' },
  { id: 'tg-zakazdesign', name: 'Заказы Дизайн', color: '#4a4438', short: 'ZD', type: 'telegram', url: 'https://t.me/zakaz_design', parserSlug: 'zakaz_design' },
  { id: 'tg-koteyka', name: 'Фриланс Котики', color: '#6b6355', short: 'FK', type: 'telegram', url: 'https://t.me/Koteyka_Freelancer', parserSlug: 'Koteyka_Freelancer' },
  { id: 'tg-dddwork', name: 'Работа в медиа', color: '#3a352d', short: 'DM', type: 'telegram', url: 'https://t.me/dddwork', parserSlug: 'dddwork' },
  { id: 'tg-frilans', name: 'Фриланс · Удалёнка', color: '#2b2620', short: 'FU', type: 'telegram', url: 'https://t.me/frilans', parserSlug: 'frilans' },
  { id: 'tg-mskeventjob', name: 'Event Hunter', color: '#4a4438', short: 'EH', type: 'telegram', url: 'https://t.me/mskeventjob', parserSlug: 'mskeventjob' },
  { id: 'fl', name: 'FL.ru', color: '#3155ff', short: 'FL', type: 'marketplace', url: 'https://fl.ru' },
  { id: 'hh', name: 'hh.ru', color: '#d6001c', short: 'HH', type: 'marketplace', url: 'https://hh.ru' },
  { id: 'freelanceru', name: 'Freelance.ru', color: '#c51654', short: 'FR', type: 'marketplace', url: 'https://freelance.ru/task?q=&a=1&v=1&c%5B%5D=565' },
  { id: 'kwork', name: 'Kwork', color: '#c51654', short: 'KW', type: 'marketplace', url: 'https://kwork.ru' },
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
  currency: OrderCurrency
  originalBudget?: number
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

function countMatches(text: string, patterns: RegExp[]) {
  return patterns.reduce((score, pattern) => score + (pattern.test(text) ? 1 : 0), 0)
}

function extractWorkUnits(text: string) {
  const explicit = [...text.matchAll(/(\d{1,2})\s*(?:ролик|ролика|роликов|reels|рилс|рилза|shorts|шортс)/gi)]
    .map((m) => Number(m[1]))
    .filter((n) => Number.isFinite(n) && n > 0 && n <= 60)
  const fromPlus = [...text.matchAll(/(\d{1,2})\s*\+\s*(?:ролик|ролика|роликов|reels|рилс|shorts|шортс)/gi)]
    .map((m) => Number(m[1]))
    .filter((n) => Number.isFinite(n) && n > 0 && n <= 60)
  const weekly = /(?:в\s+неделю|еженедельно|каждую\s+неделю)/i.test(text) ? 4 : 1
  return Math.max(1, ...explicit, ...fromPlus) * weekly
}

function extractDurationMinutes(text: string) {
  const ranges = [...text.matchAll(/(\d{1,3})\s*[-–—]\s*(\d{1,3})\s*(?:мин|минут|minutes?|m\b)/gi)]
    .map((m) => Math.max(Number(m[1]), Number(m[2])))
  const singles = [...text.matchAll(/(\d{1,3})\s*(?:мин|минут|minutes?|m\b)/gi)]
    .map((m) => Number(m[1]))
  const hours = [...text.matchAll(/(\d{1,2})\s*(?:час|часа|часов|hours?|h\b)/gi)]
    .map((m) => Number(m[1]) * 60)
  return Math.max(0, ...ranges, ...singles, ...hours.filter((n) => n <= 600))
}

function estimateWorkloadPrice(order: Order) {
  const text = `${order.title} ${order.description} ${order.tags.join(' ')} ${order.niche}`.toLowerCase()
  const units = extractWorkUnits(text)
  const duration = extractDurationMinutes(text)
  const isShort = /(reels|рилс|рилз|shorts|шортс|tiktok|тикток|сторис|stories|вертикал)/i.test(text)
  const isLong = /(youtube|ютуб|подкаст|podcast|интервью|влог|long|длинн)/i.test(text) || duration >= 10
  const isMotion = /(motion|моушн|моушен|after\s?effects|анимац|инфографик)/i.test(text)
  const isComplex = /(vfx|3d|3д|cg|композит|трекинг|ротоскоп|keying|цветокор|колорист|davinci|давинчи|нейрон|нейросет|ai\s|генератив)/i.test(text)
  const polish = countMatches(text, [
    /субтитр|caption|сабы/i,
    /звук|саунд|sound|шум/i,
    /цвет|color|color grade|цветокор/i,
    /обложк|thumbnail|превью/i,
    /сценар|структур|storyboard|раскадров/i,
  ])
  const urgent = /(срочно|сегодня|завтра|asap|urgent|дедлайн)/i.test(text)
  const sourceHeavy = /(?:исходник|материал|raw|сырой)[^.!?]{0,40}(?:20|30|50|100|200|300)\s*(?:гб|gb)/i.test(text)

  let floor = tierMeta(order.tier).minFairBudget
  if (isShort) floor = Math.max(floor, 2500 + Math.max(0, units - 1) * 900)
  if (isLong) floor = Math.max(floor, duration >= 45 ? 18000 : duration >= 20 ? 12000 : 7000)
  if (isMotion) floor = Math.max(floor, 18000)
  if (isComplex) floor = Math.max(floor, 28000)
  if (polish > 0) floor += polish * (order.tier === 'master' ? 1800 : 900)
  if (sourceHeavy) floor += 3000
  if (urgent) floor *= 1.2
  if (order.language === 'en') floor *= 1.1

  return Math.round(floor / 100) * 100
}

/** Рекомендованная цена по объёму, похожим реальным заказам и уровню исполнителя. */
export function analyzeMarketFloor(order: Order, orders: Order[]) {
  const similar = orders.filter(
    (candidate) =>
      candidate.id !== order.id &&
      candidate.tier === order.tier &&
      (candidate.niche === order.niche || candidate.language === order.language),
  )
  const budgets = similar.map((candidate) => candidate.marketFloor ?? candidate.budget).filter((value) => value > 0)
  const marketBase = Math.max(order.marketFloor ?? 0, percentile(budgets, 0.55))
  const fairFloor = tierMeta(order.tier).minFairBudget
  const workloadFloor = estimateWorkloadPrice(order)
  const customerAnchor = order.budget > 0 ? order.budget * 0.82 : 0
  const rawSuggested = Math.max(fairFloor, workloadFloor, marketBase, customerAnchor)
  const cap = order.tier === 'master' ? 250_000 : 120_000
  const suggested = Math.round(Math.min(rawSuggested, cap) / 100) * 100

  return {
    suggested,
    sampleSize: similar.length,
    label: similar.length >= 3 ? 'по похожим заказам и объёму' : 'по объёму и рынку',
  }
}
