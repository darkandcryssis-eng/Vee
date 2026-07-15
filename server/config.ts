import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
export const PROJECT_ROOT = path.join(here, '..')

/** Минимальный загрузчик .env / .env.local без внешних зависимостей. */
function loadEnvFiles() {
  for (const name of ['.env', '.env.local']) {
    const file = path.join(PROJECT_ROOT, name)
    if (!fs.existsSync(file)) continue
    const content = fs.readFileSync(file, 'utf8')
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim()
      if (!line || line.startsWith('#')) continue
      const eq = line.indexOf('=')
      if (eq === -1) continue
      const key = line.slice(0, eq).trim()
      const value = line.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '')
      if (!(key in process.env)) process.env[key] = value
    }
  }
}

loadEnvFiles()

export const IS_PRODUCTION = process.env.NODE_ENV === 'production'

/** Токен бота читаем динамически (а не «запекаем» в константу), чтобы он подхватывался без пересборки. */
export function getBotToken(): string {
  return (process.env.TELEGRAM_BOT_TOKEN ?? '').trim()
}

export const PORT = Number(process.env.PORT ?? 8787)

/**
 * Прокси для ИСХОДЯЩИХ запросов к Telegram (api.telegram.org / t.me), если они
 * заблокированы у провайдера. Поддерживается HTTP(S)-прокси, напр.:
 *   TELEGRAM_PROXY=http://127.0.0.1:8080
 * Если не задан — запросы идут напрямую (нужен доступ к Telegram или VPN).
 */
export const OUTBOUND_PROXY = (
  process.env.TELEGRAM_PROXY ||
  process.env.HTTPS_PROXY ||
  process.env.ALL_PROXY ||
  ''
).trim()

/**
 * Публичный HTTPS-адрес Mini App (например, https://kanthub.example.com).
 * Telegram открывает Mini App только по HTTPS. Для локального теста используйте
 * туннель (cloudflared / ngrok) и пропишите его сюда либо в .env.local.
 */
export const PUBLIC_URL = (process.env.PUBLIC_URL ?? '').trim().replace(/\/$/, '')

/** Свежесть initData: подпись Telegram считаем валидной не дольше суток. */
export const INIT_DATA_MAX_AGE_SEC = Number(process.env.INIT_DATA_MAX_AGE_SEC ?? 24 * 60 * 60)

/** Время жизни сессионных токенов. */
export const SESSION_TTL_SEC = Number(process.env.SESSION_TTL_SEC ?? 12 * 60 * 60)

/** PIN: ограничение перебора. */
export const PIN_MAX_ATTEMPTS = Number(process.env.PIN_MAX_ATTEMPTS ?? 5)
export const PIN_LOCK_MS = Number(process.env.PIN_LOCK_MS ?? 5 * 60 * 1000)

/**
 * Dev-режим: разрешить вход без подписи Telegram (для разработки дизайна в обычном
 * браузере). В production строго запрещён.
 */
export const ALLOW_DEV_AUTH = !IS_PRODUCTION && process.env.DISABLE_DEV_AUTH !== '1'

// ============================================================
//  Kwork (закрытый мобильный API, вход под СВОИМ аккаунтом)
// ============================================================
// ВНИМАНИЕ: это неофициальный API. Запросы идут от имени твоего аккаунта,
// поэтому держим интервалы человеческими и при «Подтвердите что вы не робот»
// используем прокси (см. OUTBOUND_PROXY). Использование может конфликтовать с
// правилами Kwork — ответственность за это на владельце аккаунта.
export const KWORK_LOGIN = (process.env.KWORK_LOGIN ?? '').trim()
export const KWORK_PASSWORD = (process.env.KWORK_PASSWORD ?? '').trim()
/** Последние 4 цифры телефона аккаунта — нужны, когда Kwork отвечает error_code 192. */
export const KWORK_PHONE_LAST = (process.env.KWORK_PHONE_LAST ?? '').trim()
/** Список id рубрик через запятую для фильтра ленты. Пусто — берём всю биржу и фильтруем по ключевым словам. */
export const KWORK_CATEGORIES = (process.env.KWORK_CATEGORIES ?? '').trim()
/** Сколько страниц ленты «Биржи» опрашивать за один проход (бережём аккаунт от лишней нагрузки). */
export const KWORK_MAX_PAGES = Math.max(1, Number(process.env.KWORK_MAX_PAGES ?? 5))

