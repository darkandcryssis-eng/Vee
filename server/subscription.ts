// ============================================================
//  KantHUB — подписка через Tribute (Telegram-монетизация)
// ============================================================
//  Доступ к рассылке/боту/ленте открывается только подписчикам.
//  Tribute шлёт вебхуки о событиях подписки на наш endpoint, мы проверяем
//  подпись (HMAC-SHA256 тела по TRIBUTE_API_KEY) и обновляем статус в БД.
// ============================================================
import crypto from 'node:crypto'
import {
  ALLOW_DEV_AUTH,
  SUBSCRIPTION_OWNER_IDS,
  SUBSCRIPTION_REQUIRED,
  TRIBUTE_API_KEY,
  TRIBUTE_SUBSCRIBE_URL,
  TRIBUTE_PRO_SUBSCRIBE_URL,
  TRIBUTE_SUBSCRIBE_URL_6M,
  TRIBUTE_SUBSCRIBE_URL_YEAR,
} from './config'
import { readDb, updateDb, type AuthUser, type Subscription } from './db'

const DEV_USER_ID = 999000001

/** Есть ли у пользователя действующий доступ (подписка, владелец или dev-режим). */
export function hasActiveSubscription(user: AuthUser | null | undefined): boolean {
  if (!SUBSCRIPTION_REQUIRED) return true
  if (!user) return false
  if (SUBSCRIPTION_OWNER_IDS.includes(user.telegramId)) return true
  if (ALLOW_DEV_AUTH && user.telegramId === DEV_USER_ID) return true
  const sub = user.subscription
  return !!sub?.active && sub.until > Date.now()
}

/** Доступ к «Нейро» — только владелец или активный PRO-тариф. */
export function hasNeuroAccess(user: AuthUser | null | undefined): boolean {
  if (!user) return false
  if (SUBSCRIPTION_OWNER_IDS.includes(user.telegramId)) return true
  if (ALLOW_DEV_AUTH && user.telegramId === DEV_USER_ID) return true
  const sub = user.subscription
  return !!sub?.active && sub.until > Date.now() && sub.tier === 'pro'
}

export function subscriptionState(user: AuthUser | null | undefined) {
  const owner = !!user && SUBSCRIPTION_OWNER_IDS.includes(user.telegramId)
  const base = TRIBUTE_SUBSCRIBE_URL || ''
  const proUrl = TRIBUTE_PRO_SUBSCRIBE_URL || ''
  const active = hasActiveSubscription(user)
  const neuro = hasNeuroAccess(user)
  const userTier = user?.subscription?.tier ?? 'base'
  const tier = owner ? 'owner' : !active ? 'none' : userTier === 'pro' ? 'pro' : 'base'
  const trial = !owner && active && user?.subscription?.source === 'trial'
  // Базовый тариф (радар, отклики, Арена, Маркет) — одна ссылка на все периоды.
  const plans = [
    { id: 'month', months: 1, price: 250, url: base },
    { id: '6m', months: 6, price: 1190, url: TRIBUTE_SUBSCRIBE_URL_6M || base },
    { id: 'year', months: 12, price: 1990, url: TRIBUTE_SUBSCRIBE_URL_YEAR || base },
  ]
  // PRO тариф (всё из базового + «Нейро»).
  const proPlans = [
    { id: 'month', months: 1, price: 490, url: proUrl },
    { id: '6m', months: 6, price: 2490, url: proUrl },
    { id: 'year', months: 12, price: 3990, url: proUrl },
  ]
  return {
    required: SUBSCRIPTION_REQUIRED,
    active,
    owner,
    neuro,
    tier,
    trial,
    until: user?.subscription?.until ?? 0,
    period: user?.subscription?.period ?? '',
    subscribeUrl: base,
    subscribeUrlYear: TRIBUTE_SUBSCRIBE_URL_YEAR || base,
    proUrl,
    priceMonth: 250,
    priceYear: 1990,
    plans,
    proPlans,
  }
}

/** Проверка подписи вебхука Tribute. rawBody — точное тело запроса (Buffer/строка). */
export function verifyTributeSignature(rawBody: Buffer | string, signature: string | undefined): boolean {
  if (!TRIBUTE_API_KEY || !signature) return false
  const body = typeof rawBody === 'string' ? Buffer.from(rawBody, 'utf8') : rawBody
  const expected = crypto.createHmac('sha256', TRIBUTE_API_KEY).update(body).digest('hex')
  const provided = signature.trim().toLowerCase()
  // Поддерживаем как hex, так и base64 представление подписи.
  const expectedBase64 = crypto.createHmac('sha256', TRIBUTE_API_KEY).update(body).digest('base64')
  const candidates = [expected, expectedBase64.toLowerCase()]
  return candidates.some((candidate) => safeEqual(candidate, provided))
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a)
  const bufB = Buffer.from(b)
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

interface TributeEvent {
  name?: string
  payload?: Record<string, unknown>
  [k: string]: unknown
}

/** Достаёт telegram-id пользователя из payload (поля у Tribute могут немного отличаться). */
function extractTelegramId(payload: Record<string, unknown>): number | null {
  const candidates = [payload.telegram_user_id, payload.telegram_id, payload.user_telegram_id, payload.tg_user_id]
  for (const value of candidates) {
    const id = Number(value)
    if (Number.isFinite(id) && id > 0) return id
  }
  return null
}

