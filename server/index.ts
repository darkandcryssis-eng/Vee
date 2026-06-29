import express, { type NextFunction, type Request, type Response } from 'express'
import path from 'node:path'
import fs from 'node:fs'
import {
  ALLOW_DEV_AUTH,
  getBotToken,
  DIST_DIR,
  IS_PRODUCTION,
  PIN_LOCK_MS,
  PIN_MAX_ATTEMPTS,
  PORT,
  PUBLIC_URL,
} from './config'
import { readDb, updateDb, getSessionSecret, deleteUser, type AuthUser } from './db'
import {
  hashPin,
  isValidPinFormat,
  signSession,
  validateInitData,
  verifyPin,
  verifySession,
  type SessionPayload,
} from './auth'
import { parseAllOrders, getLastParsedOrders, getOrdersMeta, type BackendOrder } from './orders'
import { getBloggers } from './bloggers'
import { fetchTelegramAvatar, getBotUsername, startBot, broadcastMessage, notifySubscriptionActivated, sendSupportReply, submitUserSupportMessage } from './telegram'
import {
  applyTributeEvent,
  hasActiveSubscription,
  hasNeuroAccess,
  subscriptionState,
  verifyTributeSignature,
  grantSubscription,
  revokeSubscription,
} from './subscription'
import { computeScore, levelFromScore, ARENA_COOLDOWN_MS, ARENA_DAILY_CAP, arenaDayKey } from './scoring'
import { neuroChat, NEURO_CLIENT_SYSTEM, NEURO_CLIENT_COACH_SYSTEM, NEURO_CHAT_SYSTEM, generateResponse, analyzeOrderRisk, improveProfile, synthesizeSpeech, type ChatMsg } from './neuro'
import { neuroConfigured } from './config'
import crypto from 'node:crypto'
import type { ArenaStats, MarketListing } from './db'
import { TRIBUTE_SUBSCRIBE_URL, TRIBUTE_PRO_SUBSCRIBE_URL, SUBSCRIPTION_OWNER_IDS } from './config'

const app = express()
app.disable('x-powered-by')
// verify сохраняет «сырое» тело — нужно для проверки подписи вебхуков Tribute.
app.use(
  express.json({
    limit: '64kb',
    verify: (req, _res, buf) => {
      ;(req as Request & { rawBody?: Buffer }).rawBody = buf
    },
  }),
)

// ---- Security headers ----
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'no-referrer')
  // frame-ancestors работает только как HTTP-заголовок (в <meta> игнорируется).
  // Разрешаем встраивание Mini App только клиентам Telegram, остальным — запрет.
  res.setHeader(
    'Content-Security-Policy',
    "frame-ancestors 'self' https://telegram.org https://*.telegram.org https://web.telegram.org",
  )
  next()
})

interface AuthedRequest extends Request {
  session?: SessionPayload
  authUser?: AuthUser
}

function readBearer(req: Request): string {
  const header = req.headers.authorization ?? ''
  return header.startsWith('Bearer ') ? header.slice(7).trim() : ''
}

/** Требует валидный сессионный токен минимум уровня minLevel (1 — Telegram, 2 — + второй фактор). */
function requireSession(minLevel: 1 | 2) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    const payload = verifySession(readBearer(req), getSessionSecret())
    if (!payload) return res.status(401).json({ ok: false, error: 'unauthorized' })
    if (payload.lvl < minLevel) return res.status(403).json({ ok: false, error: 'second_factor_required' })
    const user = readDb().users.find((item) => item.telegramId === payload.sub)
    if (!user) return res.status(401).json({ ok: false, error: 'unknown_user' })
    req.session = payload
    req.authUser = user
    next()
  }
}

/** Требует активную подписку (Tribute) для доступа к данным/рассылке. */
function requireSubscription(req: AuthedRequest, res: Response, next: NextFunction) {
  if (hasActiveSubscription(req.authUser)) return next()
  return res.status(402).json({ ok: false, error: 'subscription_required', subscribeUrl: TRIBUTE_SUBSCRIBE_URL })
}

/** Требует доступ к «Нейро» (владелец или активный PRO-тариф). */
function requireNeuro(req: AuthedRequest, res: Response, next: NextFunction) {
  if (hasNeuroAccess(req.authUser)) return next()
  return res.status(402).json({ ok: false, error: 'pro_required', proUrl: TRIBUTE_PRO_SUBSCRIBE_URL })
}

/** Дневные лимиты сообщений «Нейро» по режимам + озвучка (бережём токены ИИ). */
const NEURO_CHAT_LIMIT = 200
const NEURO_CLIENT_LIMIT = 100
const NEURO_TTS_LIMIT = 50
/** Текущее использование за сегодня (с авто-сбросом по дате). */
function neuroUsageToday(u: AuthUser): { chat: number; client: number; tts: number } {
  const today = new Date().toISOString().slice(0, 10)
  const nu = u.neuroUsage
  if (!nu || nu.day !== today) return { chat: 0, client: 0, tts: 0 }
  return { chat: nu.chat ?? 0, client: nu.client ?? 0, tts: nu.tts ?? 0 }
}

/** Доступ только владельцу/админу (по SUBSCRIPTION_OWNER_IDS). */
function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  if (req.authUser && SUBSCRIPTION_OWNER_IDS.includes(req.authUser.telegramId)) return next()
  return res.status(403).json({ ok: false, error: 'admin_only' })
}

function securityState(user: AuthUser) {  const locked = !!user.pin?.lockedUntil && user.pin.lockedUntil > Date.now()
  return {
    pinSet: !!user.pin?.hash,
    biometricEnabled: !!user.biometricEnabled,
    pushEnabled: user.pushEnabled !== false,
    locked,
    lockedUntil: locked ? user.pin!.lockedUntil : 0,
    attemptsLeft: user.pin?.hash ? Math.max(0, PIN_MAX_ATTEMPTS - (user.pin.failCount ?? 0)) : PIN_MAX_ATTEMPTS,
  }
}

function publicUser(user: AuthUser) {
  return {
    telegramId: user.telegramId,
    username: user.username,
    firstName: user.firstName,
    avatarUrl: user.avatarUrl,
  }
}

