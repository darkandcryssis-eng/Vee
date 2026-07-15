// ============================================================
//  Scout order parser — Telegram (t.me/s) + RSS + HTML биржи
// ============================================================
import fs from 'node:fs'
import path from 'node:path'
import { withProxy } from './net'
import { fetchKworkProjects, kworkConfigured, type KworkProject } from './kwork'
import { DATA_DIR, NEURO_FILTER } from './config'
import { analyzeOrdersAI, cachedOrderVerdicts } from './neuro'
import { ORDERS_SEED } from './orders-seed'

export type SkillTier = 'novice' | 'master'
export type OrderLanguage = 'ru' | 'en'
export type OrderCurrency = 'RUB' | 'USD'

interface ParserSource {
  id: string
  name: string
  short: string
  color: string
  slug?: string
  channelUrl: string
  feedUrl?: string
  listUrl?: string
  seedPostId?: number
  scanAround?: number
  /** 'group' — это чат/группа (нет /s/-превью): парсим последние посты через embed. */
  kind?: 'channel' | 'group'
  /** Сколько последних постов сканировать у группы. */
  scanCount?: number
}

export interface BackendOrder {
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
  /** Помечен пользователями как скам (репорт-система). */
  scam?: boolean
}

const VIDEO_KEYWORDS = [
  'монтаж', 'смонтировать', 'видеомонтаж', 'видеомонтажёр', 'видеомонтажер', 'монтажёр', 'монтажер',
  'видео', 'видеоролик', 'ролик', 'клип', 'анимация', 'анимаци', 'моушн', 'моушен', 'motion',
  'after effects', 'aftereffects', 'premiere', 'премьер', 'davinci', 'давинчи', 'рилс', 'рилз',
  'reels', 'рилсмейкер', 'рилзмейкер', 'shorts', 'шортс', 'tiktok', 'тикток', 'youtube', 'ютуб',
  'субтитры', 'сабы', 'цветокор', 'колор', 'vfx', 'нарезка', 'видеограф', 'видеоредактор',
  'video editor', 'videographer', 'editor', 'editing', 'режиссер монтажа', 'режиссёр монтажа',
  'монтажер видео', 'монтажёр видео', 'эдитор', 'видеомейкер', 'клипмейкер', 'шортсмейкер',
  'мобилограф', 'контент-креатор', 'контент креатор', 'мувимейкер', 'монтажист', 'постобработка',
  'постобработке', 'специалист по постобработке', 'видеооператор-монтажер', 'видеооператор-монтажёр',
  'режиссер-монтажер', 'режиссёр-монтажёр', 'моушн-дизайнер', 'колорист', 'цветокорректор', 'каттер',
  'склейщик', 'нарезчик', '#ищумонтажера', '#ищу_монтажера', '#ищумонтажёра', '#ищу_монтажёра',
]

const SPAM_MARKERS = [
  'куплю канал', 'продам канал', 'продаю канал', 'розыгрыш', 'гивэвей', 'giveaway', 'крипт',
  'casino', 'ставк', 'инвест', 'обучение бесплатно', 'курс по', 'таргетолог', 'смм-специалист',
  'буст', 'бустов',
]

const TG_SOURCES: ParserSource[] = [
  { id: 'tg-vktvru', name: 'VKTV Работа', short: 'TG', color: '#0ea5e9', slug: 'vktvru', channelUrl: 'https://t.me/vktvru' },
  { id: 'tg-cgfreelance', name: 'CG Freelance', short: 'CG', color: '#06b6d4', slug: 'cgfreelance', channelUrl: 'https://t.me/cgfreelance' },
  { id: 'tg-prodjob', name: 'ProdJob', short: 'PJ', color: '#22c55e', slug: 'prodjob', channelUrl: 'https://t.me/prodjob' },
  { id: 'tg-montage', name: 'ru_montage_pins', short: 'RM', color: '#a855f7', slug: 'ru_montage_pins', channelUrl: 'https://t.me/ru_montage_pins' },
  { id: 'tg-cgworker', name: 'CG Worker', short: 'CW', color: '#f472b6', slug: 'cg_worker', channelUrl: 'https://t.me/cg_worker' },
  { id: 'tg-motionhunter', name: 'Motion Hunter', short: 'MH', color: '#fb7185', slug: 'motionhunter', channelUrl: 'https://t.me/motionhunter' },
  { id: 'tg-jetlag', name: 'JetLag Chat', short: 'JL', color: '#38bdf8', slug: 'jetlagchat', channelUrl: 'https://t.me/jetlagchat', kind: 'group', seedPostId: 200000, scanCount: 120 },
  { id: 'tg-kinomastery', name: 'Кино | Мастер', short: 'KM', color: '#f59e0b', slug: 'KinoMastery', channelUrl: 'https://t.me/KinoMastery', kind: 'group', seedPostId: 12000, scanCount: 90 },
  { id: 'tg-frilanser', name: 'ФРИЛАНСЕР вакансии', short: 'FRL', color: '#f97316', slug: 'frilanser_vacansii', channelUrl: 'https://t.me/frilanser_vacansii' },
  { id: 'tg-videojobs', name: 'Video Jobs', short: 'VJ', color: '#ef4444', slug: 'videojobs', channelUrl: 'https://t.me/videojobs' },
  { id: 'tg-montagework', name: 'Montage Work', short: 'MW', color: '#14b8a6', slug: 'montage_work', channelUrl: 'https://t.me/montage_work' },
  { id: 'tg-mediajobs', name: 'Media Jobs', short: 'MJ', color: '#eab308', slug: 'mediajobs_ru', channelUrl: 'https://t.me/mediajobs_ru' },
  { id: 'tg-videoorders', name: 'Video Orders', short: 'VO', color: '#8b5cf6', slug: 'videoorders', channelUrl: 'https://t.me/videoorders' },
  { id: 'tg-searcheditor', name: 'Search Editor', short: 'SE', color: '#60a5fa', slug: 'SearchEditorr', channelUrl: 'https://t.me/SearchEditorr' },
  { id: 'tg-pixeldesign', name: 'Pixel Design', short: 'PX', color: '#34d399', slug: 'free_Design1', channelUrl: 'https://t.me/free_Design1' },
  { id: 'tg-getjob', name: 'GetJob', short: 'GJ', color: '#f59e0b', slug: 'GetJob_videoedit', channelUrl: 'https://t.me/GetJob_videoedit' },
  { id: 'tg-reelstinder', name: 'Reels Tinder', short: 'RT', color: '#fb7185', slug: 'reelsmaker_tinder', channelUrl: 'https://t.me/reelsmaker_tinder' },
  { id: 'tg-panteon', name: 'Пантеон', short: 'PN', color: '#a78bfa', slug: 'Panteon_WORK', channelUrl: 'https://t.me/Panteon_WORK' },
  { id: 'tg-reelstavern', name: 'Таверна Reels', short: 'TR', color: '#22d3ee', slug: 'vakansii_reelsmaker', channelUrl: 'https://t.me/vakansii_reelsmaker', kind: 'group', seedPostId: 4000, scanCount: 90 },
  // Проверены диагностикой (публичное превью + реальные заказы по монтажу/reels):
  { id: 'tg-montajzakazy', name: 'Заказы Монтаж', short: 'ЗМ', color: '#f59e0b', slug: 'montaj_zakazy', channelUrl: 'https://t.me/montaj_zakazy' },
  { id: 'tg-videojob', name: 'Video Job', short: 'VJB', color: '#06b6d4', slug: 'videojob', channelUrl: 'https://t.me/videojob' },
  { id: 'tg-reelsjob', name: 'Reels Job', short: 'RJ', color: '#22c55e', slug: 'reelsjob', channelUrl: 'https://t.me/reelsjob' },
  { id: 'tg-reelsexpert', name: 'Reels Эксперт', short: 'RE', color: '#ec4899', slug: 'reelsexpertreels', channelUrl: 'https://t.me/reelsexpertreels' },
  { id: 'tg-editorsvideo', name: 'Монтажёры/Рилс', short: 'МР', color: '#0ea5e9', slug: 'editors_video', channelUrl: 'https://t.me/editors_video' },
  { id: 'tg-realvideoclient', name: 'Видеомонтаж · Вакансии', short: 'ВВ', color: '#f43f5e', slug: 'real_video_client', channelUrl: 'https://t.me/real_video_client' },
  { id: 'tg-distantsiya', name: 'Дистанция · Фриланс', short: 'ДС', color: '#0ea5e9', slug: 'distantsiya', channelUrl: 'https://t.me/distantsiya' },
  // Релизный набор: живые публичные каналы с заказами на монтаж/reels/motion, проверены по t.me/s 07.07.2026.
  { id: 'tg-freelancebay', name: 'Бухта Фриланса', short: 'FB', color: '#0f172a', slug: 'FreelanceBay', channelUrl: 'https://t.me/FreelanceBay' },
  { id: 'tg-freelancetaverna', name: 'Фриланс Таверна', short: 'FT', color: '#334155', slug: 'freelancetaverna', channelUrl: 'https://t.me/freelancetaverna' },
  { id: 'tg-rueventjob', name: 'Удаленка · Creative', short: 'RU', color: '#64748b', slug: 'rueventjob', channelUrl: 'https://t.me/rueventjob' },
  { id: 'tg-smmlancer', name: 'SMMLANCER', short: 'SM', color: '#14b8a6', slug: 'smmlancer', channelUrl: 'https://t.me/smmlancer' },
  { id: 'tg-zakazdesign', name: 'Заказы Дизайн', short: 'ZD', color: '#475569', slug: 'zakaz_design', channelUrl: 'https://t.me/zakaz_design' },
  { id: 'tg-dddwork', name: 'Работа в медиа', short: 'DM', color: '#334155', slug: 'dddwork', channelUrl: 'https://t.me/dddwork' },
  { id: 'tg-frilans', name: 'Фриланс · Удалёнка', short: 'FU', color: '#0f172a', slug: 'frilans', channelUrl: 'https://t.me/frilans' },
  { id: 'tg-mskeventjob', name: 'Event Hunter', short: 'EH', color: '#475569', slug: 'mskeventjob', channelUrl: 'https://t.me/mskeventjob' },
  // Добавленные каналы (пользовательский список):
  { id: 'tg-work2earn', name: 'Work2Earn', short: 'W2E', color: '#10b981', slug: 'work2earn_crypto', channelUrl: 'https://t.me/work2earn_crypto' },
  { id: 'tg-oldsport', name: 'OldSport Job', short: 'OSJ', color: '#f59e0b', slug: 'oldsport_job', channelUrl: 'https://t.me/oldsport_job' },
  { id: 'tg-udafrii', name: 'Удалённо · Вакансии', short: 'UD', color: '#06b6d4', slug: 'udafrii', channelUrl: 'https://t.me/udafrii' },
  { id: 'tg-freelancce', name: 'Freelancce', short: 'FRC', color: '#a855f7', slug: 'freelancce', channelUrl: 'https://t.me/freelancce' },
  { id: 'tg-veditorsearch', name: 'Video Editor Search', short: 'VES', color: '#ef4444', slug: 'videoeditor_search', channelUrl: 'https://t.me/videoeditor_search' },
  { id: 'tg-bezboltovni', name: 'Вакансии без болтовни', short: 'ВБ', color: '#22c55e', slug: 'vakansii_bez_boltovni', channelUrl: 'https://t.me/vakansii_bez_boltovni' },
  { id: 'tg-koteyka', name: 'Фриланс Котики', short: 'FK', color: '#64748b', slug: 'Koteyka_Freelancer', channelUrl: 'https://t.me/Koteyka_Freelancer' },
  { id: 'tg-kaad', name: 'KAAD', short: 'KAD', color: '#8b5cf6', slug: 'KAADchanel', channelUrl: 'https://t.me/KAADchanel' },
  { id: 'tg-flznt', name: 'FLZNT Вакансии', short: 'FZ', color: '#eab308', slug: 'flzntvacancy', channelUrl: 'https://t.me/flzntvacancy' },
]

