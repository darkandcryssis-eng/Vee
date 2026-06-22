import { getBotToken, PUBLIC_URL, TRIBUTE_SUBSCRIBE_URL, SUPPORT_URL, START_BANNER_URL, PROJECT_ROOT, DIST_DIR, KANT_EMOJI_SET, USE_CUSTOM_EMOJI, SUBSCRIPTION_OWNER_IDS } from './config'
import fs from 'node:fs'
import path from 'node:path'
import { withProxy } from './net'
import { readDb, writeDb, updateDb, type AuthUser } from './db'
import { parseAllOrders, getLastParsedOrders, type BackendOrder } from './orders'
import { hasActiveSubscription } from './subscription'
import { loadKantEmoji, ce, ceId, customEmojiReady, coveredEmojis } from './emoji'

let webhookDeleted = false
let botLoopTimer: ReturnType<typeof setInterval> | null = null
let botPollBusy = false
let cachedUsername = ''

export async function tgApi<T = unknown>(
  method: string,
  params?: Record<string, unknown>,
  timeoutMs = 9000,
): Promise<T | null> {
  const token = getBotToken()
  if (!token) return null
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, withProxy({
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params ?? {}),
      signal: controller.signal,
    }))
    const json = (await response.json()) as { ok: boolean; result: T; description?: string; error_code?: number }
    if (!json.ok) {
      console.warn(`[bot] ${method} -> ${json.error_code ?? '?'} ${json.description ?? 'unknown error'}`)
      return null
    }
    return json.result
  } catch (error) {
    console.warn(`[bot] ${method} сетевая ошибка: ${(error as Error).message}`)
    return null
  } finally {
    clearTimeout(timer)
  }
}

export async function getBotUsername(): Promise<string> {
  if (cachedUsername) return cachedUsername
  const me = await tgApi<{ username: string }>('getMe')
  cachedUsername = me?.username ?? ''
  return cachedUsername
}

async function ensurePollingMode() {
  if (webhookDeleted || !getBotToken()) return
  await tgApi('deleteWebhook', { drop_pending_updates: false })
  webhookDeleted = true
}

export async function fetchTelegramAvatar(userId: number): Promise<string> {
  const photos = await tgApi<{ photos: { file_id: string }[][] }>('getUserProfilePhotos', { user_id: userId, limit: 1 })
  const fileId = photos?.photos?.[0]?.[0]?.file_id
  if (!fileId) return ''
  const file = await tgApi<{ file_path: string }>('getFile', { file_id: fileId })
  if (!file?.file_path) return ''
  try {
    const response = await fetch(`https://api.telegram.org/file/bot${getBotToken()}/${file.file_path}`, withProxy({}))
    if (!response.ok) return ''
    const bytes = Buffer.from(await response.arrayBuffer())
    const mime = file.file_path.endsWith('.png') ? 'image/png' : 'image/jpeg'
    return `data:${mime};base64,${bytes.toString('base64')}`
  } catch {
    return ''
  }
}

interface TgUpdate {
  update_id: number
  message?: {
    message_id?: number
    text?: string
    chat: { id: number }
    from?: { id: number; username?: string; first_name?: string }
  }
  callback_query?: {
    id: string
    data?: string
    from: { id: number; username?: string; first_name?: string }
    message?: { chat: { id: number } }
  }
}

interface InlineButton {
  text: string
  icon_custom_emoji_id?: string
  web_app?: { url: string }
  url?: string
  callback_data?: string
}

/**
 * Кнопка с кастом-эмодзи по смыслу: если набор загружен — ставит icon_custom_emoji_id
 * (Telegram показывает кастом-эмодзи перед текстом). Иначе — обычный эмодзи в тексте.
 */
function mkBtn(label: string, baseEmoji: string, action: Partial<InlineButton>): InlineButton {
  const id = ceId(baseEmoji)
  return id ? { text: label, icon_custom_emoji_id: id, ...action } : { text: `${baseEmoji} ${label}`, ...action }
}