// ============================================================
//  AUTH: первый фактор — подпись Telegram initData
// ============================================================
app.post('/api/auth/init', async (req: Request, res: Response) => {
  const initData = typeof req.body?.initData === 'string' ? req.body.initData : ''

  let tgUser: { id: number; username?: string; first_name?: string; photo_url?: string } | null = null

  const result = validateInitData(initData, getBotToken())
  if (result.ok && result.user) {
    tgUser = result.user
  } else if (ALLOW_DEV_AUTH && (!initData || result.reason === 'missing_init_data')) {
    // Dev-вход для разработки дизайна в обычном браузере (никогда в production).
    tgUser = { id: 999000001, username: 'dev_user', first_name: 'Dev' }
  } else {
    return res.status(401).json({ ok: false, error: result.reason ?? 'invalid_init_data' })
  }

  const existing = readDb().users.find((u) => u.telegramId === tgUser!.id)
  let avatarUrl = existing?.avatarUrl || tgUser.photo_url || ''
  if (!avatarUrl && getBotToken()) {
    avatarUrl = await fetchTelegramAvatar(tgUser.id).catch(() => '')
  }

  const user = updateDb((db) => {
    const index = db.users.findIndex((u) => u.telegramId === tgUser!.id)
    const isNewUser = index < 0
    const next: AuthUser = {
      telegramId: tgUser!.id,
      username: tgUser!.username ?? existing?.username ?? '',
      firstName: tgUser!.first_name ?? existing?.firstName ?? '',
      chatId: existing?.chatId ?? tgUser!.id,
      avatarUrl,
      createdAt: index >= 0 ? db.users[index].createdAt : Date.now(),
      lastLoginAt: Date.now(),
      pin: index >= 0 ? db.users[index].pin ?? null : null,
      biometricEnabled: index >= 0 ? db.users[index].biometricEnabled : false,
    }
    // Новому пользователю — бесплатный пробный доступ на 3 дня с PRO (можно потестить «Нейро»).
    // Выдаётся только при САМОМ ПЕРВОМ создании записи, повторно не возобновляется.
    if (isNewUser) {
      next.subscription = {
        active: true,
        until: Date.now() + 3 * 24 * 60 * 60 * 1000,
        period: 'trial',
        tier: 'pro',
        source: 'trial',
        updatedAt: Date.now(),
      }
    }
    if (index >= 0) db.users[index] = { ...db.users[index], ...next }
    else db.users.push(next)
    return next
  })

  const security = securityState(user)
  // Если PIN не задан — второй фактор пока не пройден, фронтенд предложит его создать.
  // Если PIN задан — выдаём токен 1 уровня, доступ к данным только после verify.
  const token = signSession({ sub: user.telegramId, lvl: 1 }, getSessionSecret())
  res.json({ ok: true, token, user: publicUser(user), security, subscription: subscriptionState(user) })
})

// ============================================================
//  AUTH: второй фактор — установка PIN
// ============================================================
app.post('/api/auth/pin/setup', requireSession(1), (req: AuthedRequest, res: Response) => {
  const user = req.authUser!
  if (user.pin?.hash) return res.status(409).json({ ok: false, error: 'pin_already_set' })
  const pin = req.body?.pin
  if (!isValidPinFormat(pin)) return res.status(400).json({ ok: false, error: 'invalid_pin_format' })

  const { hash, salt } = hashPin(pin)
  updateDb((db) => {
    const item = db.users.find((u) => u.telegramId === user.telegramId)
    if (item) item.pin = { hash, salt, failCount: 0, lockedUntil: 0 }
  })
  const token = signSession({ sub: user.telegramId, lvl: 2 }, getSessionSecret())
  res.json({ ok: true, token, security: securityState(readDb().users.find((u) => u.telegramId === user.telegramId)!) })
})

// ============================================================
//  AUTH: второй фактор — проверка PIN (с лимитом попыток и блокировкой)
// ============================================================
app.post('/api/auth/pin/verify', requireSession(1), (req: AuthedRequest, res: Response) => {
  const user = req.authUser!
  if (!user.pin?.hash) return res.status(409).json({ ok: false, error: 'pin_not_set' })

  if (user.pin.lockedUntil && user.pin.lockedUntil > Date.now()) {
    return res.status(429).json({ ok: false, error: 'locked', lockedUntil: user.pin.lockedUntil })
  }

  const pin = req.body?.pin
  if (!isValidPinFormat(pin)) return res.status(400).json({ ok: false, error: 'invalid_pin_format' })

  const ok = verifyPin(pin, user.pin)
  const updated = updateDb((db) => {
    const item = db.users.find((u) => u.telegramId === user.telegramId)
    if (!item?.pin) return null
    if (ok) {
      item.pin.failCount = 0
      item.pin.lockedUntil = 0
      item.lastLoginAt = Date.now()
    } else {
      item.pin.failCount = (item.pin.failCount ?? 0) + 1
      if (item.pin.failCount >= PIN_MAX_ATTEMPTS) {
        item.pin.lockedUntil = Date.now() + PIN_LOCK_MS
        item.pin.failCount = 0
      }
    }
    return item
  })

  if (!ok) {
    const security = updated ? securityState(updated) : { attemptsLeft: 0, locked: true, lockedUntil: 0, pinSet: true, biometricEnabled: false, pushEnabled: true }
    const status = security.locked ? 429 : 401
    return res.status(status).json({ ok: false, error: security.locked ? 'locked' : 'wrong_pin', security })
  }

  const token = signSession({ sub: user.telegramId, lvl: 2 }, getSessionSecret())
  res.json({ ok: true, token, security: securityState(updated!) })
})

// ============================================================
//  AUTH: смена / отключение PIN, биометрия (требуют 2-й фактор)
// ============================================================
app.post('/api/auth/pin/change', requireSession(2), (req: AuthedRequest, res: Response) => {
  const user = req.authUser!
  const pin = req.body?.pin
  if (!isValidPinFormat(pin)) return res.status(400).json({ ok: false, error: 'invalid_pin_format' })
  const { hash, salt } = hashPin(pin)
  updateDb((db) => {
    const item = db.users.find((u) => u.telegramId === user.telegramId)
    if (item) item.pin = { hash, salt, failCount: 0, lockedUntil: 0 }
  })
  res.json({ ok: true, security: securityState(readDb().users.find((u) => u.telegramId === user.telegramId)!) })
})