// FL.ru / Freelance.ru отключены: на бирже для отклика нужен платный аккаунт — не показываем такие заказы.
const RSS_SOURCES: ParserSource[] = []
const HTML_SOURCES: ParserSource[] = [
  {
    id: 'freelanceru',
    name: 'Freelance.ru',
    short: 'FR',
    color: '#c51654',
    channelUrl: 'https://freelance.ru',
    listUrl: 'https://freelance.ru/project/search?q=%D0%92%D0%B8%D0%B4%D0%B5%D0%BE%D0%BC%D0%BE%D0%BD%D1%82%D0%B0%D0%B6',
  },
]

// hh.ru — публичный API вакансий (api.hh.ru). Берём вакансии по видеомонтажу.
const HH_SOURCE: ParserSource = {
  id: 'hh',
  name: 'hh.ru',
  short: 'HH',
  color: '#d6001c',
  channelUrl: 'https://hh.ru',
}

// Биржа Kwork — данные приходят из авторизованного мобильного API (server/kwork.ts).
const KWORK_SOURCE: ParserSource = {
  id: 'kwork',
  name: 'Kwork',
  short: 'KW',
  color: '#7c3aed',
  channelUrl: 'https://kwork.ru',
}

const FETCH_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
  'Accept-Language': 'ru,en;q=0.9',
}

const TIER_MIN: Record<SkillTier, number> = { novice: 1500, master: 12000 }
const MAX_ORDER_AGE_MIN = 14 * 24 * 60

const ORDERS_CACHE_FILE = path.join(DATA_DIR, 'orders-cache.json')

function readOrdersCache(): { orders: BackendOrder[]; updatedAt: number } {
  try {
    const parsed = JSON.parse(fs.readFileSync(ORDERS_CACHE_FILE, 'utf8')) as {
      orders?: BackendOrder[]
      updatedAt?: number
    }
    return {
      orders: Array.isArray(parsed.orders) ? parsed.orders.slice(0, 1000) : [],
      updatedAt: Number(parsed.updatedAt) || 0,
    }
  } catch {
    return { orders: [], updatedAt: 0 }
  }
}

function writeOrdersCache(orders: BackendOrder[], updatedAt: number) {
  const temporaryFile = `${ORDERS_CACHE_FILE}.${process.pid}.tmp`
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true })
    fs.writeFileSync(temporaryFile, JSON.stringify({ updatedAt, orders }), 'utf8')
    fs.renameSync(temporaryFile, ORDERS_CACHE_FILE)
  } catch (error) {
    try { fs.rmSync(temporaryFile, { force: true }) } catch { /* noop */ }
    console.warn('[orders] cache write failed', error instanceof Error ? error.message : error)
  }
}

const bootCache = readOrdersCache()
// Фолбэк-лента включена по умолчанию; отключается ORDERS_NO_FALLBACK=1.
// Показывает подборку реалистичных заказов, когда живой парсер вернул пусто
// (например, t.me недоступен с хоста и не задан OUTBOUND_PROXY).
const ORDERS_FALLBACK = process.env.ORDERS_NO_FALLBACK !== '1'
let orderSeq = 0
let lastParsedOrders: BackendOrder[] = bootCache.orders.length
  ? bootCache.orders
  : ORDERS_FALLBACK
    ? ORDERS_SEED
    : []
let lastParseAt = bootCache.updatedAt
let parseInFlight: Promise<BackendOrder[]> | null = null

async function fetchText(url: string, timeoutMs = 9000, extraHeaders?: Record<string, string>): Promise<string | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const headers = extraHeaders ? { ...FETCH_HEADERS, ...extraHeaders } : FETCH_HEADERS
    const response = await fetch(url, withProxy({ headers, signal: controller.signal }))
    if (!response.ok) return null
    return await response.text()
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

export function decodeEntities(text: string) {
  const once = (s: string) =>
    s
      .replace(/&nbsp;/gi, ' ')
      .replace(/&quot;/gi, '"')
      .replace(/&laquo;/gi, '«')
      .replace(/&raquo;/gi, '»')
      .replace(/&mdash;/gi, '—')
      .replace(/&ndash;/gi, '–')
      .replace(/&#0?39;/g, "'")
      .replace(/&apos;/gi, "'")
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
      .replace(/&amp;/gi, '&')
  // Два прохода — на случай двойного кодирования (&amp;quot; → &quot; → ").
  return once(once(text))
}

export function htmlToText(html: string, keepNewlines = false) {
  let text = html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li)>/gi, '\n')
    .replace(/<[^>]*>/g, ' ')
  text = decodeEntities(text)
  if (keepNewlines) {
    return text
      .split('\n')
      .map((line) => line.replace(/[ \t]+/g, ' ').trim())
      .filter(Boolean)
      .join('\n')
      .trim()
  }
  return text.replace(/\s+/g, ' ').trim()
}

// Слова, которые содержат «видео»/«video», но к видеомонтажу не относятся
// (видеосвязь, видеозвонок, видеонаблюдение, видеокарта и т.п.) — гасим их до проверки.
const VIDEO_FALSE_FRIENDS =
  /видео\s?-?\s?(связ|звон|наблюд|карт|чат|конференц|игр|камер|домофон|регистратор|фиксац|съёмк|съемк)|video\s?-?\s?call|videocall/gi

export function isVideoText(text: string) {
  // Сначала убираем ложных друзей, чтобы «видеосвязь/видеозвонок» не считались монтажом.
  const haystack = text.toLowerCase().replace(VIDEO_FALSE_FRIENDS, ' ')
  return VIDEO_KEYWORDS.some((keyword) => haystack.includes(keyword))
}