function miniAppKeyboard() {
  if (!PUBLIC_URL) return undefined
  return { inline_keyboard: [[mkBtn('Открыть KantHUB', '👤', { web_app: { url: PUBLIC_URL } })]] }
}

/** Клавиатура с кнопкой оформления подписки в Tribute. */
function subscribeKeyboard() {
  if (!TRIBUTE_SUBSCRIBE_URL) return undefined
  return { inline_keyboard: [[mkBtn('Оформить подписку KantHUB', '🔑', { url: TRIBUTE_SUBSCRIBE_URL })]] }
}

/** Главная клавиатура /start: всегда содержит кнопки (даже если URL-ы не заданы). */
function startKeyboard(subscribed: boolean) {
  const rows: InlineButton[][] = []
  if (PUBLIC_URL) rows.push([mkBtn('Личный кабинет', '👤', { web_app: { url: PUBLIC_URL } })])

  const row2: InlineButton[] = []
  if (!subscribed) {
    row2.push(
      TRIBUTE_SUBSCRIBE_URL
        ? mkBtn('Подписка', '🔑', { url: TRIBUTE_SUBSCRIBE_URL })
        : mkBtn('Подписка', '🔑', { callback_data: 'subscribe' }),
    )
  }
  row2.push(
    SUPPORT_URL ? mkBtn('Поддержка', '🆘', { url: SUPPORT_URL }) : mkBtn('Поддержка', '🆘', { callback_data: 'support' }),
  )
  rows.push(row2)

  rows.push([
    mkBtn('Свежие заказы', '🗃', { callback_data: 'orders' }),
    mkBtn('Помощь', 'ℹ️', { callback_data: 'help' }),
  ])
  return { inline_keyboard: rows }
}

/** Локальный путь к файлу баннера /start (если есть). */
function startBannerFile(): string {
  for (const name of ['start-banner.png', 'start-banner.jpg', 'start-banner.jpeg']) {
    const inDist = path.join(DIST_DIR, 'assets', name)
    if (fs.existsSync(inDist)) return inDist
    const inPublic = path.join(PROJECT_ROOT, 'public', 'assets', name)
    if (fs.existsSync(inPublic)) return inPublic
  }
  return ''
}

/** Загружает фото-баннер ПРЯМО в Telegram (multipart) — не зависит от доступности PUBLIC_URL. */
async function sendPhotoUpload(
  chatId: number,
  filePath: string,
  caption: string,
  keyboard?: ReturnType<typeof startKeyboard>,
): Promise<boolean> {
  const token = getBotToken()
  if (!token) return false
  try {
    const bytes = fs.readFileSync(filePath)
    const ext = filePath.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg'
    const form = new FormData()
    form.set('chat_id', String(chatId))
    form.set('caption', caption)
    form.set('parse_mode', 'HTML')
    if (keyboard) form.set('reply_markup', JSON.stringify(keyboard))
    form.set('photo', new Blob([bytes], { type: ext }), path.basename(filePath))
    const response = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, withProxy({ method: 'POST', body: form }))
    const json = (await response.json()) as { ok: boolean; description?: string }
    if (!json.ok) console.warn(`[bot] sendPhoto(upload) -> ${json.description ?? 'error'}`)
    return json.ok
  } catch (error) {
    console.warn(`[bot] sendPhoto(upload) ошибка: ${(error as Error).message}`)
    return false
  }
}

/** Отправляет текст с кастом-эмодзи (HTML). При неудаче — фолбэк без parse_mode. */
async function sendRich(chatId: number, text: string, keyboard?: ReturnType<typeof startKeyboard> | ReturnType<typeof miniAppKeyboard>) {
  const res = await tgApi('sendMessage', { chat_id: chatId, text, parse_mode: 'HTML', reply_markup: keyboard })
  if (res) return res
  // HTML/кастом-эмодзи не прошли — последний фолбэк простым текстом.
  const plain = text.replace(/<tg-emoji[^>]*>(.*?)<\/tg-emoji>/g, '$1').replace(/<\/?[a-z][^>]*>/gi, '')
  return tgApi('sendMessage', { chat_id: chatId, text: plain, reply_markup: keyboard })
}

