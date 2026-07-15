import type { Order } from '@/data/catalog'
import type { TgAuthUser } from '@/types/global'
import { getInitData } from '@/lib/telegram'
import type { ScoutMatchProfile } from '@/lib/scoutMatch'

export interface SecurityState {
  pinSet: boolean
  /** Длина сохранённого PIN (4–6). 0 — неизвестно (старые записи). */
  pinLength?: number
  biometricEnabled: boolean
  pushEnabled: boolean
  locked: boolean
  lockedUntil: number
  attemptsLeft: number
}

export interface SubPlan {
  id: string
  months: number
  price: number
  url: string
}

export interface SubscriptionState {
  required: boolean
  active: boolean
  owner: boolean
  neuro?: boolean
  tier?: 'owner' | 'pro' | 'base' | 'none'
  trial?: boolean
  trialAvailable?: boolean
  frozen?: boolean
  freezeEndsAt?: number
  canFreeze?: boolean
  freezeCooldownUntil?: number
  until: number
  period: string
  subscribeUrl: string
  subscribeUrlYear?: string
  proUrl?: string
  priceMonth?: number
  priceYear?: number
  plans?: SubPlan[]
  proPlans?: SubPlan[]
}

const TOKEN_KEY = 'kanthub-session-token'

let sessionToken: string = (() => {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? ''
  } catch {
    return ''
  }
})()

export function setToken(token: string) {
  sessionToken = token
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    // приватный режим — токен живёт только в памяти
  }
}

export function getToken() {
  return sessionToken
}

export function clearToken() {
  setToken('')
}

interface ApiOptions {
  method?: 'GET' | 'POST' | 'DELETE'
  body?: unknown
  timeoutMs?: number
  auth?: boolean
}

export interface ApiResponse<T> {
  ok: boolean
  status: number
  data: T | null
}

async function api<T = unknown>(pathname: string, options: ApiOptions = {}): Promise<ApiResponse<T>> {
  const { method = 'GET', body, timeoutMs = 40000, auth = true } = options
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), timeoutMs)
  try {
    const headers: Record<string, string> = {}
    if (body !== undefined) headers['Content-Type'] = 'application/json'
    if (auth && sessionToken) headers['Authorization'] = `Bearer ${sessionToken}`
    const response = await fetch(pathname, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    })
    let data: T | null = null
    try {
      data = (await response.json()) as T
    } catch {
      data = null
    }
    return { ok: response.ok, status: response.status, data }
  } catch {
    return { ok: false, status: 0, data: null }
  } finally {
    window.clearTimeout(timer)
  }
}

export interface AuthInitResult {
  ok: boolean
  user?: TgAuthUser
  security?: SecurityState
  subscription?: SubscriptionState
  error?: string
}

/** Первый фактор: отправляем подписанный Telegram initData, получаем сессию уровня 1. */
export async function authInit(): Promise<AuthInitResult> {
  const res = await api<{
    ok: boolean
    token: string
    user: TgAuthUser
    security: SecurityState
    subscription?: SubscriptionState
    error?: string
  }>('/api/auth/init', { method: 'POST', body: { initData: getInitData() }, auth: false })
  if (res.ok && res.data?.token) {
    setToken(res.data.token)
    return { ok: true, user: res.data.user, security: res.data.security, subscription: res.data.subscription }
  }
  return { ok: false, error: res.data?.error ?? 'network' }
}

/** Отмечает на сервере, что пользователь прошёл онбординг (флаг переживает переустановку клиента). */
export async function markOnboarded(): Promise<void> {
  await api('/api/profile/onboarded', { method: 'POST' }).catch(() => undefined)
}

/** Сбрасывает онбординг для самого себя — стартовый экран покажется заново. */
export async function resetOnboarding(): Promise<void> {
  await api('/api/profile/reset-onboarding', { method: 'POST' }).catch(() => undefined)
}

export async function saveScoutMatchProfile(
  profile: ScoutMatchProfile,
): Promise<{ ok: boolean; profile?: ScoutMatchProfile }> {
  const res = await api<{ ok: boolean; profile: ScoutMatchProfile }>('/api/profile/scout-match', {
    method: 'POST',
    body: { profile },
  })
  return res.ok && res.data?.ok ? res.data : { ok: false }
}

