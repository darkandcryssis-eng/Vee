import type { Order } from '@/data/catalog'

export type ScoutUrgencyPreference = 'take' | 'sometimes' | 'avoid'
export type ScoutCurrency = 'RUB' | 'USD'

export interface ScoutMatchProfile {
  experienceYears: number
  formats: string[]
  software: string[]
  niches: string[]
  minBudget: number
  preferredBudget: number
  currency: ScoutCurrency
  durations: string[]
  urgencyPreference: ScoutUrgencyPreference
  excludedTasks: string[]
  about: string
  completed: boolean
  updatedAt: number
}

export interface ScoutMatchResult {
  score: number
  label: 'Отлично подходит' | 'Хорошо подходит' | 'Можно рассмотреть' | 'Слабое совпадение'
  tone: 'high' | 'medium' | 'low'
  pros: string[]
  risks: string[]
}

export const SCOUT_FORMATS = [
  'Reels',
  'Shorts',
  'TikTok',
  'YouTube',
  'Подкасты',
  'Интервью',
  'Рекламные ролики',
  'Свадебные ролики',
  'Игровые видео',
  'Обучающие видео',
  'Motion design',
  'Другое',
] as const

export const SCOUT_SOFTWARE = [
  'Premiere Pro',
  'After Effects',
  'DaVinci Resolve',
  'CapCut',
  'Final Cut Pro',
  'Blender',
  'Другое',
] as const

export const SCOUT_NICHES = [
  'Блогеры',
  'Бизнес',
  'Образование',
  'Недвижимость',
  'Игры',
  'Бьюти',
  'Авто',
  'Путешествия',
  'Подкасты',
  'Эксперты',
  'Музыка',
  'Другое',
] as const

export const SCOUT_DURATIONS = [
  'До 30 секунд',
  'До 1 минуты',
  'До 5 минут',
  'До 15 минут',
  'Длинные видео',
  'Без разницы',
] as const

export const SCOUT_EXCLUDED_TASKS = [
  'Срочные заказы',
  'Сложный VFX',
  'Цветокоррекция',
  'Озвучка',
  'Поиск исходников',
  'Субтитры',
  'Motion',
  'Работа в конкретной программе',
  'Другое',
] as const

export function createScoutMatchProfile(experienceYears = 1): ScoutMatchProfile {
  return {
    experienceYears,
    formats: [],
    software: [],
    niches: [],
    minBudget: 3000,
    preferredBudget: 8000,
    currency: 'RUB',
    durations: [],
    urgencyPreference: 'sometimes',
    excludedTasks: [],
    about: '',
    completed: false,
    updatedAt: 0,
  }
}

export function normalizeScoutMatchProfile(
  value: Partial<ScoutMatchProfile> | null | undefined,
  experienceYears = 1,
): ScoutMatchProfile {
  const base = createScoutMatchProfile(experienceYears)
  if (!value) return base
  return {
    ...base,
    ...value,
    experienceYears: Math.max(0, Math.min(50, Number(value.experienceYears ?? experienceYears) || 0)),
    formats: Array.isArray(value.formats) ? value.formats.filter(Boolean).slice(0, 20) : [],
    software: Array.isArray(value.software) ? value.software.filter(Boolean).slice(0, 15) : [],
    niches: Array.isArray(value.niches) ? value.niches.filter(Boolean).slice(0, 20) : [],
    minBudget: Math.max(0, Math.round(Number(value.minBudget) || 0)),
    preferredBudget: Math.max(0, Math.round(Number(value.preferredBudget) || 0)),
    currency: value.currency === 'USD' ? 'USD' : 'RUB',
    durations: Array.isArray(value.durations) ? value.durations.filter(Boolean).slice(0, 10) : [],
    urgencyPreference: ['take', 'sometimes', 'avoid'].includes(value.urgencyPreference ?? '')
      ? (value.urgencyPreference as ScoutUrgencyPreference)
      : 'sometimes',
    excludedTasks: Array.isArray(value.excludedTasks) ? value.excludedTasks.filter(Boolean).slice(0, 15) : [],
    about: String(value.about ?? '').trim().slice(0, 500),
    completed: !!value.completed,
    updatedAt: Math.max(0, Number(value.updatedAt) || 0),
  }
}

