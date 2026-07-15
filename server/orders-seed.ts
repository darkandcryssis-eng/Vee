// ============================================================
//  Fallback-лента заказов
//  Используется, только когда живой парсер t.me/бирж вернул ПУСТО
//  (например, Telegram недоступен с хоста и не задан OUTBOUND_PROXY).
//  Как только парсер снова достаёт реальные заказы — они полностью
//  вытесняют этот сид. Отключается переменной окружения ORDERS_NO_FALLBACK=1.
// ============================================================
import type { BackendOrder } from './orders'

interface SeedInput {
  id: string
  title: string
  description: string
  budget: number
  tier: BackendOrder['tier']
  exchangeId: string
  customerName: string
  niche: string
  tags: string[]
  postedMinutesAgo: number
  deadlineDays: number
  responses: number
  language?: BackendOrder['language']
  currency?: BackendOrder['currency']
  originalBudget?: number
  hot?: boolean
}

const RAW: SeedInput[] = [
  {
    id: 'seed-reels-beauty',
    title: 'Нужен монтажёр Reels для бьюти-блога, 8 роликов в неделю',
    description:
      'Ищем монтажёра для женского бьюти-блога в Instagram и TikTok. 8 вертикальных роликов в неделю по 20–40 секунд: динамичные склейки, трендовые переходы, субтитры, лёгкий цветокор. Материал снимаем на телефон, скидываем в облако. Постоянное сотрудничество, оплата еженедельно.',
    budget: 24000,
    tier: 'novice',
    exchangeId: 'tg-reelstinder',
    customerName: 'Reels Tinder',
    niche: 'Reels / Shorts',
    tags: ['reels', 'монтаж', 'субтитры'],
    postedMinutesAgo: 12,
    deadlineDays: 5,
    responses: 3,
    hot: true,
  },
  {
    id: 'seed-youtube-tech',
    title: 'Монтажёр на YouTube-канал про технологии (длинные видео 12–18 мин)',
    description:
      'Требуется монтажёр видео для технологического YouTube-канала. 2 ролика в неделю по 12–18 минут: чистка речи, джамп-каты, b-roll, инфографика, оформление, звук. Нужен опыт в Premiere Pro или DaVinci. Пришлите портфолио и примерные сроки на один ролик.',
    budget: 15000,
    tier: 'master',
    exchangeId: 'tg-videojobs',
    customerName: 'Video Jobs',
    niche: 'YouTube',
    tags: ['монтаж', 'видео', 'premiere'],
    postedMinutesAgo: 34,
    deadlineDays: 4,
    responses: 6,
  },
  {
    id: 'seed-motion-promo',
    title: 'Моушн-дизайнер для промо-ролика мобильного приложения',
    description:
      'Нужен моушн-дизайнер на промо-ролик приложения, 30–45 секунд, After Effects. Есть готовый сценарий и брендбук, часть графики предоставим. Требуется анимация интерфейса, инфографика, аккуратный саунд-дизайн. Сложный уровень, ищем опытного специалиста.',
    budget: 45000,
    tier: 'master',
    exchangeId: 'tg-motionhunter',
    customerName: 'Motion Hunter',
    niche: 'Motion Design',
    tags: ['моушн', 'motion', 'after effects', 'анимация'],
    postedMinutesAgo: 58,
    deadlineDays: 7,
    responses: 4,
    hot: true,
  },
  {
    id: 'seed-shorts-gaming',
    title: 'Ищу монтажёра Shorts для игрового канала',
    description:
      'Игровой YouTube-канал ищет монтажёра коротких роликов (Shorts) из записей стримов. Нарезка лучших моментов, динамичные субтитры, звуковые акценты, зумы. 10–15 шортсов в неделю. Опыт с геймплеем приветствуется. Оплата за пакет.',
    budget: 18000,
    tier: 'novice',
    exchangeId: 'tg-reelsjob',
    customerName: 'Reels Job',
    niche: 'Gaming',
    tags: ['shorts', 'нарезка', 'монтаж'],
    postedMinutesAgo: 76,
    deadlineDays: 6,
    responses: 5,
  },
  {
    id: 'seed-montage-course',
    title: 'Монтаж онлайн-уроков для образовательной платформы',
    description:
      'Требуется монтажёр для образовательного проекта: собрать уроки из записей вебинаров, чистка, вставка слайдов и подписей, оформление интро/аутро по шаблону. Объём 20+ уроков, работа на несколько недель. Нужны аккуратность и соблюдение сроков.',
    budget: 32000,
    tier: 'novice',
    exchangeId: 'tg-montajzakazy',
    customerName: 'Заказы Монтаж',
    niche: 'Video Editing',
    tags: ['монтаж', 'видео', 'постобработка'],
    postedMinutesAgo: 95,
    deadlineDays: 9,
    responses: 2,
  },
  {
    id: 'seed-wedding',
    title: 'Свадебный монтаж: highlight-ролик 4–5 минут',
    description:
      'Нужен монтажёр для свадебного видео. Из отснятого материала (2 камеры, ~2 часа) собрать эмоциональный highlight на 4–5 минут: цветокор, синхрон под музыку, плавные переходы. Материал в 4K. Ищем человека со вкусом и опытом в свадебном монтаже.',
    budget: 20000,
    tier: 'master',
    exchangeId: 'tg-cgfreelance',
    customerName: 'CG Freelance',
    niche: 'Wedding',
    tags: ['монтаж', 'цветокор', 'видео'],
    postedMinutesAgo: 128,
    deadlineDays: 8,
    responses: 3,
  },
  {
    id: 'seed-kwork-reels-food',
    title: 'Рилсмейкер для сети кофеен — 12 роликов в месяц',
    description:
      'Сеть кофеен ищет рилсмейкера на постоянку. 12 роликов в месяц: атмосферные вертикальные видео, трендовые звуки, динамичный монтаж, текстовые плашки в фирменном стиле. Съёмку берём на себя, нужен монтаж и упаковка. Стабильная ежемесячная оплата.',
    budget: 30000,
    tier: 'novice',
    exchangeId: 'kwork',
    customerName: 'Kwork',
    niche: 'Reels / Shorts',
    tags: ['reels', 'рилсмейкер', 'монтаж'],
    postedMinutesAgo: 150,
    deadlineDays: 10,
    responses: 7,
  },
  {
    id: 'seed-color-grade',
    title: 'Цветокор короткометражного фильма в DaVinci Resolve',
    description:
      'Требуется колорист для цветокоррекции короткометражки (~14 минут). Съёмка в LOG, есть референсы по грейдингу. Нужен опытный специалист в DaVinci Resolve, понимание работы с нодами и match между планами. Пришлите примеры работ.',
    budget: 40000,
    tier: 'master',
    exchangeId: 'tg-kinomastery',
    customerName: 'Кино | Мастер',
    niche: 'Video Editing',
    tags: ['цветокор', 'колорист', 'davinci'],
    postedMinutesAgo: 180,
    deadlineDays: 7,
    responses: 1,
  },
  {
    id: 'seed-hh-smm',
    title: 'Видеомонтажёр в SMM-агентство (удалённо, part-time)',
    description:
      'SMM-агентство ищет видеомонтажёра на удалёнку. Монтаж Reels и коротких роликов для клиентов из разных ниш, 15–20 видео в неделю. Нужны скорость, чувство ритма и аккуратные субтитры. Оформление даём в виде готовых шаблонов. Гибкий график.',
    budget: 50000,
    tier: 'novice',
    exchangeId: 'hh',
    customerName: 'hh.ru',
    niche: 'Reels / Shorts',
    tags: ['монтаж', 'reels', 'видеомонтажёр'],
    postedMinutesAgo: 210,
    deadlineDays: 12,
    responses: 9,
  },
  {
    id: 'seed-podcast',
    title: 'Монтаж подкаста: видеоверсия + нарезки для соцсетей',
    description:
      'Нужен монтажёр для видеоподкаста. Из записи на 3 камеры собрать выпуск (~40 мин): переключение планов, чистка звука, субтитры. Плюс 5–6 вертикальных нарезок под Reels/Shorts из каждого выпуска. Выпуск раз в неделю, ищем на постоянку.',
    budget: 22000,
    tier: 'novice',
    exchangeId: 'tg-editorsvideo',
    customerName: 'Монтажёры/Рилс',
    niche: 'YouTube',
    tags: ['монтаж', 'нарезка', 'субтитры'],
    postedMinutesAgo: 245,
    deadlineDays: 5,
    responses: 4,
  },
  {
    id: 'seed-vfx',
    title: 'VFX-художник: чистка фона и трекинг для рекламного ролика',
    description:
      'Для рекламного ролика нужен VFX-специалист: удаление лишних объектов, ротоскопинг, трекинг и композитинг графики. Материал 4K, 25 секунд финального хронометража. Требуется опыт в After Effects/Nuke. Сложный уровень, оплата по договорённости за проект.',
    budget: 55000,
    tier: 'master',
    exchangeId: 'tg-cgworker',
    customerName: 'CG Worker',
    niche: 'Motion Design',
    tags: ['vfx', 'трекинг', 'композит', 'after effects'],
    postedMinutesAgo: 300,
    deadlineDays: 9,
    responses: 2,
  },
  {
    id: 'seed-en-editor',
    title: 'Video editor for a US-based fitness YouTube channel',
    description:
      'Looking for a video editor for a fitness YouTube channel. 2 long-form videos per week (10–15 min): cutting, b-roll, captions, sound design, thumbnails optional. Fluent understanding of retention editing required. Please share your portfolio and rate per video.',
    budget: 47500,
    tier: 'master',
    exchangeId: 'tg-videoorders',
    customerName: 'Video Orders',
    niche: 'YouTube',
    tags: ['video editor', 'editing', 'video'],
    postedMinutesAgo: 360,
    deadlineDays: 6,
    responses: 5,
    language: 'en',
    currency: 'USD',
    originalBudget: 500,
  },
  {
    id: 'seed-infographics',
    title: 'Моушн-инфографика для корпоративной презентации',
    description:
      'Требуется моушн-дизайнер для анимированной инфографики к корпоративному ролику (~90 секунд). Есть слайды и данные, нужно оживить графики и цифры, выдержать фирменный стиль. After Effects. Ищем аккуратного специалиста с чувством композиции.',
    budget: 28000,
    tier: 'master',
    exchangeId: 'tg-searcheditor',
    customerName: 'Search Editor',
    niche: 'Motion Design',
    tags: ['моушн', 'инфографик', 'анимация', 'motion'],
    postedMinutesAgo: 420,
    deadlineDays: 7,
    responses: 3,
  },
  {
    id: 'seed-tiktok-store',
    title: 'Монтажёр вертикальных видео для интернет-магазина одежды',
    description:
      'Онлайн-магазин одежды ищет монтажёра вертикальных роликов для TikTok и Reels. Распаковки, образы, тренды — 20 роликов в неделю. Динамичный монтаж, субтитры, музыкальные акценты. Материал предоставляем. Постоянное сотрудничество, оплата за пакет.',
    budget: 26000,
    tier: 'novice',
    exchangeId: 'tg-prodjob',
    customerName: 'ProdJob',
    niche: 'Reels / Shorts',
    tags: ['reels', 'tiktok', 'монтаж', 'субтитры'],
    postedMinutesAgo: 30,
    deadlineDays: 5,
    responses: 6,
    hot: true,
  },
  {
    id: 'seed-clips-blogger',
    title: 'Нарезка Shorts из длинных видео блогера-миллионника',
    description:
      'Блогеру нужен монтажёр для нарезки Shorts и Reels из длинных роликов. 15 коротких видео в неделю: найти вирусные моменты, вертикальный кадр, субтитры, ретеншн-монтаж. Важны насмотренность и скорость. Долгосрочно, растущий бюджет при результате.',
    budget: 35000,
    tier: 'novice',
    exchangeId: 'tg-getjob',
    customerName: 'GetJob',
    niche: 'Reels / Shorts',
    tags: ['shorts', 'нарезка', 'reels', 'монтаж'],
    postedMinutesAgo: 68,
    deadlineDays: 6,
    responses: 8,
  },
  {
    id: 'seed-event-aftermovie',
    title: 'Aftermovie с конференции — монтаж 3-минутного ролика',
    description:
      'Нужен монтажёр для aftermovie с бизнес-конференции. Из отснятого материала (несколько камер, интервью, атмосфера) собрать энергичный ролик на 3 минуты под музыку: динамика, цветокор, титры со спикерами. Материал в Full HD. Дедлайн — неделя.',
    budget: 33000,
    tier: 'master',
    exchangeId: 'tg-mediajobs',
    customerName: 'Media Jobs',
    niche: 'Video Editing',
    tags: ['монтаж', 'цветокор', 'видео'],
    postedMinutesAgo: 110,
    deadlineDays: 7,
    responses: 3,
  },
]

const TIER_MIN: Record<BackendOrder['tier'], number> = { novice: 1500, master: 12000 }

/** Готовый список фолбэк-заказов в форме BackendOrder (с вычисленными полями). */
export const ORDERS_SEED: BackendOrder[] = RAW.map((raw, index) => {
  const currency = raw.currency ?? 'RUB'
  const marketFloor = Math.round(Math.max(TIER_MIN[raw.tier], raw.budget * 0.72) / 100) * 100
  return {
    id: raw.id,
    title: raw.title,
    description: raw.description,
    budget: raw.budget,
    currency,
    originalBudget: raw.originalBudget,
    tier: raw.tier,
    exchangeId: raw.exchangeId,
    tags: raw.tags.slice(0, 4),
    postedMinutesAgo: raw.postedMinutesAgo,
    deadlineDays: raw.deadlineDays,
    responses: raw.responses,
    customerRating: 4.4 + (index % 6) / 10,
    customerName: raw.customerName,
    verified: true,
    url: '',
    language: raw.language ?? 'ru',
    niche: raw.niche,
    marketFloor,
    responseRate: 0.16 + (index % 5) * 0.03,
    hot: raw.hot ?? false,
  }
})