export async function fetchScoutMatchExplanation(order: Order): Promise<{
  ok: boolean
  explanation: string
  cachedAt?: number
  fallback?: boolean
}> {
  const res = await api<{
    ok: boolean
    explanation?: string
    cachedAt?: number
    fallback?: boolean
  }>('/api/scout-match/explain', {
    method: 'POST',
    body: {
      order: {
        id: order.id,
        title: order.title,
        description: order.description,
        budget: order.budget,
        niche: order.niche,
        tags: order.tags,
        deadlineDays: order.deadlineDays,
        updatedAt: order.discoveredAt ?? 0,
      },
    },
    timeoutMs: 22_000,
  })
  return res.ok && res.data?.ok
    ? {
        ok: true,
        explanation: res.data.explanation ?? '',
        cachedAt: res.data.cachedAt,
        fallback: res.data.fallback,
      }
    : { ok: false, explanation: '' }
}

/** Активировать бесплатный PRO-триал на 3 дня. Доступен один раз на Telegram ID. */
export async function startTrialSubscription(): Promise<{ ok: boolean; error?: string; subscription?: SubscriptionState }> {
  const res = await api<{ ok: boolean; error?: string; subscription?: SubscriptionState }>('/api/subscription/trial/start', {
    method: 'POST',
  })
  return res.ok && res.data ? res.data : { ok: false, error: res.data?.error ?? 'network', subscription: res.data?.subscription }
}

/** Заморозить подписку (пауза доступа, сохранение оставшихся дней). */
export async function freezeSubscription(): Promise<{ ok: boolean; error?: string; retryAt?: number; subscription?: SubscriptionState }> {
  const res = await api<{ ok: boolean; error?: string; retryAt?: number; subscription?: SubscriptionState }>('/api/subscription/freeze', { method: 'POST' })
  return res.ok && res.data ? res.data : { ok: false, error: 'network' }
}

/** Разморозить подписку досрочно. */
export async function unfreezeSubscription(): Promise<{ ok: boolean; error?: string; subscription?: SubscriptionState }> {
  const res = await api<{ ok: boolean; error?: string; subscription?: SubscriptionState }>('/api/subscription/unfreeze', { method: 'POST' })
  return res.ok && res.data ? res.data : { ok: false, error: 'network' }
}

interface PinResult {
  ok: boolean
  security?: SecurityState
  error?: string
  lockedUntil?: number
}

export async function pinSetup(pin: string): Promise<PinResult> {
  const res = await api<{ ok: boolean; token: string; security: SecurityState; error?: string }>('/api/auth/pin/setup', {
    method: 'POST',
    body: { pin },
  })
  if (res.ok && res.data?.token) {
    setToken(res.data.token)
    return { ok: true, security: res.data.security }
  }
  return { ok: false, error: res.data?.error ?? 'network' }
}

export async function pinVerify(pin: string): Promise<PinResult> {
  const res = await api<{ ok: boolean; token: string; security: SecurityState; error?: string; lockedUntil?: number }>(
    '/api/auth/pin/verify',
    { method: 'POST', body: { pin } },
  )
  if (res.ok && res.data?.token) {
    setToken(res.data.token)
    return { ok: true, security: res.data.security }
  }
  return { ok: false, error: res.data?.error ?? 'network', security: res.data?.security, lockedUntil: res.data?.lockedUntil }
}

export async function pinChange(pin: string): Promise<PinResult> {
  const res = await api<{ ok: boolean; security: SecurityState; error?: string }>('/api/auth/pin/change', {
    method: 'POST',
    body: { pin },
  })
  return res.ok ? { ok: true, security: res.data?.security } : { ok: false, error: res.data?.error ?? 'network' }
}

export async function pinDisable(): Promise<PinResult> {
  const res = await api<{ ok: boolean; security: SecurityState }>('/api/auth/pin/disable', { method: 'POST' })
  return res.ok ? { ok: true, security: res.data?.security } : { ok: false, error: 'network' }
}

