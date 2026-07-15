import { describe, it, expect } from 'vitest'
import {
  extractBudget,
  detectTier,
  detectNiche,
  detectLanguage,
  isVideoText,
  isOrderIntent,
  isSpam,
  applyNeuroVerdict,
  buildTitle,
  dedupeOrders,
  htmlToText,
  decodeEntities,
  type BackendOrder,
} from '../server/orders'
import { analyzeMarketFloor, type Order } from '../src/data/catalog'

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
    expect(extractBudget('pay $350-700')).toBe(66500)
  })
  it('предпочитает рубли, если рядом есть долларовый эквивалент', () => {
    expect(extractBudget('part-time / full-time | 30 000 - 60 000 руб ($350-700)')).toBe(60000)
  })
  it('не путает аудиторию с бюджетом', () => {
    expect(extractBudget('ищу монтажёра для канала от 58 000 подписчиков, оплата 20 000 ₽')).toBe(20000)
    expect(extractBudget('нужен монтаж для блога от 58 000 подписчиков')).toBe(0)
    expect(extractBudget('ее социальные сети: 500к подписчиков в тик токе, 3к в инсте, в ютубе 30к, в телеге 2к, база в 500 человек')).toBe(0)
    expect(extractBudget('вакансия для тех, кто хочет делать контент для 250k+ аудитории')).toBe(0)
    expect(extractBudget('вакансия для тех, кто хочет делать контент для 250к+ аудитории')).toBe(0)
    expect(extractBudget('аудитория 500 тысяч подписчиков, нужен монтаж роликов')).toBe(0)
    expect(extractBudget('охват 15-25 тысяч подписчиков, нужен монтаж')).toBe(0)
    expect(extractBudget('аудитория 250к, оплата 20 000 ₽')).toBe(20000)
    expect(extractBudget('соцсети 500 тыс подписчиков, бюджет 20 тысяч рублей')).toBe(20000)
    expect(extractBudget('в инсте 3к, бюджет 5к')).toBe(5000)
  })
  it('понимает бюджеты в тысячах', () => {
    expect(extractBudget('оплата 20 тысяч за ролик')).toBe(20000)
    expect(extractBudget('гонорар 15-25 тысяч рублей')).toBe(25000)
  })
  it('возвращает 0, если бюджета нет', () => {
    expect(extractBudget('нужен монтажёр на ролик')).toBe(0)
  })
})

