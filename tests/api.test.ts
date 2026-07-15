import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, it, expect, beforeAll } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'

const TOKEN = '777000:INTEGRATION-TEST-TOKEN'

function buildInitData(token: string, user: object): string {
  const params = new URLSearchParams()
  params.set('auth_date', String(Math.floor(Date.now() / 1000)))
  params.set('query_id', 'AAEtest123')
  params.set('user', JSON.stringify(user))
  const dataCheckString = [...params.entries()].map(([k, v]) => `${k}=${v}`).sort().join('\n')
  const secret = crypto.createHmac('sha256', 'WebAppData').update(token).digest()
  const hash = crypto.createHmac('sha256', secret).update(dataCheckString).digest('hex')
  params.set('hash', hash)
  return params.toString()
}

let app: Express
let userSeq = 600000

/** Уникальный пользователь на каждый тест — тесты не зависят друг от друга. */
function newUser() {
  const id = ++userSeq
  return { id, username: `u${id}`, first_name: `User${id}`, photo_url: `https://t.me/i/userpic/320/u${id}.jpg` }
}

/** Первый фактор: возвращает токен уровня 1 и security. */
async function initLevel1(user: object) {
  const res = await request(app).post('/api/auth/init').send({ initData: buildInitData(TOKEN, user) })
  return res
}

beforeAll(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kanthub-test-'))
  process.env.KANTHUB_DATA_DIR = tmp
  process.env.TELEGRAM_BOT_TOKEN = TOKEN
  process.env.NODE_ENV = 'test'
  process.env.DISABLE_DEV_AUTH = '1'
  process.env.VITEST = 'true'
  process.env.NEURO_API_KEY = 'integration-test-neuro-key'
  const mod = await import('../server/index')
  app = mod.app
})

