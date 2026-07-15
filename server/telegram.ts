import { getBotToken, IS_PRODUCTION, PUBLIC_URL, TRIBUTE_SUBSCRIBE_URL, START_BANNER_URL, PROJECT_ROOT, DIST_DIR, KANT_EMOJI_SET, USE_CUSTOM_EMOJI, SUBSCRIPTION_OWNER_IDS, SUBSCRIBER_GROUP_ID, REQUIRED_CHANNEL, REQUIRED_CHANNEL_URL } from './config'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { withProxy } from './net'
import { readDb, writeDb, updateDb, type AuthUser, type SupportMessage } from './db'
import { parseAllOrders, getLastParsedOrders, type BackendOrder } from './orders'
import { hasActiveSubscription, grantSubscription, extendSubscription, autoUnfreezeExpired } from './subscription'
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
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 6000)
  try {
    const response = await fetch(
      `https://api.telegram.org/file/bot${getBotToken()}/${file.file_path}`,
      withProxy({ signal: controller.signal }),
    )
    if (!response.ok) return ''
    const bytes = Buffer.from(await response.arrayBuffer())
    const mime = file.file_path.endsWith('.png') ? 'image/png' : 'image/jpeg'
    return `data:${mime};base64,${bytes.toString('base64')}`
  } catch {
    return ''
  } finally {
    clearTimeout(timer)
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
    message?: { chat: { id: number }; message_id?: number }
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
  return { inline_keyboard: [[mkBtn('Открыть Scout', '👤', { web_app: { url: PUBLIC_URL } })]] }
}

/** Клавиатура с кнопкой оформления подписки в Tribute. */
function subscribeKeyboard() {
  if (!TRIBUTE_SUBSCRIBE_URL) return undefined
  return { inline_keyboard: [[mkBtn('Оформить подписку Scout', '🔑', { url: TRIBUTE_SUBSCRIBE_URL })]] }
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
  row2.push(mkBtn('Поддержка', '🆘', { callback_data: 'support' }))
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
    `${ce('🔑')} <b>Подписка Scout</b>\n\n` +
    'Открывает полную ленту заказов по видеомонтажу:\n' +
    `${ce('⚡')} живая лента со всех Telegram-каналов, бирж и hh.ru\n` +
    `${ce('💬')} мгновенные пуши о новых заказах — откликаешься первым\n` +
    `${ce('🛡')} анти-демпинг и метки скам-заказов\n\n` +
    'Один взятый заказ окупает подписку надолго. Оформи кнопкой ниже — доступ откроется автоматически.'
  )
}

/** Текст помощи с кастом-эмодзи по смыслу. */
function helpText(): string {
  return (
    `${ce('✨')} <b>Scout</b> — лента заказов по монтажу: Reels, Shorts, motion, VFX и цветокор.\n\n` +
    `${ce('🗃')} /orders — свежая подборка заказов\n` +
    `${ce('👤')} Личный кабинет — фильтры, избранное, аналитика, Нейро (PRO)\n` +
    `${ce('🔑')} /subscribe — оформить или продлить подписку\n` +
    `${ce('🆘')} /support — связаться с поддержкой прямо в этом чате`
  )
}

/** Подпись к баннеру /start с кастом-эмодзи по смыслу. */
function startCaption(): string {
  return (
    `${ce('✨')} <b>Scout</b> на связи.\n\n` +
    'Лента фриланс-заказов по видеомонтажу: Reels, Shorts, motion, VFX и цветокор со всех бирж и Telegram-каналов в одном окне.\n\n' +
    `${ce('⚡')} Живая лента заказов\n` +
    `${ce('💬')} Мгновенные уведомления о новых заказах\n` +
    `${ce('💡')} Анти-демпинг: подсказки честной цены\n\n` +
    'Открой личный кабинет кнопкой ниже. Есть вопрос — жми «Поддержка», ответим прямо здесь.'
  )
}

function isCommand(text: string, command: string) {
  // В группах команды приходят как «/id@KantHUBbot» — отрезаем упоминание бота.
  const value = text.trim().toLowerCase().replace(/^(\.?\/[a-z0-9_]+)@[a-z0-9_]+/i, '$1')
  return value === command || value === `/${command}` || value === `./${command}` || value.startsWith(`/${command} `)
}