export function scoutMatchCompletion(profile: ScoutMatchProfile): number {
  const fields = [
    profile.formats.length > 0,
    profile.software.length > 0,
    profile.niches.length > 0,
    profile.minBudget > 0,
    profile.preferredBudget > 0,
    profile.durations.length > 0,
    !!profile.urgencyPreference,
    profile.excludedTasks.length > 0,
    profile.about.length > 0,
  ]
  return Math.round((fields.filter(Boolean).length / fields.length) * 100)
}

const FORMAT_PATTERNS: Array<[string, RegExp]> = [
  ['Reels', /\breels?\b|рилс/iu],
  ['Shorts', /\bshorts?\b|шортс/iu],
  ['TikTok', /tiktok|тикток/iu],
  ['YouTube', /youtube|ютуб/iu],
  ['Подкасты', /подкаст|podcast/iu],
  ['Интервью', /интервью|interview/iu],
  ['Рекламные ролики', /реклам|commercial|ad\b/iu],
  ['Свадебные ролики', /свадеб|wedding/iu],
  ['Игровые видео', /игров|gaming|gameplay/iu],
  ['Обучающие видео', /обуча|курс|tutorial|educat/iu],
  ['Motion design', /motion|моушн|анимац/iu],
]

const SOFTWARE_PATTERNS: Array<[string, RegExp]> = [
  ['Premiere Pro', /premiere|премьер/iu],
  ['After Effects', /after\s*effects|\bae\b/iu],
  ['DaVinci Resolve', /davinci|resolve|давинчи/iu],
  ['CapCut', /capcut|капкат/iu],
  ['Final Cut Pro', /final\s*cut|\bfcp\b/iu],
  ['Blender', /blender|блендер/iu],
]

const NICHE_PATTERNS: Array<[string, RegExp]> = [
  ['Блогеры', /блогер|creator|influencer/iu],
  ['Бизнес', /бизнес|business|корпоратив/iu],
  ['Образование', /образован|обуча|курс|education/iu],
  ['Недвижимость', /недвиж|real\s*estate/iu],
  ['Игры', /игр|gaming|gameplay/iu],
  ['Бьюти', /бьюти|beauty|космет/iu],
  ['Авто', /авто|машин|automotive/iu],
  ['Путешествия', /путешеств|travel/iu],
  ['Подкасты', /подкаст|podcast/iu],
  ['Эксперты', /эксперт|expert/iu],
  ['Музыка', /музык|клип|music/iu],
]

const EXCLUDED_PATTERNS: Array<[string, RegExp]> = [
  ['Срочные заказы', /сроч|сегодня|до завтра|urgent|asap/iu],
  ['Сложный VFX', /сложн.{0,12}vfx|vfx.{0,12}сложн|композит/iu],
  ['Цветокоррекция', /цветокор|color\s*grad/iu],
  ['Озвучка', /озвуч|voice.?over/iu],
  ['Поиск исходников', /поиск.{0,16}исходник|подобрать.{0,16}материал|stock footage/iu],
  ['Субтитры', /субтитр|captions?|subtitles?/iu],
  ['Motion', /motion|моушн|анимац/iu],
  ['Работа в конкретной программе', /только в|обязательно.{0,20}(premiere|davinci|after effects|capcut)/iu],
]

function detect(text: string, patterns: Array<[string, RegExp]>): string[] {
  return patterns.filter(([, pattern]) => pattern.test(text)).map(([name]) => name)
}

function overlap(selected: string[], detected: string[]): string[] {
  const wanted = new Set(selected.map((item) => item.toLowerCase()))
  return detected.filter((item) => wanted.has(item.toLowerCase()))
}

