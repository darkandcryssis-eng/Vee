// ===== Шаблоны откликов =====
export interface ResponseTemplate {
  id: string
  name: string
  emoji: string
  body: string
}

export const RESPONSE_TEMPLATES: ResponseTemplate[] = [
  {
    id: 't1',
    name: 'Универсальный',
    emoji: '⚡',
    body: `Здравствуйте! Готов взяться за ваш проект «{title}».

Занимаюсь видеомонтажом {years} {yearsWord}. Подобные задачи делал не раз, покажу примеры работ в портфолио.

Сделаю качественно и в срок. Моя цена за работу: {price} ₽.
Готов обсудить детали. Когда удобно созвониться?`,
  },
  {
    id: 't2',
    name: 'Reels / Shorts',
    emoji: '📱',
    body: `Привет! Беру ваш заказ «{title}».

Специализируюсь на вертикальном контенте: Reels, Shorts, TikTok. Трендовые переходы, бит-синхрон, динамичные субтитры — всё это моё.

Опыт {years} {yearsWord}. Цена: {price} ₽. Скину примеры похожих работ в личку.`,
  },
  {
    id: 't3',
    name: 'Премиум / Сложный',
    emoji: '🎬',
    body: `Добрый день! Заинтересовал ваш проект «{title}».

В видеомонтаже уже {years} {yearsWord}. Владею After Effects, DaVinci Resolve, моушн-дизайном и цветокоррекцией.

Подойду к задаче с полным погружением. Стоимость работы: {price} ₽. Готов показать шоурил и обсудить ТЗ детально.`,
  },
  {
    id: 't4',
    name: 'Кратко и по делу',
    emoji: '✂️',
    body: `Здравствуйте! Могу выполнить «{title}».
Опыт {years} {yearsWord}. Цена {price} ₽, сделаю в срок. Портфолио вышлю по запросу.`,
  },
]

// ===== Ачивки / Геймификация =====
export interface Achievement {
  id: string
  title: string
  description: string
  emoji: string
  xp: number
}

const CORE_ACHIEVEMENTS: Achievement[] = [
  { id: 'first_response', title: 'Первый контакт', description: 'Отправить первый отклик', emoji: '🚀', xp: 50 },
  { id: 'responses_3', title: 'На радаре', description: 'Отправить 3 отклика', emoji: '📡', xp: 70 },
  { id: 'streak_3', title: 'Разогрев', description: '3 дня подряд в KantHUB', emoji: '🔥', xp: 75 },
  { id: 'streak_7', title: 'Дисциплина', description: '7 дней подряд активности', emoji: '⚡', xp: 150 },
  { id: 'responses_10', title: 'Активист', description: '10 откликов отправлено', emoji: '💬', xp: 120 },
  { id: 'responses_50', title: 'Машина откликов', description: '50 откликов отправлено', emoji: '🤖', xp: 400 },
  { id: 'saved_5', title: 'Куратор заказов', description: 'Сохранить 5 хороших заказов', emoji: '🔖', xp: 90 },
  { id: 'first_reply', title: 'Есть ответ', description: 'Получить первый ответ на отклик', emoji: '✅', xp: 130 },
  { id: 'deadline_set', title: 'Под контролем', description: 'Поставить дедлайн сохраненному заказу', emoji: '⏱️', xp: 80 },
  { id: 'note_added', title: 'С контекстом', description: 'Добавить заметку к заказу', emoji: '📝', xp: 60 },
  { id: 'foreign_filter', title: 'Глобальный поиск', description: 'Включить фильтр иностранных заказов', emoji: '🌐', xp: 80 },
  { id: 'fair_player', title: 'Честная игра', description: '5 откликов с осознанной ценой', emoji: '🛡️', xp: 200 },
  { id: 'level_up_pro', title: 'Профи в деле', description: 'Достичь уровня Профи', emoji: '🎯', xp: 300 },
  { id: 'hot_catch', title: 'Горячая добыча', description: 'Откликнуться на HOT-заказ за 5 минут', emoji: '🌶️', xp: 100 },
  { id: 'night_owl', title: 'Ночной монтажёр', description: 'Активность после полуночи', emoji: '🌙', xp: 60 },
  { id: 'portfolio', title: 'Витрина', description: 'Заполнить портфолио', emoji: '🖼️', xp: 90 },
]