// Маркеры самопрезентации исполнителя (резюме / «ищу работу» / самопиар услуг), а не заказа.
const RESUME_MARKERS = [
  'что умею',
  'что я умею',
  'ищу работу',
  'ищу заказы',
  'ищу проекты',
  'ищу подработ',
  'ищу вакансию',
  'ищу заказчик',
  'ищу клиент',
  'в поиске работы',
  'в поисках работы',
  'в поиске заказов',
  'в поиске клиентов',
  'рассматриваю позиции',
  'рассматриваю предложения',
  'открыт к предложениям',
  'открыта к предложениям',
  'открыт к сотрудничеств',
  'открыта к сотрудничеств',
  'мой опыт работы',
  'моё резюме',
  'мое резюме',
  'resume',
  // Самопиар услуг (исполнитель предлагает себя, а не ищет исполнителя)
  'сделаю вам',
  'сделаю для вас',
  'сделаю качественн',
  'сделаю монтаж',
  'смонтирую вам',
  'смонтирую для вас',
  'занимаюсь монтаж',
  'занимаюсь видео',
  'занимаюсь созданием',
  'занимаюсь съёмк',
  'занимаюсь съемк',
  'помогаю сделать видео',
  'помогаю делать видео',
  'помогу с монтаж',
  'помогу смонтировать',
  'ищу новые проект',
  'ищу новые заказ',
  'ищу интересные проект',
  'ищу проекты для',
  'ищу сотрудничеств',
  'создаю продающ',
  'монтирую видео',
  'делаю монтаж',
  'делаю reels',
  'делаю рилс',
  'беру заказы',
  'беру проекты',
  'беру в работу',
  'выполню монтаж',
  'выполню видео',
  'video maker',
  'videomaker',
  'видеомейкер',
  'reels-продюсер',
  'reels продюсер',
  'reels-продакшн',
  'reels продакшн',
  'ai-креатор',
  'аи-креатор',
  'ai креатор',
  'ai-криэйтор',
  'мои работы',
  'мои кейсы',
  'примеры моих работ',
  'мои примеры',
  'моё портфолио',
  'мое портфолио',
  'портфолио:',
  'смотри портфолио',
  'смотрите портфолио',
  'работаю с ии',
  'работаю с трендами',
  'стоимость моих услуг',
  'мои услуги',
  'мои расценки',
  'мои тарифы',
  // Маркеры вопроса/обсуждения (не заказ)
  'как вы начинали',
  'как в целом справлялись',
  'поделитесь своими советами',
  'поделитесь опытом',
  'поделитесь советами',
  'с чего начать монтаж',
  'посоветуйте курс',
]

// Заголовок-резюме вида «Имя | Видео-монтажёр», «|RESUME| Амир | Video Maker».
const RESUME_TITLE_RE =
  /(\|\s*resume\s*\||^[^\n|]{1,40}\|\s*(?:видео-?\s?монтаж|video\s?maker|videomaker|reels|editor|монтаж[её]р|моушн|motion\s?designer|видеограф|режисс[её]р))/im

/** true, если текст — это резюме/самопрезентация исполнителя, а не заказ от клиента. */
export function isResume(text: string) {
  const lower = text.toLowerCase()
  // СИЛЬНЫЙ ПРИЗНАК ЗАКАЗА: явный найм («ищу/нужен/требуется … монтажёр/редактор/моушн …»).
  // Если он есть — это вакансия от клиента, а не резюме (даже если рядом есть слова самопиара
  // вроде «создаю контент» — так часто пишут блогеры, описывая свой канал).
  if (
    /(ищу|ищем|ищется|нужен|нужна|нужны|требуется|требуются|разыскивается|в\s+поиске|в\s+команду|в\s+проект|на\s+проект|вакансия)\b[^.!?\n]{0,40}?(монтаж[её]р|видеомонтаж[её]р|редактор\s+видео|видеоредактор|моушн[\s-]?дизайнер|motion[\s-]?designer|аниматор|видеограф|эдитор|editor|специалист\s+по\s+монтаж|человек\s+на\s+монтаж|исполнител)/i.test(
      lower,
    )
  ) {
    return false
  }
  // Заголовок-визитка исполнителя: «Имя | Видео-монтажёр», «|RESUME| …».
  if (RESUME_TITLE_RE.test(text)) return true
  // Самопредставление: «меня зовут …», «я монтажёр/моушн/дизайнер …», «я Имя, …».
  // (?<![а-яёa-z]) — «я» должно быть отдельным словом, а не хвостом «требуетсЯ» и т.п.
  if (
    /(меня зовут|(?<![а-яёa-z])я\s+(?:2d|3d|motion|моушн|моушен|аниматор|дизайнер|монтаж[её]р|видеомонтаж[её]р|видеограф|режисс[её]р|оператор|колорист|визажист|креатор|криэйтор|маркетолог|таргетолог|сммщик|smm))/i.test(
      lower,
    )
  ) {
    return true
  }
  // «привет! я владислав …» — самопредставление по имени, дальше услуги.
  if (/(?<![а-яёa-z])я\s+[а-яёa-z]{3,15}\s*,?\s*(?:ai|аи|видео|монтаж|моушн|motion|reels|рилс|креатор|криэйтор)/i.test(lower)) {
    return true
  }
  // Связка «к переезду … к командировкам …» — типичный признак резюме.
  if (/к\s+переезд/.test(lower) && /к\s+командировк/.test(lower)) return true
  return RESUME_MARKERS.some((marker) => lower.includes(marker))
}

// Маркеры рекламы / промо (курсы, наборы, розыгрыши, реф-ссылки, юр. маркировка «erid»).
const AD_MARKERS = [
  'erid',
  'на правах рекламы',
  '#реклама',
  'реферальн',
  'розыгрыш',
  'giveaway',
  'промокод',
  'набор на курс',
  'курс по монтажу',
  'наш курс',
  'онлайн-курс',
  'онлайн курс',
  'запишись на курс',
  'записаться на курс',
  'бесплатный вебинар',
  'бесплатный урок',
  'мастер-класс',
  'мастер класс',
  'интенсив по',
  'обучаем с нуля',
  'научим с нуля',
  'научим с 0',
  'стартует поток',
  'новый поток',
  'наставничество',
  'наставник',
  'менторск',
  'прохождения программы',
  'скидка',
  'успей записаться',
  'осталось мест',
  'мест ограничено',
  'подпишись на канал',
  'вступай в чат',
  'вступайте в чат',
]

// Маркеры «не-монтажных» заказов: разработка сайтов/приложений/ботов и пр.
// (часто содержат слово «видео», но к видеомонтажу не относятся).
const NON_MONTAGE_MARKERS = [
  'разработать функционал',
  'разработка сайта',
  'разработка сайт',
  'доработка сайта',
  'доработки сайта',
  'доработать сайт',
  'разработать сайт',
  'создание сайта',
  'создать сайт',
  'верстка сайта',
  'вёрстка сайта',
  'верстальщик',
  'разработчик',
  'программист',
  'фронтенд',
  'бэкенд',
  'frontend',
  'backend',
  'fullstack',
  'битрикс',
  'wordpress',
  'вордпресс',
  'тильда',
  ' php',
  'на react',
  'на vue',
  'django',
  'laravel',
  'написать парсер',
  'написать скрипт',
  'написать бота',
  'разработка бота',
  'разработка приложения',
  'мобильное приложение',
  'настройка crm',
  'интеграция api',
]

// Маркеры предупреждений/обсуждений сообщества (не заказ): «не ведитесь на скам» и т.п.
const WARNING_MARKERS = [
  'не ведитесь',
  'не ведись',
  'это скам',
  'этот скам',
  'на этот скам',
  'осторожно, скам',
  'осторожно скам',
  'подозрительный исполнитель',
  'подозрительный заказчик',
  'будьте осторожны',
  'будьте бдительны',
  'развод на деньги',
  'это развод',
  'кидалово',
  'чёрный список',
  'черный список',
  'занесите в стоп',
  'стоп-лист',
]

function hasConcreteEditingWork(text: string) {
  return /(монтаж|смонт|видеомонтаж|монтаж[еёе]р|видеоредактор|редактор\s+видео|нарез|склейк|каттер|reels|рилс|рилз|shorts|шортс|motion|моушн|after\s?effects|premiere|davinci|цветокор|колорист|субтитр|постобработк|vfx|композит|ротоскоп|трекинг|3d\s*анимац|3д\s*анимац)/i.test(
    text,
  )
}

async function settleWithin<T>(promise: Promise<T>, timeoutMs: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<T>((resolve) => {
        timer = setTimeout(() => resolve(fallback), timeoutMs)
      }),
    ])
  } finally {
    if (timer) clearTimeout(timer)
  }
}

function hasEditingResponsibility(text: string) {
  return /(монтировать|смонтировать|монтиру[ея]|монтаж\s+(?:видео|ролик|reels|рилс|shorts|шортс)|делать\s+монтаж|создавать\s+и\s+монтировать|снимать\s+и\s+монтировать|нарезать|нарезка\s+(?:видео|ролик)|собрать\s+ролик|собирать\s+ролик|добавлять\s+субтитр|делать\s+субтитр|edit\s+videos?|video\s+editing|edit\s+reels?)/i.test(
    text,
  )
}

function isShootingOnly(text: string) {
  const lower = text.toLowerCase()
  const shooting = /(видеограф|видеоограф|оператор|съ[её]мк|снимать|снять\s|фотограф|фотосъ[её]мк)/i.test(lower)
  const explicitNoEditing = /(без\s+монтажа|только\s+исходники|снять\s+исходники|нужны\s+исходники)/i.test(lower)
  return shooting && (!hasConcreteEditingWork(lower) || explicitNoEditing)
}