function durationFor(text: string): string | null {
  if (/\b(long|longform|длинн|часов|часа)\b/iu.test(text)) return 'Длинные видео'
  const minute = text.match(/(\d{1,3})\s*(?:мин|minutes?)/iu)
  const seconds = text.match(/(\d{1,4})\s*(?:сек|seconds?)/iu)
  if (seconds && Number(seconds[1]) <= 30) return 'До 30 секунд'
  if (seconds && Number(seconds[1]) <= 60) return 'До 1 минуты'
  if (!minute) return null
  const value = Number(minute[1])
  if (value <= 1) return 'До 1 минуты'
  if (value <= 5) return 'До 5 минут'
  if (value <= 15) return 'До 15 минут'
  return 'Длинные видео'
}

export function calculateScoutMatch(order: Order, rawProfile: ScoutMatchProfile): ScoutMatchResult {
  const profile = normalizeScoutMatchProfile(rawProfile, rawProfile.experienceYears)
  const text = `${order.title} ${order.description} ${order.tags.join(' ')} ${order.niche}`.toLowerCase()
  const formats = detect(text, FORMAT_PATTERNS)
  const software = detect(text, SOFTWARE_PATTERNS)
  const niches = [...new Set([...detect(text, NICHE_PATTERNS), order.niche])].filter(Boolean)
  const exclusions = detect(text, EXCLUDED_PATTERNS)
  const matchedFormats = overlap(profile.formats, formats)
  const matchedSoftware = overlap(profile.software, software)
  const matchedNiches = overlap(profile.niches, niches)
  const excludedConflicts = overlap(profile.excludedTasks, exclusions)
  const duration = durationFor(text)
  const durationMatches = !duration || profile.durations.includes('Без разницы') || profile.durations.includes(duration)
  const urgent = /сроч|сегодня|до завтра|urgent|asap/iu.test(text) || order.deadlineDays <= 1

  let points = 0
  points += formats.length ? (matchedFormats.length ? 25 : 8) : 15
  points += software.length ? (matchedSoftware.length ? 15 : 6) : 9
  points += niches.length ? (matchedNiches.length ? 15 : 6) : 9

  if (order.budget <= 0) points += 12
  else if (order.budget >= Math.max(profile.preferredBudget, profile.minBudget)) points += 20
  else if (order.budget >= profile.minBudget) points += 16
  else if (order.budget >= profile.minBudget * 0.75) points += 9
  else points += 3

  points += duration ? (durationMatches ? 10 : 3) : 6
  points += Math.min(10, 5 + profile.experienceYears)
  points += urgent
    ? profile.urgencyPreference === 'take'
      ? 5
      : profile.urgencyPreference === 'sometimes'
        ? 3
        : 0
    : 5
  points -= Math.min(22, excludedConflicts.length * 9)

  const score = Math.max(32, Math.min(100, Math.round(points)))
  const label = score >= 90
    ? 'Отлично подходит'
    : score >= 75
      ? 'Хорошо подходит'
      : score >= 60
        ? 'Можно рассмотреть'
        : 'Слабое совпадение'

  const pros: string[] = []
  const risks: string[] = []
  if (matchedFormats[0]) pros.push(`Формат ${matchedFormats[0]} совпадает с твоими навыками.`)
  if (matchedSoftware[0]) pros.push(`Заказ можно выполнить в ${matchedSoftware[0]}.`)
  if (matchedNiches[0]) pros.push(`Ниша «${matchedNiches[0]}» входит в предпочтительные.`)
  if (order.budget > 0 && order.budget >= profile.minBudget) pros.push('Бюджет выше твоего минимального.')
  if (duration && durationMatches) pros.push('Хронометраж подходит выбранной длительности.')
  if (!pros.length) pros.push('В заказе нет явных конфликтов с твоим профилем.')

  if (urgent && profile.urgencyPreference !== 'take') risks.push('Заказ выглядит срочным.')
  excludedConflicts.forEach((task) => risks.push(`Есть нежелательная задача: ${task.toLowerCase()}.`))
  if (software.length === 0) risks.push('Программа для монтажа не указана.')
  if (order.budget <= 0) risks.push('Бюджет не указан.')
  if (duration && !durationMatches) risks.push('Хронометраж не входит в выбранный диапазон.')
  if (!risks.length) risks.push('Явных рисков по профилю не найдено.')

  return { score, label, tone: score >= 75 ? 'high' : score >= 60 ? 'medium' : 'low', pros, risks }
}
