import type { Order } from '@/data/catalog'
import type { TgAuthUser } from '@/types/global'
import { getInitData } from '@/lib/telegram'

export interface SecurityState {
  pinSet: boolean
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
export async function fetchOrders(): Promise<Order[]> {
  const res = await api<{ ok: boolean; orders: Order[] }>('/api/orders', { timeoutMs: 40000 })
  return res.ok && res.data?.orders ? res.data.orders : []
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
  used: number
  limit: number
  unlimited: boolean
}

export async function neuroChat(
  mode: 'client' | 'chat',
  messages: NeuroMessage[],
  coach = false,
): Promise<{ ok: boolean; reply?: string; error?: string; usage?: NeuroUsage }> {
  const res = await api<{ ok: boolean; reply: string; error?: string; usage?: NeuroUsage }>('/api/neuro/chat', {
    method: 'POST',
    body: { mode, messages, coach },
    timeoutMs: 120000,
  })
  if (res.ok && res.data?.ok) return { ok: true, reply: res.data.reply, usage: res.data.usage }
  // При превышении лимита сервер отдаёт usage вместе с ошибкой.
  return { ok: false, error: res.data?.error ?? 'network', usage: res.data?.usage }
}

export async function fetchNeuroUsage(): Promise<NeuroUsage | null> {
  const res = await api<{ ok: boolean; used: number; limit: number; unlimited: boolean }>('/api/neuro/usage')
  if (res.ok && res.data?.ok) return { used: res.data.used, limit: res.data.limit, unlimited: res.data.unlimited }
  return null
}

// ===== PRO: AI-отклик / разбор заказа / улучшение профиля =====
export interface OrderRisk {
  level: 'low' | 'medium' | 'high'
  flags: string[]
  ask: string[]
  note: string
}

export async function neuroRespond(
  order: { title: string; description: string; budget: number; niche: string; recommended: number },
  profile: { years: number; tier: string; name: string },
): Promise<{ ok: boolean; text?: string; price?: number; error?: string }> {
  const res = await api<{ ok: boolean; text: string; price: number; error?: string }>('/api/neuro/respond', {
    method: 'POST',
    body: { order, profile },
    timeoutMs: 45000,
  })
  return res.ok && res.data?.ok ? { ok: true, text: res.data.text, price: res.data.price } : { ok: false, error: res.data?.error ?? 'network' }
}

export async function neuroAnalyzeOrder(order: {
  id: string
  title: string
  description: string
  budget: number
  recommended: number
}): Promise<{ ok: boolean; risk?: OrderRisk; error?: string }> {
  const res = await api<{ ok: boolean; risk: OrderRisk; error?: string }>('/api/neuro/analyze-order', {
    method: 'POST',
    body: { order },
    timeoutMs: 45000,
  })
  return res.ok && res.data?.ok ? { ok: true, risk: res.data.risk } : { ok: false, error: res.data?.error ?? 'network' }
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
  available: string[]
  pro: boolean
}

export async function getNotifyPrefs(): Promise<NotifyPrefs | null> {
  const res = await api<{ ok: boolean } & NotifyPrefs>('/api/notify-prefs')
  return res.ok && res.data?.ok ? { pushEnabled: res.data.pushEnabled, niches: res.data.niches, available: res.data.available, pro: res.data.pro } : null
}

export async function setNotifyNiches(niches: string[]): Promise<boolean> {
  const res = await api<{ ok: boolean }>('/api/notify-prefs', { method: 'POST', body: { niches } })
  return res.ok && !!res.data?.ok
}
