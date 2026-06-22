import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { DATA_DIR } from './config'

export interface PinConfig {
  hash: string
  salt: string
  failCount: number
  lockedUntil: number
}

/** Подписка пользователя (источник — Tribute). */
export interface Subscription {
  active: boolean
  /** UNIX-ms, до какого момента действует доступ. */
  until: number
  /** Период из Tribute: monthly / quarterly / yearly и т.п. */
  period?: string
  /** Уровень тарифа: base — обычный, pro — с доступом к «Нейро». */
  tier?: 'base' | 'pro'
  source: 'tribute' | 'trial'
  updatedAt: number
}

/** Игровая статистика пользователя (Арена): выполненные заказы, стрик, очки. */
export interface ArenaStats {
  completed: number
  streak: number
  score: number
  updatedAt: number
  /** Анти-накрутка: момент последней отметки, дневной счётчик и список зачтённых заказов. */
  lastAt?: number
  dayKey?: string
  dayCount?: number
  orderIds?: string[]
}

/** Объявление на Маркете: монтажёр сливает заказ за процент. */
export interface MarketListing {
  id: string
  ownerTelegramId: number
  username: string
  name: string
  price: number
  percent: number
  description: string
  createdAt: number
}

export interface AuthUser {
  telegramId: number
  username: string
  firstName: string
  chatId: number
  avatarUrl?: string
  createdAt: number
  lastLoginAt: number
  pin?: PinConfig | null
  biometricEnabled?: boolean
  pushEnabled?: boolean
  /** Ниши заказов для уведомлений в TG (пусто/нет — все). PRO-функция. */
  notifyNiches?: string[]
  subscription?: Subscription | null
  arena?: ArenaStats | null
  /** Дневной лимит сообщений «Нейро» (бережём токены). */
  neuroUsage?: { day: string; count: number } | null
}

export interface KantDb {
  users: AuthUser[]
  botOffset: number
  pushedOrderIds: string[]
  processedUpdateIds: number[]
  sessionSecret: string
  market: MarketListing[]
}

function dbPath() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true })
  } catch {
    // диск недоступен — работаем в памяти, но без персиста
  }
  return path.join(DATA_DIR, 'kanthub-db.json')
}

function freshDb(): KantDb {
  return {
    users: [],
    botOffset: 0,
    pushedOrderIds: [],
    processedUpdateIds: [],
    sessionSecret: crypto.randomBytes(48).toString('hex'),
    market: [],
  }
}

// In-memory источник правды: читаем диск один раз, далее работаем в памяти и
// персистим best-effort. Это держит sessionSecret стабильным даже если диск
// недоступен (read-only ФС, тесты), и убирает гонки повторной генерации секрета.
let cache: KantDb | null = null

function loadFromDisk(): KantDb {
  try {
    const parsed = JSON.parse(fs.readFileSync(dbPath(), 'utf8')) as Partial<KantDb>
    return {
      users: (parsed.users ?? []).map((user) => ({
        ...user,
        chatId: user.chatId ?? user.telegramId ?? 0,
      })) as AuthUser[],
      botOffset: parsed.botOffset ?? 0,
      pushedOrderIds: parsed.pushedOrderIds ?? [],
      processedUpdateIds: parsed.processedUpdateIds ?? [],
      sessionSecret: parsed.sessionSecret || crypto.randomBytes(48).toString('hex'),
      market: parsed.market ?? [],
    }
  } catch {
    return freshDb()
  }
}

export function readDb(): KantDb {
  if (!cache) {
    cache = loadFromDisk()
    persist(cache)
  }
  return cache
}

function persist(db: KantDb) {
  try {
    fs.writeFileSync(dbPath(), JSON.stringify(db, null, 2), 'utf8')
  } catch {
    // ignored — персист недоступен, продолжаем в памяти
  }
}

export function writeDb(db: KantDb) {
  cache = db
  persist(db)
}

/** Атомарное обновление: читаем свежую базу, мутируем, пишем. */
export function updateDb<T>(mutator: (db: KantDb) => T): T {
  const db = readDb()
  const result = mutator(db)
  writeDb(db)
  return result
}

export function getSessionSecret(): string {
  return readDb().sessionSecret
}

export function findUser(telegramId: number): AuthUser | undefined {
  return readDb().users.find((user) => user.telegramId === telegramId)
}