function isEventAnimatorOnly(text: string) {
  const lower = text.toLowerCase()
  const animator = /(?:^|[\s#])аниматор(?:[\s.,:;]|$)|(?:^|[\s#])анимация(?:[\s.,:;]|$)/i.test(lower)
  const event = /(дети|реб[её]нок|праздник|час|адрес|район|костюм|куроми|выезд|приезжать|м\.\s*[а-яё]+)/i.test(lower)
  return animator && event && !hasConcreteEditingWork(lower)
}

function isVoiceoverOnly(text: string) {
  const lower = text.toLowerCase()
  const voice = /(диктор|озвучк|озвучить|voice\s?over|voiceover|закадров|голос|начитк)/i.test(lower)
  return voice && !hasConcreteEditingWork(lower)
}

function explicitlyNoVideoEditing(text: string) {
  return /(рилс[ыа]?\s+делать\s+не\s+нужно|reels?\s+(?:делать\s+)?не\s+нужн|монтаж\s+не\s+требуется|монтаж\s+видео\s+в\s+обязанности\s+не\s+входит|без\s+монтажа|за\s+(?:это|монтаж|рилс[ыа]?|reels?)\s+уже\s+отвеча[ею]т|монтажом\s+занимается\s+другой|подготавливать\s+тз\s+для\s+монтаж[еёе]ра|поставить\s+.{0,40}тз\s+монтажу)/i.test(
    text,
  )
}

function isAutomationDevOnly(text: string) {
  const lower = text.toLowerCase()
  const automation = /(автоматизац|автоматизир|бот\b|скрипт|api|интеграц|парсер|программ)/i.test(lower)
  const generativePipeline = /(kling|grok|midjourney|runway|pika|stable diffusion|папк|цепочк|выкладк|загрузк)/i.test(lower)
  return automation && generativePipeline && !hasConcreteEditingWork(lower)
}

function isBroadMarketingOnly(text: string) {
  const lower = text.toLowerCase()
  const seniorMarketing = /(head\s+of\s+marketing|marketing\s+lead|publishing\s+lead|cmo\b|директор\s+по\s+маркетинг|руководител[ья]\s+маркетинг)/i.test(lower)
  const broadRole = /(smm|смм|маркетолог|маркетинг|контент[-\s_]*(?:редактор|менеджер|продюсер|стратег)|content[-\s]*(?:manager|producer|editor)|копирайтер|редактор\s+публикац)/i.test(lower)
  const marketingTasks = /(контент[-\s]?план|публикац|продвижен|воронк|seo|реклам|медиаплан|блогер|сми|аналитик|охват|лид|бренд|соцсет|instagram|telegram|threads|tiktok)/i.test(lower)
  const editingInTaskBlock = /(?:задач[аи]?|обязанност|что\s+делать|что\s+предстоит|предстоит\s+делать|что\s+входит|будете\s+создавать)[\s\S]{0,900}(?:монтировать|смонтировать|монтиру[ея]|монтаж\s+(?:видео|ролик|reels|рилс|shorts|шортс)|создавать\s+и\s+монтировать|снимать\s+и\s+монтировать|нарезать|нарезка\s+(?:видео|ролик)|собрать\s+ролик|собирать\s+ролик)/i.test(lower)
  return (seniorMarketing || (broadRole && marketingTasks)) && !editingInTaskBlock
}

function isAiVisualOnly(text: string) {
  const lower = text.toLowerCase()
  const aiVisual = /(ai\s+character\s+designer|ai\s+visual\s+creator|генерир.{0,40}(?:изображ|персонаж|визуал|сцен)|midjourney|stable diffusion|нейросет.{0,40}(?:изображ|персонаж|визуал))/i.test(lower)
  return aiVisual && !hasEditingResponsibility(lower)
}

function isBusinessRoleOnly(text: string) {
  const lower = text.toLowerCase()
  const businessRole = /(sales\s+manager|sales\s+development|sdr\b|business\s+development|account\s+manager|аккаунт[-\s]?менеджер|менеджер\s+по\s+продаж|продажник|лидогенерац|аутрич|outreach|искать\s+клиентов|заводить\s+контакты)/i.test(lower)
  return businessRole && !hasEditingResponsibility(lower)
}

/** true, если текст — реклама/промо или заказ не по видеомонтажу (разработка сайта и т.п.). */
export function isOffTopic(text: string) {
  const lower = text.toLowerCase()
  // Дисклеймер-маркировка рекламы отдельной строкой: «Реклама.»
  if (/(^|\n)\s*реклама\.?\s*($|\n)/i.test(lower)) return true
  if (AD_MARKERS.some((marker) => lower.includes(marker))) return true
  if (NON_MONTAGE_MARKERS.some((marker) => lower.includes(marker))) return true
  if (WARNING_MARKERS.some((marker) => lower.includes(marker))) return true
  if (explicitlyNoVideoEditing(lower)) return true
  if (isShootingOnly(lower)) return true
  if (isEventAnimatorOnly(lower)) return true
  if (isVoiceoverOnly(lower)) return true
  if (isAutomationDevOnly(lower)) return true
  if (isBroadMarketingOnly(lower)) return true
  if (isAiVisualOnly(lower)) return true
  if (isBusinessRoleOnly(lower)) return true
  return false
}

export function isSpam(text: string) {
  const haystack = text.toLowerCase()
  if (SPAM_MARKERS.some((marker) => haystack.includes(marker))) return true
  const links = (text.match(/https?:\/\/|t\.me\/|@\w+/g) ?? []).length
  return links > 6 && text.length < 220
}

export function detectLanguage(text: string): OrderLanguage {
  // По доле кириллицы: если её меньше 20% от букв — считаем заказ англоязычным.
  // Иначе один русский символ (напр. подпись канала) ломал бы EN-фильтр.
  const cyr = (text.match(/[а-яё]/gi) || []).length
  const lat = (text.match(/[a-z]/gi) || []).length
  const total = cyr + lat
  if (total === 0) return 'ru'
  return cyr / total < 0.2 ? 'en' : 'ru'
}

/** Похоже на разговорное сообщение в чате (мнение/обсуждение), а не на заказ. */
export function looksConversational(text: string): boolean {
  const t = text.trim().toLowerCase()
  if (
    /^(да\b|нет\b|не\s|а\s|ну\s|вот\b|кстати|имхо|по-моему|по моему|согласен|согласна|думаю|мне кажется|я бы|по мне|лол|хах|ахах|спс|спасибо|пасиб|ок\b|окей|привет|здаров|смотря|это смотря|зависит|блин|жиза|факт\b)/i.test(
      t,
    )
  ) {
    return true
  }
  if (/(мне кажется|как по мне|по моему опыту|мой опыт|мы обсуждали|моё мнение|мое мнение|не сказал бы|если честно|по факту|имхо)/i.test(t)) {
    return true
  }
  return false
}

/** Строгий признак заказа/вакансии — для шумных чатов (групп), где полно болтовни. */
export function isStrongOrderIntent(text: string): boolean {
  if (isResume(text) || isOffTopic(text) || looksConversational(text)) return false
  const lower = text.toLowerCase()
  return /(ищем|ищу\b|в поиске|разыскива|ищется|нужен\s|нужна\s|нужны\s|требуется|требуются|вакансия|ваканси|#вакансия|#ищу|нужен монтаж|нужен видеомонтаж|нужен монтажёр|нужен монтажер|need (an? )?editor|hiring|looking for|we are looking|to hire|ищу монтаж|ищем монтаж|ищем видео)/i.test(
    lower,
  )
}

export function detectTier(text: string): SkillTier {
  const lower = text.toLowerCase()
  // «Мастер» — сложный продакшн/графика/моушн; всё остальное — «Новичок».
  if (
    /(vfx|режисс|продакшн|production|композ|full cg|3d|3д|motion|after\s?effects|aftereffects|моушн|моушен|анимац|davinci|давинчи|цветокор|колорист|колор|инфографик|premiere|премьер|sfx|трекинг|ротоскоп|keying|кеинг|композ|нейрон|нейросет|ai\s|generative)/.test(
      lower,
    )
  ) {
    return 'master'
  }
  return 'novice'
}

export function detectNiche(text: string) {
  const lower = text.toLowerCase()
  if (/(reels|рилс|shorts|шортс|tiktok|тикток|вертикал)/.test(lower)) return 'Reels / Shorts'
  if (/(motion|моушн|моушен|анимац|after effects|инфографик)/.test(lower)) return 'Motion Design'
  if (/(youtube|ютуб|подкаст|podcast)/.test(lower)) return 'YouTube'
  if (/(субтитр|caption|сабы)/.test(lower)) return 'Subtitles'
  if (/(wedding|свад)/.test(lower)) return 'Wedding'
  if (/(игр|gaming|геймпле|gameplay|стрим)/.test(lower)) return 'Gaming'
  return 'Video Editing'
}

function toInt(raw: string) {
  return Number((raw ?? '').replace(/[ .]/g, '')) || 0
}

interface BudgetInfo {
  amountRub: number
  currency: OrderCurrency
  originalAmount?: number
}

function stripAudienceMetrics(text: string) {
  const metric =
    '(?:подписчик(?:ов|а|и)?|подписчиков|подписки|подписч(?:ик|иков)|аудитори[яи]|аудиторией|фолловер(?:ов|а|ы)?|followers?|subscribers?|subs?|просмотр(?:ов|а|ы)?|views?|охват(?:ов|а|ы)?|показ(?:ов|а|ы)?|impressions?|человек|участник(?:ов|а|и)?|members?)'
  const metricNumber = '(?:\\d{1,3}(?:[ .]\\d{3})+|\\d{1,7})(?:\\s*(?:k|к|тыс\\.?|тысяч|млн|million|m)\\+?)?\\+?'
  const metricRange = '\\d{1,4}\\s*[-–—]\\s*\\d{1,4}\\s*(?:k|к|тыс\\.?|тысяч|млн|million|m)?\\+?'
  const platform =
    '(?:tiktok|tik\\s?tok|тикток|тик\\s?ток|instagram|insta|инст(?:а|е|аграм)?|youtube|ютуб(?:е)?|telegram|телег(?:а|е|рам)?|vk|вк|соцсет(?:и|ях|ь)|социальн(?:ые|ых)\\s+сет(?:и|ях))'
  return text
    .replace(new RegExp(`${metricRange}\\s*${metric}`, 'gi'), ' ')
    .replace(new RegExp(`(?:от\\s*)?${metricNumber}\\s*${metric}`, 'gi'), ' ')
    .replace(new RegExp(`${metric}\\s*(?:от\\s*)?${metricNumber}`, 'gi'), ' ')
    .replace(new RegExp(`(?:для|на|под|с)\\s+${metricNumber}\\s*${metric}`, 'gi'), ' ')
    .replace(new RegExp(`(?:для|на|под|с)\\s+${metric}\\s*(?:от|до|в)?\\s*${metricNumber}`, 'gi'), ' ')
    .replace(new RegExp(`${metricNumber}\\s*(?:в|во|на)\\s*${platform}`, 'gi'), ' ')
    .replace(new RegExp(`${platform}[^\\n,.;]{0,24}${metricNumber}`, 'gi'), ' ')
    .replace(new RegExp(`база\\s*(?:в|на)?\\s*${metricNumber}\\s*(?:человек|контактов|клиентов)?`, 'gi'), ' ')
}

export function extractBudgetInfo(text: string): BudgetInfo {
  const normalized = text.replace(/\u00A0/g, ' ').replace(/ /g, ' ').replace(/[ \t]+/g, ' ')
  const num = '(\\d{1,3}(?:[ .]\\d{3})+|\\d{3,7})'
  const moneyText = stripAudienceMetrics(normalized)
  const moneyWord = '(?:оплата|бюджет|ставка|гонорар|зарплата|зп|цена|прайс|pay|price|budget)'

  // Диапазон: "5-8к", "5 - 8к"
  const kRange = moneyText.match(/(\d{1,4})\s*[-–—]\s*(\d{1,4})\s*к/i)
  if (kRange) return { amountRub: Math.max(Number(kRange[1]), Number(kRange[2])) * 1000, currency: 'RUB' }
  // Диапазон "от 3к до 5к"
  const kRangeWords = moneyText.match(/от\s*(\d{1,4})\s*к\s*до\s*(\d{1,4})\s*к/i)
  if (kRangeWords) return { amountRub: Math.max(Number(kRangeWords[1]), Number(kRangeWords[2])) * 1000, currency: 'RUB' }
  const compactThousandRange = moneyText.match(new RegExp(`(?:${moneyWord}[^\\n]{0,24}?)?(\\d{1,4})\\s*[-–—]\\s*(\\d{1,4})\\s*(?:тыс\\.?|тысяч)(?:\\s*(?:₽|руб|р\\.?))?`, 'i'))
  if (compactThousandRange) return { amountRub: Math.max(Number(compactThousandRange[1]), Number(compactThousandRange[2])) * 1000, currency: 'RUB' }
  const thousandRange = moneyText.match(new RegExp(`(?:${moneyWord}[^\\n]{0,24}?)?(\\d{1,4})\\s*(?:тыс\\.?|тысяч)\\s*(?:[-–—]|до)\\s*(\\d{1,4})\\s*(?:тыс\\.?|тысяч)(?:\\s*(?:₽|руб|р\\.?))?`, 'i'))
  if (thousandRange) return { amountRub: Math.max(Number(thousandRange[1]), Number(thousandRange[2])) * 1000, currency: 'RUB' }
  const thousandSingle = moneyText.match(new RegExp(`(?:${moneyWord}[^\\n]{0,24}?(\\d{1,4})\\s*(?:тыс\\.?|тысяч))|(?:(\\d{1,4})\\s*(?:тыс\\.?|тысяч)\\s*(?:₽|руб(?:\\.|лей|ля)?|р\\.?))`, 'i'))
  if (thousandSingle) return { amountRub: Number(thousandSingle[1] ?? thousandSingle[2]) * 1000, currency: 'RUB' }
  const kSingle = moneyText.match(/(\d{1,4})\s*к(?![а-яёa-z])/i)
  if (kSingle) return { amountRub: Number(kSingle[1]) * 1000, currency: 'RUB' }

  const cur = '(?:₽|руб(?:\\.|лей|ля)?|р\\.?|rub|\\bр\\b)'
  const rubRange = new RegExp(`${num}\\s*(?:[-–—]|до)\\s*${num}\\s*${cur}`, 'i')
  const rr = moneyText.match(rubRange)
  if (rr) return { amountRub: Math.max(toInt(rr[1]), toInt(rr[2])), currency: 'RUB' }
  const rubSingle = new RegExp(`(?:${num}\\s*${cur})|(?:${cur}\\s*${num})`, 'i')
  const rs = moneyText.match(rubSingle)
  if (rs) return { amountRub: toInt(rs[1] ?? rs[2]), currency: 'RUB' }
  const fromN = moneyText.match(new RegExp(`${moneyWord}[^\\n]{0,24}?от\\s*${num}`, 'i'))
  if (fromN) return { amountRub: toInt(fromN[1]), currency: 'RUB' }

  const usdRange = moneyText.match(/\$\s?(\d{2,5})\s*(?:[-–—]|to|до)\s*\$?\s?(\d{2,5})|(\d{2,5})\s*(?:[-–—]|to|до)\s*(\d{2,5})\s*(?:usd|dollars?|\$)/i)
  if (usdRange) {
    const max = Math.max(Number(usdRange[1] ?? usdRange[3]), Number(usdRange[2] ?? usdRange[4]))
    return { amountRub: Math.round(max * 95), currency: 'USD', originalAmount: max }
  }
  const usd = moneyText.match(/\$\s?(\d{2,5})|(\d{2,5})\s?(?:\$|usd|dollars?)/i)
  if (usd) {
    const originalAmount = Number(usd[1] ?? usd[2])
    return { amountRub: Math.round(originalAmount * 95), currency: 'USD', originalAmount }
  }
  return { amountRub: 0, currency: 'RUB' }
}

export function extractBudget(text: string): number {
  return extractBudgetInfo(text).amountRub
}

export function isOrderIntent(text: string) {
  const lower = text.toLowerCase()
  // Резюме / самопрезентация исполнителя — это не заказ (даже если указан бюджет/ставка).
  if (isResume(text)) return false
  // Реклама/промо и не-монтажные заказы (разработка сайтов и т.п.) — тоже мимо.
  if (isOffTopic(text)) return false
  if (extractBudget(text) > 0) return true
  return /(ищем|ищет|нужен|нужна|нужны|требуется|требуются|вакансия|задача|проект|заказ|оплата|бюджет|ставка|зарплата|зп|looking for|hiring|need|required|job)/i.test(
    lower,
  )
}

interface CachedOrderVerdict {
  job: boolean
  price: number
}

function orderText(order: Pick<BackendOrder, 'title' | 'description' | 'tags'>) {
  return `${order.title}\n${order.description}\n${order.tags.join(' ')}`
}

function hasStrongOrderSignal(order: BackendOrder) {
  const text = orderText(order)
  const lower = text.toLowerCase()
  const intent = /(ищем|ищу\b|нужен|нужна|нужны|требуется|требуются|вакансия|задача|проект|заказ|оплата|бюджет|гонорар|ставка|looking for|hiring|need|required)/i.test(
    lower,
  )
  return isVideoText(text) && hasConcreteEditingWork(lower) && (intent || order.budget > 0)
}

function canNeuroHideOrder(order: BackendOrder) {
  const text = orderText(order)
  if (isResume(text) || isOffTopic(text) || isSpam(text) || looksConversational(text)) return true
  return !hasStrongOrderSignal(order)
}

function normalizeMetricAmount(raw: string, suffix = '') {
  const value = Number(raw.replace(/[^\d]/g, ''))
  if (!Number.isFinite(value) || value <= 0) return 0
  if (/k|к|тыс|тысяч/i.test(suffix)) return value * 1000
  if (/m|млн|million/i.test(suffix)) return value * 1_000_000
  return value
}

function audienceMetricAmounts(text: string) {
  const metric = '(?:подписчик(?:ов|а|и)?|аудитори[яи]|фолловер(?:ов|а|ы)?|followers?|subscribers?|subs?|просмотр(?:ов|а|ы)?|views?|охват(?:ов|а|ы)?|показ(?:ов|а|ы)?|impressions?|человек|members?)'
  const num = '(\\d{1,3}(?:[ .]\\d{3})+|\\d{1,7})\\s*(k|к|тыс\\.?|тысяч|млн|million|m)?\\+?'
  const out: number[] = []
  for (const match of text.matchAll(new RegExp(`${num}\\s*${metric}`, 'gi'))) {
    const amount = normalizeMetricAmount(match[1] ?? '', match[2] ?? '')
    if (amount > 0) out.push(amount)
  }
  for (const match of text.matchAll(new RegExp(`${metric}[^\\n,.;]{0,24}${num}`, 'gi'))) {
    const amount = normalizeMetricAmount(match[1] ?? '', match[2] ?? '')
    if (amount > 0) out.push(amount)
  }
  return out
}

function looksLikeAudiencePriceLeak(order: BackendOrder, price: number) {
  if (price <= 0) return false
  return audienceMetricAmounts(orderText(order)).some((amount) => Math.abs(amount - price) <= Math.max(1000, price * 0.08))
}

function safeNeuroPrice(order: BackendOrder, price: number) {
  if (!Number.isFinite(price) || price <= 0) return 0
  const rounded = Math.round(price / 100) * 100
  if (looksLikeAudiencePriceLeak(order, rounded)) return 0
  const tierCap = order.tier === 'master' ? 250_000 : 120_000
  const budgetCap = order.budget > 0 ? Math.max(order.budget * 4, TIER_MIN[order.tier] * 10) : tierCap
  const cap = Math.min(tierCap, budgetCap)
  if (rounded > cap) return 0
  return Math.max(500, rounded)
}

export function applyNeuroVerdict(order: BackendOrder, verdict: CachedOrderVerdict) {
  if (!verdict.job) return !canNeuroHideOrder(order)
  const price = safeNeuroPrice(order, verdict.price)
  if (price > 0) order.marketFloor = price
  return true
}

export function buildTitle(text: string) {
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean)
  // Пропускаем строки-заголовки из одних хэштегов/эмодзи (напр. «#Удаленка»),
  // берём первую строку с настоящими словами.
  const meaningful = lines.find((line) => {
    const letters = line.replace(/#[^\s#]+/g, '').replace(/[^a-zA-Zа-яёА-ЯЁ]/g, '')
    return letters.length >= 6
  })
  const firstLine = meaningful ?? lines[0] ?? text
  const clean = firstLine.replace(/^[#>•\-\s]+/, '').trim()
  if (clean.length <= 90) return clean || 'Заказ на видеомонтаж'
  return clean.slice(0, 90).replace(/\s+\S*$/, '') + '…'
}

function minutesSince(iso: string | undefined, fallback: number) {
  if (!iso) return fallback
  const time = Date.parse(iso)
  if (Number.isNaN(time)) return fallback
  return Math.max(1, (Date.now() - time) / 60000)
}

export function hashString(value: string) {
  let hash = 0
  for (let i = 0; i < value.length; i++) {
    hash = (hash << 5) - hash + value.charCodeAt(i)
    hash |= 0
  }
  return Math.abs(hash).toString(36)
}

export function buildOrder(
  source: ParserSource,
  raw: { text: string; url: string; postedMinutesAgo: number; uid: string },
): BackendOrder {
  const budgetInfo = extractBudgetInfo(raw.text)
  const budget = budgetInfo.amountRub
  const tier = detectTier(raw.text)
  const safeBudget = budget || Math.round(TIER_MIN[tier] * 1.4)
  const seq = orderSeq++
  return {
    id: raw.uid,
    title: buildTitle(raw.text),
    description: raw.text.replace(/\n{2,}/g, '\n').slice(0, 1200),
    // Бюджет 0 = «по договорённости» (цена в заказе не указана). Не выдумываем число.
    budget: budget > 0 ? Math.round(budget / 100) * 100 : 0,
    currency: budgetInfo.currency,
    originalBudget: budgetInfo.originalAmount,
    tier,
    exchangeId: source.id,
    tags: VIDEO_KEYWORDS.filter((keyword) => raw.text.toLowerCase().includes(keyword)).slice(0, 4),
    postedMinutesAgo: Math.max(1, Math.round(raw.postedMinutesAgo)),
    deadlineDays: 3 + (seq % 9),
    responses: seq % 12,
    customerRating: 4.2 + (seq % 7) / 10,
    customerName: source.name,
    verified: true,
    url: raw.url,
    language: detectLanguage(raw.text),
    niche: detectNiche(raw.text),
    marketFloor: Math.round(Math.max(TIER_MIN[tier], safeBudget * 0.72) / 100) * 100,
    responseRate: 0.14 + (seq % 5) * 0.04,
    hot: raw.postedMinutesAgo <= 30 && budget > 0,
  }
}

function extractTelegramBlocks(html: string) {
  return [
    ...html.matchAll(/<div\b(?=[^>]*\btgme_widget_message\b)[^>]*\bdata-post="([^"]+)"[^>]*>[\s\S]*?(?=<div\b(?=[^>]*\btgme_widget_message\b)[^>]*\bdata-post="|<\/section>|$)/gi),
  ].map((match) => ({ postId: match[1], block: match[0] }))
}

function extractMessageText(block: string) {
  // Срезаем виджет реакций, чтобы их эмодзи и счётчики не попадали в текст заказа.
  const cleaned = block.replace(
    /<(?:a|div|span)\b(?=[^>]*\btgme_widget_message_reactions?\b)[\s\S]*?(?=<div\b(?=[^>]*\btgme_widget_message_(?:footer|text)\b)|<time\b|$)/i,
    '',
  )
  const textMatch =
    cleaned.match(/<div\b(?=[^>]*\btgme_widget_message_text\b)[^>]*>([\s\S]*?)(?:<div\b(?=[^>]*\btgme_widget_message_footer\b)|<span\b(?=[^>]*\btgme_widget_message_views\b)|<time\b|<\/div>\s*<\/div>)/i) ??
    cleaned.match(/<div\b(?=[^>]*\btgme_widget_message_text\b)[^>]*>([\s\S]*?)<\/div>/i)
  let txt = textMatch ? htmlToText(textMatch[1], true) : ''
  // Подстраховка: срезаем «хвост реакций» вида «👍 5 ❤️ 2» в конце текста.
  txt = txt.replace(/(?:\s*[\u2190-\u2BFF\u{1F000}-\u{1FAFF}\uFE0F]+\s*\d+\s*){2,}\s*$/u, '').trim()
  return txt
}

function postNumber(postId: string) {
  return Number(postId.split('/').pop() ?? 0) || 0
}

async function parseTelegramSinglePost(source: ParserSource, postId: number): Promise<BackendOrder | null> {
  if (!source.slug) return null
  const html = await fetchText(`https://t.me/${source.slug}/${postId}?embed=1`, 2500)
  if (!html) return null
  const blocks = extractTelegramBlocks(html)
  const block = blocks[0]?.block ?? html
  const datetime = block.match(/<time[^>]*datetime="([^"]+)"/i)?.[1]
  const text = extractMessageText(block)
  // В чатах (kind: group) полно болтовни — требуем строгий признак заказа/вакансии.
  const intentOk = source.kind === 'group' ? isStrongOrderIntent(text) : isOrderIntent(text)
  if (text.length < 24 || !isVideoText(text) || !intentOk || isSpam(text)) return null
  return buildOrder(source, {
    text,
    url: `https://t.me/${source.slug}/${postId}`,
    postedMinutesAgo: minutesSince(datetime, 45),
    uid: `tg-${source.slug}-${postId}`,
  })
}

