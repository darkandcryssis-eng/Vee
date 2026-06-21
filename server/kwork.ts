// ============================================================
//  KantHUB — клиент закрытого мобильного API Kwork (api.kwork.ru)
// ============================================================
//  Работает ПОД ТВОИМ аккаунтом (логин/пароль из .env.local).
//  Это НЕофициальный API: эндпоинты и заголовки восстановлены по открытым
//  обёрткам мобильного клиента. Kwork может в любой момент их изменить.
//  Запросы делаем редко и от имени реального пользователя — без обхода
//  капчи и защиты. При ответе «Подтвердите что вы не робот» помогает прокси
//  (см. OUTBOUND_PROXY / withProxy).
// ============================================================
import { withProxy } from './net'
import {
  KWORK_CATEGORIES,
  KWORK_LOGIN,
  KWORK_MAX_PAGES,
  KWORK_PASSWORD,
  KWORK_PHONE_LAST,
  kworkConfigured,
} from './config'

const API_BASE = 'https://api.kwork.ru/'
// Статичные учётные данные мобильного клиента Kwork (Basic mobile_api:...).
// Это не секрет аккаунта — общий для всех мобильных клиентов идентификатор приложения.
const MOBILE_BASIC_AUTH = 'Basic bW9iaWxlX2FwaTpxRnZmUmw3dw=='

const FETCH_HEADERS = {
  Authorization: MOBILE_BASIC_AUTH,
  Accept: 'application/json',
  'User-Agent': 'KworkApp/2.0 (Android)',
}

/** Сырой проект с «Биржи» Kwork (нужные нам поля; остальное игнорируем). */
export interface KworkProject {
  id?: number
  user_id?: number
  username?: string
  price?: number
  title?: string
  description?: string
  offers?: number
  /** UNIX-секунды до закрытия проекта. */
  time_left?: number
  parent_category_id?: number
  category_id?: number
  /** UNIX-секунды: момент подтверждения модератором (используем как «время публикации»). */
  date_confirm?: number
  possible_price_limit?: number
  allow_higher_price?: boolean
  [k: string]: unknown
}

interface KworkResponse<T> {
  success?: boolean
  error?: string
  error_code?: string | number
  response?: T
  paging?: { page?: number; total?: number; limit?: number; pages?: number }
}

let cachedToken: string | null = null

/** POST-запрос к API Kwork. Параметры передаются строкой запроса (как в мобильном клиенте). */
async function apiRequest<T>(method: string, params: Record<string, string | number> = {}): Promise<KworkResponse<T> | null> {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') query.set(key, String(value))
  }
  const url = `${API_BASE}${method}${query.toString() ? `?${query.toString()}` : ''}`

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 12_000)
  try {
    const response = await fetch(url, withProxy({ method: 'POST', headers: FETCH_HEADERS, signal: controller.signal }))
    if (!response.ok) return null
    return (await response.json()) as KworkResponse<T>
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

/** Авторизация под аккаунтом пользователя. Возвращает сессионный токен Kwork. */
async function signIn(): Promise<string | null> {
  if (!kworkConfigured()) return null

  let resp = await apiRequest<{ token?: string }>('signIn', {
    login: KWORK_LOGIN,
    password: KWORK_PASSWORD,
  })

  // error_code 192 → Kwork требует подтверждение телефоном (последние 4 цифры).
  if (resp && String(resp.error_code) === '192') {
    if (!KWORK_PHONE_LAST) {
      console.warn('[KantHUB][kwork] Требуются последние 4 цифры телефона — задайте KWORK_PHONE_LAST в .env.local')
      return null
    }
    resp = await apiRequest<{ token?: string }>('signIn', {
      login: KWORK_LOGIN,
      password: KWORK_PASSWORD,
      phone_last: KWORK_PHONE_LAST,
    })
  }

  if (resp?.success && resp.response?.token) return resp.response.token
  if (resp?.error) console.warn(`[KantHUB][kwork] Не удалось войти: ${resp.error}`)
  return null
}

/** Возвращает действующий токен, при необходимости логинится заново. */
async function getToken(forceRefresh = false): Promise<string | null> {
  if (!forceRefresh && cachedToken) return cachedToken
  cachedToken = await signIn()
  return cachedToken
}

/**
 * Запрос ленты «Биржи» Kwork.
 * @param page номер страницы (0 — первая, как в мобильном клиенте).
 */
async function fetchProjectsPage(token: string, page: number): Promise<KworkResponse<KworkProject[]> | null> {
  return apiRequest<KworkProject[]>('projects', {
    token,
    categories: KWORK_CATEGORIES,
    page,
  })
}

/**
 * Тянет активные проекты с «Биржи» Kwork под аккаунтом пользователя.
 * Ограничено KWORK_MAX_PAGES, чтобы не нагружать аккаунт. Возвращает сырые проекты;
 * фильтрация по видеомонтажу и маппинг в BackendOrder делается в orders.ts.
 */
export async function fetchKworkProjects(): Promise<KworkProject[]> {
  if (!kworkConfigured()) return []

  let token = await getToken()
  if (!token) {
    console.warn('[KantHUB][kwork] Не удалось авторизоваться: api.kwork.ru недоступен или неверный логин/пароль. Проверь сеть/прокси.')
    return []
  }

  let first = await fetchProjectsPage(token, 0)

  // Токен мог протухнуть → одна повторная попытка с новым логином.
  if (!first || first.success === false) {
    token = await getToken(true)
    if (!token) return []
    first = await fetchProjectsPage(token, 0)
  }
  if (!first?.response) return []

  const projects: KworkProject[] = [...first.response]
  const totalPages = first.paging?.pages ?? 1
  const lastPage = Math.min(totalPages, KWORK_MAX_PAGES)

  for (let page = 2; page <= lastPage; page++) {
    const next = await fetchProjectsPage(token, page)
    if (next?.response?.length) projects.push(...next.response)
  }

  return projects
}

export { kworkConfigured }