/** Отправляет красивое приветствие /start: фото-баннер с подписью и кнопками (или текст). */
async function sendStartCard(chatId: number, subscribed: boolean) {
  const keyboard = startKeyboard(subscribed)
  const caption = startCaption()

  // 1) Локальный файл — грузим прямо в Telegram (надёжно, не зависит от туннеля/PUBLIC_URL).
  const file = startBannerFile()
  if (file && (await sendPhotoUpload(chatId, file, caption, keyboard))) return

  // 2) Явный внешний URL баннера (если задан).
  if (START_BANNER_URL) {
    const ok = await tgApi('sendPhoto', {
      chat_id: chatId,
      photo: START_BANNER_URL,
      caption,
      parse_mode: 'HTML',
      reply_markup: keyboard,
    })
    if (ok) return
  }

  // 3) Фолбэк — текст с кнопками.
  await sendRich(chatId, caption, keyboard)
}

/** Текст приглашения к подписке с кастом-эмодзи по смыслу. */
function subscribeText(): string {
  return (
    `${ce('🔑')} Доступ к радару заказов и рассылке — по подписке KantHUB.\n\n` +
    'Подписка открывает: живую ленту заказов по монтажу со всех бирж и Telegram-каналов, ' +
    'мгновенные уведомления о новых заказах и анти-демпинг подсказки по цене.\n\n' +
    'Оформи подписку кнопкой ниже — доступ откроется автоматически.'
  )
}

/** Текст помощи с кастом-эмодзи по смыслу. */
function helpText(): string {
  return (
    'KantHUB ищет заказы по монтажу, Reels, анимации, motion и VFX и подсказывает честную цену.\n\n' +
    `${ce('🗃')} «Свежие заказы» — быстрая подборка\n` +
    `${ce('👤')} «Личный кабинет» — мини-приложение с фильтрами, избранным и аналитикой\n` +
    `${ce('🔑')} «Подписка» — доступ к ленте и уведомлениям`
  )
}

/** Подпись к баннеру /start с кастом-эмодзи по смыслу. */
function startCaption(): string {
  return (
    `${ce('✨')} <b>KantHUB</b> на связи.\n\n` +
    'Радар фриланс-заказов по видеомонтажу: Reels, Shorts, motion, VFX и цветокор со всех бирж и Telegram-каналов в одном окне.\n\n' +
    `${ce('⚡')} Живая лента заказов\n` +
    `${ce('💬')} Мгновенные уведомления о новых заказах\n` +
    `${ce('💡')} Анти-демпинг: подсказки честной цены\n\n` +
    'Открой личный кабинет кнопкой ниже.'
  )
}

function isCommand(text: string, command: string) {
  const value = text.trim().toLowerCase()
  return value === command || value === `/${command}` || value === `./${command}` || value.startsWith(`/${command} `)
}

function formatOrderDigest(orders: BackendOrder[]) {
  if (!orders.length) return 'Пока нет свежих заказов по монтажу. KantHUB продолжает сканировать источники.'
  return orders
    .slice(0, 5)
    .map((order, index) => {
      const budget = order.budget ? `${order.budget.toLocaleString('ru')} ₽` : 'бюджет не указан'
      return `${index + 1}. ${order.title}\n${budget} · ${order.customerName}\n${order.url}`
    })
    .join('\n\n')
}

/** Подборка свежих заказов с разнообразием: берём самые новые и каждый раз тасуем — повторное нажатие даёт другие. */
function freshDigest(orders: BackendOrder[]) {
  if (!orders.length) return formatOrderDigest(orders)
  const pool = [...orders].sort((a, b) => a.postedMinutesAgo - b.postedMinutesAgo).slice(0, 25)
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  return formatOrderDigest(pool)
}