app.post('/api/auth/pin/disable', requireSession(2), (req: AuthedRequest, res: Response) => {
  const user = req.authUser!
  updateDb((db) => {
    const item = db.users.find((u) => u.telegramId === user.telegramId)
    if (item) {
      item.pin = null
      item.biometricEnabled = false
    }
  })
  res.json({ ok: true, security: securityState(readDb().users.find((u) => u.telegramId === user.telegramId)!) })
})

app.post('/api/auth/biometric', requireSession(2), (req: AuthedRequest, res: Response) => {
  const user = req.authUser!
  const enabled = !!req.body?.enabled
  updateDb((db) => {
    const item = db.users.find((u) => u.telegramId === user.telegramId)
    if (item) item.biometricEnabled = enabled
  })
  res.json({ ok: true, security: securityState(readDb().users.find((u) => u.telegramId === user.telegramId)!) })
})

app.post('/api/auth/push', requireSession(2), (req: AuthedRequest, res: Response) => {
  const user = req.authUser!
  const enabled = !!req.body?.enabled
  updateDb((db) => {
    const item = db.users.find((u) => u.telegramId === user.telegramId)
    if (item) item.pushEnabled = enabled
  })
  res.json({ ok: true, security: securityState(readDb().users.find((u) => u.telegramId === user.telegramId)!) })
})

app.get('/api/auth/me', requireSession(1), (req: AuthedRequest, res: Response) => {
  res.json({
    ok: true,
    user: publicUser(req.authUser!),
    security: securityState(req.authUser!),
    level: req.session!.lvl,
    subscription: subscriptionState(req.authUser!),
  })
})

// ============================================================
//  DATA: заказы (доступ только после полной аутентификации)
// ============================================================
app.get('/api/orders', requireSession(2), requireSubscription, async (_req: Request, res: Response) => {
  try {
    const scam = new Set(readDb().scamReports ?? [])
    const withScam = (list: BackendOrder[]) =>
      scam.size ? list.map((o) => (scam.has(o.id) ? { ...o, scam: true } : o)) : list
    // Если лента уже распарсена — отдаём мгновенно, а обновление гоним в фоне (не блокируем вход).
    const cached = getLastParsedOrders()
    if (cached.length) {
      res.json({ ok: true, orders: withScam(cached) })
      void parseAllOrders().catch(() => {})
      return
    }
    const orders = await parseAllOrders()
    res.json({ ok: true, orders: withScam(orders) })
  } catch {
    res.status(502).json({ ok: false, error: 'parse_failed', orders: [] })
  }
})

// Пометить заказ как скам (видно всем пользователям). Снимается повторным вызовом.
app.post('/api/orders/report', requireSession(2), requireSubscription, (req: AuthedRequest, res: Response) => {
  const orderId = String(req.body?.orderId ?? '').trim()
  if (!orderId) return res.status(400).json({ ok: false, error: 'bad_request' })
  const undo = req.body?.undo === true
  const result = updateDb((db) => {
    if (!db.scamReports) db.scamReports = []
    const has = db.scamReports.includes(orderId)
    if (undo) {
      db.scamReports = db.scamReports.filter((id) => id !== orderId)
      return false
    }
    if (!has) db.scamReports.push(orderId)
    return true
  })
  res.json({ ok: true, scam: result })
})

// ============================================================
//  BLOGGERS: лидген клиентов с YouTube (по подписке)
// ============================================================
app.get('/api/bloggers', requireSession(2), requireSubscription, async (_req: Request, res: Response) => {
  try {
    const { bloggers, configured, building } = await getBloggers()
    res.json({ ok: true, configured, building, bloggers })
  } catch {
    res.status(502).json({ ok: false, error: 'parse_failed', configured: true, building: false, bloggers: [] })
  }
})

// ============================================================
//  REFERRAL: реферальная ссылка и счётчик приглашённых
// ============================================================
app.get('/api/referral', requireSession(2), async (req: AuthedRequest, res: Response) => {
  const me = req.authUser!
  const botUsername = await getBotUsername().catch(() => '')
  const invited = readDb().users.filter((u) => u.referredBy === me.telegramId).length
  const link = botUsername ? `https://t.me/${botUsername}?start=ref_${me.telegramId}` : ''
  res.json({ ok: true, link, invited, bonusDays: 7 })
})

// ============================================================
//  SUPPORT: чат поддержки внутри мини-аппа (пользователь ↔ оператор)
// ============================================================
app.get('/api/support/thread', requireSession(2), (req: AuthedRequest, res: Response) => {
  const me = req.authUser!
  const all = Array.isArray(readDb().supportMessages) ? readDb().supportMessages! : []
  const messages = all
    .filter((m) => m.telegramId === me.telegramId)
    .sort((a, b) => a.at - b.at)
    .map((m) => ({ id: m.id, from: m.from, text: m.text, at: m.at }))
  res.json({ ok: true, messages })
})

app.post('/api/support/message', requireSession(2), async (req: AuthedRequest, res: Response) => {
  const me = req.authUser!
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : ''
  if (!text) return res.status(400).json({ ok: false, error: 'empty' })
  if (text.length > 2000) return res.status(400).json({ ok: false, error: 'too_long' })
  const ok = await submitUserSupportMessage(me.telegramId, text).catch(() => false)
  if (!ok) return res.status(500).json({ ok: false, error: 'failed' })
  res.json({ ok: true })
})

// ============================================================
//  ADMIN: только для владельца (SUBSCRIPTION_OWNER_IDS)
// ============================================================
app.get('/api/admin/overview', requireSession(2), requireAdmin, async (_req: Request, res: Response) => {
  const db = readDb()
  const now = Date.now()
  const dayAgo = now - 24 * 60 * 60 * 1000
  const users = db.users
  const subscribers = users.filter((u) => hasActiveSubscription(u)).length
  const activeToday = users.filter((u) => (u.lastLoginAt ?? 0) >= dayAgo).length
  const pushEnabled = users.filter((u) => u.pushEnabled !== false).length

  const orders = getLastParsedOrders()
  const bySource: Record<string, number> = {}
  for (const o of orders) bySource[o.exchangeId] = (bySource[o.exchangeId] ?? 0) + 1
  const meta = getOrdersMeta()

  res.json({
    ok: true,
    users: users.length,
    subscribers,
    activeToday,
    pushEnabled,
    orders: {
      total: meta.count,
      lastSyncAt: meta.at || null,
      bySource: Object.entries(bySource)
        .sort((a, b) => b[1] - a[1])
        .map(([id, count]) => ({ id, count })),
    },
    botUsername: await getBotUsername(),
    recentUsers: users
      .slice()
      .sort((a, b) => Math.max(b.lastLoginAt ?? 0, b.subscription?.updatedAt ?? 0) - Math.max(a.lastLoginAt ?? 0, a.subscription?.updatedAt ?? 0))
      .slice(0, 20)
      .map((u) => {
        const active = hasActiveSubscription(u)
        const owner = SUBSCRIPTION_OWNER_IDS.includes(u.telegramId)
        const tier = owner ? 'owner' : !active ? 'none' : u.subscription?.tier === 'pro' ? 'pro' : 'base'
        return {
          telegramId: u.telegramId,
          username: u.username,
          firstName: u.firstName,
          subscribed: active,
          tier,
          trial: !owner && active && u.subscription?.source === 'trial',
          until: u.subscription?.until ?? 0,
          lastLoginAt: u.lastLoginAt ?? 0,
        }
      }),
  })
})