async function parseTelegramSource(source: ParserSource): Promise<BackendOrder[]> {
  if (!source.slug) return []
  const orders: BackendOrder[] = []
  const seenPosts = new Set<string>()
  let before: number | null = null
  let reachedAny = false

  for (let page = 0; page < 8; page++) {
    const url = before ? `https://t.me/s/${source.slug}?before=${before}` : `https://t.me/s/${source.slug}`
    const html = await fetchText(url)
    if (!html) break
    reachedAny = true
    const blocks = extractTelegramBlocks(html)
    if (!blocks.length) break
    let pageHasFreshPost = false
    let pageHasDatedPost = false

    const numbers = blocks.map((item) => postNumber(item.postId)).filter(Boolean)
    if (numbers.length) before = Math.min(...numbers)

    for (const { postId, block } of blocks.reverse()) {
      if (seenPosts.has(postId)) continue
      seenPosts.add(postId)
      const datetime = block.match(/<time[^>]*datetime="([^"]+)"/i)?.[1]
      const postedMinutesAgo = minutesSince(datetime, 8 + orders.length * 7)
      if (datetime) {
        pageHasDatedPost = true
        if (postedMinutesAgo <= MAX_ORDER_AGE_MIN) pageHasFreshPost = true
      }
      const text = extractMessageText(block)
      if (text.length < 24 || !isVideoText(text) || !isOrderIntent(text) || isSpam(text)) continue
      orders.push(
        buildOrder(source, {
          text,
          url: `https://t.me/${postId}`,
          postedMinutesAgo,
          uid: `tg-${postId.replace('/', '-')}`,
        }),
      )
      if (orders.length >= 120) break
    }
    if (pageHasDatedPost && !pageHasFreshPost) break
    if (!before || orders.length >= 120) break
    before -= 1
  }

  // Глубокий seed-скан имеет смысл только если канал реально доступен —
  // иначе это сотни заведомо неудачных запросов (например, при блокировке Telegram).
  if (reachedAny && source.seedPostId && source.scanAround) {
    const beforeSeed = Math.floor(source.scanAround / 3)
    const start = Math.max(1, source.seedPostId - beforeSeed)
    const ids = Array.from({ length: source.scanAround }, (_, index) => start + index)
    for (let index = 0; index < ids.length; index += 30) {
      const batch = ids.slice(index, index + 30)
      const settled = await Promise.allSettled(batch.map((id) => parseTelegramSinglePost(source, id)))
      for (const result of settled) {
        if (result.status === 'fulfilled' && result.value && !orders.some((order) => order.id === result.value!.id)) {
          orders.push(result.value)
        }
      }
    }
  }

  return orders
}

