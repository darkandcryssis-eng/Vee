import type { ScoutMatchProfile } from '@/lib/scoutMatch'

export interface TgAuthUser {
  telegramId: number
  username: string
  firstName: string
  avatarUrl?: string
  /** Серверный флаг прохождения онбординга (источник правды, переживает переустановку клиента). */
  onboarded?: boolean
  scoutMatchProfile?: ScoutMatchProfile | null
}

export {}
