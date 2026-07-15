import { describe, expect, it } from 'vitest'
import type { Order } from '../src/data/catalog'
import { calculateScoutMatch, createScoutMatchProfile } from '../src/lib/scoutMatch'

const order: Order = {
  id: 'match-test',
  title: 'Монтаж Reels для эксперта в Premiere Pro',
  description: 'Ролик до 1 минуты, исходники готовы. Нужны субтитры, срок три дня.',
  budget: 10_000,
  currency: 'RUB',
  tier: 'novice',
  exchangeId: 'tg-searcheditor',
  tags: ['Reels', 'Premiere Pro'],
  postedMinutesAgo: 10,
  deadlineDays: 3,
  responses: 0,
  customerRating: 5,
  customerName: 'Заказчик',
  verified: true,
  url: 'https://example.com/order',
  language: 'ru',
  niche: 'Эксперты',
}

describe('Scout Match', () => {
  it('returns a stable high score for a matching profile', () => {
    const profile = {
      ...createScoutMatchProfile(4),
      formats: ['Reels'],
      software: ['Premiere Pro'],
      niches: ['Эксперты'],
      durations: ['До 1 минуты'],
      minBudget: 5000,
      preferredBudget: 9000,
      completed: true,
    }
    const first = calculateScoutMatch(order, profile)
    const second = calculateScoutMatch(order, profile)
    expect(first).toEqual(second)
    expect(first.score).toBeGreaterThanOrEqual(90)
  })

  it('penalizes an explicitly excluded task without collapsing on missing data', () => {
    const profile = {
      ...createScoutMatchProfile(2),
      formats: ['Reels'],
      excludedTasks: ['Субтитры'],
      completed: true,
    }
    const result = calculateScoutMatch(order, profile)
    expect(result.risks.some((risk) => risk.includes('субтитры'))).toBe(true)
    expect(result.score).toBeGreaterThanOrEqual(32)
  })
})
