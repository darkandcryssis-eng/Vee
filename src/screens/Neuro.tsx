import { useEffect, useMemo, useRef, useState, type ReactNode, Fragment } from 'react'
import { neuroChat, fetchMe, fetchNeuroUsage, type NeuroMessage, type SubscriptionState, type NeuroUsage } from '@/lib/api'
import { useStore, type NeuroMsg, type NeuroChat } from '@/store/useStore'
import { type Order, exchangeById } from '@/data/catalog'
import {
  IconSparkle,
  IconArrowUp,
  IconBolt,
  IconShield,
  IconFx,
  IconChart,
  IconCatLogo,
  IconStar,
  IconPlus,
  IconTrash,
  IconMenu,
  IconClock,
  IconFire,
  IconUsers,
  IconGrid,
  IconSearch,
  IconChevron,
  IconMic,
  IconCopy,
  IconLike,
  IconDislike,
  IconRefresh,
  IconCornerArrow,
  IconX,
} from '@/components/icons'
import Portal from '@/components/Portal'
import { haptic } from '@/lib/telegram'
import useDialogFocus from '@/hooks/useDialogFocus'
import { openExternal, handleExternalClick } from '@/lib/openExternal'
import { formatOrderBudget } from '@/lib/money'
import { Button, IconButton, SegmentedControl } from '@/components/ui'

type Mode = 'client' | 'chat'

/** Фразы «размышления» Нейро — крутятся, пока идёт генерация ответа. */
const THINKING_PHRASES = [
  'Думаю',
  'Копаюсь в мыслях',
  'Чешу мозги',
  'Размышляю',
  'Разгоняю мысль',
  'Соображаю',
  'Прикидываю',
  'Шевелю извилинами',
]

/** Компактная премиальная карточка заказа из ленты — для ответов Нейро. */
function NeuroOrderCard({ order }: { order: Order }) {
  const ex = exchangeById(order.exchangeId)
  return (
    <a
      className="sc-neuro-ocard"
      href={order.url}
      onClick={handleExternalClick(order.url)}
      target="_blank"
      rel="noreferrer"
      style={{ ['--src' as string]: ex.color }}
    >
      <div className="sc-neuro-ocard__main">
        <span className="sc-neuro-ocard__src">
          <span className="sc-neuro-ocard__dot" />
          {ex.name}
        </span>
        <p className="sc-neuro-ocard__title">{order.title}</p>
        <span className="sc-neuro-ocard__budget">{formatOrderBudget(order)}</span>
      </div>
      <IconChevron className="sc-neuro-ocard__arrow" width={16} height={16} />
    </a>
  )
}

/** Маскот: загруженная картинка /assets/neuro-cat.png, при отсутствии — рисованный SVG-котик. */
function Mascot() {
  const [err, setErr] = useState(false)
  if (err) return <IconCatLogo width={44} height={44} />
  return <img className="neuro-mascot-img" src="/assets/neuro-cat.png" alt="Scout" onError={() => setErr(true)} />
}

/** Минималистичное кольцо остатка дневного лимита сообщений Нейро (по текущему режиму). */
function UsageRing({ usage, mode }: { usage: NeuroUsage; mode: Mode }) {
  const r = 11
  const circ = 2 * Math.PI * r
  // Защита от старой/неполной формы данных с сервера (иначе экран падал).
  const bucket = usage[mode] ?? { used: 0, limit: 0 }
  const limit = bucket.limit ?? 0
  const usedRaw = bucket.used ?? 0
  const used = Math.min(usedRaw, limit)
  const remaining = usage.unlimited ? Infinity : Math.max(0, limit - usedRaw)
  const ratio = usage.unlimited || limit <= 0 ? 0 : used / limit
  const low = !usage.unlimited && limit > 0 && remaining <= 10
  const noLimit = usage.unlimited || limit <= 0
  const label = mode === 'chat' ? 'сообщений' : 'диалогов'
  const tip = noLimit ? 'Без лимита запросов' : `Осталось ${remaining} из ${limit} ${label} сегодня`
  return (
    <div className={`sc-neuro-usage ${low ? 'is-low' : ''}`} title={tip}>
      <svg width="28" height="28" viewBox="0 0 28 28">
        <circle className="sc-neuro-usage__track" cx="14" cy="14" r={r} />
        {!noLimit && (
          <circle
            className="sc-neuro-usage__arc"
            cx="14"
            cy="14"
            r={r}
            strokeDasharray={circ}
            strokeDashoffset={circ * (1 - ratio)}
            transform="rotate(-90 14 14)"
          />
        )}
      </svg>
      <span className="sc-neuro-usage__label">{noLimit ? '∞' : remaining}</span>
    </div>
  )
}