// ============================================================
//  Парсинг групп/чатов (нет /s/-превью): читаем последние посты через embed.
//  Последний id находим динамически (экспонента + бинарный поиск) и кэшируем.
// ============================================================
const groupLatestCache = new Map<string, { id: number; at: number }>()
const GROUP_LATEST_TTL = 5 * 60 * 1000

async function postExists(slug: string, id: number): Promise<boolean> {
  const html = await fetchText(`https://t.me/${slug}/${id}?embed=1`, 3000)
  if (!html) return false
  // У существующего поста есть блок сообщения и дата; у пустой заглушки — нет.
  return /tgme_widget_message(?![_-]error)/.test(html) && /datetime="/.test(html)
}

async function discoverLatestPostId(slug: string, seed: number): Promise<number> {
  let lo = Math.max(1, seed)
  // Если seed уже «за краем» — спускаемся вниз, пока не найдём существующий пост.
  for (let down = 0; down < 8 && !(await postExists(slug, lo)); down++) {
    lo = Math.max(1, Math.floor(lo / 2))
  }
  if (!(await postExists(slug, lo))) return 0
  // Расширяем верхнюю границу, пока посты существуют.
  let hi = lo * 2
  for (let up = 0; up < 40 && (await postExists(slug, hi)); up++) {
    lo = hi
    hi *= 2
  }
  // Бинарный поиск последнего существующего id.
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2)
    if (await postExists(slug, mid)) lo = mid
    else hi = mid
  }
  return lo
}

