// ============================================================
//  KantHUB — «Блогеры»: лидген потенциальных клиентов на монтаж
// ============================================================
//  Источник: официальный YouTube Data API v3 (легально, по API-ключу).
//  Ищем русскоязычные каналы в нишах, где часто нужен монтажёр-фрилансер,
//  фильтруем по числу подписчиков и вытаскиваем контакты из описания канала.
//
//  Instagram сюда не парсится: у него нет открытого API для поиска по
//  подписчикам, а скрейпинг нарушает правила и нестабилен. Если позже
//  подключим платный провайдер скрейпинга — добавим как второй источник.
// ============================================================
import { withProxy } from './net'
import { YOUTUBE_API_KEY, BLOGGER_MIN_SUBS, BLOGGER_MAX_SUBS, bloggersConfigured, DATA_DIR } from './config'
import fs from 'node:fs'
import path from 'node:path'

export interface BloggerContact {
  type: 'email' | 'telegram' | 'instagram' | 'vk'
  label: string
  url: string
}

export interface Blogger {
  id: string
  platform: 'youtube'
  name: string
  handle: string
  url: string
  avatarUrl: string
  subscribers: number
  videoCount: number
  niche: string
  description: string
  contacts: BloggerContact[]
}

// Ниши, где монтажёр-фрилансер реально востребован. Запросы на русском.
const NICHE_QUERIES: { niche: string; q: string }[] = [
  { niche: 'Влоги', q: 'влог канал' },
  { niche: 'Игры', q: 'летсплей прохождение' },
  { niche: 'Бьюти', q: 'бьюти блог макияж' },
  { niche: 'Бизнес', q: 'бизнес предприниматель блог' },
  { niche: 'Спорт', q: 'фитнес тренировки блог' },
  { niche: 'Путешествия', q: 'путешествия travel блог' },
  { niche: 'Обзоры', q: 'обзоры техники распаковка' },
  { niche: 'Кулинария', q: 'рецепты кулинария канал' },
  { niche: 'Лайфстайл', q: 'лайфстайл влог девушка' },
  { niche: 'Музыка', q: 'каверы музыкант канал' },
  { niche: 'Авто', q: 'авто обзор тест-драйв' },
  { niche: 'Образование', q: 'образование уроки канал' },
  { niche: 'Юмор', q: 'скетчи юмор шоу' },
  { niche: 'Финансы', q: 'инвестиции финансы блог' },
  { niche: 'Технологии', q: 'технологии гаджеты канал' },
  { niche: 'Кино', q: 'обзор фильмов кино блог' },
  { niche: 'Психология', q: 'психология саморазвитие блог' },
  { niche: 'Дети', q: 'семейный детский канал' },
  { niche: 'Здоровье', q: 'здоровье медицина блог' },
  { niche: 'Хобби', q: 'хобби своими руками канал' },
]

const REFRESH_TTL = 24 * 60 * 60 * 1000 // 24 часа — при 3 страницах поиска бережём дневную квоту
const ACTIVE_WINDOW_MS = 60 * 24 * 60 * 60 * 1000 // канал «живой», если есть видео за последние ~2 месяца
const PER_NICHE_TARGET = 50 // сколько активных блогеров стараемся набрать в каждой нише
const SEARCH_PAGES = 2 // страниц поиска на нишу (по 50 каналов) — баланс объёма и квоты
let cache: Blogger[] = []
let lastParseAt = 0
let parsing: Promise<Blogger[]> | null = null
let cacheLoaded = false
// Флаг исчерпания дневной квоты YouTube (403). Сбрасывается в начале каждого парса.
let quotaHit = false

// Персист кэша на диск — чтобы рестарты сервера не запускали парс заново и не жгли квоту.
const BLOGGERS_FILE = path.join(DATA_DIR, 'bloggers.json')

function loadCacheOnce() {
  if (cacheLoaded) return
  cacheLoaded = true
  try {
    const raw = fs.readFileSync(BLOGGERS_FILE, 'utf8')
    const data = JSON.parse(raw) as { at?: number; items?: Blogger[] }
    if (Array.isArray(data.items) && data.items.length) {
      cache = data.items
      lastParseAt = Number(data.at) || 0
    }
  } catch {
    // файла нет или он повреждён — начнём с пустого кэша
  }
}

function saveCache() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true })
    fs.writeFileSync(BLOGGERS_FILE, JSON.stringify({ at: lastParseAt, items: cache }), 'utf8')
  } catch {
    // диск недоступен — продолжаем в памяти
  }
}