export async function setBiometric(enabled: boolean): Promise<PinResult> {
  const res = await api<{ ok: boolean; security: SecurityState }>('/api/auth/biometric', {
    method: 'POST',
    body: { enabled },
  })
  return res.ok ? { ok: true, security: res.data?.security } : { ok: false, error: 'network' }
}

export async function setPush(enabled: boolean): Promise<PinResult> {
  const res = await api<{ ok: boolean; security: SecurityState }>('/api/auth/push', {
    method: 'POST',
    body: { enabled },
  })
  return res.ok ? { ok: true, security: res.data?.security } : { ok: false, error: 'network' }
}

export async function fetchMe(): Promise<{ ok: boolean; user?: TgAuthUser; security?: SecurityState; level?: 1 | 2; subscription?: SubscriptionState }> {
  const res = await api<{ ok: boolean; user: TgAuthUser; security: SecurityState; level: 1 | 2; subscription?: SubscriptionState }>('/api/auth/me')
  return res.ok && res.data
    ? { ok: true, user: res.data.user, security: res.data.security, level: res.data.level, subscription: res.data.subscription }
    : { ok: false }
}

/** Данные доступны только при сессии уровня 2 (пройден второй фактор). */
export class OrdersFetchError extends Error {
  constructor(public readonly status: number) {
    super(status === 0 ? 'orders_network_error' : `orders_http_${status}`)
    this.name = 'OrdersFetchError'
  }
}

export async function fetchOrders(): Promise<Order[]> {
  const res = await api<{ ok: boolean; orders: Order[] }>('/api/orders', { timeoutMs: 40000 })
  if (!res.ok || !Array.isArray(res.data?.orders)) throw new OrdersFetchError(res.status)
  return res.data.orders
}

// ===== Блогеры (лидген клиентов с YouTube) =====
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
export async function fetchBloggers(): Promise<{ configured: boolean; building: boolean; bloggers: Blogger[] }> {
  const res = await api<{ ok: boolean; configured: boolean; building: boolean; bloggers: Blogger[] }>('/api/bloggers', {
    timeoutMs: 45000,
  })
  if (res.ok && res.data?.ok)
    return { configured: res.data.configured, building: !!res.data.building, bloggers: res.data.bloggers ?? [] }
  return { configured: true, building: false, bloggers: [] }
}

export async function fetchReferral(): Promise<{ link: string; invited: number; bonusDays: number }> {
  const res = await api<{ ok: boolean; link: string; invited: number; bonusDays: number }>('/api/referral')
  if (res.ok && res.data?.ok) return { link: res.data.link, invited: res.data.invited, bonusDays: res.data.bonusDays }
  return { link: '', invited: 0, bonusDays: 7 }
}

// ===== Admin (только для владельца) =====
export interface AdminOverview {
  users: number
  subscribers: number
  activeToday: number
  pushEnabled: number
  orders: { total: number; lastSyncAt: number | null; bySource: { id: string; count: number }[] }
  botUsername: string
  recentUsers: {
    telegramId: number
    username: string
    firstName: string
    subscribed: boolean
    tier?: 'owner' | 'pro' | 'base' | 'none'
    trial?: boolean
    until: number
    lastLoginAt: number
  }[]
}

export async function adminOverview(): Promise<{ ok: boolean; data?: AdminOverview }> {
  const res = await api<AdminOverview & { ok: boolean }>('/api/admin/overview', { timeoutMs: 20000 })
  return res.ok && res.data ? { ok: true, data: res.data } : { ok: false }
}

export async function adminBroadcast(text: string, onlySubscribers: boolean): Promise<{ ok: boolean; sent?: number; total?: number }> {
  const res = await api<{ ok: boolean; sent: number; total: number }>('/api/admin/broadcast', {
    method: 'POST',
    body: { text, onlySubscribers },
    timeoutMs: 60000,
  })
  return res.ok && res.data ? { ok: true, sent: res.data.sent, total: res.data.total } : { ok: false }
}

export async function reportOrderScam(order: Order): Promise<{ ok: boolean; pending?: boolean; scam?: boolean; error?: string }> {
  const res = await api<{ ok: boolean; pending?: boolean; scam?: boolean; error?: string }>('/api/orders/report', {
    method: 'POST',
    body: {
      orderId: order.id,
      orderTitle: order.title,
      sourceId: order.exchangeId,
      url: order.url,
    },
  })
  return res.ok && res.data?.ok ? res.data : { ok: false, error: res.data?.error ?? 'network' }
}