/** Регистрирует/обновляет пользователя в локальной базе (вызывается ботом). */
async function upsertBotUser(message: NonNullable<TgUpdate['message']>): Promise<AuthUser | null> {
  if (!message.from) return null
  const existing = readDb().users.find((item) => item.telegramId === message.from!.id)
  const avatarUrl = existing?.avatarUrl || (await fetchTelegramAvatar(message.from.id).catch(() => ''))
  return updateDb((db) => {
    const index = db.users.findIndex((item) => item.telegramId === message.from!.id)
    const base: AuthUser = {
      telegramId: message.from!.id,
      username: message.from!.username ?? '',
      firstName: message.from!.first_name ?? '',
      chatId: message.chat.id,
      avatarUrl,
      createdAt: index >= 0 ? db.users[index].createdAt : Date.now(),
      lastLoginAt: Date.now(),
      pin: index >= 0 ? db.users[index].pin ?? null : null,
      biometricEnabled: index >= 0 ? db.users[index].biometricEnabled : false,
    }
    if (index >= 0) db.users[index] = { ...db.users[index], ...base }
    else db.users.push(base)
    return base
  })
}

async function handleBotMessage(update: TgUpdate) {
  const message = update.message
  if (!message?.text) return

  if (isCommand(message.text, 'start')) {
    const user = await upsertBotUser(message)
    // Стираем сообщение пользователя «/start», чтобы осталась только красивая карточка от бота.
    // (В личных чатах бот может удалять входящие сообщения.)
    if (message.message_id) {
      await tgApi('deleteMessage', { chat_id: message.chat.id, message_id: message.message_id })
    }
    await sendStartCard(message.chat.id, hasActiveSubscription(user))
    return
  }

  if (isCommand(message.text, 'subscribe')) {
    const user = await upsertBotUser(message)
    if (hasActiveSubscription(user)) {
      await sendRich(message.chat.id, '⭐ Подписка KantHUB уже активна. Открывай мини-приложение кнопкой ниже.', miniAppKeyboard())
    } else {
      await sendRich(message.chat.id, subscribeText(), subscribeKeyboard())
    }
    return
  }

  if (isCommand(message.text, 'orders')) {
    const user = await upsertBotUser(message)
    if (!hasActiveSubscription(user)) {
      await sendRich(message.chat.id, subscribeText(), subscribeKeyboard())
      return
    }
    const orders = await parseAllOrders()
    await tgApi('sendMessage', {
      chat_id: message.chat.id,
      text: `Свежие заказы KantHUB:\n\n${freshDigest(orders)}`,
      reply_markup: miniAppKeyboard(),
    })
    return
  }

  if (isCommand(message.text, 'id') || isCommand(message.text, 'myid')) {
    await upsertBotUser(message)
    // Только ID, без текста — удобно скопировать по тапу.
    await tgApi('sendMessage', {
      chat_id: message.chat.id,
      text: `<code>${message.from?.id ?? message.chat.id}</code>`,
      parse_mode: 'HTML',
    })
    return
  }

  if (isCommand(message.text, 'emojiset') && SUBSCRIPTION_OWNER_IDS.includes(message.from?.id ?? 0)) {
    const list = coveredEmojis()
    await tgApi('sendMessage', {
      chat_id: message.chat.id,
      text: customEmojiReady()
        ? `Кастом-эмодзи активны. Покрыто ${list.length}: ${list.join(' ')}`
        : 'Кастом-эмодзи не загружены (нужен Telegram Premium у владельца бота или проверь имя набора).',
    })
    return
  }

  if (isCommand(message.text, 'help')) {
    await sendRich(message.chat.id, helpText(), miniAppKeyboard())
    return
  }
}