async function getGroupLatestId(slug: string, seed: number): Promise<number> {
  const now = Date.now()
  const cached = groupLatestCache.get(slug)
  if (cached && now - cached.at < GROUP_LATEST_TTL) return cached.id
  const latest = await discoverLatestPostId(slug, cached?.id || seed)
  if (latest) groupLatestCache.set(slug, { id: latest, at: now })
  return latest || cached?.id || 0
}

async function parseTelegramGroup(source: ParserSource): Promise<BackendOrder[]> {
  if (!source.slug) return []
  const latest = await getGroupLatestId(source.slug, source.seedPostId ?? 1000)
  if (!latest) return []

  const scanCount = source.scanCount ?? 100
  const start = Math.max(1, latest - scanCount + 1)
  const ids: number[] = []
  for (let id = latest; id >= start; id--) ids.push(id)

  const orders: BackendOrder[] = []
  const seen = new Set<string>()
  for (let i = 0; i < ids.length; i += 25) {
    const batch = ids.slice(i, i + 25)
    const settled = await Promise.allSettled(batch.map((id) => parseTelegramSinglePost(source, id)))
    for (const result of settled) {
      if (result.status === 'fulfilled' && result.value && !seen.has(result.value.id)) {
        seen.add(result.value.id)
        orders.push(result.value)
      }
    }
  }
  return orders
}

async function parseRssSource(source: ParserSource): Promise<BackendOrder[]> {
  if (!source.feedUrl) return []
  const xml = await fetchText(source.feedUrl)
  if (!xml) return []
  const items = [...xml.matchAll(/<item\b[\s\S]*?<\/item>/gi)].map((m) => m[0])
  const orders: BackendOrder[] = []
  for (const item of items) {
    const pick = (tag: string) => {
      const m = item.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'))
      return m ? decodeEntities(m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')).trim() : ''
    }
    const title = htmlToText(pick('title'))
    const descr = htmlToText(pick('description'))
    const link = (pick('link') || pick('guid')).trim()
    const text = `${title}\n${descr}`.trim()
    if (text.length < 24 || !isVideoText(text) || !isOrderIntent(text) || isSpam(text) || !/^https?:\/\//.test(link)) continue
    orders.push(
      buildOrder(source, {
        text,
        url: link,
        postedMinutesAgo: minutesSince(pick('pubDate') || pick('dc:date'), 30 + orders.length * 11),
        uid: `rss-${source.id}-${hashString(link)}`,
      }),
    )
    if (orders.length >= 12) break
  }
  return orders
}

function absoluteUrl(base: string, href: string) {
  try {
    return new URL(href, base).toString()
  } catch {
    return href
  }
}

function minutesSinceFreelanceDate(raw: string | undefined, fallback: number) {
  if (!raw) return fallback
  const match = raw.match(/(\d{2})\.(\d{2})\.(\d{4})\s+(\d{2}):(\d{2})/)
  if (!match) return fallback
  const [, day, month, year, hour, minute] = match
  const time = new Date(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute)).getTime()
  if (Number.isNaN(time)) return fallback
  return Math.max(1, (Date.now() - time) / 60000)
}

async function parseFreelanceRuSource(source: ParserSource): Promise<BackendOrder[]> {
  if (!source.listUrl) return []
  const html = await fetchText(source.listUrl, 18000)
  if (!html) return []
  const articles = [...html.matchAll(/<article\b(?=[^>]*\btask-card\b)[^>]*>[\s\S]*?<\/article>/gi)].map((m) => m[0])
  const orders: BackendOrder[] = []

  for (const article of articles) {
    const linkMatch = article.match(
      /<a\b(?=[^>]*\btask-card__title-link\b)[^>]*href="([^"]+)"[^>]*(?:title="([^"]*)")?[^>]*>([\s\S]*?)<\/a>/i,
    )
    if (!linkMatch) continue
    const href = linkMatch[1]
    if (!/\/task\/view\/\d+/.test(href)) continue
    const title = htmlToText(linkMatch[2] || linkMatch[3])
    const desc = htmlToText(article.match(/<p\b(?=[^>]*\btask-card__desc\b)[^>]*>([\s\S]*?)<\/p>/i)?.[1] ?? '')
    const budget = htmlToText(article.match(/<div\b(?=[^>]*\btask-card__budget\b)[^>]*>([\s\S]*?)<\/div>/i)?.[1] ?? '')
    const datetime = article.match(/<span\b(?=[^>]*\btask-card__foot-item\b)[^>]*title="([^"]+)"/i)?.[1]
    const text = `${title}\n${desc}\n${budget}`.trim()

    if (text.length < 24 || !isVideoText(text) || !isOrderIntent(text) || isSpam(text)) continue
    const url = absoluteUrl(source.channelUrl, href)
    orders.push(
      buildOrder(source, {
        text,
        url,
        postedMinutesAgo: minutesSinceFreelanceDate(datetime, 240 + orders.length * 25),
        uid: `html-${source.id}-${hashString(url)}`,
      }),
    )
    if (orders.length >= 25) break
  }

  return orders
}

/** Маппинг проекта с «Биржи» Kwork в BackendOrder с реальными данными (бюджет, отклики, время). */
function mapKworkProject(project: KworkProject): BackendOrder | null {
  const id = project.id
  if (!id) return null
  const title = (project.title ?? '').trim()
  const description = (project.description ?? '').trim()
  const text = `${title}\n${description}`.trim()

  if (text.length < 16 || !isVideoText(text) || isSpam(text) || isOffTopic(text)) return null

  const tier = detectTier(text)
  const budget = Math.max(0, Math.round(Number(project.price) || 0))
  const safeBudget = budget || Math.round(TIER_MIN[tier] * 1.4)
  const postedMinutesAgo = project.date_confirm
    ? Math.max(1, (Date.now() - project.date_confirm * 1000) / 60000)
    : 30
  const deadlineDays = project.time_left
    ? Math.max(1, Math.round(project.time_left / 86400))
    : 5

  return {
    id: `kwork-${id}`,
    title: buildTitle(text),
    description: description.replace(/\n{2,}/g, '\n').slice(0, 1200) || title,
    budget: budget > 0 ? Math.round(budget / 100) * 100 : 0,
    currency: 'RUB',
    tier,
    exchangeId: KWORK_SOURCE.id,
    tags: VIDEO_KEYWORDS.filter((keyword) => text.toLowerCase().includes(keyword)).slice(0, 4),
    postedMinutesAgo: Math.max(1, Math.round(postedMinutesAgo)),
    deadlineDays,
    responses: Math.max(0, Number(project.offers) || 0),
    customerRating: 4.6,
    customerName: project.username || 'Заказчик Kwork',
    verified: true,
    url: `https://kwork.ru/projects/${id}`,
    language: detectLanguage(text),
    niche: detectNiche(text),
    marketFloor: Math.round(Math.max(TIER_MIN[tier], (project.category_base_price as number) || safeBudget * 0.72) / 100) * 100,
    responseRate: undefined,
    hot: postedMinutesAgo <= 30 && budget > 0,
  }
}

