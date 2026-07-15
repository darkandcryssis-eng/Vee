// ============================================================
//  KantHUB — единая система очков/уровней Арены
// ============================================================
//  Уровень и место в лидерборде зависят от количества ВЫПОЛНЕННЫХ заказов
//  (ручная отметка в Арене). Стрик добавляет процентный бонус к очкам.
// ============================================================

export const POINTS_PER_ORDER = 100

/** Анти-накрутка Арены: пауза между отметками и дневной лимит. */
export const ARENA_COOLDOWN_MS = 6 * 60 * 1000
export const ARENA_DAILY_CAP = 12
export const arenaDayKey = () => new Date().toISOString().slice(0, 10)
export const arenaMonthKey = () => new Date().toISOString().slice(0, 7)

/** Бонус к очкам за стрик: +2% за день, максимум +50%. */
export function streakBonus(streak: number): number {
  return Math.min(Math.max(0, streak || 0) * 0.02, 0.5)
}

/** Очки = выполненные заказы × 100 × (1 + бонус стрика). */
export function computeScore(completed: number, streak: number): number {
  return Math.round(Math.max(0, completed || 0) * POINTS_PER_ORDER * (1 + streakBonus(streak)))
}

/** Сколько очков нужно для уровня n (квадратичный рост). */
export function pointsForLevel(level: number): number {
  return Math.floor(100 * Math.pow(level, 1.5))
}

export function levelFromScore(score: number): number {
  let level = 1
  while (score >= pointsForLevel(level + 1)) level++
  return level
}