/** Достаёт момент окончания подписки (ISO-строка или unix) → UNIX-ms. */
function extractExpiresAt(payload: Record<string, unknown>, period: string): number {
  const raw = payload.expires_at ?? payload.expire_at ?? payload.subscription_expires_at ?? payload.expired_at
  if (typeof raw === 'string') {
    const parsed = Date.parse(raw)
    if (!Number.isNaN(parsed)) return parsed
  }
  if (typeof raw === 'number' && raw > 0) {
    // секунды → мс, если это похоже на unix-секунды
    return raw < 1e12 ? raw * 1000 : raw
  }
  // Фолбэк: считаем от текущего момента по периоду.
  const now = Date.now()
  const days = /year|год/i.test(period) ? 365 : /quarter|кварт|3/i.test(period) ? 90 : 30
  return now + days * 24 * 60 * 60 * 1000
}

export type TributeApplyResult =
  | { ok: true; telegramId: number; active: boolean }
  | { ok: false; reason: string }

/** Применяет событие Tribute к БД: активирует/продлевает или отменяет подписку. */
export function applyTributeEvent(event: TributeEvent): TributeApplyResult {
  const name = String(event.name ?? '').toLowerCase()
  const payload = (event.payload ?? {}) as Record<string, unknown>
  const telegramId = extractTelegramId(payload)
  if (!telegramId) return { ok: false, reason: 'no_telegram_id' }

  const period = String(payload.period ?? payload.subscription_name ?? '')
  const productName = String(
    payload.subscription_name ?? payload.product_name ?? payload.name ?? payload.title ?? '',
  ).toLowerCase()
  // PRO определяем по названию продукта/подписки в Tribute (содержит "pro" или "про").
  const tier: 'base' | 'pro' = /\bpro\b|про/.test(productName) ? 'pro' : 'base'
  const isCancel = name.includes('cancel') || name.includes('expire') || name.includes('refund')
  const isActivate = name.includes('new') || name.includes('renew') || name.includes('subscription')

  const subscription: Subscription = isCancel
    ? { active: false, until: Date.now(), period, tier, source: 'tribute', updatedAt: Date.now() }
    : {
        active: true,
        until: extractExpiresAt(payload, period),
        period,
        tier,
        source: 'tribute',
        updatedAt: Date.now(),
      }

  // Если событие не распознано как активация и не отмена — игнорируем безопасно.
  if (!isCancel && !isActivate) return { ok: false, reason: `unknown_event:${name}` }

  updateDb((db) => {
    const user = db.users.find((item) => item.telegramId === telegramId)
    if (user) {
      user.subscription = subscription
    } else {
      // Пользователь ещё не писал боту — создаём «заготовку», статус подхватится при /start.
      db.users.push({
        telegramId,
        username: String(payload.telegram_username ?? ''),
        firstName: '',
        chatId: telegramId,
        createdAt: Date.now(),
        lastLoginAt: Date.now(),
        pin: null,
        biometricEnabled: false,
        subscription,
      })
    }
  })

  return { ok: true, telegramId, active: subscription.active }
}

export { readDb }

/** Ручная выдача подписки админом (на N дней). tier — base или pro (с Нейро). */
export function grantSubscription(telegramId: number, days: number, tier: 'base' | 'pro' = 'base'): boolean {
  if (!Number.isFinite(telegramId) || telegramId <= 0) return false
  const until = Date.now() + Math.max(1, days) * 24 * 60 * 60 * 1000
  const sub: Subscription = { active: true, until, period: `manual_${days}d`, tier, source: 'tribute', updatedAt: Date.now() }
  updateDb((db) => {
    const user = db.users.find((item) => item.telegramId === telegramId)
    if (user) user.subscription = sub
    else
      db.users.push({
        telegramId,
        username: '',
        firstName: '',
        chatId: telegramId,
        createdAt: Date.now(),
        lastLoginAt: Date.now(),
        pin: null,
        biometricEnabled: false,
        subscription: sub,
      })
  })
  return true
}

/** Продлевает подписку на N дней БЕЗ сокращения (добавляет к текущему сроку), сохраняя тариф. */
export function extendSubscription(telegramId: number, days: number): boolean {
  return updateDb((db) => {
    const user = db.users.find((item) => item.telegramId === telegramId)
    if (!user) return false
    const now = Date.now()
    const cur = user.subscription
    const from = cur?.active && cur.until > now ? cur.until : now
    user.subscription = {
      active: true,
      until: from + Math.max(1, days) * 24 * 60 * 60 * 1000,
      period: cur?.period || `bonus_${days}d`,
      tier: cur?.tier ?? 'base',
      source: cur?.source ?? 'tribute',
      updatedAt: now,
    }
    return true
  })
}

/** Ручной отзыв подписки админом. */
export function revokeSubscription(telegramId: number): boolean {
  return updateDb((db) => {
    const user = db.users.find((item) => item.telegramId === telegramId)
    if (!user) return false
    user.subscription = { active: false, until: Date.now(), period: '', source: 'tribute', updatedAt: Date.now() }
    return true
  })
}