app.post('/api/admin/broadcast', requireSession(2), requireAdmin, async (req: Request, res: Response) => {
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : ''
  const onlySubscribers = req.body?.onlySubscribers !== false
  if (!text) return res.status(400).json({ ok: false, error: 'empty_text' })
  const result = await broadcastMessage(text, onlySubscribers)
  res.json({ ok: true, ...result })
})

/** Резолвит идентификатор (числовой Telegram ID или @username) в telegramId по базе. */
function resolveTelegramId(identifier: unknown): { id: number | null; username: string } {
  const raw = String(identifier ?? '').trim().replace(/^@/, '')
  if (!raw) return { id: null, username: '' }
  if (/^\d+$/.test(raw)) {
    const user = readDb().users.find((u) => u.telegramId === Number(raw))
    return { id: Number(raw), username: user?.username ?? '' }
  }
  const user = readDb().users.find((u) => (u.username ?? '').toLowerCase() === raw.toLowerCase())
  return { id: user?.telegramId ?? null, username: user?.username ?? '' }
}

app.post('/api/admin/grant', requireSession(2), requireAdmin, (req: Request, res: Response) => {
  const { id: telegramId, username } = resolveTelegramId(req.body?.identifier ?? req.body?.telegramId)
  const days = Number(req.body?.days ?? 30)
  const tier: 'base' | 'pro' = req.body?.tier === 'pro' ? 'pro' : 'base'
  if (!telegramId) return res.status(404).json({ ok: false, error: 'user_not_found' })
  if (!grantSubscription(telegramId, days, tier)) return res.status(400).json({ ok: false, error: 'bad_request' })
  // Сообщаем пользователю в боте — чтобы выдача была ощутимой (и он переоткрыл Mini App).
  void notifySubscriptionActivated(telegramId)
  const user = readDb().users.find((u) => u.telegramId === telegramId)
  res.json({ ok: true, telegramId, username, subscribed: hasActiveSubscription(user), until: user?.subscription?.until ?? 0 })
})

app.post('/api/admin/revoke', requireSession(2), requireAdmin, (req: Request, res: Response) => {
  const { id: telegramId } = resolveTelegramId(req.body?.identifier ?? req.body?.telegramId)
  if (!telegramId) return res.status(404).json({ ok: false, error: 'user_not_found' })
  const done = revokeSubscription(telegramId)
  res.json({ ok: done, telegramId, error: done ? undefined : 'not_found' })
})

// ---- Полное удаление пользователя: при следующем входе он считается новым ----
app.post('/api/admin/delete-user', requireSession(2), requireAdmin, (req: Request, res: Response) => {
  const { id: telegramId, username } = resolveTelegramId(req.body?.identifier ?? req.body?.telegramId)
  if (!telegramId) return res.status(404).json({ ok: false, error: 'user_not_found' })
  const done = deleteUser(telegramId)
  res.json({ ok: done, telegramId, username, error: done ? undefined : 'user_not_found' })
})

// ---- Поддержка: список диалогов и сообщений (для админ-панели) ----
app.get('/api/admin/support', requireSession(2), requireAdmin, (_req: Request, res: Response) => {
  const db = readDb()
  const all = Array.isArray(db.supportMessages) ? db.supportMessages : []
  // Группируем по пользователю; для каждого — последнее сообщение и кол-во непрочитанных от юзера.
  const byUser = new Map<number, typeof all>()
  for (const m of all) {
    const list = byUser.get(m.telegramId) ?? []
    list.push(m)
    byUser.set(m.telegramId, list)
  }
  const conversations = Array.from(byUser.entries())
    .map(([telegramId, msgs]) => {
      const sorted = msgs.slice().sort((a, b) => a.at - b.at)
      const last = sorted[sorted.length - 1]
      const user = db.users.find((u) => u.telegramId === telegramId)
      return {
        telegramId,
        username: last.username || user?.username || '',
        firstName: last.firstName || user?.firstName || '',
        lastText: last.text,
        lastAt: last.at,
        lastFrom: last.from,
        unread: sorted.filter((x) => x.from === 'user' && !x.read).length,
        messages: sorted.map((x) => ({ id: x.id, from: x.from, text: x.text, at: x.at })),
      }
    })
    .sort((a, b) => b.lastAt - a.lastAt)
  res.json({ ok: true, conversations })
})

// ---- Поддержка: отметить диалог прочитанным ----
app.post('/api/admin/support/read', requireSession(2), requireAdmin, (req: Request, res: Response) => {
  const telegramId = Number(req.body?.telegramId)
  if (!Number.isFinite(telegramId)) return res.status(400).json({ ok: false, error: 'bad_request' })
  updateDb((db) => {
    for (const m of db.supportMessages ?? []) {
      if (m.telegramId === telegramId && m.from === 'user') m.read = true
    }
  })
  res.json({ ok: true })
})

// ---- Поддержка: ответ оператора пользователю (через бота) ----
app.post('/api/admin/support/reply', requireSession(2), requireAdmin, async (req: Request, res: Response) => {
  const telegramId = Number(req.body?.telegramId)
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : ''
  if (!Number.isFinite(telegramId) || !text) return res.status(400).json({ ok: false, error: 'bad_request' })
  const sent = await sendSupportReply(telegramId, text).catch(() => false)
  if (!sent) return res.status(502).json({ ok: false, error: 'send_failed' })
  res.json({ ok: true })
})