// ============================================================
//  Блогеры (YouTube Data API v3) — лидген потенциальных клиентов
// ============================================================
// Официальный API Google. Ключ бесплатный: console.cloud.google.com →
// включить «YouTube Data API v3» → Credentials → API key. Квота 10 000 ед/день
// (поиск каналов стоит 100 ед). Кладётся в .env.local как YOUTUBE_API_KEY=...
export const YOUTUBE_API_KEY = (process.env.YOUTUBE_API_KEY ?? '').trim()
/** Нижняя/верхняя граница подписчиков: ищем тех, кому реально нужен монтажёр-фрилансер. */
export const BLOGGER_MIN_SUBS = Math.max(0, Number(process.env.BLOGGER_MIN_SUBS ?? 1000))
export const BLOGGER_MAX_SUBS = Math.max(BLOGGER_MIN_SUBS, Number(process.env.BLOGGER_MAX_SUBS ?? 500000))
export function bloggersConfigured(): boolean {
  return !!YOUTUBE_API_KEY
}

// ============================================================
//  Нейро-озвучка (TTS через аудио-модель OpenAI у провайдера ZvenoAI)
// ============================================================
/** Модель синтеза речи. GPT Audio Mini — живой голос, дёшево. Меняется без пересборки. */
export const NEURO_TTS_MODEL = (process.env.NEURO_TTS_MODEL ?? 'openai/gpt-audio-mini').trim()
/** Голос OpenAI-аудио: alloy, echo, fable, onyx, nova, shimmer и т.п. */
export const NEURO_TTS_VOICE = (process.env.NEURO_TTS_VOICE ?? 'alloy').trim()

// ---- Yandex SpeechKit (рекомендуемая озвучка для РФ: рублёвая, живой русский голос) ----
/** API-ключ сервисного аккаунта Yandex Cloud с ролью ai.speechkit-tts.user. */
export const YANDEX_TTS_API_KEY = (process.env.YANDEX_TTS_API_KEY ?? '').trim()
/** Голос: alena, filipp, jane, omazh, zahar, ermil (премиум-нейронные — alena/filipp). */
export const YANDEX_TTS_VOICE = (process.env.YANDEX_TTS_VOICE ?? 'alena').trim()
/** ID каталога Yandex Cloud (нужен для некоторых типов ключей; обычно можно не задавать). */
export const YANDEX_TTS_FOLDER = (process.env.YANDEX_TTS_FOLDER ?? '').trim()


export function kworkConfigured(): boolean {
  return !!KWORK_LOGIN && !!KWORK_PASSWORD
}