export interface OrderReportModeration {
  id: string
  orderId: string
  orderTitle: string
  sourceId: string
  url: string
  reporterTelegramId: number
  reporterUsername: string
  reporterName: string
  status: 'pending' | 'approved' | 'rejected'
  createdAt: number
  reviewedAt?: number
  reviewedBy?: number
}

export async function fetchOrderReports(): Promise<OrderReportModeration[]> {
  const res = await api<{ ok: boolean; reports: OrderReportModeration[] }>('/api/admin/reports', { timeoutMs: 20000 })
  return res.ok && res.data?.reports ? res.data.reports : []
}

export async function resolveOrderReport(
  id: string,
  action: 'approve' | 'reject',
): Promise<{ ok: boolean; error?: string }> {
  const res = await api<{ ok: boolean; error?: string }>(`/api/admin/reports/${encodeURIComponent(id)}/resolve`, {
    method: 'POST',
    body: { action },
  })
  return res.ok && res.data?.ok ? { ok: true } : { ok: false, error: res.data?.error ?? 'network' }
}

export async function adminGrant(
  identifier: string,
  days: number,
  tier: 'base' | 'pro' = 'base',
): Promise<{ ok: boolean; username?: string; telegramId?: number; error?: string }> {
  const res = await api<{ ok: boolean; username?: string; telegramId?: number; error?: string }>('/api/admin/grant', {
    method: 'POST',
    body: { identifier, days, tier },
  })
  if (res.ok && res.data?.ok) return { ok: true, username: res.data.username, telegramId: res.data.telegramId }
  return { ok: false, error: res.data?.error ?? 'network' }
}

export async function adminRevoke(identifier: string): Promise<{ ok: boolean; error?: string }> {
  const res = await api<{ ok: boolean; error?: string }>('/api/admin/revoke', {
    method: 'POST',
    body: { identifier },
  })
  if (res.ok && res.data?.ok) return { ok: true }
  return { ok: false, error: res.data?.error ?? 'network' }
}

export async function adminDeleteUser(
  identifier: string,
): Promise<{ ok: boolean; username?: string; telegramId?: number; error?: string }> {
  const res = await api<{ ok: boolean; username?: string; telegramId?: number; error?: string }>(
    '/api/admin/delete-user',
    { method: 'POST', body: { identifier } },
  )
  if (res.ok && res.data?.ok) return { ok: true, username: res.data.username, telegramId: res.data.telegramId }
  return { ok: false, error: res.data?.error ?? 'network' }
}

// ===== Admin: чат поддержки =====
export interface SupportAttachment {
  id: string
  name: string
  mime: string
  size: number
  url: string
}
export interface SupportMsg {
  id: string
  from: 'user' | 'admin'
  text: string
  at: number
  attachments?: SupportAttachment[]
}
export interface SupportConversation {
  telegramId: number
  username: string
  firstName: string
  lastText: string
  lastAt: number
  lastFrom: 'user' | 'admin'
  unread: number
  messages: SupportMsg[]
}

export async function fetchSupport(): Promise<SupportConversation[]> {
  const res = await api<{ ok: boolean; conversations: SupportConversation[] }>('/api/admin/support', { timeoutMs: 20000 })
  return res.ok && res.data?.conversations ? res.data.conversations : []
}

export async function replySupport(telegramId: number, text: string): Promise<{ ok: boolean; error?: string }> {
  const res = await api<{ ok: boolean; error?: string }>('/api/admin/support/reply', {
    method: 'POST',
    body: { telegramId, text },
    timeoutMs: 20000,
  })
  return res.ok && res.data?.ok ? { ok: true } : { ok: false, error: res.data?.error ?? 'network' }
}

export async function markSupportRead(telegramId: number): Promise<boolean> {
  const res = await api<{ ok: boolean }>('/api/admin/support/read', {
    method: 'POST',
    body: { telegramId },
  })
  return res.ok && !!res.data?.ok
}

