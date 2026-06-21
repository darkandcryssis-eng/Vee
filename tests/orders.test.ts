import { describe, it, expect } from 'vitest'
import {
  extractBudget,
  detectTier,
  detectNiche,
  detectLanguage,
  isVideoText,
  isOrderIntent,
  isSpam,
  buildTitle,
  dedupeOrders,
  htmlToText,
  decodeEntities,
  type BackendOrder,
} from '../server/orders'

describe('extractBudget', () => {
  it('парсит «к»-формат', () => {
    expect(extractBudget('Оплата 5к за ролик')).toBe(5000)
    expect(extractBudget('бюджет 5-8к')).toBe(8000)
  })
  it('парсит рубли с валютой', () => {
    expect(extractBudget('Заплачу 5000 ₽')).toBe(5000)
    expect(extractBudget('от 5 000 до 8 000 руб')).toBe(8000)
  })
  it('парсит «от N»', () => {
    expect(extractBudget('оплата от 12000')).toBe(12000)
  })
  it('конвертирует доллары', () => {
    expect(extractBudget('pay $100')).toBe(9500)
  })
  it('возвращает 0, если бюджета нет', () => {
    expect(extractBudget('нужен монтажёр на ролик')).toBe(0)
  })
})

describe('классификация заказа', () => {
  it('определяет уровень', () => {
    // Только два уровня: «Мастер» (сложный продакшн/графика) и «Новичок» (всё остальное).
    expect(detectTier('нужен VFX и композитинг для продакшна')).toBe('master')
    expect(detectTier('motion дизайн в after effects')).toBe('master')
    expect(detectTier('цветокор и 3d анимация')).toBe('master')
    expect(detectTier('монтаж reels для тиктока')).toBe('novice')
    expect(detectTier('нужны субтитры к ролику')).toBe('novice')
    expect(detectTier('простая нарезка видео')).toBe('novice')
    expect(detectTier('нужен монтаж ролика')).toBe('novice')
  })
  it('определяет нишу', () => {
    expect(detectNiche('нужен монтаж reels')).toBe('Reels / Shorts')
    expect(detectNiche('motion графика')).toBe('Motion Design')
    expect(detectNiche('видео для youtube')).toBe('YouTube')
  })
  it('определяет язык', () => {
    expect(detectLanguage('нужен монтажёр')).toBe('ru')
    expect(detectLanguage('need a video editor')).toBe('en')
  })
})

describe('фильтры релевантности', () => {
  it('распознаёт видеотематику', () => {
    expect(isVideoText('Ищем монтажёра для Reels')).toBe(true)
    expect(isVideoText('Продам велосипед')).toBe(false)
  })
  it('распознаёт намерение заказа', () => {
    expect(isOrderIntent('Нужен монтажёр, оплата 5000 ₽')).toBe(true)
    expect(isOrderIntent('Меня зовут Аня, ищу работу монтажёром')).toBe(false)
  })
  it('отсекает спам', () => {
    expect(isSpam('Розыгрыш призов, крипта и casino')).toBe(true)
    expect(isSpam('Нужен монтаж ролика за 5000р')).toBe(false)
  })
})

describe('нормализация', () => {
  it('строит заголовок из первой строки', () => {
    expect(buildTitle('Нужен монтажёр\nподробности ниже')).toBe('Нужен монтажёр')
    const long = 'a'.repeat(120)
    expect(buildTitle(long).length).toBeLessThanOrEqual(91)
  })
  it('декодирует html-сущности', () => {
    expect(decodeEntities('5&nbsp;000&amp;₽')).toBe('5 000&₽')
  })
  it('превращает html в текст', () => {
    expect(htmlToText('<p>Нужен <b>монтаж</b></p>')).toBe('Нужен монтаж')
  })
})

describe('dedupeOrders', () => {
  it('убирает дубли по id и заголовку', () => {
    const base: BackendOrder = {
      id: 'a',
      title: 'Монтаж ролика',
      description: '',
      budget: 5000,
      currency: 'RUB',
      tier: 'pro',
      exchangeId: 'tg-vktvru',
      tags: [],
      postedMinutesAgo: 10,
      deadlineDays: 3,
      responses: 0,
      customerRating: 4.5,
      customerName: 'x',
      verified: true,
      url: 'https://t.me/x/1',
      language: 'ru',
      niche: 'Video Editing',
    }
    const list: BackendOrder[] = [
      base,
      { ...base, id: 'a', url: 'https://t.me/x/1' }, // дубль по id
      { ...base, id: 'b', title: 'Монтаж ролика' }, // дубль по заголовку
      { ...base, id: 'c', title: 'Совсем другой заказ на анимацию' },
    ]
    const result = dedupeOrders(list)
    expect(result).toHaveLength(2)
    expect(result.map((o) => o.id)).toEqual(['a', 'c'])
  })
})