type RawBlogger = Blogger & { uploadsPlaylistId: string }

async function fetchJson<T>(url: string, timeoutMs = 9000): Promise<T | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(url, withProxy({ signal: controller.signal }))
    if (!res.ok) {
      // 403 от YouTube = исчерпана квота или ограничение ключа — помечаем, чтобы не затереть кэш.
      if (res.status === 403) quotaHit = true
      return null
    }
    return (await res.json()) as T
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

/** Достаёт ТОЛЬКО контакты блогера из описания: почта, Telegram, Instagram, ВКонтакте. */
function extractContacts(description: string): BloggerContact[] {
  const out: BloggerContact[] = []
  const seen = new Set<string>()
  const push = (c: BloggerContact) => {
    const key = `${c.type}:${c.url.toLowerCase()}`
    if (seen.has(key)) return
    seen.add(key)
    out.push(c)
  }

  const email = description.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/)
  if (email) push({ type: 'email', label: email[0], url: `mailto:${email[0]}` })

  for (const m of description.matchAll(/(?:t\.me\/|telegram\.me\/)(\+?[a-zA-Z0-9_]{3,32})/gi)) {
    push({ type: 'telegram', label: `@${m[1]}`, url: `https://t.me/${m[1]}` })
  }
  for (const m of description.matchAll(/instagram\.com\/([a-zA-Z0-9_.]{2,40})/gi)) {
    const handle = m[1].replace(/\/$/, '')
    push({ type: 'instagram', label: `@${handle}`, url: `https://instagram.com/${handle}` })
  }
  for (const m of description.matchAll(/vk\.com\/([a-zA-Z0-9_.]{2,40})/gi)) {
    const handle = m[1].replace(/\/$/, '')
    if (handle.toLowerCase() === 'video' || handle.toLowerCase() === 'feed') continue
    push({ type: 'vk', label: handle, url: `https://vk.com/${handle}` })
  }
  // Только реальные способы связи — общие ссылки на сайты/спонсоров не берём.
  return out.slice(0, 4)
}

interface YtSearchItem {
  id?: { channelId?: string }
}
interface YtChannelItem {
  id: string
  snippet?: { title?: string; description?: string; customUrl?: string; thumbnails?: Record<string, { url?: string }> }
  statistics?: { subscriberCount?: string; videoCount?: string; hiddenSubscriberCount?: boolean }
  contentDetails?: { relatedPlaylists?: { uploads?: string } }
}

async function searchChannelIds(query: string, pages = SEARCH_PAGES): Promise<string[]> {
  const ids: string[] = []
  let pageToken = ''
  for (let p = 0; p < pages; p++) {
    const url =
      `https://www.googleapis.com/youtube/v3/search?part=snippet&type=channel&maxResults=50` +
      `&regionCode=RU&relevanceLanguage=ru&q=${encodeURIComponent(query)}` +
      (pageToken ? `&pageToken=${pageToken}` : '') +
      `&key=${YOUTUBE_API_KEY}`
    const data = await fetchJson<{ items?: YtSearchItem[]; nextPageToken?: string }>(url)
    if (!data?.items?.length) break
    for (const i of data.items) if (i.id?.channelId) ids.push(i.id.channelId)
    if (!data.nextPageToken) break
    pageToken = data.nextPageToken
  }
  return ids
}

async function fetchChannels(ids: string[], niche: string): Promise<RawBlogger[]> {
  if (!ids.length) return []
  // channels.list принимает максимум 50 id за раз — бьём на пачки.
  const items: YtChannelItem[] = []
  for (let i = 0; i < ids.length; i += 50) {
    const batch = ids.slice(i, i + 50)
    const url =
      `https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics,contentDetails` +
      `&id=${batch.join(',')}&maxResults=50&key=${YOUTUBE_API_KEY}`
    const data = await fetchJson<{ items?: YtChannelItem[] }>(url)
    if (data?.items) items.push(...data.items)
  }
  if (!items.length) return []
  const result: RawBlogger[] = []
  for (const ch of items) {
    const stats = ch.statistics
    if (!stats || stats.hiddenSubscriberCount) continue
    const subs = Number(stats.subscriberCount ?? 0)
    if (subs < BLOGGER_MIN_SUBS || subs > BLOGGER_MAX_SUBS) continue
    const uploads = ch.contentDetails?.relatedPlaylists?.uploads ?? ''
    if (!uploads) continue
    const sn = ch.snippet ?? {}
    const description = (sn.description ?? '').slice(0, 600)
    const contacts = extractContacts(sn.description ?? '')
    const thumbs = sn.thumbnails ?? {}
    const avatarUrl = thumbs.medium?.url || thumbs.default?.url || thumbs.high?.url || ''
    const handle = (sn.customUrl ?? '').replace(/^@/, '')
    result.push({
      id: ch.id,
      platform: 'youtube',
      name: sn.title ?? 'Канал',
      handle,
      url: handle ? `https://youtube.com/@${handle}` : `https://youtube.com/channel/${ch.id}`,
      avatarUrl,
      subscribers: subs,
      videoCount: Number(stats.videoCount ?? 0),
      niche,
      description,
      contacts,
      uploadsPlaylistId: uploads,
    })
  }
  return result
}