describe('рыночная рекомендация', () => {
  const makeOrder = (patch: Partial<Order>): Order => ({
    id: 'o1',
    title: 'Заказ',
    description: '',
    budget: 0,
    currency: 'RUB',
    tier: 'novice',
    exchangeId: 'tg-vktvru',
    tags: [],
    postedMinutesAgo: 5,
    deadlineDays: 3,
    responses: 0,
    customerRating: 4.7,
    customerName: 'client',
    verified: true,
    url: 'https://t.me/test/1',
    language: 'ru',
    niche: 'Video Editing',
    ...patch,
  })

  it('поднимает рекомендацию для объёмных YouTube/подкаст заказов', () => {
    const order = makeOrder({
      title: 'Ищу монтажера длинных видео',
      description: 'Формат подкаст/шоу, материал 60 минут, нужен звук, цвет и субтитры.',
      niche: 'YouTube',
    })
    expect(analyzeMarketFloor(order, []).suggested).toBeGreaterThanOrEqual(20000)
  })

  it('оценивает пачку коротких роликов выше одиночного reels', () => {
    const order = makeOrder({
      title: 'Нужен монтаж 10 reels',
      description: 'Сделать 10 роликов до 30 секунд из готовых исходников.',
      niche: 'Reels / Shorts',
    })
    expect(analyzeMarketFloor(order, []).suggested).toBeGreaterThanOrEqual(10000)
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
    expect(isOrderIntent('Нужен видеограф на съёмку, только исходники, без монтажа')).toBe(false)
    expect(isOrderIntent('11.07 #Аниматор на детский праздник, костюм Куроми, 7000₽')).toBe(false)
    expect(isOrderIntent('Ищем диктора на озвучку серии роликов для YouTube')).toBe(false)
    expect(isOrderIntent('Нужно автоматизировать процесс создания видео: бот, Kling, Grok, папки с фото')).toBe(false)
    expect(isOrderIntent('Нужен SMM-специалист, сторис и карусели, рилсы делать не нужно')).toBe(false)
    expect(isOrderIntent('Ищем head of marketing: стратегия, медиаплан, блогеры, рекламные кампании, бюджет $7000')).toBe(false)
    expect(isOrderIntent('Требуется SMM-специалист: вести Telegram, писать посты, адаптировать Threads, SEO, бюджет 60 000 руб')).toBe(false)
    expect(isOrderIntent('Требуется SMM-специалист: стратегия, Reels, навыки монтажа CapCut и Premiere, запуск рекламы')).toBe(false)
    expect(isOrderIntent('SMM-специалист: писать сценарии для Reels, подготавливать ТЗ для монтажёра. Монтаж видео в обязанности не входит')).toBe(false)
    expect(isOrderIntent('Требуется SMM-специалист: снимать и монтировать reels, монтаж видео, оплата 50 000 ₽')).toBe(true)
    expect(isOrderIntent('Вакансия: AI character designer, генерировать персонажей и визуальные сцены в Midjourney')).toBe(false)
    expect(isOrderIntent('Sales Manager / SDR: искать клиентов для CGI/VFX студии, аутричить в LinkedIn и вести сделки')).toBe(false)
    expect(isOrderIntent('Нужен монтаж и озвучка ролика для YouTube')).toBe(true)
  })
  it('отсекает спам', () => {
    expect(isSpam('Розыгрыш призов, крипта и casino')).toBe(true)
    expect(isSpam('Нужен монтаж ролика за 5000р')).toBe(false)
  })
})

describe('нейро-фильтр заказов', () => {
  const makeBackendOrder = (patch: Partial<BackendOrder>): BackendOrder => ({
    id: 'n1',
    title: 'Ищем монтажёра Reels',
    description: 'Нужно смонтировать 5 вертикальных роликов, добавить субтитры и динамичные склейки.',
    budget: 15000,
    currency: 'RUB',
    tier: 'novice',
    exchangeId: 'tg-test',
    tags: ['монтаж'],
    postedMinutesAgo: 10,
    deadlineDays: 3,
    responses: 0,
    customerRating: 4.6,
    customerName: 'client',
    verified: true,
    url: 'https://t.me/test/1',
    language: 'ru',
    niche: 'Reels / Shorts',
    marketFloor: 9000,
    ...patch,
  })

  it('не удаляет сильный монтажный заказ, даже если AI ошибочно вернул job=false', () => {
    const order = makeBackendOrder({})
    expect(applyNeuroVerdict(order, { job: false, price: 0 })).toBe(true)
  })

  it('удаляет явную самопрезентацию, если AI пометил её как мусор', () => {
    const order = makeBackendOrder({
      title: 'Я монтажёр, ищу работу',
      description: 'Моё портфолио, мои работы, готов взять заказы.',
      budget: 0,
      marketFloor: 0,
    })
    expect(applyNeuroVerdict(order, { job: false, price: 0 })).toBe(false)
  })

  it('не применяет AI-цену, если она совпала с аудиторией, а не с оплатой', () => {
    const order = makeBackendOrder({
      title: 'Нужен монтаж контента для 250к аудитории',
      description: 'Аудитория 250к подписчиков, реальная оплата 20 000 ₽.',
      budget: 20000,
      marketFloor: 12000,
    })
    expect(applyNeuroVerdict(order, { job: true, price: 250000 })).toBe(true)
    expect(order.marketFloor).toBe(12000)
  })

  it('применяет нормальную AI-рекомендацию по цене', () => {
    const order = makeBackendOrder({ marketFloor: 9000 })
    expect(applyNeuroVerdict(order, { job: true, price: 18000 })).toBe(true)
    expect(order.marketFloor).toBe(18000)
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