function formatOrderDigest(orders: BackendOrder[]) {
  if (!orders.length) return 'Пока нет свежих заказов по монтажу. Scout продолжает сканировать источники.'
  return orders
    .slice(0, 5)
    .map((order) => {
      const budget =
        order.budget <= 0
          ? 'бюджет не указан'
          : order.currency === 'USD'
            ? `$${(order.originalBudget ?? Math.round(order.budget / 95)).toLocaleString('en-US')}`
            : `${order.budget.toLocaleString('ru')} ₽`
      return `• ${order.title}\n${budget} · ${order.customerName}\n${order.url}`
    })
    .join('\n\n')
}

/** Подборка свежих заказов с разнообразием: берём самые новые и каждый раз тасуем — повторное нажатие даёт другие. */
function freshDigest(orders: BackendOrder[]) {
  if (!orders.length) return formatOrderDigest(orders)
  return formatOrderDigest([...orders].sort((a, b) => a.postedMinutesAgo - b.postedMinutesAgo).slice(0, 25))
}

/** Регистрирует/обновляет пользователя в локальной базе (вызывается ботом). */
async function upsertBotUser(message: NonNullable<TgUpdate['message']>): Promise<AuthUser | null> {
  if (!message.from) return null
  const existing = readDb().users.find((item) => item.telegramId === message.from!.id)
  const avatarUrl = existing?.avatarUrl || (await fetchTelegramAvatar(message.from.id).catch(() => ''))
  return updateDb((db) => {
    const index = db.users.findIndex((item) => item.telegramId === message.from!.id)
    const isNew = index < 0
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
    // Самое первое создание записи (в т.ч. после удаления из бота): помечаем
    // как НЕ прошедшего онбординг. 3-дневный PRO-триал пользователь запускает
    // явно в Mini App, чтобы было понятно, что включено и когда стартовал таймер.
    if (isNew) {
      base.onboarded = false
    }
    if (index >= 0) db.users[index] = { ...db.users[index], ...base }
    else db.users.push(base)
    return base
  })
}

// ============================================================
//  Поддержка-чат: тикеты от пользователей → админу, ответы обратно
// ============================================================

/** Сохраняет сообщение поддержки в БД (от пользователя или от админа). */
function addSupportMessage(
  user: AuthUser,
  from: 'user' | 'admin',
  text: string,
  attachments: SupportMessage['attachments'] = [],
): SupportMessage {
  const msg: SupportMessage = {
    id: crypto.randomUUID(),
    telegramId: user.telegramId,
    username: user.username ?? '',
    firstName: user.firstName ?? '',
    from,
    text,
    at: Date.now(),
    read: from === 'admin', // ответы админа сразу «прочитаны»
    attachments: attachments.length ? attachments : undefined,
  }
  updateDb((db) => {
    if (!Array.isArray(db.supportMessages)) db.supportMessages = []
    db.supportMessages.push(msg)
    // Держим историю в разумных пределах.
    if (db.supportMessages.length > 5000) db.supportMessages = db.supportMessages.slice(-5000)
  })
  return msg
}