async function parseKworkSource(): Promise<BackendOrder[]> {
  if (!kworkConfigured()) return []
  const projects = await fetchKworkProjects()
  const orders: BackendOrder[] = []
  for (const project of projects) {
    const order = mapKworkProject(project)
    if (order) orders.push(order)
    if (orders.length >= 200) break
  }
  return orders
}

/** Дедупликация по id, заголовку и отпечатку содержимого (заголовок + начало описания). */
export function dedupeOrders(all: BackendOrder[]): BackendOrder[] {
  const seenId = new Set<string>()
  const seenKey = new Set<string>()
  const seenBody = new Set<string>()
  const deduped: BackendOrder[] = []
  for (const order of all) {
    const key = order.title.toLowerCase().replace(/[^a-zа-я0-9]+/gi, '').slice(0, 48)
    // Отпечаток по тексту: ловит одинаковые посты с разными id (повторная публикация в группе).
    const body = `${order.title} ${order.description}`.toLowerCase().replace(/[^a-zа-я0-9]+/gi, '').slice(0, 90)
    if (
      seenId.has(order.id) ||
      (key.length > 8 && seenKey.has(key)) ||
      (body.length > 24 && seenBody.has(body))
    ) {
      continue
    }
    seenId.add(order.id)
    seenKey.add(key)
    if (body.length > 24) seenBody.add(body)
    deduped.push(order)
  }
  return deduped
}

/** hh.ru: вакансии по видеомонтажу через публичный API (api.hh.ru). */
async function parseHhSource(): Promise<BackendOrder[]> {
  const queries = ['видеомонтажёр', 'монтаж видео', 'motion designer', 'видеомонтаж reels']
  const out: BackendOrder[] = []
  const seen = new Set<string>()
  for (const q of queries) {
    const url =
      `https://api.hh.ru/vacancies?text=${encodeURIComponent(q)}` +
      `&search_field=name&per_page=40&order_by=publication_time&period=14`
    // api.hh.ru требует осмысленный User-Agent с названием приложения и корректный
    // Accept — иначе может отвечать 403 (особенно с серверных IP).
    const raw = await fetchText(url, 12000, {
      'User-Agent': 'KantHUB/1.0 (+https://kant-hub.ru; support@kant.tools)',
      Accept: 'application/json',
    })
    if (!raw) continue
    let json: { items?: Record<string, unknown>[] } | null = null
    try {
      json = JSON.parse(raw)
    } catch {
      json = null
    }
    if (!json?.items) continue
    for (const v of json.items) {
      const id = String((v as { id?: unknown }).id ?? '')
      if (!id || seen.has(id)) continue
      seen.add(id)
      const title = String((v as { name?: unknown }).name ?? '')
      const snippet = (v as { snippet?: { requirement?: string; responsibility?: string } }).snippet ?? {}
      const desc = [snippet.responsibility, snippet.requirement]
        .filter(Boolean)
        .join(' ')
        .replace(/<[^>]+>/g, '')
        .replace(/&[a-z]+;/gi, ' ')
      let text = `${title}. ${desc}`.trim()
      if (text.length < 16 || !isVideoText(text)) continue
      const salary = (v as { salary?: { from?: number; to?: number; currency?: string } }).salary
      if (salary && salary.currency === 'RUR' && (salary.from || salary.to)) {
        text += `\nЗарплата: ${salary.from || salary.to} ₽`
      }
      const publishedAt = String((v as { published_at?: unknown }).published_at ?? '')
      const minutesAgo = publishedAt
        ? Math.max(1, Math.round((Date.now() - Date.parse(publishedAt)) / 60000))
        : 600
      const order = buildOrder(HH_SOURCE, {
        text,
        url: String((v as { alternate_url?: unknown }).alternate_url ?? 'https://hh.ru'),
        postedMinutesAgo: minutesAgo,
        uid: `hh-${id}`,
      })
      const employer = (v as { employer?: { name?: string } }).employer
      if (employer?.name) order.customerName = employer.name
      out.push(order)
    }
  }
  return out
}

async function refreshOrders(): Promise<BackendOrder[]> {
  const now = Date.now()
  orderSeq = 0
  const sources = [
    ...TG_SOURCES.map((source) => (source.kind === 'group' ? parseTelegramGroup(source) : parseTelegramSource(source))),
    ...RSS_SOURCES.map((source) => parseRssSource(source)),
    ...HTML_SOURCES.map((source) => parseFreelanceRuSource(source)),
    parseKworkSource(),
    parseHhSource(),
  ]
  // One blocked Telegram source must not hold the entire feed hostage. Slow
  // scans continue independently, while this refresh returns useful partial data.
  const settled = await Promise.allSettled(sources.map((source) => settleWithin(source, 22_000, [])))
  const all = settled.flatMap((result) => (result.status === 'fulfilled' ? result.value : []))
  const errors = settled.filter((result) => result.status === 'rejected').length
  // Не показываем заказы старше 14 дней: держим баланс свежести и объёма ленты.
  let result = dedupeOrders(all)
    .filter((o) => o.postedMinutesAgo <= MAX_ORDER_AGE_MIN)
    .sort((a, b) => a.postedMinutesAgo - b.postedMinutesAgo)
    .slice(0, 1000)

  // Доп. слой: LLM-анализ заказов — отсев мусора (резюме/реклама/портфолио) + рекомендованная цена.
  // ВАЖНО: не блокируем ответ сетевыми запросами к нейросети. Применяем только УЖЕ известные
  // (закэшированные) вердикты мгновенно, а новые заказы оцениваем В ФОНЕ — для следующего обновления.
  if (NEURO_FILTER) {
    const verdicts = cachedOrderVerdicts(result.map((o) => o.id))
    if (verdicts.size) {
      result = result.filter((o) => {
        const v = verdicts.get(o.id)
        if (!v) return true // ещё не оценён — показываем (keyword-фильтр уже отсеял явный мусор)
        return applyNeuroVerdict(o, v)
      })
    }
    // Фоновая оценка новых заказов (не ждём результат — лента отдаётся сразу).
    const fresh = result
      .filter((o) => !verdicts.has(o.id))
      .map((o) => ({ id: o.id, title: o.title, description: o.description }))
    if (fresh.length) void analyzeOrdersAI(fresh).catch(() => {})
  }

  if (result.length) {
    lastParsedOrders = result
    writeOrdersCache(lastParsedOrders, now)
  } else if (ORDERS_FALLBACK && !lastParsedOrders.length) {
    // Живой парс пуст и реальных заказов ещё нет — показываем фолбэк-сид,
    // чтобы лента не была пустой. В дисковый кэш сид НЕ пишем: как только
    // источники отдадут реальные заказы, они полностью вытеснят подборку.
    lastParsedOrders = ORDERS_SEED
  }
  lastParseAt = now

  // Сводка по источникам — помогает увидеть, какой источник молчит (сеть/блокировка).
  const byEx: Record<string, number> = {}
  for (const order of lastParsedOrders) byEx[order.exchangeId] = (byEx[order.exchangeId] ?? 0) + 1
  const tg = Object.entries(byEx).filter(([id]) => id.startsWith('tg-')).reduce((s, [, n]) => s + n, 0)
  console.log(
    `[orders] всего=${lastParsedOrders.length} | tg=${tg} kwork=${byEx['kwork'] ?? 0} hh=${byEx['hh'] ?? 0} freelance=${byEx['freelanceru'] ?? 0}` +
      (errors ? ` | источников с ошибкой: ${errors}` : ''),
  )

  return lastParsedOrders
}

export function parseAllOrders(): Promise<BackendOrder[]> {
  const now = Date.now()
  if (lastParsedOrders.length && now - lastParseAt < 20_000) return Promise.resolve(lastParsedOrders)
  if (parseInFlight) return parseInFlight
  parseInFlight = refreshOrders().finally(() => {
    parseInFlight = null
  })
  return parseInFlight
}

export function getLastParsedOrders(): BackendOrder[] {
  return lastParsedOrders
}

/** Метаданные последнего парса — для админ-панели. */
export function getOrdersMeta() {
  return { count: lastParsedOrders.length, at: lastParseAt }
}