// ===== Поддержка (для пользователя в мини-аппе) =====
export async function fetchSupportThread(): Promise<SupportMsg[]> {
  const res = await api<{ ok: boolean; messages: SupportMsg[] }>('/api/support/thread', { timeoutMs: 15000 })
  return res.ok && res.data?.messages ? res.data.messages : []
}

export async function sendSupportMessage(text: string): Promise<{ ok: boolean; error?: string }> {
  const res = await api<{ ok: boolean; error?: string }>('/api/support/message', {
    method: 'POST',
    body: { text },
    timeoutMs: 15000,
  })
  return res.ok && res.data?.ok ? { ok: true } : { ok: false, error: res.data?.error ?? 'network' }
}

export async function sendSupportMessageWithAttachments(
  text: string,
  attachments: { name: string; mime: string; dataUrl: string }[],
): Promise<{ ok: boolean; error?: string }> {
  const res = await api<{ ok: boolean; error?: string }>('/api/support/message', {
    method: 'POST',
    body: { text, attachments },
    timeoutMs: 30000,
  })
  return res.ok && res.data?.ok ? { ok: true } : { ok: false, error: res.data?.error ?? 'network' }
}

// ===== Arena (лидерборд по выполненным заказам) =====
export interface ArenaEntry {
  telegramId: number
  name: string
  username: string
  completed: number
  streak: number
  score: number
  level: number
  isMe: boolean
}
export interface ArenaMe extends Omit<ArenaEntry, 'isMe'> {
  rank: number
  cooldownUntil?: number
  dailyLeft?: number
  dailyCap?: number
}

export async function arenaOverview(): Promise<{ ok: boolean; me?: ArenaMe; leaderboard?: ArenaEntry[] }> {
  const res = await api<{ ok: boolean; me: ArenaMe; leaderboard: ArenaEntry[] }>('/api/arena/overview')
  return res.ok && res.data ? { ok: true, me: res.data.me, leaderboard: res.data.leaderboard } : { ok: false }
}

export async function arenaComplete(
  orderId: string | null,
  delta: 1 | -1,
  streak: number,
): Promise<{
  ok: boolean
  error?: string
  retryMs?: number
  completed?: number
  level?: number
  score?: number
  cooldownUntil?: number
  dailyLeft?: number
}> {
  const res = await api<{
    ok: boolean
    error?: string
    retryMs?: number
    arena?: { completed: number; level: number; score: number; cooldownUntil: number; dailyLeft: number }
  }>('/api/arena/complete', { method: 'POST', body: { orderId, delta, streak } })
  if (res.ok && res.data?.arena) {
    return {
      ok: true,
      completed: res.data.arena.completed,
      level: res.data.arena.level,
      score: res.data.arena.score,
      cooldownUntil: res.data.arena.cooldownUntil,
      dailyLeft: res.data.arena.dailyLeft,
    }
  }
  return { ok: false, error: res.data?.error ?? 'network', retryMs: res.data?.retryMs }
}

// ===== Новости: серверный RSS-кеш, без запросов к внешним источникам из клиента =====
export type NewsCategory =
  | 'Монтаж'
  | 'AI'
  | 'Premiere Pro'
  | 'DaVinci'
  | 'After Effects'
  | 'CapCut'
  | 'YouTube'
  | 'Reels/Shorts'
  | 'Motion Design'
  | 'Creator'
  | 'Plugins'
  | 'Workflow'

export interface NewsItem {
  id: string
  source: string
  sourceName: string
  title: string
  summary: string
  url: string
  originalTitle: string
  originalSummary: string
  originalLanguage: 'ru' | 'en'
  originalUrl: string
  originalContent: string
  imageUrl?: string
  titleRu: string
  summaryRu: string
  translated: boolean
  translationProvider?: 'neuro'
  translationCachedAt?: number
  translationError?: 'provider_unavailable' | 'translation_failed'
  publishedAt: number
  category: NewsCategory
  tags: NewsCategory[]
}