// ============================================================
//  ARENA: единый лидерборд по выполненным заказам
// ============================================================
function arenaEntry(user: AuthUser, meId: number) {
  const a = user.arena ?? { completed: 0, streak: 0, score: 0, updatedAt: 0 }
  return {
    telegramId: user.telegramId,
    name: user.firstName || user.username || `id${user.telegramId}`,
    username: user.username || '',
    completed: a.completed,
    streak: a.streak,
    score: a.score,
    level: levelFromScore(a.score),
    isMe: user.telegramId === meId,
  }
}

function arenaMeta(user: AuthUser) {
  const a = user.arena
  const today = arenaDayKey()
  const dayCount = a?.dayKey === today ? a.dayCount ?? 0 : 0
  return {
    cooldownUntil: a?.lastAt ? a.lastAt + ARENA_COOLDOWN_MS : 0,
    dailyLeft: Math.max(0, ARENA_DAILY_CAP - dayCount),
    dailyCap: ARENA_DAILY_CAP,
  }
}

app.get('/api/arena/overview', requireSession(2), requireSubscription, (req: AuthedRequest, res: Response) => {
  const me = req.authUser!
  const db = readDb()
  const ranked = db.users
    .filter((u) => (u.arena?.completed ?? 0) > 0 || u.telegramId === me.telegramId)
    .map((u) => arenaEntry(u, me.telegramId))
    .sort((a, b) => b.score - a.score || b.completed - a.completed)
  const rank = ranked.findIndex((r) => r.telegramId === me.telegramId) + 1
  const mine = arenaEntry(me, me.telegramId)
  res.json({ ok: true, me: { ...mine, rank: rank || ranked.length + 1, ...arenaMeta(me) }, leaderboard: ranked.slice(0, 20) })
})

app.post('/api/arena/complete', requireSession(2), requireSubscription, (req: AuthedRequest, res: Response) => {
  const meId = req.authUser!.telegramId
  const delta = Number(req.body?.delta) === -1 ? -1 : 1
  const streak = Math.max(0, Math.min(3650, Number(req.body?.streak) || 0))
  const orderId = String(req.body?.orderId ?? '').slice(0, 80)

  // Анти-накрутка: интервал между отметками и дневной лимит.
  const COOLDOWN_MS = ARENA_COOLDOWN_MS
  const DAILY_CAP = ARENA_DAILY_CAP
  const todayKey = arenaDayKey()
  const now = Date.now()

  const prev = req.authUser!.arena ?? { completed: 0, streak: 0, score: 0, updatedAt: 0 }

  if (delta > 0) {
    if (!orderId) return res.status(400).json({ ok: false, error: 'order_required' })
    if ((prev.orderIds ?? []).includes(orderId)) return res.status(409).json({ ok: false, error: 'already_completed' })
    if (prev.lastAt && now - prev.lastAt < COOLDOWN_MS) {
      return res.status(429).json({ ok: false, error: 'cooldown', retryMs: COOLDOWN_MS - (now - prev.lastAt) })
    }
    const dayCount = prev.dayKey === todayKey ? prev.dayCount ?? 0 : 0
    if (dayCount >= DAILY_CAP) return res.status(429).json({ ok: false, error: 'daily_cap' })
  }

  const updated = updateDb((db) => {
    const user = db.users.find((u) => u.telegramId === meId)
    if (!user) return null
    const cur = user.arena ?? { completed: 0, streak: 0, score: 0, updatedAt: 0 }
    const ids = cur.orderIds ?? []
    let completed = cur.completed
    let nextIds = ids
    let dayCount = cur.dayKey === todayKey ? cur.dayCount ?? 0 : 0
    let lastAt = cur.lastAt

    if (delta > 0) {
      completed = cur.completed + 1
      nextIds = [orderId, ...ids].slice(0, 500)
      dayCount = dayCount + 1
      lastAt = now
    } else {
      completed = Math.max(0, cur.completed - 1)
      nextIds = orderId ? ids.filter((id) => id !== orderId) : ids.slice(1)
    }
    const arena: ArenaStats = {
      completed,
      streak,
      score: computeScore(completed, streak),
      updatedAt: now,
      lastAt,
      dayKey: todayKey,
      dayCount,
      orderIds: nextIds,
    }
    user.arena = arena
    return arena
  })
  if (!updated) return res.status(404).json({ ok: false, error: 'unknown_user' })
  const dayCount = updated.dayKey === todayKey ? updated.dayCount ?? 0 : 0
  res.json({
    ok: true,
    arena: {
      completed: updated.completed,
      score: updated.score,
      level: levelFromScore(updated.score),
      cooldownUntil: updated.lastAt ? updated.lastAt + COOLDOWN_MS : 0,
      dailyLeft: Math.max(0, DAILY_CAP - dayCount),
      dailyCap: DAILY_CAP,
    },
  })
})

// ============================================================
//  MARKET: монтажёры сливают заказы за процент
// ============================================================
const MARKET_MAX_PER_USER = 15

function publicListing(item: MarketListing) {
  return {
    id: item.id,
    username: item.username,
    name: item.name,
    price: item.price,
    percent: item.percent,
    description: item.description,
    createdAt: item.createdAt,
  }
}

app.get('/api/market', requireSession(2), requireSubscription, (req: AuthedRequest, res: Response) => {
  const meId = req.authUser!.telegramId
  const db = readDb()
  const listings = [...db.market]
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((item) => ({ ...publicListing(item), mine: item.ownerTelegramId === meId }))
  res.json({ ok: true, listings, myTelegramId: meId })
})

app.post('/api/market', requireSession(2), requireSubscription, (req: AuthedRequest, res: Response) => {
  const me = req.authUser!
  const rawUser = String(req.body?.username ?? '').trim().replace(/^@+/, '')
  const username = rawUser.replace(/[^a-zA-Z0-9_]/g, '')
  const price = Math.round(Number(req.body?.price) || 0)
  const percent = Math.round(Number(req.body?.percent))
  const description = String(req.body?.description ?? '').trim().slice(0, 600)

  if (!/^[a-zA-Z][a-zA-Z0-9_]{3,31}$/.test(username)) return res.status(400).json({ ok: false, error: 'bad_username' })
  if (price <= 0 || price > 100_000_000) return res.status(400).json({ ok: false, error: 'bad_price' })
  if (!Number.isFinite(percent) || percent < 1 || percent > 90) return res.status(400).json({ ok: false, error: 'bad_percent' })
  if (description.length < 5) return res.status(400).json({ ok: false, error: 'bad_description' })

  const listing: MarketListing = {
    id: crypto.randomBytes(8).toString('hex'),
    ownerTelegramId: me.telegramId,
    username,
    name: me.firstName || me.username || 'KantHUB',
    price,
    percent,
    description,
    createdAt: Date.now(),
  }
  const created = updateDb((db) => {
    const mine = db.market.filter((m) => m.ownerTelegramId === me.telegramId)
    if (mine.length >= MARKET_MAX_PER_USER) return null
    db.market.unshift(listing)
    return listing
  })
  if (!created) return res.status(429).json({ ok: false, error: 'too_many_listings' })
  res.json({ ok: true, listing: publicListing(created) })
})