describe('Mini App auth flow', () => {
  it('первый фактор: валидный initData выдаёт сессию уровня 1', async () => {
    const res = await initLevel1(newUser())
    expect(res.status).toBe(200)
    expect(res.body.ok).toBe(true)
    expect(res.body.token).toBeTruthy()
    expect(res.body.security.pinSet).toBe(false)
    expect(res.body.subscription.active).toBe(false)
    expect(res.body.subscription.trialAvailable).toBe(true)
  })

  it('отклоняет поддельный initData', async () => {
    const bad = buildInitData('fake-token', newUser())
    const res = await request(app).post('/api/auth/init').send({ initData: bad })
    expect(res.status).toBe(401)
  })

  it('/api/auth/me с токеном уровня 1 возвращает level 1', async () => {
    const init = await initLevel1(newUser())
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${init.body.token}`)
    expect(res.status).toBe(200)
    expect(res.body.level).toBe(1)
  })

  it('заказы недоступны без второго фактора (403)', async () => {
    const init = await initLevel1(newUser())
    const res = await request(app).get('/api/orders').set('Authorization', `Bearer ${init.body.token}`)
    expect(res.status).toBe(403)
    expect(res.body.error).toBe('second_factor_required')
  })

  it('без токена — 401', async () => {
    const res = await request(app).get('/api/orders')
    expect(res.status).toBe(401)
  })

  it('установка PIN поднимает сессию до уровня 2', async () => {
    const init = await initLevel1(newUser())
    const setup = await request(app)
      .post('/api/auth/pin/setup')
      .set('Authorization', `Bearer ${init.body.token}`)
      .send({ pin: '4821' })
    expect(setup.status).toBe(200)
    expect(setup.body.token).toBeTruthy()

    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${setup.body.token}`)
    expect(me.body.level).toBe(2)
    expect(me.body.security.pinSet).toBe(true)
  })

  it('триал активируется вручную после PIN и не выдаётся повторно', async () => {
    const init = await initLevel1(newUser())
    const denied = await request(app)
      .post('/api/subscription/trial/start')
      .set('Authorization', `Bearer ${init.body.token}`)
    expect(denied.status).toBe(403)

    const setup = await request(app)
      .post('/api/auth/pin/setup')
      .set('Authorization', `Bearer ${init.body.token}`)
      .send({ pin: '4812' })

    const started = await request(app)
      .post('/api/subscription/trial/start')
      .set('Authorization', `Bearer ${setup.body.token}`)
    expect(started.status).toBe(200)
    expect(started.body.subscription.active).toBe(true)
    expect(started.body.subscription.tier).toBe('pro')
    expect(started.body.subscription.neuro).toBe(true)
    expect(started.body.subscription.trial).toBe(true)
    expect(started.body.subscription.trialAvailable).toBe(false)

    const second = await request(app)
      .post('/api/subscription/trial/start')
      .set('Authorization', `Bearer ${setup.body.token}`)
    expect(second.status).toBe(409)
    expect(second.body.error).toBe('trial_not_available')
  })

  it('базовый тариф не открывает PRO-раздел блогеров прямым запросом', async () => {
    const user = newUser()
    const init = await initLevel1(user)
    const setup = await request(app)
      .post('/api/auth/pin/setup')
      .set('Authorization', `Bearer ${init.body.token}`)
      .send({ pin: '9531' })
    const { updateDb } = await import('../server/db')
    updateDb((db) => {
      const item = db.users.find((u) => u.telegramId === user.id)
      if (item) {
        item.subscription = {
          active: true,
          until: Date.now() + 30 * 24 * 60 * 60 * 1000,
          period: 'month',
          tier: 'base',
          source: 'tribute',
          updatedAt: Date.now(),
        }
      }
    })

    const res = await request(app).get('/api/bloggers').set('Authorization', `Bearer ${setup.body.token}`)
    expect(res.status).toBe(402)
    expect(res.body.error).toBe('pro_required')
  })

  it('лимитирует AI-отклик и разбор заказа на сервере', async () => {
    const user = newUser()
    const init = await initLevel1(user)
    const setup = await request(app)
      .post('/api/auth/pin/setup')
      .set('Authorization', `Bearer ${init.body.token}`)
      .send({ pin: '6391' })
    const { updateDb } = await import('../server/db')
    const today = new Date().toISOString().slice(0, 10)
    updateDb((db) => {
      const item = db.users.find((u) => u.telegramId === user.id)
      if (item) {
        item.subscription = {
          active: true,
          until: Date.now() + 30 * 24 * 60 * 60 * 1000,
          period: 'month',
          tier: 'pro',
          source: 'tribute',
          updatedAt: Date.now(),
        }
        item.neuroUsage = { day: today, response: 60, orderAnalyze: 40 }
      }
    })

    const respond = await request(app)
      .post('/api/neuro/respond')
      .set('Authorization', `Bearer ${setup.body.token}`)
      .send({
        order: { title: 'Монтаж Reels', description: 'Нужно сделать 5 роликов', budget: 5000, niche: 'Reels', recommended: 7000 },
        profile: { years: 2, tier: 'master', name: 'User' },
      })
    expect(respond.status).toBe(429)
    expect(respond.body.error).toBe('limit_reached')
    expect(respond.body.usage.response).toEqual({ used: 60, limit: 60 })

    const analyze = await request(app)
      .post('/api/neuro/analyze-order')
      .set('Authorization', `Bearer ${setup.body.token}`)
      .send({
        order: { id: 'limit-test', title: 'Монтаж YouTube', description: 'Нужен ролик 15 минут', budget: 12000, recommended: 15000 },
      })
    expect(analyze.status).toBe(429)
    expect(analyze.body.error).toBe('limit_reached')
    expect(analyze.body.usage.orderAnalyze).toEqual({ used: 40, limit: 40 })
  })

  it('отклоняет некорректный формат PIN', async () => {
    const init = await initLevel1(newUser())
    const res = await request(app)
      .post('/api/auth/pin/setup')
      .set('Authorization', `Bearer ${init.body.token}`)
      .send({ pin: '12' })
    expect(res.status).toBe(400)
    expect(res.body.error).toBe('invalid_pin_format')
  })

  it('повторный вход требует PIN, неверный отклоняется, верный — пускает', async () => {
    const user = newUser()
    // первичная установка PIN
    const first = await initLevel1(user)
    await request(app)
      .post('/api/auth/pin/setup')
      .set('Authorization', `Bearer ${first.body.token}`)
      .send({ pin: '4821' })

    // повторный вход — PIN уже установлен, нужен второй фактор
    const again = await initLevel1(user)
    expect(again.body.security.pinSet).toBe(true)
    const lvl1 = again.body.token

    const orders = await request(app).get('/api/orders').set('Authorization', `Bearer ${lvl1}`)
    expect(orders.status).toBe(403)

    const wrong = await request(app)
      .post('/api/auth/pin/verify')
      .set('Authorization', `Bearer ${lvl1}`)
      .send({ pin: '0000' })
    expect(wrong.status).toBe(401)
    expect(wrong.body.error).toBe('wrong_pin')
    expect(wrong.body.security.attemptsLeft).toBeLessThan(5)

    const right = await request(app)
      .post('/api/auth/pin/verify')
      .set('Authorization', `Bearer ${lvl1}`)
      .send({ pin: '4821' })
    expect(right.status).toBe(200)

    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${right.body.token}`)
    expect(me.body.level).toBe(2)
  })

  it('блокирует после серии неверных PIN', async () => {
    const user = newUser()
    const first = await initLevel1(user)
    await request(app)
      .post('/api/auth/pin/setup')
      .set('Authorization', `Bearer ${first.body.token}`)
      .send({ pin: '1234' })
    const again = await initLevel1(user)
    const token = again.body.token

    let lastStatus = 0
    for (let i = 0; i < 5; i++) {
      const res = await request(app)
        .post('/api/auth/pin/verify')
        .set('Authorization', `Bearer ${token}`)
        .send({ pin: '0000' })
      lastStatus = res.status
    }
    expect(lastStatus).toBe(429) // locked
  })

  it('переключатель пушей требует 2-й фактор и сохраняет состояние', async () => {
    const user = newUser()
    const init = await initLevel1(user)
    // без второго фактора — 403
    const denied = await request(app)
      .post('/api/auth/push')
      .set('Authorization', `Bearer ${init.body.token}`)
      .send({ enabled: false })
    expect(denied.status).toBe(403)

    // поднимаем до 2-го фактора и выключаем пуши
    const setup = await request(app)
      .post('/api/auth/pin/setup')
      .set('Authorization', `Bearer ${init.body.token}`)
      .send({ pin: '5566' })
    const off = await request(app)
      .post('/api/auth/push')
      .set('Authorization', `Bearer ${setup.body.token}`)
      .send({ enabled: false })
    expect(off.status).toBe(200)
    expect(off.body.security.pushEnabled).toBe(false)

    const on = await request(app)
      .post('/api/auth/push')
      .set('Authorization', `Bearer ${setup.body.token}`)
      .send({ enabled: true })
    expect(on.body.security.pushEnabled).toBe(true)
  })

  it('/api/status доступен без авторизации', async () => {
    const res = await request(app).get('/api/status')
    expect(res.status).toBe(200)
    expect(res.body.botConfigured).toBe(true)
  })
})
