import crypto from 'node:crypto'
import { INIT_DATA_MAX_AGE_SEC, SESSION_TTL_SEC } from './config'

// ============================================================
//  1) Проверка подписи Telegram initData (HMAC-SHA256)
//  https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
// ============================================================

export interface TelegramInitUser {
  id: number
  username?: string
  first_name?: string
  last_name?: string
  photo_url?: string
  language_code?: string
}

export interface InitDataResult {
  ok: boolean
  reason?: string
  user?: TelegramInitUser
  authDate?: number
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'))
  } catch {
    return false
  }
}

/**
 * Валидирует строку initData, полученную из Telegram.WebApp.initData.
 * Подделать её без bot token невозможно (HMAC-SHA256 с секретным ключом).
 */
export function validateInitData(
  initData: string,
  botToken: string,
  maxAgeSec = INIT_DATA_MAX_AGE_SEC,
  now = Date.now(),
): InitDataResult {
  if (!initData || !botToken) return { ok: false, reason: 'missing_init_data' }

  const params = new URLSearchParams(initData)
  const hash = params.get('hash')
  if (!hash) return { ok: false, reason: 'missing_hash' }
  params.delete('hash')

  // data-check-string: пары key=value, отсортированные по ключу, через \n.
  const dataCheckString = [...params.entries()]
    .map(([key, value]) => `${key}=${value}`)
    .sort()
    .join('\n')

  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest()
  const computedHash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex')

  if (!timingSafeEqualHex(computedHash, hash)) return { ok: false, reason: 'bad_signature' }

  const authDate = Number(params.get('auth_date') ?? 0)
  if (authDate > 0 && maxAgeSec > 0) {
    const ageSec = Math.floor(now / 1000) - authDate
    if (ageSec > maxAgeSec) return { ok: false, reason: 'expired' }
  }

  let user: TelegramInitUser | undefined
  const rawUser = params.get('user')
  if (rawUser) {
    try {
      user = JSON.parse(rawUser) as TelegramInitUser
    } catch {
      return { ok: false, reason: 'bad_user_json' }
    }
  }
  if (!user?.id) return { ok: false, reason: 'no_user' }

  return { ok: true, user, authDate }
}

// ============================================================
//  2) Сессионные токены (компактный подписанный JWT-подобный токен)
// ============================================================

export interface SessionPayload {
  /** Telegram ID пользователя. */
  sub: number
  /** Уровень доступа: 1 — подтверждён Telegram; 2 — пройден второй фактор (PIN/биометрия). */
  lvl: 1 | 2
  /** Unix-время истечения, сек. */
  exp: number
  /** Время выпуска, сек. */
  iat: number
}

function base64url(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url')
}

export function signSession(
  payload: Omit<SessionPayload, 'exp' | 'iat'>,
  secret: string,
  ttlSec = SESSION_TTL_SEC,
  now = Date.now(),
): string {
  const iat = Math.floor(now / 1000)
  const full: SessionPayload = { ...payload, iat, exp: iat + ttlSec }
  const body = base64url(JSON.stringify(full))
  const sig = crypto.createHmac('sha256', secret).update(body).digest('base64url')
  return `${body}.${sig}`
}

export function verifySession(token: string, secret: string, now = Date.now()): SessionPayload | null {
  if (!token || !token.includes('.')) return null
  const [body, sig] = token.split('.')
  if (!body || !sig) return null
  const expected = crypto.createHmac('sha256', secret).update(body).digest('base64url')
  const a = Buffer.from(sig)
  const b = Buffer.from(expected)
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionPayload
    if (!payload.exp || payload.exp < Math.floor(now / 1000)) return null
    return payload
  } catch {
    return null
  }
}

// ============================================================
//  3) PIN-код — второй фактор (scrypt-хэш, защита от перебора)
// ============================================================

export interface PinHash {
  hash: string
  salt: string
}

export function hashPin(pin: string, salt = crypto.randomBytes(16).toString('hex')): PinHash {
  const derived = crypto.scryptSync(pin, salt, 32, { N: 16384, r: 8, p: 1 })
  return { hash: derived.toString('hex'), salt }
}

export function verifyPin(pin: string, stored: PinHash): boolean {
  if (!stored?.hash || !stored?.salt) return false
  const derived = crypto.scryptSync(pin, stored.salt, 32, { N: 16384, r: 8, p: 1 })
  const a = Buffer.from(derived.toString('hex'), 'hex')
  const b = Buffer.from(stored.hash, 'hex')
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

export function isValidPinFormat(pin: unknown): pin is string {
  return typeof pin === 'string' && /^\d{4,6}$/.test(pin)
}