/** Обработка нажатий на инлайн-кнопки /start. */
async function handleBotCallback(callback: NonNullable<TgUpdate['callback_query']>) {
  const data = callback.data ?? ''
  const chatId = callback.message?.chat.id ?? callback.from.id
  // Закрываем «часики» на кнопке.
  await tgApi('answerCallbackQuery', { callback_query_id: callback.id })

  const user = readDb().users.find((item) => item.telegramId === callback.from.id)
  const subscribed = hasActiveSubscription(user)

  if (data === 'help') {
    await sendRich(chatId, helpText(), miniAppKeyboard())
    return
  }
  if (data === 'support') {
    await sendRich(
      chatId,
      SUPPORT_URL
        ? `Поддержка KantHUB: ${SUPPORT_URL}`
        : 'Поддержка KantHUB: напиши владельцу бота — мы на связи и поможем с доступом и подпиской.',
    )
    return
  }
  if (data === 'subscribe') {
    if (subscribed) {
      await sendRich(chatId, '⭐ Подписка KantHUB активна. Открывай мини-приложение кнопкой ниже.', miniAppKeyboard())
    } else {
      await sendRich(chatId, subscribeText(), subscribeKeyboard())
    }
    return
  }
  if (data === 'orders') {
    if (!subscribed) {
      await sendRich(chatId, subscribeText(), subscribeKeyboard())
      return
    }
    const orders = await parseAllOrders()
    await tgApi('sendMessage', {
      chat_id: chatId,
      text: `Свежие заказы KantHUB:\n\n${freshDigest(orders)}`,
      reply_markup: miniAppKeyboard(),
    })
  }
}

async function pollBotUpdatesOnce() {
  if (!getBotToken() || botPollBusy) return
  botPollBusy = true
  try {
    await ensurePollingMode()
    const updates = await tgApi<TgUpdate[]>('getUpdates', { offset: readDb().botOffset, timeout: 0, limit: 50 }, 8000)
    if (!Array.isArray(updates) || updates.length === 0) return
    console.log(`[bot] получено апдейтов: ${updates.length}`)
    let nextOffset = readDb().botOffset
    for (const update of updates) {
      nextOffset = Math.max(nextOffset, update.update_id + 1)
      const db = readDb()
      if (db.processedUpdateIds.includes(update.update_id)) continue
      writeDb({ ...db, processedUpdateIds: [update.update_id, ...db.processedUpdateIds].slice(0, 500) })
      if (update.callback_query) await handleBotCallback(update.callback_query)
      else await handleBotMessage(update)
    }
    writeDb({ ...readDb(), botOffset: nextOffset })
  } finally {
    botPollBusy = false
  }
}

export async function notifyUsersAboutFreshOrders(orders: BackendOrder[]) {
  if (!getBotToken()) return
  const db = readDb()
  const recipients = db.users.filter((user) => user.pushEnabled !== false && hasActiveSubscription(user))
  if (!recipients.length) return
  const pushed = new Set(db.pushedOrderIds)
  const fresh = orders.filter((order) => !pushed.has(order.id) && order.postedMinutesAgo <= 360).slice(0, 8)
  if (!fresh.length) return
  await Promise.allSettled(
    recipients.map((user) => {
      // PRO-фильтр по нишам: если заданы — шлём только заказы выбранных категорий.
      const niches = Array.isArray(user.notifyNiches) ? user.notifyNiches : []
      const forUser = niches.length ? fresh.filter((o) => niches.includes(o.niche)) : fresh
      const top = forUser.slice(0, 4)
      if (!top.length) return Promise.resolve(null)
      return tgApi('sendMessage', {
        chat_id: user.chatId,
        text: `Появились новые заказы.\n\n${formatOrderDigest(top)}`,
        reply_markup: miniAppKeyboard(),
      })
    }),
  )
  writeDb({ ...readDb(), pushedOrderIds: [...fresh.map((order) => order.id), ...db.pushedOrderIds].slice(0, 500) })
}