export async function fetchNews(): Promise<{ ok: boolean; items: NewsItem[]; updatedAt?: number }> {
  const res = await api<{ ok: boolean; items: NewsItem[]; updatedAt: number }>('/api/news', { timeoutMs: 20_000 })
  return res.ok && res.data?.ok
    ? { ok: true, items: res.data.items ?? [], updatedAt: res.data.updatedAt }
    : { ok: false, items: [] }
}

export interface NewsDetail {
  item: NewsItem
  detailSummaryRu: string
  keyPoints: string[]
  editorTakeaway: string
  aiGenerated: boolean
  detailCachedAt: number
}

export async function fetchNewsDetail(id: string): Promise<{ ok: boolean; detail?: NewsDetail }> {
  const res = await api<{ ok: boolean; detail: NewsDetail }>(`/api/news/${encodeURIComponent(id)}/detail`, {
    timeoutMs: 26_000,
  })
  return res.ok && res.data?.ok ? res.data : { ok: false }
}

// ===== Market (слив заказов за процент) =====
export interface MarketListing {
  id: string
  username: string
  name: string
  price: number
  percent: number
  description: string
  createdAt: number
  mine?: boolean
}

export async function marketList(): Promise<{ listings: MarketListing[]; myTelegramId: number }> {
  const res = await api<{ ok: boolean; listings: MarketListing[]; myTelegramId: number }>('/api/market')
  return res.ok && res.data ? { listings: res.data.listings, myTelegramId: res.data.myTelegramId } : { listings: [], myTelegramId: 0 }
}

export async function marketCreate(data: {
  username: string
  price: number
  percent: number
  description: string
}): Promise<{ ok: boolean; error?: string }> {
  const res = await api<{ ok: boolean; error?: string }>('/api/market', { method: 'POST', body: data })
  return res.ok && res.data?.ok ? { ok: true } : { ok: false, error: res.data?.error ?? 'network' }
}

export async function marketDelete(id: string): Promise<boolean> {
  const res = await api<{ ok: boolean }>(`/api/market/${id}`, { method: 'DELETE' })
  return res.ok && !!res.data?.ok
}

// ===== Нейро (чат с ИИ: заказчик / помощник) =====
export interface NeuroMessage {
  role: 'user' | 'assistant'
  content: string
}

export interface NeuroUsage {
  unlimited: boolean
  chat: { used: number; limit: number }
  client: { used: number; limit: number }
  clientAnalyze?: { used: number; limit: number }
  response?: { used: number; limit: number }
  orderAnalyze?: { used: number; limit: number }
}

export async function neuroChat(
  mode: 'client' | 'chat',
  messages: NeuroMessage[],
  coach = false,
  analyze = false,
): Promise<{ ok: boolean; reply?: string; orders?: Order[]; followups?: string[]; error?: string; usage?: NeuroUsage }> {
  const res = await api<{ ok: boolean; reply: string; orders?: Order[]; followups?: string[]; error?: string; usage?: NeuroUsage }>(
    '/api/neuro/chat',
    {
      method: 'POST',
      body: { mode, messages, coach, analyze },
      timeoutMs: 120000,
    },
  )
  if (res.ok && res.data?.ok)
    return { ok: true, reply: res.data.reply, orders: res.data.orders ?? [], followups: res.data.followups ?? [], usage: res.data.usage }
  // При превышении лимита сервер отдаёт usage вместе с ошибкой.
  return { ok: false, error: res.data?.error ?? 'network', usage: res.data?.usage }
}

export async function fetchNeuroUsage(): Promise<NeuroUsage | null> {
  const res = await api<{
    ok: boolean
    unlimited?: boolean
    chat?: { used: number; limit: number }
    client?: { used: number; limit: number }
    clientAnalyze?: { used: number; limit: number }
    response?: { used: number; limit: number }
    orderAnalyze?: { used: number; limit: number }
    used?: number
    limit?: number
  }>(
    '/api/neuro/usage',
  )
  if (res.ok && res.data?.ok) {
    const d = res.data
    // Совместимость со старой формой ответа сервера ({ used, limit }) — чтобы экран не падал.
    const chat = d.chat ?? { used: d.used ?? 0, limit: d.limit ?? 200 }
    const client = d.client ?? { used: d.used ?? 0, limit: d.limit ?? 100 }
    const clientAnalyze = d.clientAnalyze ?? { used: 0, limit: 20 }
    const response = d.response ?? { used: 0, limit: 60 }
    const orderAnalyze = d.orderAnalyze ?? { used: 0, limit: 40 }
    return { unlimited: !!d.unlimited, chat, client, clientAnalyze, response, orderAnalyze }
  }
  return null
}