/** Дата последней загрузки видео на канал (timestamp, мс). 0 — не удалось определить. */
async function latestUploadAt(playlistId: string): Promise<number> {
  const url =
    `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&maxResults=1` +
    `&playlistId=${playlistId}&key=${YOUTUBE_API_KEY}`
  const data = await fetchJson<{ items?: { snippet?: { publishedAt?: string } }[] }>(url)
  const dateStr = data?.items?.[0]?.snippet?.publishedAt
  return dateStr ? new Date(dateStr).getTime() : 0
}

/** Оставляет только «живые» каналы: есть видео за последние ~1.5 месяца. */
async function filterActive(list: RawBlogger[]): Promise<Blogger[]> {
  const now = Date.now()
  const active: Blogger[] = []
  // Проверяем пачками по 12, чтобы быстрее, но без перегруза соединений.
  for (let i = 0; i < list.length; i += 12) {
    const chunk = list.slice(i, i + 12)
    const dates = await Promise.all(chunk.map((b) => latestUploadAt(b.uploadsPlaylistId)))
    chunk.forEach((b, idx) => {
      const last = dates[idx]
      if (last && now - last <= ACTIVE_WINDOW_MS) {
        const { uploadsPlaylistId: _omit, ...blogger } = b
        void _omit
        active.push(blogger)
      }
    })
  }
  return active
}

async function parseBloggers(): Promise<Blogger[]> {
  if (!bloggersConfigured()) return []
  quotaHit = false
  const all: Blogger[] = []
  const seenIds = new Set<string>()
  // По каждой нише добираем активных блогеров до целевого количества (PER_NICHE_TARGET).
  for (const { niche, q } of NICHE_QUERIES) {
    const ids = (await searchChannelIds(q)).filter((id) => !seenIds.has(id))
    if (!ids.length) continue
    const channels = await fetchChannels(ids, niche)
    // Сначала «тёплые» — с меньшим числом подписчиков.
    channels.sort((a, b) => a.subscribers - b.subscribers)
    const active = await filterActive(channels)
    // Внутри ниши: сначала с контактами, затем по подписчикам.
    active.sort((a, b) => {
      const ca = a.contacts.length ? 1 : 0
      const cb = b.contacts.length ? 1 : 0
      if (ca !== cb) return cb - ca
      return a.subscribers - b.subscribers
    })
    let added = 0
    for (const b of active) {
      if (seenIds.has(b.id)) continue
      seenIds.add(b.id)
      all.push(b)
      if (++added >= PER_NICHE_TARGET) break
    }
  }
  return all
}

/**
 * Возвращает блогеров из кэша. НЕ блокирует запрос: если кэш пуст или устарел —
 * запускает парсинг в фоне и отдаёт то, что есть (с флагом building на время сбора).
 */
export async function getBloggers(): Promise<{ bloggers: Blogger[]; configured: boolean; building: boolean }> {
  if (!bloggersConfigured()) return { bloggers: [], configured: false, building: false }
  loadCacheOnce()
  const stale = Date.now() - lastParseAt >= REFRESH_TTL
  if ((!cache.length || stale) && !parsing) {
    parsing = parseBloggers()
      .then((list) => {
        // Не затираем хороший список обрезанным/пустым из-за квоты или сбоя сети.
        const safe = list.length > 0 && (!quotaHit || list.length >= cache.length)
        if (safe) {
          cache = list
          lastParseAt = Date.now()
          saveCache()
        } else if (cache.length) {
          // Квота кончилась — откладываем повтор (квота YouTube сбрасывается раз в сутки),
          // оставляем прежний хороший список.
          lastParseAt = Date.now()
          saveCache()
        }
        return cache
      })
      .catch(() => cache)
      .finally(() => {
        parsing = null
      })
  }
  return { bloggers: cache, configured: true, building: cache.length === 0 && !!parsing }
}