app.delete('/api/market/:id', requireSession(2), (req: AuthedRequest, res: Response) => {
  const me = req.authUser!
  const id = req.params.id
  const isAdmin = SUBSCRIPTION_OWNER_IDS.includes(me.telegramId)
  const removed = updateDb((db) => {
    const index = db.market.findIndex((m) => m.id === id)
    if (index < 0) return false
    if (db.market[index].ownerTelegramId !== me.telegramId && !isAdmin) return false
    db.market.splice(index, 1)
    return true
  })
  res.json({ ok: removed, error: removed ? undefined : 'not_found_or_forbidden' })
})

// ---- Настройки уведомлений по нишам (выбор категорий — PRO) ----
const NOTIFY_NICHES = ['Reels / Shorts', 'YouTube', 'Motion Design', 'Wedding', 'Gaming', 'Subtitles', 'Video Editing']

app.get('/api/notify-prefs', requireSession(2), requireSubscription, (req: AuthedRequest, res: Response) => {
  const u = req.authUser!
  res.json({
    ok: true,
    pushEnabled: u.pushEnabled !== false,
    niches: Array.isArray(u.notifyNiches) ? u.notifyNiches : [],
    minBudget: Math.max(0, Number(u.notifyMinBudget) || 0),
    available: NOTIFY_NICHES,
    pro: hasNeuroAccess(u),
  })
})

app.post('/api/notify-prefs', requireSession(2), requireNeuro, (req: AuthedRequest, res: Response) => {
  const raw = Array.isArray(req.body?.niches) ? req.body.niches : []
  const niches = raw.map((n: unknown) => String(n)).filter((n: string) => NOTIFY_NICHES.includes(n))
  const hasMin = req.body?.minBudget !== undefined
  const minBudget = Math.max(0, Math.min(1_000_000, Math.round(Number(req.body?.minBudget) || 0)))
  updateDb((db) => {
    const item = db.users.find((u) => u.telegramId === req.authUser!.telegramId)
    if (item) {
      item.notifyNiches = niches
      if (hasMin) item.notifyMinBudget = minBudget
    }
  })
  res.json({ ok: true, niches, minBudget })
})

app.get('/api/status', async (_req: Request, res: Response) => {
  res.json({
    ok: true,
    botConfigured: !!getBotToken(),
    botUsername: await getBotUsername(),
    publicUrl: PUBLIC_URL || null,
    devAuth: ALLOW_DEV_AUTH,
    subscribeUrl: TRIBUTE_SUBSCRIBE_URL || null,
    neuro: neuroConfigured(),
  })
})

// ============================================================
//  НЕЙРО: чат с ИИ (нейро-заказчик / нейро-чат) — только для подписчиков
// ============================================================
const FEED_TERMS: Record<string, string[]> = {
  'Reels/Shorts': ['reels', 'рилс', 'рилз', 'shorts', 'шортс', 'tiktok', 'тикток', 'вертикал'],
  Motion: ['motion', 'моушн', 'моушен', 'анимац', 'after effects', 'инфографик'],
  YouTube: ['youtube', 'ютуб', 'подкаст', 'podcast'],
  VFX: ['vfx', 'вфх', 'композ', 'трекинг', 'ротоскоп'],
  Свадьба: ['свад', 'wedding'],
  Цветокор: ['цветокор', 'колор', 'грейдинг'],
}

/** Ищет в текущей ленте заказы под запрос пользователя. Возвращает массив подходящих заказов. */
function findFeedOrders(query: string): BackendOrder[] {
  const q = query.toLowerCase()
  const orders = getLastParsedOrders()
  if (!orders.length) return []
  // Собираем ключевые слова из распознанных тем + отдельные длинные слова запроса.
  const matchedTerms = new Set<string>()
  for (const terms of Object.values(FEED_TERMS)) {
    for (const t of terms) if (q.includes(t)) terms.forEach((x) => matchedTerms.add(x))
  }
  let result = orders
  if (matchedTerms.size) {
    const arr = [...matchedTerms]
    result = orders.filter((o) => {
      const hay = `${o.title} ${o.description} ${o.niche}`.toLowerCase()
      return arr.some((t) => hay.includes(t))
    })
  }
  return result.slice(0, 6)
}

/** Краткий текстовый список заказов — для контекста модели (чтобы комментировала по делу). */
function formatFeedOrders(orders: BackendOrder[]): string {
  return orders
    .map((o, i) => {
      const budget = o.budget ? `${o.budget.toLocaleString('ru')} ₽` : 'бюджет не указан'
      return `${i + 1}. ${o.title} — ${budget} · ${o.customerName}`
    })
    .join('\n')
}

/** Похоже ли сообщение на просьбу найти заказы в ленте. */
function isFeedQuery(text: string): boolean {
  const q = text.toLowerCase()
  return /(найди|подбери|покажи|скинь|есть ли|какие|посмотри|ищу)\s.*(заказ|ваканс|лент|работ|проект|рилс|reels|shorts|монтаж|youtube|ютуб)|заказ(ы|ов)?\s|из ленты|в ленте/.test(
    q,
  )
}

app.get('/api/neuro/usage', requireSession(2), requireNeuro, (req: AuthedRequest, res: Response) => {
  const me = req.authUser!
  const unlimited = SUBSCRIPTION_OWNER_IDS.includes(me.telegramId)
  const u = neuroUsageToday(me)
  res.json({
    ok: true,
    unlimited,
    chat: { used: u.chat, limit: NEURO_CHAT_LIMIT },
    client: { used: u.client, limit: NEURO_CLIENT_LIMIT },
  })
})