/** Уведомляет владельцев о новом обращении в поддержку. */
async function notifyOwnersOfSupportTicket(user: AuthUser, text: string, attachments: SupportMessage['attachments'] = []) {
  const who = user.username ? `@${user.username}` : user.firstName || String(user.telegramId)
  const fallback = attachments.length ? `Пользователь прикрепил медиа: ${attachments.map((a) => a.name).join(', ')}` : ''
  const body = text || fallback
  const preview = body.length > 500 ? `${body.slice(0, 500)}…` : body
  for (const ownerId of SUBSCRIPTION_OWNER_IDS) {
    await sendRich(
      ownerId,
      `${ce('🆘')} <b>Новое обращение в поддержку</b>\n` +
        `От: ${who} (<code>${user.telegramId}</code>)\n\n` +
        `${escapeHtml(preview)}\n\n` +
        `Открой админ-панель → «Поддержка», чтобы ответить.`,
      miniAppKeyboard(),
    ).catch(() => {})
  }
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

/** Ответ оператора пользователю: сохраняем (видно в мини-аппе) и дублируем в чат бота. Вызывается из админ-панели. */
export async function sendSupportReply(telegramId: number, text: string): Promise<boolean> {
  const clean = text.trim()
  if (!clean) return false
  const user = readDb().users.find((u) => u.telegramId === telegramId)
  if (!user) return false
  addSupportMessage(user, 'admin', clean)
  // Доставка в чат бота — best-effort: в мини-аппе пользователь и так увидит ответ.
  void sendRich(user.chatId, `${ce('🆘')} <b>Поддержка Scout</b>\n\n${escapeHtml(clean)}`).catch(() => {})
  return true
}

/** Пользователь отправил обращение из мини-аппа: сохраняем и уведомляем владельцев. */
export async function submitUserSupportMessage(
  telegramId: number,
  text: string,
  attachments: SupportMessage['attachments'] = [],
): Promise<boolean> {
  const clean = text.trim()
  if (!clean && !attachments.length) return false
  const user = readDb().users.find((u) => u.telegramId === telegramId)
  if (!user) return false
  addSupportMessage(user, 'user', clean.slice(0, 2000), attachments)
  await notifyOwnersOfSupportTicket(user, clean, attachments).catch(() => {})
  return true
}

/** Обрабатывает свободный текст как обращение в поддержку. Возвращает true, если обработано. */
async function handleSupportText(message: NonNullable<TgUpdate['message']>): Promise<boolean> {
  const text = (message.text ?? '').trim()
  if (!text || !message.from) return false
  const user = await upsertBotUser(message)
  if (!user) return false
  addSupportMessage(user, 'user', text)
  await notifyOwnersOfSupportTicket(user, text)
  await sendRich(
    message.chat.id,
    `${ce('✨')} Спасибо, передал в поддержку. Оператор ответит тебе прямо здесь, в этом чате. Обычно отвечаем в течение дня.`,
  )
  return true
}

async function handleBotMessage(update: TgUpdate) {
  const message = update.message
  if (!message?.text) return

  // В группах/супергруппах бот обслуживает только /id (узнать chat_id беседы).
  // Остальной персональный флоу — только в личке, иначе chatId пользователя
  // затрётся id беседы и сломаются личные уведомления.
  const chatType = (message.chat as { type?: string }).type ?? 'private'
  const inGroup = chatType === 'group' || chatType === 'supergroup'
  if (inGroup) {
    if (isCommand(message.text, 'id') || isCommand(message.text, 'myid')) {
      await tgApi('sendMessage', {
        chat_id: message.chat.id,
        text: `${ce('🆔')} ID этой беседы (для SUBSCRIBER_GROUP_ID):\n<code>${message.chat.id}</code>`,
        parse_mode: 'HTML',
      })
    }
    return
  }

  if (isCommand(message.text, 'start')) {
    const wasNew = !readDb().users.some((u) => u.telegramId === message.from?.id)
    const user = await upsertBotUser(message)
    // Реферальная программа: /start ref_<id> — фиксируем пригласившего и награждаем обоих.
    const arg = message.text.trim().split(/\s+/)[1] ?? ''
    const refMatch = arg.match(/^ref_(\d+)$/)
    if (wasNew && refMatch && user) {
      const refId = Number(refMatch[1])
      const refExists = readDb().users.some((u) => u.telegramId === refId)
      if (refId && refId !== user.telegramId && refExists) {
        updateDb((db) => {
          const x = db.users.find((u) => u.telegramId === user.telegramId)
          if (x && !x.referredBy) x.referredBy = refId
        })
        extendSubscription(refId, 7) // пригласившему +7 дней (без сокращения текущего)
        grantSubscription(user.telegramId, 7, 'pro') // новому — 7 дней PRO в подарок
        const refUser = readDb().users.find((u) => u.telegramId === refId)
        if (refUser) {
          void sendRich(
            refUser.chatId,
            `${ce('🎁')} По твоей ссылке пришёл друг — тебе +7 дней подписки Scout! Зови ещё.`,
            miniAppKeyboard(),
          )
        }
      }
    }
    // Стираем сообщение пользователя «/start», чтобы осталась только красивая карточка от бота.
    // (В личных чатах бот может удалять входящие сообщения.)
    if (message.message_id) {
      await tgApi('deleteMessage', { chat_id: message.chat.id, message_id: message.message_id })
    }
    // Обязательная подписка на канал: если не владелец и не подписан — показываем шлюз.
    const uid = message.from?.id ?? 0
    if (REQUIRED_CHANNEL && !SUBSCRIPTION_OWNER_IDS.includes(uid) && !(await isChannelMember(uid))) {
      await sendRich(message.chat.id, channelGateText(), channelGateKeyboard())
      return
    }
    await sendStartCard(message.chat.id, hasActiveSubscription(user))
    // Активному подписчику (в т.ч. на триале) сразу шлём приглашение в закрытую беседу.
    if (user) void maybeInviteToGroup(user).catch(() => {})
    return
  }

  if (isCommand(message.text, 'subscribe')) {
    const user = await upsertBotUser(message)
    if (hasActiveSubscription(user)) {
      await sendRich(message.chat.id, '⭐ Подписка Scout уже активна. Открывай мини-приложение кнопкой ниже.', miniAppKeyboard())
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
      text: `Свежие заказы Scout:\n\n${freshDigest(orders)}`,
      reply_markup: miniAppKeyboard(),
      disable_web_page_preview: true,
    })
    return
  }

  if (isCommand(message.text, 'id') || isCommand(message.text, 'myid')) {
    const chatType = (message.chat as { type?: string }).type ?? 'private'
    const isGroup = chatType === 'group' || chatType === 'supergroup'
    // В личке регистрируем пользователя; в группе НЕ трогаем БД (chatId там — id беседы).
    if (!isGroup) await upsertBotUser(message)
    const text = isGroup
      ? `${ce('🆔')} ID этой беседы (для SUBSCRIBER_GROUP_ID):\n<code>${message.chat.id}</code>\n\nТвой ID:\n<code>${message.from?.id ?? ''}</code>`
      : `<code>${message.from?.id ?? message.chat.id}</code>`
    await tgApi('sendMessage', {
      chat_id: message.chat.id,
      text,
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

  // Владельцу: проверить права бота в закрытой беседе и прогнать чистку прямо сейчас.
  if (isCommand(message.text, 'syncgroup') && SUBSCRIPTION_OWNER_IDS.includes(message.from?.id ?? 0)) {
    const rights = await checkBotGroupRights()
    const s = await sweepSubscriberGroup()
    await sendRich(
      message.chat.id,
      `${ce('🔒')} <b>Закрытая беседа</b>\n\n${rights}\n\n` +
        `Приглашено активных: <b>${s.invited}</b>\nПроверено истёкших: <b>${s.checked}</b>\nКикнуто: <b>${s.kicked}</b>\nОшибок: <b>${s.failed}</b>`,
    )
    return
  }

  if (isCommand(message.text, 'support')) {
    await upsertBotUser(message)
    await sendRich(
      message.chat.id,
      `${ce('🆘')} <b>Поддержка Scout</b>\n\n` +
        'Напиши свой вопрос прямо здесь, одним сообщением — оператор увидит его и ответит тебе в этом чате.',
    )
    return
  }

  // Любой другой текст (не команда) — обращение в поддержку.
  await handleSupportText(message)
}

/** Обработка нажатий на инлайн-кнопки /start. */
async function handleBotCallback(callback: NonNullable<TgUpdate['callback_query']>) {
  const data = callback.data ?? ''
  const chatId = callback.message?.chat.id ?? callback.from.id

  // Проверка подписки на обязательный канал по кнопке «Я подписался ✅».
  if (data === 'checksub') {
    const ok = await isChannelMember(callback.from.id) || SUBSCRIPTION_OWNER_IDS.includes(callback.from.id)
    if (ok) {
      await tgApi('answerCallbackQuery', { callback_query_id: callback.id, text: 'Готово! Открываю Scout ✅' })
      // Убираем сообщение-шлюз и показываем стартовую карточку.
      if (callback.message?.message_id) {
        await tgApi('deleteMessage', { chat_id: chatId, message_id: callback.message.message_id }).catch(() => {})
      }
      const user = readDb().users.find((item) => item.telegramId === callback.from.id)
      await sendStartCard(chatId, hasActiveSubscription(user))
      if (user) void maybeInviteToGroup(user).catch(() => {})
    } else {
      const ch = REQUIRED_CHANNEL.startsWith('@') ? REQUIRED_CHANNEL : 'канал'
      await tgApi('answerCallbackQuery', {
        callback_query_id: callback.id,
        text: `Ты ещё не подписался на ${ch}. Подпишись и нажми кнопку снова.`,
        show_alert: true,
      })
    }
    return
  }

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
      `${ce('🆘')} <b>Поддержка Scout</b>\n\n` +
        'Напиши свой вопрос прямо здесь, одним сообщением — оператор увидит его и ответит тебе в этом чате.\n\n' +
        'Опиши проблему как можно конкретнее: что не работает, на каком экране, что ожидал. Если вопрос по оплате — укажи дату и способ.',
    )
    return
  }
  if (data === 'subscribe') {
    if (subscribed) {
      await sendRich(chatId, '⭐ Подписка Scout активна. Открывай мини-приложение кнопкой ниже.', miniAppKeyboard())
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
      text: `Свежие заказы Scout:\n\n${freshDigest(orders)}`,
      reply_markup: miniAppKeyboard(),
      disable_web_page_preview: true,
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
      const minBudget = Math.max(0, Number(user.notifyMinBudget) || 0)
      let forUser = niches.length ? fresh.filter((o) => niches.includes(o.niche)) : fresh
      // Умный фильтр по цене: только заказы дороже порога (0 — без фильтра, «по договорённости» не режем).
      if (minBudget > 0) forUser = forUser.filter((o) => o.budget === 0 || o.budget >= minBudget)
      const top = forUser.slice(0, 4)
      if (!top.length) return Promise.resolve(null)
      return tgApi('sendMessage', {
        chat_id: user.chatId,
        text: `Появились новые заказы.\n\n${formatOrderDigest(top)}`,
        reply_markup: miniAppKeyboard(),
        disable_web_page_preview: true,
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
      { command: 'subscribe', description: 'Оформить подписку Scout' },
      { command: 'support', description: 'Связаться с поддержкой' },
      { command: 'id', description: 'Показать мой Telegram ID' },
      { command: 'help', description: 'Что умеет Scout' },
    ],
  })
  if (PUBLIC_URL) {
    await tgApi('setChatMenuButton', {
      menu_button: { type: 'web_app', text: 'Scout', web_app: { url: PUBLIC_URL } },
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

let subLoopTimer: ReturnType<typeof setInterval> | null = null

// ============================================================
//  Закрытая беседа подписчиков: убираем тех, у кого кончилась подписка.
//  Бот должен быть админом беседы с правом «Банить пользователей».
//  Добавляют людей по инвайт-ссылке вручную — бот только удаляет.
// ============================================================

/** Статус участника в беседе (true — состоит, false — нет/вышел/забанен). */
async function isChatMember(userId: number): Promise<boolean> {
  if (!SUBSCRIBER_GROUP_ID) return false
  const res = await tgApi<{ status?: string }>('getChatMember', {
    chat_id: SUBSCRIBER_GROUP_ID,
    user_id: userId,
  })
  const status = res?.status
  return !!status && status !== 'left' && status !== 'kicked'
}

/**
 * Проверяет подписку пользователя на обязательный канал REQUIRED_CHANNEL.
 * Если канал не задан — считаем, что проверка не нужна (true).
 * Fail-open: при ошибке API (бот не админ канала, сеть) не блокируем пользователя,
 * но пишем предупреждение в лог.
 */
async function isChannelMember(userId: number): Promise<boolean> {
  if (!REQUIRED_CHANNEL) return true
  const res = await tgApi<{ status?: string }>('getChatMember', {
    chat_id: REQUIRED_CHANNEL,
    user_id: userId,
  })
  if (!res || !res.status) {
    console.warn(`[bot] не удалось проверить подписку на ${REQUIRED_CHANNEL} (бот должен быть админом канала) — пропускаю`)
    return true
  }
  return res.status !== 'left' && res.status !== 'kicked'
}

/** Клавиатура «шлюза»: подписаться на канал + проверить подписку. */
function channelGateKeyboard() {
  const rows: InlineButton[][] = []
  if (REQUIRED_CHANNEL_URL) rows.push([mkBtn('Подписаться на канал', '📣', { url: REQUIRED_CHANNEL_URL })])
  rows.push([mkBtn('Я подписался', '✅', { callback_data: 'checksub' })])
  return { inline_keyboard: rows }
}

/** Текст сообщения-шлюза с требованием подписки на канал. */
function channelGateText() {
  const ch = REQUIRED_CHANNEL.startsWith('@') ? REQUIRED_CHANNEL : 'наш канал'
  return (
    `${ce('📣')} <b>Один шаг до старта</b>\n\n` +
    `Чтобы пользоваться Scout, подпишись на канал ${ch} — там анонсы, апдейты и польза для монтажёров.\n\n` +
    `Подпишись и нажми «Я подписался ✅».`
  )
}

/** Удаляет пользователя из беседы (кик), но не банит навсегда — сможет вернуться после продления. */
async function kickFromSubscriberGroup(userId: number): Promise<boolean> {
  if (!SUBSCRIBER_GROUP_ID) return false
  const banned = await tgApi<boolean>('banChatMember', {
    chat_id: SUBSCRIBER_GROUP_ID,
    user_id: userId,
  })
  // Снимаем бан, чтобы пользователь мог вернуться по ссылке, когда снова оформит подписку.
  await tgApi('unbanChatMember', {
    chat_id: SUBSCRIBER_GROUP_ID,
    user_id: userId,
    only_if_banned: true,
  }).catch(() => {})
  return banned === true
}

/** Создаёт одноразовую (member_limit: 1) пригласительную ссылку в закрытую беседу. */
async function createGroupInviteLink(): Promise<string> {
  if (!SUBSCRIBER_GROUP_ID) return ''
  const res = await tgApi<{ invite_link: string }>('createChatInviteLink', {
    chat_id: SUBSCRIBER_GROUP_ID,
    member_limit: 1,
    name: 'Scout подписчик',
  })
  return res?.invite_link ?? ''
}

/**
 * Приглашает активного подписчика (платного или на триале) в закрытую беседу —
 * одноразовой ссылкой, один раз за период подписки. Ботом добавить нельзя, только ссылка.
 * Возвращает true, если приглашение отправлено сейчас.
 */
async function maybeInviteToGroup(user: AuthUser): Promise<boolean> {
  if (!SUBSCRIBER_GROUP_ID || !getBotToken()) return false
  if (SUBSCRIPTION_OWNER_IDS.includes(user.telegramId)) return false
  if (!hasActiveSubscription(user)) return false
  const untilKey = user.subscription?.until ?? 0
  if (user.groupInvitedFor === untilKey) return false
  // Уже в беседе — просто помечаем период приглашённым.
  if (await isChatMember(user.telegramId)) {
    updateDb((d) => {
      const x = d.users.find((y) => y.telegramId === user.telegramId)
      if (x) x.groupInvitedFor = untilKey
    })
    return false
  }
  const link = await createGroupInviteLink()
  if (!link) return false // нет прав на приглашения — повторим в следующий проход
  await sendRich(
    user.chatId,
    `${ce('🔓')} Доступ в закрытую беседу подписчиков Scout открыт!\n\n` +
      `Заходи по личной ссылке (одноразовая):\n${link}`,
    miniAppKeyboard(),
  ).catch(() => {})
  updateDb((d) => {
    const x = d.users.find((y) => y.telegramId === user.telegramId)
    if (x) x.groupInvitedFor = untilKey
  })
  return true
}

/** Проверяет, что бот — админ беседы с правом банить (для диагностики /syncgroup). */
export async function checkBotGroupRights(): Promise<string> {
  if (!SUBSCRIBER_GROUP_ID) return '⚠️ SUBSCRIBER_GROUP_ID не задан в .env.local'
  const me = await tgApi<{ id: number }>('getMe')
  if (!me?.id) return '⚠️ не удалось определить бота (нет токена?)'
  const m = await tgApi<{ status?: string; can_restrict_members?: boolean }>('getChatMember', {
    chat_id: SUBSCRIBER_GROUP_ID,
    user_id: me.id,
  })
  if (!m) return '⚠️ бот не в беседе или неверный SUBSCRIBER_GROUP_ID (добавь бота в беседу)'
  if (m.status !== 'administrator' && m.status !== 'creator') {
    return `⚠️ бот в беседе как «${m.status}», НЕ админ — кикать не сможет`
  }
  if (m.status === 'administrator' && !m.can_restrict_members) {
    return '⚠️ бот админ, но БЕЗ права «Банить пользователей» — включи это право'
  }
  if (m.status === 'administrator' && !(m as { can_invite_users?: boolean }).can_invite_users) {
    return '✅ бот банит, но для приглашений нужно право «Добавление участников/ссылки-приглашения»'
  }
  return '✅ бот админ с правами банить и приглашать — всё ок'
}

/**
 * Раз в час: у кого подписка НЕ активна (и это не владелец) — убираем из закрытой беседы.
 * Одно удаление на период подписки (анти-повтор через groupRemovedFor). При продлении
 * `until` меняется — флаг сбрасывается, и после следующего окончания пользователь снова уйдёт.
 */
export async function sweepSubscriberGroup(): Promise<{ checked: number; kicked: number; failed: number; invited: number }> {
  const summary = { checked: 0, kicked: 0, failed: 0, invited: 0 }
  if (!SUBSCRIBER_GROUP_ID || !getBotToken()) return summary
  const users = readDb().users
  for (const u of users) {
    if (SUBSCRIPTION_OWNER_IDS.includes(u.telegramId)) continue
    const untilKey = u.subscription?.until ?? 0
    if (hasActiveSubscription(u)) {
      // Активен — снимаем метку удаления (мог вернуться) и приглашаем в беседу (раз за период).
      if (u.groupRemovedFor !== undefined) {
        updateDb((d) => {
          const x = d.users.find((y) => y.telegramId === u.telegramId)
          if (x) x.groupRemovedFor = undefined
        })
      }
      const invited = await maybeInviteToGroup(u).catch(() => false)
      if (invited) summary.invited++
      continue
    }
    // Подписка кончилась. Уже чистили за этот период — пропускаем.
    if (u.groupRemovedFor === untilKey) continue
    summary.checked++
    const inGroup = await isChatMember(u.telegramId)
    if (!inGroup) {
      // В беседе его нет — помечаем период обработанным, чтобы не дёргать API каждый час.
      updateDb((d) => {
        const x = d.users.find((y) => y.telegramId === u.telegramId)
        if (x) x.groupRemovedFor = untilKey
      })
      continue
    }
    const ok = await kickFromSubscriberGroup(u.telegramId)
    if (ok) {
      summary.kicked++
      await sendRich(
        u.chatId,
        `${ce('🔒')} Доступ в закрытую беседу Scout приостановлен — подписка закончилась.\n\n` +
          'Продли подписку кнопкой ниже, и снова заходи по ссылке-приглашению.',
        subscribeKeyboard(),
      ).catch(() => {})
      updateDb((d) => {
        const x = d.users.find((y) => y.telegramId === u.telegramId)
        if (x) x.groupRemovedFor = untilKey
      })
    } else {
      // Не удалось кикнуть (нет прав/сеть) — НЕ помечаем, повторим на следующем проходе.
      summary.failed++
    }
  }
  return summary
}

function expiryReminderText(isPro: boolean, daysLeft: number): string {
  return (
    `${ce('⏳')} Твоя подписка Scout заканчивается через ${daysLeft} дн.\n\n` +
    'Если не продлить — ты потеряешь:\n' +
    `${ce('⚡')} живую ленту заказов и мгновенные уведомления (будешь узнавать о заказах последним)\n` +
    `${ce('🛡')} подсказки честной цены и метки скама\n` +
    (isPro ? `${ce('✨')} «Нейро»: AI-отклики, разбор заказов, тренажёр переговоров и базу Блогеров\n` : '') +
    `\nПродли подписку кнопкой ниже — один взятый заказ окупает её надолго.`
  )
}

function weeklyPromoText(): string {
  return (
    `${ce('🚀')} Scout — все заказы на видеомонтаж в одном месте.\n\n` +
    `${ce('⚡')} Живая лента из Telegram-каналов, бирж и hh.ru + уведомления, чтобы откликаться первым\n` +
    `${ce('🛡')} Анти-демпинг и метки скам-заказов\n` +
    `${ce('✨')} PRO: AI-отклики под заказ, разбор рисков, тренажёр переговоров и база блогеров с контактами\n\n` +
    `Оформи подписку — один заказ окупает её на месяцы. Не отдавай клиентов тем, кто откликается быстрее.`
  )
}

/** Напоминания тем, у кого подписка кончается в ближайшие 2 дня (один раз на период). */
async function sendExpiryReminders() {
  const now = Date.now()
  const soon = 2 * 24 * 60 * 60 * 1000
  const targets = readDb().users.filter(
    (u) =>
      u.pushEnabled !== false &&
      !SUBSCRIPTION_OWNER_IDS.includes(u.telegramId) &&
      !!u.subscription?.active &&
      typeof u.subscription.until === 'number' &&
      u.subscription.until > now &&
      u.subscription.until - now <= soon &&
      u.expiryNoticeUntil !== u.subscription.until,
  )
  for (const u of targets) {
    const until = u.subscription!.until
    const daysLeft = Math.max(1, Math.ceil((until - now) / 86_400_000))
    await sendRich(u.chatId, expiryReminderText(u.subscription?.tier === 'pro', daysLeft), subscribeKeyboard()).catch(
      () => {},
    )
    updateDb((d) => {
      const x = d.users.find((y) => y.telegramId === u.telegramId)
      if (x) x.expiryNoticeUntil = until
    })
  }
}

/** Еженедельная промо-рассылка по понедельникам (МСК) тем, у кого нет активной подписки. */
async function maybeWeeklyPromo() {
  const now = Date.now()
  const msk = new Date(now + 3 * 60 * 60 * 1000)
  if (msk.getUTCDay() !== 1) return // только понедельник по МСК
  const hour = msk.getUTCHours()
  if (hour < 10 || hour >= 21) return // не беспокоим ночью
  const db = readDb()
  if (db.lastWeeklyPromoAt && now - db.lastWeeklyPromoAt < 6 * 24 * 60 * 60 * 1000) return
  // Помечаем сразу, чтобы не отправить дважды при перекрытии тиков.
  updateDb((d) => {
    d.lastWeeklyPromoAt = now
  })
  const recipients = readDb().users.filter((u) => u.pushEnabled !== false && !hasActiveSubscription(u))
  for (const u of recipients) {
    await sendRich(u.chatId, weeklyPromoText(), subscribeKeyboard()).catch(() => {})
  }
}

function startSubscriptionLoop() {
  if (subLoopTimer || !getBotToken()) return
  const tick = async () => {
    try {
      await sendExpiryReminders()
    } catch {
      /* напоминания подождут следующего часа */
    }
    try {
      await maybeWeeklyPromo()
    } catch {
      /* промо подождёт */
    }
    try {
      await maybeMorningDigest()
    } catch {
      /* дайджест подождёт */
    }
    try {
      autoUnfreezeExpired() // авто-разморозка по истечении 30 дней
    } catch {
      /* разморозка подождёт */
    }
    try {
      await sweepSubscriberGroup()
    } catch {
      /* чистка беседы подождёт следующего часа */
    }
  }
  subLoopTimer = setInterval(() => void tick(), 60 * 60 * 1000) // раз в час
  void tick()
}

/** Утренний дайджест по будням/всем дням ~09:00 МСК: сколько свежих заказов по нишам пользователя. */
async function maybeMorningDigest() {
  const now = Date.now()
  const msk = new Date(now + 3 * 60 * 60 * 1000)
  if (msk.getUTCHours() !== 9) return // окно 09:00–09:59 МСК
  const db = readDb()
  if (db.lastMorningDigestAt && now - db.lastMorningDigestAt < 20 * 60 * 60 * 1000) return
  updateDb((d) => {
    d.lastMorningDigestAt = now
  })
  const fresh = getLastParsedOrders().filter((o) => o.postedMinutesAgo <= 24 * 60)
  if (!fresh.length) return
  const recipients = readDb().users.filter((u) => u.pushEnabled !== false && hasActiveSubscription(u))
  for (const u of recipients) {
    const niches = Array.isArray(u.notifyNiches) ? u.notifyNiches : []
    const forUser = niches.length ? fresh.filter((o) => niches.includes(o.niche)) : fresh
    if (!forUser.length) continue
    const premium = forUser.filter((o) => o.budget >= 10000).length
    const text =
      `${ce('☀️')} Доброе утро! За сутки в ленте ${forUser.length} ${pluralOrders(forUser.length)} по твоим темам` +
      (premium ? `, из них ${premium} дороже 10 000 ₽` : '') +
      `.\nЗабери лучшие, пока другие спят.`
    await sendRich(u.chatId, text, miniAppKeyboard()).catch(() => {})
  }
}

function pluralOrders(n: number): string {
  const m10 = n % 10
  const m100 = n % 100
  if (m10 === 1 && m100 !== 11) return 'новый заказ'
  if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return 'новых заказа'
  return 'новых заказов'
}

export function startBot() {
  if (!getBotToken()) {
    console.warn('[KantHUB] TELEGRAM_BOT_TOKEN не задан — бот и пуши отключены.')
    return
  }
  if (!IS_PRODUCTION && process.env.TELEGRAM_BOT_POLLING !== '1') {
    console.info('[KantHUB] Development mode: Telegram polling отключён. Для ручной отладки укажи TELEGRAM_BOT_POLLING=1.')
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
  startSubscriptionLoop()
}

export function stopBot() {
  if (botLoopTimer) clearInterval(botLoopTimer)
  if (freshOrdersTimer) clearInterval(freshOrdersTimer)
  if (subLoopTimer) clearInterval(subLoopTimer)
  botLoopTimer = null
  freshOrdersTimer = null
  subLoopTimer = null
}

/** Уведомляет пользователя, что подписка активирована (после оплаты в Tribute). */
export async function notifySubscriptionActivated(telegramId: number) {
  if (!getBotToken()) return
  const user = readDb().users.find((item) => item.telegramId === telegramId)
  const chatId = user?.chatId ?? telegramId
  await sendRich(
    chatId,
    `${ce('✨')} Подписка Scout активирована! Доступ к ленте заказов и уведомлениям открыт. Заходи в личный кабинет.`,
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