// ============================================================
//  Подписка (Tribute) — доступ к боту/рассылке/ленте только по подписке
// ============================================================
/** API-ключ Tribute (для проверки подписи вебхуков). Берётся в @Tribute → Dashboard → API. */
export const TRIBUTE_API_KEY = (process.env.TRIBUTE_API_KEY ?? '').trim()
/** Ссылка на оформление подписки в Tribute (её отдаём пользователю в боте и Mini App). */
export const TRIBUTE_SUBSCRIBE_URL = (process.env.TRIBUTE_SUBSCRIBE_URL ?? '').trim()
/** Ссылка на PRO-подписку (тариф с доступом к «Нейро»). */
export const TRIBUTE_PRO_SUBSCRIBE_URL = (process.env.TRIBUTE_PRO_SUBSCRIBE_URL ?? '').trim()
/** Отдельные ссылки на тарифы (если в Tribute заведены отдельные планы). Пусто — используем месячную. */
export const TRIBUTE_SUBSCRIBE_URL_2M = (process.env.TRIBUTE_SUBSCRIBE_URL_2M ?? '').trim()
export const TRIBUTE_SUBSCRIBE_URL_6M = (process.env.TRIBUTE_SUBSCRIBE_URL_6M ?? '').trim()
export const TRIBUTE_SUBSCRIBE_URL_YEAR = (process.env.TRIBUTE_SUBSCRIBE_URL_YEAR ?? '').trim()
/** Контакт поддержки (ссылка t.me/... или https) — кнопка «Поддержка» в боте. */
export const SUPPORT_URL = (process.env.SUPPORT_URL ?? '').trim()
/** Картинка-баннер для /start (https-URL). Если пусто — берём public/assets/start-banner.* при заданном PUBLIC_URL. */
export const START_BANNER_URL = (process.env.START_BANNER_URL ?? '').trim()
/** Набор кастомных эмодзи (имя из ссылки t.me/addemoji/<name>). */
export const KANT_EMOJI_SET = (process.env.KANT_EMOJI_SET ?? 'kantapp').trim()
/** Использовать кастомные эмодзи в сообщениях бота (нужен Telegram Premium у владельца бота). */
export const USE_CUSTOM_EMOJI = process.env.USE_CUSTOM_EMOJI !== '0'
/** Включена ли проверка подписки. По умолчанию включена; '0' — выключить (для отладки). */
export const SUBSCRIPTION_REQUIRED = process.env.SUBSCRIPTION_REQUIRED !== '0'
/** Telegram-id владельцев/админов — им доступ открыт без подписки. */
export const SUBSCRIPTION_OWNER_IDS = (process.env.SUBSCRIPTION_OWNER_IDS ?? '')
  .split(',')
  .map((value) => Number(value.trim()))
  .filter((value) => Number.isFinite(value) && value > 0)

/**
 * Закрытая беседа подписчиков. Бот (должен быть админом с правом банить)
 * убирает из неё пользователей, у кого закончилась подписка.
 * Формат: числовой chat_id супергруппы, напр. -1001234567890.
 */
export const SUBSCRIBER_GROUP_ID = (() => {
  const raw = (process.env.SUBSCRIBER_GROUP_ID ?? '').trim()
  const n = Number(raw)
  return raw && Number.isFinite(n) && n !== 0 ? n : 0
})()

/**
 * Обязательная подписка на Telegram-канал при запуске бота. Пользователь
 * должен состоять в этом канале, иначе бот показывает «шлюз» с кнопкой
 * подписки. Бот должен быть админом канала, чтобы getChatMember работал.
 * Формат: @username или числовой chat_id. Пусто — проверка отключена.
 */
export const REQUIRED_CHANNEL = (process.env.REQUIRED_CHANNEL ?? '@KantHUBik').trim()
/** Публичная ссылка на канал для кнопки «Подписаться». */
export const REQUIRED_CHANNEL_URL = (() => {
  const custom = (process.env.REQUIRED_CHANNEL_URL ?? '').trim()
  if (custom) return custom
  const ch = REQUIRED_CHANNEL
  if (!ch) return ''
  if (ch.startsWith('@')) return `https://t.me/${ch.slice(1)}`
  return ''
})()

export const DIST_DIR = path.join(PROJECT_ROOT, 'dist')
export const DATA_DIR = process.env.KANTHUB_DATA_DIR
  ? path.resolve(process.env.KANTHUB_DATA_DIR)
  : path.join(PROJECT_ROOT, '.kanthub-dev')

// ============================================================
//  Нейро (OpenAI-совместимый LLM: ZvenoAI / Novita / VseGPT и т.п.)
// ============================================================
/** API-ключ провайдера нейросети. */
export const NEURO_API_KEY = (process.env.NEURO_API_KEY ?? '').trim()
/** Базовый URL OpenAI-совместимого API (по умолчанию ZvenoAI). */
export const NEURO_BASE_URL = (process.env.NEURO_BASE_URL ?? 'https://api.zveno.ai/v1').trim().replace(/\/$/, '')
/** Имя модели у провайдера. По умолчанию — Gemini 2.5 Flash Lite (быстрая, стабильный JSON, хороший русский). */
export const NEURO_MODEL = (process.env.NEURO_MODEL ?? 'google/gemini-2.5-flash-lite').trim()
/** Включить LLM-фильтрацию заказов (расход токенов). По умолчанию выключено. */
export const NEURO_FILTER = process.env.NEURO_FILTER === '1'

export function neuroConfigured(): boolean {
  return !!NEURO_API_KEY
}