/** Настраивает кнопку-меню Telegram, открывающую Mini App, и список команд. */
async function configureBotChrome() {
  if (!getBotToken()) return
  await tgApi('setMyCommands', {
    commands: [
      { command: 'orders', description: 'Свежие заказы по монтажу' },
      { command: 'subscribe', description: 'Оформить подписку KantHUB' },
      { command: 'id', description: 'Показать мой Telegram ID' },
      { command: 'help', description: 'Что умеет KantHUB' },
    ],
  })
  if (PUBLIC_URL) {
    await tgApi('setChatMenuButton', {
      menu_button: { type: 'web_app', text: 'KantHUB', web_app: { url: PUBLIC_URL } },
    })
  }
}

let freshOrdersTimer: ReturnType<typeof setInterval> | null = null

/** Периодически парсит заказы и пушит свежие подписчикам. */
function startFreshOrdersLoop() {
  if (freshOrdersTimer || !getBotToken()) return
  const tick = async () => {
    try {
      const orders = await parseAllOrders()
      await notifyUsersAboutFreshOrders(orders)
    } catch {
      // источники недоступны — тихо ждём следующего тика
    }
  }
  freshOrdersTimer = setInterval(() => void tick(), 60_000)
  void tick()
}

export function startBot() {
  if (!getBotToken()) {
    console.warn('[KantHUB] TELEGRAM_BOT_TOKEN не задан — бот и пуши отключены.')
    return
  }
  void (async () => {
    const me = await tgApi<{ username: string; first_name: string }>('getMe')
    if (me) console.log(`[bot] подключён как @${me.username} (${me.first_name}); polling запущен`)
    else console.warn('[bot] getMe не ответил — проверь токен/сеть. Бот не сможет отвечать.')
    if (USE_CUSTOM_EMOJI) {
      await loadKantEmoji(
        (name) => tgApi<{ stickers?: { emoji?: string; custom_emoji_id?: string }[] }>('getStickerSet', { name }),
        KANT_EMOJI_SET,
      )
    }
  })()
  void configureBotChrome()
  if (!botLoopTimer) {
    botLoopTimer = setInterval(() => void pollBotUpdatesOnce(), 4500)
    void pollBotUpdatesOnce()
  }
  startFreshOrdersLoop()
}

export function stopBot() {
  if (botLoopTimer) clearInterval(botLoopTimer)
  if (freshOrdersTimer) clearInterval(freshOrdersTimer)
  botLoopTimer = null
  freshOrdersTimer = null
}

/** Уведомляет пользователя, что подписка активирована (после оплаты в Tribute). */
export async function notifySubscriptionActivated(telegramId: number) {
  if (!getBotToken()) return
  const user = readDb().users.find((item) => item.telegramId === telegramId)
  const chatId = user?.chatId ?? telegramId
  await sendRich(
    chatId,
    `${ce('✨')} Подписка KantHUB активирована! Доступ к радару заказов и уведомлениям открыт. Заходи в личный кабинет.`,
    miniAppKeyboard(),
  )
}

/** Ручная рассылка от админа. onlySubscribers — слать только подписчикам. */
export async function broadcastMessage(text: string, onlySubscribers = true): Promise<{ sent: number; total: number }> {
  if (!getBotToken() || !text.trim()) return { sent: 0, total: 0 }
  const db = readDb()
  const recipients = db.users.filter(
    (user) => user.pushEnabled !== false && (!onlySubscribers || hasActiveSubscription(user)),
  )
  const results = await Promise.allSettled(
    recipients.map((user) =>
      tgApi('sendMessage', { chat_id: user.chatId, text, reply_markup: miniAppKeyboard() }),
    ),
  )
  const sent = results.filter((r) => r.status === 'fulfilled' && r.value).length
  return { sent, total: recipients.length }
}

export { getLastParsedOrders }