const ACHIEVEMENT_SERIES = [
  { prefix: 'resp', title: 'Отклики', description: 'Отправлять отклики с осознанной ценой', emoji: '✉️', xp: 20 },
  { prefix: 'save', title: 'Сохранения', description: 'Собирать хорошие заказы в избранном', emoji: '🔖', xp: 18 },
  { prefix: 'streak', title: 'Серия дней', description: 'Возвращаться в KantHUB каждый день', emoji: '🔥', xp: 24 },
  { prefix: 'budget', title: 'Бюджеты', description: 'Работать с честными бюджетами', emoji: '💎', xp: 26 },
  { prefix: 'source', title: 'Источники', description: 'Находить заказы из разных источников', emoji: '📡', xp: 22 },
  { prefix: 'niche', title: 'Ниши', description: 'Открывать разные ниши видеомонтажа', emoji: '🎞️', xp: 21 },
  { prefix: 'quality', title: 'Качество', description: 'Выбирать заказы с высоким шансом ответа', emoji: '✅', xp: 25 },
]

const GENERATED_ACHIEVEMENTS: Achievement[] = Array.from({ length: 84 }, (_, index) => {
  const series = ACHIEVEMENT_SERIES[index % ACHIEVEMENT_SERIES.length]
  const level = Math.floor(index / ACHIEVEMENT_SERIES.length) + 1
  return {
    id: `${series.prefix}_${level}`,
    title: `${series.title} ${level}`,
    description: `${series.description}. Ранг ${level}.`,
    emoji: series.emoji,
    xp: series.xp + level * 6,
  }
})

export const ACHIEVEMENTS: Achievement[] = [...CORE_ACHIEVEMENTS, ...GENERATED_ACHIEVEMENTS].slice(0, 100)

// ===== Лидерборд =====
export interface LeaderboardEntry {
  id: string
  name: string
  handle: string
  level: number
  xp: number
  streak: number
  tier: string
}

export const LEADERBOARD: LeaderboardEntry[] = []

// ===== XP за действия =====
export const XP_REWARDS = {
  sendResponse: 25,
  dailyLogin: 15,
  saveOrder: 5,
  fairBudget: 10,
  completeProfile: 90,
  completeOrder: 60,
}

/** Сколько XP нужно, чтобы достичь уровня n (квадратичный рост) */
export const xpForLevel = (level: number): number => Math.floor(100 * Math.pow(level, 1.5))

export function levelFromXp(xp: number): { level: number; current: number; needed: number; progress: number } {
  let level = 1
  while (xp >= xpForLevel(level + 1)) level++
  const base = xpForLevel(level)
  const next = xpForLevel(level + 1)
  const current = xp - base
  const needed = next - base
  return { level, current, needed, progress: Math.min(1, current / needed) }
}

// ===== Единая система очков Арены (по выполненным заказам) =====
export const POINTS_PER_ORDER = 100

/** Бонус к очкам за стрик: +2% за день, максимум +50%. */
export function streakBonus(streak: number): number {
  return Math.min(Math.max(0, streak || 0) * 0.02, 0.5)
}

/** Очки = выполненные заказы × 100 × (1 + бонус стрика). */
export function scoreFrom(completed: number, streak: number): number {
  return Math.round(Math.max(0, completed || 0) * POINTS_PER_ORDER * (1 + streakBonus(streak)))
}

/** Уровень и прогресс по очкам Арены. */
export function levelFromScore(score: number) {
  return levelFromXp(score)
}

// ===== Темы оформления, открываются по уровню =====
export interface BgTheme {
  id: string
  name: string
  accent: string
  minLevel: number
}

export const BG_THEMES: BgTheme[] = [
  { id: 'kant', name: 'KantHUB', accent: '#7c4dff', minLevel: 1 },
  { id: 'aurora', name: 'Aurora', accent: '#22d3ee', minLevel: 3 },
  { id: 'ember', name: 'Ember', accent: '#fb7185', minLevel: 5 },
  { id: 'lime', name: 'Lime', accent: '#34d399', minLevel: 8 },
  { id: 'gold', name: 'Gold', accent: '#fbbf24', minLevel: 12 },
  { id: 'ice', name: 'Ice', accent: '#60a5fa', minLevel: 16 },
]