app.post('/api/neuro/chat', requireSession(2), requireNeuro, async (req: AuthedRequest, res: Response) => {
  if (!neuroConfigured()) return res.status(503).json({ ok: false, error: 'neuro_not_configured' })

  // Дневной лимит сообщений «Нейро» по режимам — бережём токены. Владельцу — без лимита.
  const me = req.authUser!
  const today = new Date().toISOString().slice(0, 10)
  const ownerUnlimited = SUBSCRIPTION_OWNER_IDS.includes(me.telegramId)
  const mode = req.body?.mode === 'chat' ? 'chat' : 'client'
  const limit = mode === 'chat' ? NEURO_CHAT_LIMIT : NEURO_CLIENT_LIMIT
  const usage0 = neuroUsageToday(me)
  const usageBlock = () => ({
    unlimited: ownerUnlimited,
    chat: { used: usage0.chat, limit: NEURO_CHAT_LIMIT },
    client: { used: usage0.client, limit: NEURO_CLIENT_LIMIT },
  })
  if (!ownerUnlimited && usage0[mode] >= limit) {
    return res.status(429).json({ ok: false, error: 'limit_reached', usage: usageBlock() })
  }

  const coach = mode === 'client' && req.body?.coach === true
  const rawHistory = Array.isArray(req.body?.messages) ? req.body.messages : []
  const history: ChatMsg[] = rawHistory
    .filter((m: unknown): m is ChatMsg => {
      const msg = m as ChatMsg
      return !!msg && (msg.role === 'user' || msg.role === 'assistant') && typeof msg.content === 'string'
    })
    .slice(-20)
    .map((m: ChatMsg) => ({ role: m.role, content: m.content.slice(0, 2000) }))

  const clientSystem = coach ? NEURO_CLIENT_COACH_SYSTEM : NEURO_CLIENT_SYSTEM
  const messages: ChatMsg[] = [{ role: 'system', content: mode === 'chat' ? NEURO_CHAT_SYSTEM : clientSystem }]

  // В режиме «чат»: если пользователь просит найти заказы — подмешиваем реальные из ленты.
  let foundOrders: BackendOrder[] = []
  if (mode === 'chat') {
    const lastUser = [...history].reverse().find((m) => m.role === 'user')
    if (lastUser && isFeedQuery(lastUser.content)) {
      foundOrders = findFeedOrders(lastUser.content)
      messages.push({
        role: 'system',
        content: foundOrders.length
          ? `Это РЕАЛЬНЫЕ заказы из живой ленты KantHUB по запросу пользователя — они уже показаны пользователю отдельными карточками под твоим ответом. НЕ дублируй их списком и НЕ вставляй ссылки. Просто коротко (1–3 предложения) прокомментируй подборку: на что обратить внимание, какой брать. НЕ выдумывай других заказов:\n\n${formatFeedOrders(foundOrders)}`
          : 'В текущей ленте KantHUB нет подходящих заказов по этому запросу. Честно скажи об этом и предложи зайти позже или открыть вкладку «Заказы». Не выдумывай заказы.',
      })
    }
  }

  messages.push(...history)
  const genOpts = {
    temperature: mode === 'chat' ? 0.5 : 0.9,
    // Чат-помощник пишет развёрнутые ответы — даём запас, но в пределах таймаута.
    maxTokens: mode === 'chat' ? 1200 : 800,
    timeoutMs: mode === 'chat' ? 55000 : 35000,
  }
  // Одна повторная попытка при кратковременном сбое модели/сети.
  let reply = await neuroChat(messages, genOpts)
  if (!reply) reply = await neuroChat(messages, genOpts)
  if (!reply) return res.status(502).json({ ok: false, error: 'neuro_failed' })

  // Засчитываем сообщение в дневной лимит режима (кроме владельца) и возвращаем актуальный остаток.
  const usageOut = usageBlock()
  if (!ownerUnlimited) {
    updateDb((db) => {
      const u = db.users.find((x) => x.telegramId === me.telegramId)
      if (u) {
        const cur = u.neuroUsage && u.neuroUsage.day === today ? u.neuroUsage : { day: today, chat: 0, client: 0, tts: 0 }
        const next = {
          day: today,
          chat: cur.chat ?? 0,
          client: cur.client ?? 0,
          tts: cur.tts ?? 0,
        }
        next[mode] = (next[mode] ?? 0) + 1
        u.neuroUsage = next
      }
    })
    usageOut[mode] = { used: usage0[mode] + 1, limit }
  }
  // Вытаскиваем служебную строку «СЛЕДУЮЩИЕ: …» с подсказками-продолжениями (только чат).
  let followups: string[] = []
  if (mode === 'chat') {
    const m = reply.match(/^[ \t]*СЛЕДУЮЩИЕ:\s*(.+)$/im)
    if (m) {
      followups = m[1]
        .split('|')
        .map((s) => s.trim().replace(/^[«"']+|[»"']+$/g, ''))
        .filter((s) => s.length > 1 && s.length <= 80)
        .slice(0, 3)
      reply = reply.replace(m[0], '').trim()
    }
  }

  // Помечаем найденные заказы как скам, если они в списке репортов (как и в /api/orders).
  const scamSet = new Set(readDb().scamReports ?? [])
  const ordersOut = foundOrders.map((o) => (scamSet.has(o.id) ? { ...o, scam: true } : o))
  res.json({ ok: true, reply, orders: ordersOut, followups, usage: usageOut })
})

// ---- PRO: озвучка реплики (TTS через аудио-модель) ----
app.post('/api/neuro/speak', requireSession(2), requireNeuro, async (req: AuthedRequest, res: Response) => {
  if (!neuroConfigured()) return res.status(503).json({ ok: false, error: 'neuro_not_configured' })
  const me = req.authUser!
  const today = new Date().toISOString().slice(0, 10)
  const ownerUnlimited = SUBSCRIPTION_OWNER_IDS.includes(me.telegramId)
  const u0 = neuroUsageToday(me)
  if (!ownerUnlimited && u0.tts >= NEURO_TTS_LIMIT) {
    return res.status(429).json({ ok: false, error: 'tts_limit' })
  }
  const text = String(req.body?.text ?? '').slice(0, 1200).trim()
  if (!text) return res.status(400).json({ ok: false, error: 'no_text' })
  const audio = await synthesizeSpeech(text)
  if (!audio) return res.status(502).json({ ok: false, error: 'tts_failed' })
  if (!ownerUnlimited) {
    updateDb((db) => {
      const x = db.users.find((y) => y.telegramId === me.telegramId)
      if (x) {
        const cur = x.neuroUsage && x.neuroUsage.day === today ? x.neuroUsage : { day: today, chat: 0, client: 0, tts: 0 }
        x.neuroUsage = { day: today, chat: cur.chat ?? 0, client: cur.client ?? 0, tts: (cur.tts ?? 0) + 1 }
      }
    })
  }
  res.json({ ok: true, audio: audio.data, mime: audio.mime })
})

// ---- PRO: AI-отклик под заказ ----
app.post('/api/neuro/respond', requireSession(2), requireNeuro, async (req: AuthedRequest, res: Response) => {
  if (!neuroConfigured()) return res.status(503).json({ ok: false, error: 'neuro_not_configured' })
  const o = req.body?.order ?? {}
  const p = req.body?.profile ?? {}
  const order = {
    title: String(o.title ?? '').slice(0, 300),
    description: String(o.description ?? '').slice(0, 1500),
    budget: Math.max(0, Math.round(Number(o.budget) || 0)),
    niche: String(o.niche ?? '').slice(0, 60),
    recommended: Math.max(0, Math.round(Number(o.recommended) || 0)),
    language: o.language === 'en' ? ('en' as const) : ('ru' as const),
  }
  if (!order.title && !order.description) return res.status(400).json({ ok: false, error: 'no_order' })
  const profile = {
    years: Math.max(0, Math.min(60, Number(p.years) || 0)),
    tier: String(p.tier ?? 'novice').slice(0, 20),
    name: String(p.name ?? '').slice(0, 40),
  }
  const style = String(req.body?.style ?? '').slice(0, 20)
  const result = await generateResponse(order, profile, style)
  if (!result) return res.status(502).json({ ok: false, error: 'neuro_failed' })
  res.json({ ok: true, ...result })
})

// ---- PRO: разбор заказа (риск-скоринг) ----
app.post('/api/neuro/analyze-order', requireSession(2), requireNeuro, async (req: AuthedRequest, res: Response) => {
  if (!neuroConfigured()) return res.status(503).json({ ok: false, error: 'neuro_not_configured' })
  const o = req.body?.order ?? {}
  const order = {
    id: String(o.id ?? '').slice(0, 80) || 'tmp',
    title: String(o.title ?? '').slice(0, 300),
    description: String(o.description ?? '').slice(0, 1500),
    budget: Math.max(0, Math.round(Number(o.budget) || 0)),
    recommended: Math.max(0, Math.round(Number(o.recommended) || 0)),
  }
  if (!order.title && !order.description) return res.status(400).json({ ok: false, error: 'no_order' })
  const risk = await analyzeOrderRisk(order)
  if (!risk) return res.status(502).json({ ok: false, error: 'neuro_failed' })
  res.json({ ok: true, risk })
})

// ---- PRO: AI-улучшение профиля ----
app.post('/api/neuro/improve-profile', requireSession(2), requireNeuro, async (req: AuthedRequest, res: Response) => {
  if (!neuroConfigured()) return res.status(503).json({ ok: false, error: 'neuro_not_configured' })
  const input = {
    bio: String(req.body?.bio ?? '').slice(0, 800),
    years: Math.max(0, Math.min(60, Number(req.body?.years) || 0)),
    niche: String(req.body?.niche ?? '').slice(0, 60),
  }
  const result = await improveProfile(input)
  if (!result) return res.status(502).json({ ok: false, error: 'neuro_failed' })
  res.json({ ok: true, ...result })
})

// ============================================================
//  Tribute: вебхук о событиях подписки (проверяем подпись и обновляем доступ)
// ============================================================
app.post('/api/tribute/webhook', (req: Request, res: Response) => {
  const signature =
    (req.headers['trbt-signature'] as string | undefined) ??
    (req.headers['tribute-signature'] as string | undefined) ??
    (req.headers['x-tribute-signature'] as string | undefined)
  const rawBody = (req as Request & { rawBody?: Buffer }).rawBody
  const eventName = String((req.body as { name?: unknown })?.name ?? 'unknown')
  if (!rawBody || !verifyTributeSignature(rawBody, signature)) {
    console.warn(`[tribute] webhook отклонён: подпись не сошлась (event=${eventName}, подпись пришла: ${!!signature})`)
    return res.status(401).json({ ok: false, error: 'bad_signature' })
  }
  const result = applyTributeEvent(req.body)
  if (!result.ok) {
    console.log(`[tribute] webhook принят, событие проигнорировано: ${result.reason} (event=${eventName})`)
    // Возвращаем 200 даже на неизвестные события, чтобы Tribute не ретраил бесконечно.
    return res.status(200).json({ ok: true, ignored: result.reason })
  }
  console.log(`[tribute] webhook OK: ${eventName} → user ${result.telegramId}, active=${result.active}`)
  // Подписка выдана автоматически — уведомим пользователя в боте.
  if (result.active) void notifySubscriptionActivated(result.telegramId)
  return res.json({ ok: true })
})

// ============================================================
//  Раздача собранного фронтенда (SPA)
// ============================================================
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR, { index: false, maxAge: '1h' }))
  app.get('*', (req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/api/')) return next()
    // index.html не кешируем — иначе Telegram держит старую версию мини-аппа после деплоя.
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate')
    res.sendFile(path.join(DIST_DIR, 'index.html'))
  })
} else if (IS_PRODUCTION) {
  console.warn('[KantHUB] dist/ не найден. Сначала выполните `npm run build`.')
}

export { app }

export function startServer(port = PORT) {
  const server = app.listen(port, () => {
    console.log(`[KantHUB] Mini App сервер слушает http://127.0.0.1:${port}`)
    if (!PUBLIC_URL) {
      console.warn('[KantHUB] PUBLIC_URL не задан — кнопка-меню Mini App в боте не настроится. Укажите HTTPS-адрес в .env.local.')
    }
    startBot()
  })
  return server
}

// Запуск как самостоятельного процесса (tsx server/index.ts), но не в тестах.
const isMain = process.argv[1] && /server[\\/]index\.ts$/.test(process.argv[1])
if (isMain && process.env.VITEST !== 'true') {
  startServer()
}