/** Серверная нейро-озвучка текста. Возвращает data-URL аудио, либо объект с ошибкой (tts_limit и т.п.). */
export async function neuroSpeak(text: string): Promise<{ url: string | null; error?: string }> {
  const res = await api<{ ok: boolean; audio: string; mime: string; error?: string }>('/api/neuro/speak', {
    method: 'POST',
    body: { text },
    timeoutMs: 30000,
  })
  if (res.ok && res.data?.ok && res.data.audio) return { url: `data:${res.data.mime};base64,${res.data.audio}` }
  return { url: null, error: res.data?.error }
}

// ===== PRO: AI-отклик / разбор заказа / улучшение профиля =====
export interface OrderRisk {
  level: 'low' | 'medium' | 'high'
  flags: string[]
  ask: string[]
  note: string
  portfolio?: boolean
}

export async function neuroRespond(
  order: { title: string; description: string; budget: number; niche: string; recommended: number; language?: 'ru' | 'en' },
  profile: { years: number; tier: string; name: string },
  style?: string,
): Promise<{ ok: boolean; text?: string; price?: number; error?: string; usage?: NeuroUsage }> {
  const res = await api<{ ok: boolean; text: string; price: number; error?: string; usage?: NeuroUsage }>('/api/neuro/respond', {
    method: 'POST',
    body: { order, profile, style },
    timeoutMs: 45000,
  })
  return res.ok && res.data?.ok
    ? { ok: true, text: res.data.text, price: res.data.price, usage: res.data.usage }
    : { ok: false, error: res.data?.error ?? 'network', usage: res.data?.usage }
}

export async function neuroAnalyzeOrder(order: {
  id: string
  title: string
  description: string
  budget: number
  recommended: number
}): Promise<{ ok: boolean; risk?: OrderRisk; error?: string; usage?: NeuroUsage }> {
  const res = await api<{ ok: boolean; risk: OrderRisk; error?: string; usage?: NeuroUsage }>('/api/neuro/analyze-order', {
    method: 'POST',
    body: { order },
    timeoutMs: 45000,
  })
  return res.ok && res.data?.ok
    ? { ok: true, risk: res.data.risk, usage: res.data.usage }
    : { ok: false, error: res.data?.error ?? 'network', usage: res.data?.usage }
}

export async function neuroImproveProfile(input: {
  bio: string
  years: number
  niche: string
}): Promise<{ ok: boolean; bio?: string; services?: string; error?: string }> {
  const res = await api<{ ok: boolean; bio: string; services: string; error?: string }>('/api/neuro/improve-profile', {
    method: 'POST',
    body: input,
    timeoutMs: 45000,
  })
  return res.ok && res.data?.ok ? { ok: true, bio: res.data.bio, services: res.data.services } : { ok: false, error: res.data?.error ?? 'network' }
}

// ===== Уведомления: выбор категорий заказов для TG (PRO) =====
export interface NotifyPrefs {
  pushEnabled: boolean
  niches: string[]
  minBudget: number
  available: string[]
  pro: boolean
}

export async function getNotifyPrefs(): Promise<NotifyPrefs | null> {
  const res = await api<{ ok: boolean } & NotifyPrefs>('/api/notify-prefs')
  return res.ok && res.data?.ok
    ? { pushEnabled: res.data.pushEnabled, niches: res.data.niches, minBudget: res.data.minBudget ?? 0, available: res.data.available, pro: res.data.pro }
    : null
}

export async function setNotifyNiches(niches: string[], minBudget?: number): Promise<boolean> {
  const body: { niches: string[]; minBudget?: number } = { niches }
  if (minBudget !== undefined) body.minBudget = minBudget
  const res = await api<{ ok: boolean }>('/api/notify-prefs', { method: 'POST', body })
  return res.ok && !!res.data?.ok
}