function stripMarkdown(text: string): string {
  return text
    .replace(/```[a-z]*\n?/gi, '')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-*]\s+/gm, '• ')
    .trim()
}

const URL_RE = /(https?:\/\/[^\s]+)/g
/** Рендерит текст с кликабельными ссылками (открываются через Telegram). */
function renderContent(text: string): ReactNode {
  const clean = stripMarkdown(text)
  const parts = clean.split(URL_RE)
  return parts.map((part, i) => {
    if (URL_RE.test(part)) {
      const url = part.replace(/[.,;:)]+$/, '')
      return (
        <a key={i} href={url} className="neuro-link" onClick={handleExternalClick(url)} target="_blank" rel="noreferrer">
          {url}
        </a>
      )
    }
    return <span key={i}>{part}</span>
  })
}

/** Печатная машинка: плавно раскрывает текст ответа Нейро. */
function TypingText({ text, onProgress, onDone }: { text: string; onProgress?: () => void; onDone?: () => void }) {
  const [shown, setShown] = useState(0)
  useEffect(() => {
    setShown(0)
    const total = text.length
    const step = Math.max(1, Math.round(total / 110)) // ~110 кадров на любой длины ответ
    let i = 0
    const id = window.setInterval(() => {
      i = Math.min(total, i + step)
      setShown(i)
      onProgress?.()
      if (i >= total) {
        window.clearInterval(id)
        onDone?.()
      }
    }, 18)
    return () => window.clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text])
  return (
    <>
      {renderContent(text.slice(0, shown))}
      {shown < text.length && <span className="neuro-caret" />}
    </>
  )
}

interface Suggest {
  title: string
  hint: string
  prompt: string
  hidden?: boolean
  Icon: typeof IconSparkle
}

/** 10 типов заказчиков для тренажёра переговоров (Нейро-заказчик). */
const CLIENT_TYPES: Suggest[] = [
  { title: 'Обычный заказчик', hint: 'спокойный диалог, разогрев', prompt: 'Играй обычного адекватного заказчика: спокойный, вежливый, но своё не отдаёшь даром — уточняешь, сравниваешь, решаешь без спешки. У тебя небольшой блог, нужно смонтировать ролик. Начни диалог короткой живой фразой.', hidden: true, Icon: IconSparkle },
  { title: 'Жёсткий торг', hint: 'будет сбивать цену', prompt: 'Играй заказчика, который жёстко продавливает цену: на любую сумму — «дорого», «другие за половину делают», «ну давай хотя бы minus 30%». Давишь, но если монтажёр уверенно и по делу обосновывает цену — нехотя уважаешь и можешь согласиться. Если мнётся — дожимаешь в пол. Начни диалог.', hidden: true, Icon: IconBolt },
  { title: 'Размытое ТЗ', hint: 'сам не знает, что хочет', prompt: 'Играй заказчика, который сам толком не знает, чего хочет: «ну надо чтобы было красиво и цепляло», «как у блогеров». Конкретику (хронометраж, формат, исходники, референсы) выдавай по чуть-чуть и только под прямыми вопросами, иногда отвечай «да я хз, ты же спец». Начни диалог.', hidden: true, Icon: IconFx },
  { title: 'Срочный заказ', hint: 'горящие сроки, давит', prompt: 'Играй нервного заказчика, которому нужно «на вчера»: горят сроки, ты подгоняешь, психуешь, спрашиваешь «успеешь до завтра?», раздражаешься на долгие уточнения. За срочность нехотя готов доплатить, если монтажёр это грамотно поднимет. Начни диалог.', hidden: true, Icon: IconClock },
  { title: 'Перфекционист', hint: 'много правок и придирок', prompt: 'Играй придирчивого перфекциониста: цепляешься к мелочам, «тут звук не такой», «переход не нравится», намекаешь на бесконечные правки. Проверяешь, зафиксирует ли монтажёр число правок и границы. Если не зафиксировал — дожимаешь бесплатными доработками. Начни диалог.', hidden: true, Icon: IconStar },
  { title: 'Новичок-блогер', hint: 'малый бюджет, не знает терминов', prompt: 'Играй начинающего блогера: бюджет маленький (пара тысяч), терминов не знаешь, путаешься («это как, обрезать по кусочкам?»), боишься переплатить и что «кинут». Тепло реагируешь, если монтажёр объясняет по-простому и не грузит. Начни диалог.', hidden: true, Icon: IconFire },
  { title: 'Крупный бренд', hint: 'формальный, бриф и договор', prompt: 'Играй менеджера крупного бренда: тон деловой, но живой. Говоришь про бриф, дедлайны, договор, оплату по этапам, NDA. Бюджет есть, но требуешь профессионализма: портфолио, сроки, ответственность. Размытые ответы монтажёра тебя настораживают. Начни диалог.', hidden: true, Icon: IconUsers },
  { title: 'Подозрительный (скам-риск)', hint: 'странная схема оплаты', prompt: 'Играй заказчика с сомнительной схемой: просишь сделать «тестовый ролик» бесплатно «чтобы оценить», или предлагаешь странную оплату (после публикации, через непонятный сервис, с предоплатой ОТ монтажёра). Прямо в скаме не признавайся, дави на доверие и «большой проект впереди». Если монтажёр распознаёт риск и ставит условия — юли или сливайся. Начни диалог.', hidden: true, Icon: IconShield },
  { title: 'Постоянный клиент', hint: 'хочет скидку за объём', prompt: 'Играй возвращающегося клиента: намекаешь, что заказов будет много, поэтому «сделай подешевле по-дружески». Давишь на лояльность и объём, чтобы выбить цену вниз. Уважаешь, если монтажёр держит адекватную ставку и предлагает разумный пакет. Начни диалог.', hidden: true, Icon: IconGrid },
  { title: 'Молчун', hint: 'отвечает односложно', prompt: 'Играй немногословного заказчика: отвечаешь коротко — «да», «норм», «сколько?», «ок подумаю». Детали приходится вытягивать клещами. Если монтажёр задаёт точные закрытые вопросы — отвечаешь по делу; на воду и монологи — молчишь или «угу». Начни диалог.', hidden: true, Icon: IconSearch },
]

const CHAT_SUGGESTS: Suggest[] = [
  { title: 'Найди заказы по Reels', hint: 'из живой ленты', prompt: 'Найди в ленте заказы по Reels.', Icon: IconChart },
  { title: 'Как поднять цену', hint: 'аргументы для заказчика', prompt: 'Как обосновать заказчику более высокую цену за монтаж?', Icon: IconBolt },
  { title: 'Шаблон отклика', hint: 'цепляющее первое сообщение', prompt: 'Напиши шаблон первого сообщения-отклика заказчику на монтаж Reels.', Icon: IconSparkle },
]

const MODE_LABEL: Record<Mode, string> = { client: 'Нейро-заказчик', chat: 'Нейро-чат' }

export default function NeuroScreen() {
  const profile = useStore((s) => s.profile)
  // Greeting uses only the first word/name — long Telegram names (e.g.
  // "Динар | Video Editor (EN/RU)") blow up the huge hero title on desktop.
  const fullName = profile.name || profile.handle || 'монтажёр'
  const name = fullName.split(/[|,/·]|\s{2,}/)[0].trim().split(/\s+/)[0] || 'монтажёр'
  const neuroChats = useStore((s) => s.neuroChats)
  const activeChatId = useStore((s) => s.activeChatId)
  const createNeuroChat = useStore((s) => s.createNeuroChat)
  const setActiveChat = useStore((s) => s.setActiveChat)
  const setChatMessages = useStore((s) => s.setChatMessages)
  const deleteNeuroChat = useStore((s) => s.deleteNeuroChat)
  const notify = useStore((s) => s.notify)

  const [sub, setSub] = useState<SubscriptionState | null>(null)
  const [subLoading, setSubLoading] = useState(true)
  const [heroMode, setHeroMode] = useState<Mode>('client')
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [typing, setTyping] = useState<{ chatId: string; text: string } | null>(null)
  const [usage, setUsage] = useState<NeuroUsage | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const drawerRef = useDialogFocus<HTMLDivElement>(sidebarOpen, () => setSidebarOpen(false))

  // Крутим фразы «размышления», пока Нейро думает.
  const [thinkIdx, setThinkIdx] = useState(0)
  useEffect(() => {
    if (!busy) return
    setThinkIdx(Math.floor(Math.random() * THINKING_PHRASES.length))
    const id = window.setInterval(() => setThinkIdx((i) => (i + 1) % THINKING_PHRASES.length), 1800)
    return () => window.clearInterval(id)
  }, [busy])

  // ---- Голосовой ввод (Web Speech API) ----
  const recognitionRef = useRef<{ stop: () => void; start: () => void } | null>(null)
  const manualStopRef = useRef(false)
  const baseInputRef = useRef('')
  const [listening, setListening] = useState(false)
  const speechInputSupported =
    typeof window !== 'undefined' &&
    !!((window as unknown as Record<string, unknown>).SpeechRecognition ||
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition)

  const toggleListening = () => {
    if (!speechInputSupported) return
    haptic('light')
    if (listening) {
      manualStopRef.current = true
      recognitionRef.current?.stop()
      setListening(false)
      return
    }
    const W = window as unknown as Record<string, new () => never>
    const SR = (W.SpeechRecognition || W.webkitSpeechRecognition) as unknown as new () => {
      lang: string
      interimResults: boolean
      continuous: boolean
      onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void
      onend: () => void
      onerror: (e: { error?: string }) => void
      start: () => void
      stop: () => void
    }
    const rec = new SR()
    rec.lang = 'ru-RU'
    rec.interimResults = true
    // Непрерывный режим — не выключается сам после короткой паузы.
    rec.continuous = true
    // Сохраняем уже набранный текст, чтобы дописывать распознанное, а не затирать.
    baseInputRef.current = input ? input.replace(/\s+$/, '') + ' ' : ''
    rec.onresult = (e) => {
      let text = ''
      for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript
      setInput((baseInputRef.current + text).trimStart())
    }
    rec.onend = () => {
      // Браузер завершил сессию (тайм-аут тишины) — если не остановили вручную,
      // тихо перезапускаем, чтобы запись «не отваливалась» сама.
      if (manualStopRef.current) {
        setListening(false)
        return
      }
      try {
        rec.start()
      } catch {
        setListening(false)
      }
    }
    rec.onerror = (e) => {
      // «no-speech»/«aborted» не критичны (перезапуск в onend разрулит); иначе гасим.
      if (e?.error && e.error !== 'no-speech' && e.error !== 'aborted') {
        manualStopRef.current = true
        setListening(false)
      }
    }
    recognitionRef.current = rec
    manualStopRef.current = false
    try {
      rec.start()
      setListening(true)
    } catch {
      setListening(false)
    }
  }

  useEffect(() => {
    fetchMe().then((res) => {
      if (res.ok && res.subscription) setSub(res.subscription)
      setSubLoading(false)
    })
    fetchNeuroUsage().then((u) => u && setUsage(u))
  }, [])

  // Останавливаем запись и озвучку при уходе с экрана.
  useEffect(() => {
    return () => {
      manualStopRef.current = true
      recognitionRef.current?.stop()
    }
  }, [])

  const activeChat = useMemo(
    () => neuroChats.find((c) => c.id === activeChatId) ?? null,
    [neuroChats, activeChatId],
  )
  const mode: Mode = activeChat?.mode ?? heroMode
  const messages = activeChat?.messages ?? []
  const visible = messages.filter((m) => !m.hidden)
  const started = !!activeChat
  const analyzeBucket = usage?.clientAnalyze
  const analyzeLeft = usage?.unlimited
    ? Infinity
    : analyzeBucket
      ? Math.max(0, analyzeBucket.limit - analyzeBucket.used)
      : 20

  const clientChats = useMemo(() => neuroChats.filter((c) => c.mode === 'client'), [neuroChats])
  const chatChats = useMemo(() => neuroChats.filter((c) => c.mode === 'chat'), [neuroChats])

  const scrollToBottom = () => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }
  useEffect(() => {
    scrollToBottom()
  }, [visible.length, busy, activeChatId])

  // Запрос ответа Нейро по готовому списку сообщений (используется и в send, и в regenerate).
  const requestReply = async (chatId: string, sendMode: Mode, baseMsgs: NeuroMsg[]) => {
    setBusy(true)
    const payload: NeuroMessage[] = baseMsgs.map((m) => ({ role: m.role, content: m.content }))
    const res = await neuroChat(sendMode, payload)
    setBusy(false)
    if (res.usage) setUsage(res.usage)
    if (res.ok && res.reply) {
      setChatMessages(chatId, [
        ...baseMsgs,
        { role: 'assistant', content: res.reply, orders: res.orders, followups: res.followups },
      ])
      setTyping({ chatId, text: res.reply })
    } else if (res.error === 'limit_reached') {
      setError(
        sendMode === 'chat'
          ? 'Дневной лимит Нейро-чата исчерпан (200 сообщений). Лимит обновится завтра.'
          : 'Дневной лимит Нейро-заказчика исчерпан (100 сообщений). Лимит обновится завтра.',
      )
    } else {
      setError(
        res.error === 'neuro_not_configured'
          ? 'Нейросеть ещё не подключена. Добавь ключ на сервере.'
          : 'Не удалось получить ответ. Попробуй ещё раз.',
      )
    }
  }

  const send = async (text: string, hidden = false) => {
    const content = text.trim()
    if (!content || busy) return
    haptic('light')
    setError('')

    let chatId = activeChat?.id ?? null
    let baseMsgs: NeuroMsg[] = activeChat?.messages ?? []
    const sendMode: Mode = activeChat?.mode ?? heroMode
    if (!chatId) {
      chatId = createNeuroChat(sendMode)
      baseMsgs = []
    }

    const next: NeuroMsg[] = [...baseMsgs, { role: 'user', content, hidden }]
    setChatMessages(chatId, next)
    setInput('')
    await requestReply(chatId, sendMode, next)
  }

  // «Разбор»: анализ всего прошедшего диалога — Нейро находит ошибки монтажёра в переговорах.
  const runAnalysis = async () => {
    if (busy || !activeChat || activeChat.mode !== 'client') return
    const hasUser = activeChat.messages.some((m) => m.role === 'user' && !m.hidden)
    if (!hasUser) {
      notify('Сначала ответь заказчику — потом разберём диалог')
      return
    }
    haptic('light')
    setError('')
    setBusy(true)
    const payload: NeuroMessage[] = activeChat.messages.map((m) => ({ role: m.role, content: m.content }))
    const res = await neuroChat('client', payload, false, true)
    setBusy(false)
    if (res.usage) setUsage(res.usage)
    if (res.ok && res.reply) {
      setChatMessages(activeChat.id, [...activeChat.messages, { role: 'assistant', content: res.reply }])
      setTyping({ chatId: activeChat.id, text: res.reply })
    } else if (res.error === 'limit_reached') {
      setError('Дневной лимит разбора диалогов исчерпан (20 раз). Лимит обновится завтра.')
    } else {
      setError('Не удалось сделать разбор. Попробуй ещё раз.')
    }
  }

  // Перегенерировать последний ответ Нейро (повторный запрос по тому же контексту).
  const regenerate = async () => {
    if (busy || !activeChat) return
    haptic('light')
    setError('')
    const msgs = activeChat.messages
    // Находим индекс последнего сообщения пользователя — обрезаем ответы после него.
    let lastUser = -1
    for (let i = msgs.length - 1; i >= 0; i--) {
      if (msgs[i].role === 'user') {
        lastUser = i
        break
      }
    }
    if (lastUser === -1) return
    const base = msgs.slice(0, lastUser + 1)
    setTyping(null)
    setChatMessages(activeChat.id, base)
    await requestReply(activeChat.id, activeChat.mode, base)
  }

  // Копировать / оценить ответ.
  const copyReply = async (text: string) => {
    haptic('light')
    try {
      await navigator.clipboard.writeText(stripMarkdown(text))
      notify('Ответ скопирован')
    } catch {
      notify('Не удалось скопировать')
    }
  }
  const rateReply = (index: number, value: 'up' | 'down') => {
    if (!activeChat) return
    haptic('select')
    const updated = activeChat.messages.map((m, i) =>
      i === index ? { ...m, feedback: m.feedback === value ? undefined : value } : m,
    )
    setChatMessages(activeChat.id, updated)
    notify(value === 'up' ? 'Спасибо за оценку' : 'Учту — стану лучше')
  }

  const newChat = (m: Mode) => {
    haptic('select')
    setError('')
    setHeroMode(m)
    createNeuroChat(m)
    setSidebarOpen(false)
  }

  const openChat = (id: string) => {
    haptic('select')
    setError('')
    setTyping(null)
    setActiveChat(id)
    setSidebarOpen(false)
  }

  const removeChat = (e: React.MouseEvent, id: string) => {
    e.stopPropagation()
    haptic('light')
    deleteNeuroChat(id)
  }

  const renderFolder = (m: Mode, chats: NeuroChat[], Icon: typeof IconSparkle) => (
    <div className="sc-neuro-folder">
      <div className="sc-neuro-folder__head">
        <Icon width={14} height={14} />
        <span>{MODE_LABEL[m]}</span>
        <button
          className="sc-neuro-folder__add"
          onClick={() => newChat(m)}
          aria-label="Новый чат"
          data-tooltip="Новый чат"
        >
          <IconPlus width={14} height={14} />
        </button>
      </div>
      <div className="sc-neuro-folder__list">
        {chats.length === 0 ? (
          <p className="sc-neuro-folder__empty">Пусто</p>
        ) : (
          chats.map((c) => (
            <button
              key={c.id}
              className={`sc-neuro-thread ${c.id === activeChatId ? 'is-active' : ''}`}
              onClick={() => openChat(c.id)}
            >
              <span className="sc-neuro-thread__title">{c.title}</span>
                <span className="sc-neuro-thread__del" onClick={(e) => removeChat(e, c.id)} data-tooltip="Удалить">
                <IconTrash width={13} height={13} />
              </span>
            </button>
          ))
        )}
      </div>
    </div>
  )

  // Стартовая панель: для заказчика — 10 типов, для чата — подсказки.
  const starter = (m: Mode) => {
    const items = m === 'client' ? CLIENT_TYPES : CHAT_SUGGESTS
    return (
      <div className="sc-neuro-starter">
        {m === 'client' && (
          <p className="sc-neuro-starter__title">Выбери, какого заказчика сыграет Нейро</p>
        )}
        <div className="sc-neuro-prompts">
          {items.map((s) => (
            <button
              key={s.title}
              type="button"
              className="sc-neuro-prompt"
              onClick={() => void send(s.prompt, s.hidden)}
              disabled={busy}
            >
              <span className="sc-neuro-prompt__icon">
                <s.Icon width={16} height={16} />
              </span>
              <span className="sc-neuro-prompt__body">
                <b>{s.title}</b>
                <span>{s.hint}</span>
              </span>
              <IconChevron className="sc-neuro-prompt__chevron" width={14} height={14} />
            </button>
          ))}
        </div>
      </div>
    )
  }

  // ---- Гейт доступа: «Нейро» только для PRO/владельца ----
  if (!subLoading && sub && !sub.neuro) {
    return (
      <div className="screen sc-screen sc-screen--narrow">
        <div className="sc-pro-upsell">
          <div className="sc-pro-upsell__icon">
            <IconSparkle width={26} height={26} />
          </div>
          <h1 className="sc-h1" style={{ fontSize: 'clamp(24px, 5vw, 32px)', marginTop: 8 }}>
            Нейро в <span style={{ color: 'var(--sc-accent-2)' }}>PRO</span>
          </h1>
          <p className="sc-text-lead" style={{ maxWidth: 480, marginTop: 8 }}>
            Тренажёр переговоров с ИИ-заказчиком и умный чат-помощник. Доступны на тарифе Scout PRO.
          </p>
          <ul className="sc-pro-upsell__list">
            <li>
              <span className="sc-app-icon"><IconSparkle width={16} height={16} /></span>
              Нейро-заказчик: тренировка переговоров и «Разбор» диалога с ошибками
            </li>
            <li>
              <span className="sc-app-icon"><IconBolt width={16} height={16} /></span>
              Нейро-чат: цены, отклики, поиск заказов прямо в ленте
            </li>
          </ul>
          {sub.proUrl ? (
            <button
              className="sc-btn sc-btn--primary sc-btn--lg"
              onClick={() => { haptic('light'); openExternal(sub.proUrl!) }}
            >
              <IconStar width={16} height={16} />
              <span>Перейти на PRO</span>
            </button>
          ) : (
            <p className="sc-text-mute">Тариф PRO скоро появится — следи за обновлениями.</p>
          )}
        </div>
      </div>
    )
  }

  const sidebarBody = (
    <>
      <Button
        variant="primary"
        size="sm"
        iconLeft={<IconPlus width={15} height={15} />}
        onClick={() => newChat(mode)}
      >
        Новый чат
      </Button>
      <div className="sc-neuro-sidebar__folders">
        {renderFolder('client', clientChats, IconSparkle)}
        {renderFolder('chat', chatChats, IconBolt)}
      </div>
    </>
  )

  return (
    <div className="screen sc-neuro">
      <div className="sc-neuro-layout">
        <aside className="sc-neuro-sidebar sc-neuro-sidebar--desktop">
          <div className="sc-neuro-sidebar__title">
            <IconCatLogo width={20} height={20} />
            История
          </div>
          {sidebarBody}
        </aside>

        {/* Mobile: drawer в портале — fixed позиционируется от viewport,
            а не от transformed-обёртки экрана (framer-motion). */}
        {sidebarOpen && (
          <Portal>
            <div
              ref={drawerRef}
              className="sc-neuro-drawer"
              role="dialog"
              aria-modal="true"
              aria-label="История чатов"
              tabIndex={-1}
              onClick={() => setSidebarOpen(false)}
            >
              <aside className="sc-neuro-drawer__panel" onClick={(event) => event.stopPropagation()}>
                <header className="sc-neuro-drawer__head">
                  <span className="sc-neuro-sidebar__title">
                    <IconCatLogo width={20} height={20} />
                    История
                  </span>
                  <IconButton size="sm" label="Закрыть историю" onClick={() => setSidebarOpen(false)}>
                    <IconX width={16} height={16} />
                  </IconButton>
                </header>
                <div className="sc-neuro-drawer__body">{sidebarBody}</div>
              </aside>
            </div>
          </Portal>
        )}

        <div className="sc-neuro-main">
          {started ? (
            <>
              <div className="sc-neuro-chat__top">
                <IconButton size="sm" label="История" onClick={() => setSidebarOpen(true)}>
                  <IconMenu width={16} height={16} />
                </IconButton>
                <span className="sc-neuro-chat__badge">{MODE_LABEL[mode]}</span>
              </div>
            <div className="sc-neuro-chat" ref={scrollRef}>
              {visible.length === 0 && !busy ? (
                starter(mode)
              ) : (
                visible.map((m, i) => {
                  const isCoach = m.role === 'assistant' && /^\s*(стоп|разбор)\b/i.test(m.content)
                  const isLastAssistant = m.role === 'assistant' && i === visible.length - 1
                  const animate =
                    isLastAssistant && typing && typing.chatId === activeChat?.id && typing.text === m.content
                  return (
                    <Fragment key={i}>
                      <div
                        className={`sc-neuro-msg ${m.role === 'user' ? 'is-user' : 'is-ai'} ${isCoach ? 'is-coach' : ''}`}
                      >
                        {m.role === 'assistant' ? (
                          animate ? (
                            <TypingText text={m.content} onProgress={scrollToBottom} onDone={() => setTyping(null)} />
                          ) : (
                            renderContent(m.content)
                          )
                        ) : (
                          m.content
                        )}
                      </div>
                      {m.role === 'assistant' && mode === 'chat' && !animate && (
                        <div className="sc-neuro-acts">
                          <button
                            className="sc-neuro-act"
                            aria-label="Копировать"
                            data-tooltip="Копировать"
                            onClick={() => void copyReply(m.content)}
                          >
                            <IconCopy width={15} height={15} />
                          </button>
                          <button
                            className={`sc-neuro-act ${m.feedback === 'up' ? 'is-on is-up' : ''}`}
                            aria-label="Хороший ответ"
                            data-tooltip="Хороший ответ"
                            onClick={() => rateReply(i, 'up')}
                          >
                            <IconLike width={15} height={15} />
                          </button>
                          <button
                            className={`sc-neuro-act ${m.feedback === 'down' ? 'is-on is-down' : ''}`}
                            aria-label="Плохой ответ"
                            data-tooltip="Плохой ответ"
                            onClick={() => rateReply(i, 'down')}
                          >
                            <IconDislike width={15} height={15} />
                          </button>
                          {isLastAssistant && (
                            <button
                            className="sc-neuro-act"
                            aria-label="Сгенерировать заново"
                            data-tooltip="Сгенерировать заново"
                              onClick={() => void regenerate()}
                              disabled={busy}
                            >
                              <IconRefresh width={15} height={15} />
                            </button>
                          )}
                        </div>
                      )}
                      {m.role === 'assistant' && m.orders && m.orders.length > 0 && !animate && (
                        <div className="sc-neuro-orders">
                          {m.orders.map((o) => (
                            <NeuroOrderCard key={o.id} order={o} />
                          ))}
                        </div>
                      )}
                      {m.role === 'assistant' &&
                        mode === 'chat' &&
                        isLastAssistant &&
                        !animate &&
                        m.followups &&
                        m.followups.length > 0 && (
                          <div className="sc-neuro-followups">
                            {m.followups.map((f, fi) => (
                              <button
                                key={fi}
                                className="sc-neuro-followup"
                                onClick={() => void send(f)}
                                disabled={busy}
                              >
                                <IconCornerArrow width={13} height={13} />
                                {f}
                              </button>
                            ))}
                          </div>
                        )}
                    </Fragment>
                  )
                })
              )}
              {busy && (
                <div className="sc-neuro-thinking">
                  <span className="sc-neuro-thinking__cat">
                    <IconCatLogo width={26} height={26} />
                  </span>
                  <span className="sc-neuro-thinking__text">{THINKING_PHRASES[thinkIdx]}</span>
                  <span className="sc-neuro-thinking__dots">
                    <span />
                    <span />
                    <span />
                  </span>
                </div>
              )}
              {error && <div className="sc-neuro-error">{error}</div>}
            </div>
            </>
          ) : (
            <div className="sc-neuro-hero">
              <div className="sc-neuro-hero__top">
                <IconButton size="sm" label="История" onClick={() => setSidebarOpen(true)}>
                  <IconMenu width={16} height={16} />
                </IconButton>
              </div>
              <div className="sc-neuro-mascot">
                <Mascot />
              </div>
              <h1 className="sc-neuro-hero__title">
                Дарова, <span className="sc-neuro-hero__name">{name}</span>!
              </h1>
              <p className="sc-neuro-hero__sub">
                {heroMode === 'client'
                  ? 'Тренируй переговоры — Нейро играет заказчика. Выбери тип ниже или просто напиши.'
                  : 'Помощник монтажёра: цены, отклики, общение с клиентом, поиск заказов в ленте.'}
              </p>
              <SegmentedControl
                value={heroMode}
                onChange={setHeroMode}
                ariaLabel="Режим Нейро"
                className="sc-neuro-hero__switch"
                options={[
                  { value: 'client', label: 'Нейро-заказчик' },
                  { value: 'chat', label: 'Нейро-чат' },
                ]}
              />
              {heroMode === 'client' && (
                <p className="sc-neuro-hero__hint">
                  Отвечай заказчику, а когда захочешь — жми «Разбор» в строке ввода: Нейро проанализирует
                  весь диалог и покажет твои ошибки в переговорах и как отвечать лучше.
                </p>
              )}
              {starter(heroMode)}
              {error && <div className="sc-neuro-error">{error}</div>}
            </div>
          )}

          <form
            className="sc-neuro-bar"
            onSubmit={(e) => {
              e.preventDefault()
              void send(input)
            }}
          >
            {mode === 'client' && (
              <button
                type="button"
                className="sc-neuro-bar__analyze"
                onClick={() => {
                  void runAnalysis()
                }}
                disabled={busy}
                aria-label={
                  analyzeLeft === Infinity
                    ? 'Разбор диалога — без лимита'
                    : `Разбор диалога — осталось ${analyzeLeft} из 20 сегодня`
                }
              >
                <IconShield width={14} height={14} />
                <span>Разбор</span>
              </button>
            )}
            <input
              className="sc-neuro-bar__input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={mode === 'client' ? 'Ответь заказчику…' : 'Опиши, что нужно…'}
              disabled={busy}
            />
            {speechInputSupported && (
              <button
                type="button"
                className={`sc-neuro-bar__mic ${listening ? 'is-on' : ''}`}
                onClick={toggleListening}
                data-tooltip={listening ? 'Остановить запись' : 'Голосовой ввод'}
                aria-label="Голосовой ввод"
              >
                <IconMic width={16} height={16} />
              </button>
            )}
            {usage && <UsageRing usage={usage} mode={mode} />}
            <button
              type="submit"
              className="sc-neuro-bar__send"
              disabled={busy || !input.trim()}
              aria-label="Отправить"
              data-tooltip="Отправить"
            >
              {/* Bolt зарезервирован за «Откликом» — в чате отправка стрелкой */}
              <IconArrowUp width={16} height={16} />
            </button>
          </form>
          <p className="sc-neuro-disclaimer">Нейро может ошибаться — проверяй важную информацию.</p>
        </div>
      </div>
    </div>
  )
}
