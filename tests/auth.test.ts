import crypto from 'node:crypto'
import { describe, it, expect } from 'vitest'
import {
  validateInitData,
  signSession,
  verifySession,
  hashPin,
  verifyPin,
  isValidPinFormat,
} from '../server/auth'

const TOKEN = '123456:TEST-BOT-TOKEN-abcdef'

/** Собирает валидную строку initData, подписанную тем же алгоритмом, что и Telegram. */
function buildInitData(token: string, authDate: number, user: object): string {
  const params = new URLSearchParams()
  params.set('auth_date', String(authDate))
  params.set('query_id', 'AAEtest')
  params.set('user', JSON.stringify(user))
  const dataCheckString = [...params.entries()].map(([k, v]) => `${k}=${v}`).sort().join('\n')
  const secret = crypto.createHmac('sha256', 'WebAppData').update(token).digest()
  const hash = crypto.createHmac('sha256', secret).update(dataCheckString).digest('hex')
  params.set('hash', hash)
  return params.toString()
}

describe('validateInitData', () => {
  const user = { id: 42, username: 'kant', first_name: 'Kant' }
  const now = Date.now()
  const authDate = Math.floor(now / 1000)

  it('принимает корректно подписанные данные', () => {
    const initData = buildInitData(TOKEN, authDate, user)
    const result = validateInitData(initData, TOKEN, 86400, now)
    expect(result.ok).toBe(true)
    expect(result.user?.id).toBe(42)
    expect(result.user?.username).toBe('kant')
  })

  it('отвергает подделанную подпись', () => {
    const initData = buildInitData(TOKEN, authDate, user)
    const result = validateInitData(initData, 'другой-токен', 86400, now)
    expect(result.ok).toBe(false)
    expect(result.reason).toBe('bad_signature')
  })

  it('отвергает изменённые данные (тампер)', () => {
    const initData = buildInitData(TOKEN, authDate, user)
    const tampered = initData.replace('%22id%22%3A42', '%22id%22%3A999')
    const result = validateInitData(tampered, TOKEN, 86400, now)
    expect(result.ok).toBe(false)
  })

  it('отвергает просроченные данные', () => {
    const oldAuthDate = Math.floor(now / 1000) - 90000
    const initData = buildInitData(TOKEN, oldAuthDate, user)
    const result = validateInitData(initData, TOKEN, 86400, now)
    expect(result.ok).toBe(false)
    expect(result.reason).toBe('expired')
  })

  it('отвергает пустые данные', () => {
    expect(validateInitData('', TOKEN).ok).toBe(false)
    expect(validateInitData('foo=bar', TOKEN).reason).toBe('missing_hash')
  })
})

describe('session tokens', () => {
  const secret = 'super-secret-key'

  it('подписывает и проверяет токен', () => {
    const token = signSession({ sub: 7, lvl: 2 }, secret)
    const payload = verifySession(token, secret)
    expect(payload?.sub).toBe(7)
    expect(payload?.lvl).toBe(2)
  })

  it('отклоняет токен с чужим секретом', () => {
    const token = signSession({ sub: 7, lvl: 1 }, secret)
    expect(verifySession(token, 'wrong-secret')).toBeNull()
  })

  it('отклоняет испорченный токен', () => {
    const token = signSession({ sub: 7, lvl: 1 }, secret)
    expect(verifySession(token + 'x', secret)).toBeNull()
    expect(verifySession('garbage', secret)).toBeNull()
  })

  it('отклоняет просроченный токен', () => {
    const longAgo = Date.now() - 100_000
    const token = signSession({ sub: 7, lvl: 1 }, secret, 1, longAgo)
    expect(verifySession(token, secret, Date.now())).toBeNull()
  })
})

describe('PIN', () => {
  it('валидирует формат', () => {
    expect(isValidPinFormat('1234')).toBe(true)
    expect(isValidPinFormat('123456')).toBe(true)
    expect(isValidPinFormat('123')).toBe(false)
    expect(isValidPinFormat('1234567')).toBe(false)
    expect(isValidPinFormat('12ab')).toBe(false)
    expect(isValidPinFormat(1234 as unknown)).toBe(false)
  })

  it('хэширует и проверяет PIN', () => {
    const stored = hashPin('4821')
    expect(stored.hash).toBeTruthy()
    expect(stored.salt).toBeTruthy()
    expect(verifyPin('4821', stored)).toBe(true)
    expect(verifyPin('0000', stored)).toBe(false)
  })

  it('даёт разные соли и хэши для одного PIN', () => {
    const a = hashPin('1111')
    const b = hashPin('1111')
    expect(a.salt).not.toBe(b.salt)
    expect(a.hash).not.toBe(b.hash)
  })
})
