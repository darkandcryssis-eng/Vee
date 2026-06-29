import { useEffect, useMemo, useRef, useState, type ReactNode, Fragment } from 'react'
import { neuroChat, fetchMe, fetchNeuroUsage, neuroSpeak, type NeuroMessage, type SubscriptionState, type NeuroUsage } from '@/lib/api'
import { useStore, type NeuroMsg, type NeuroChat } from '@/store/useStore'
import { type Order, exchangeById } from '@/data/catalog'
import {
  IconSparkle,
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
  IconVolume,
  IconVolumeOff,
  IconCopy,
  IconLike,
  IconDislike,
  IconRefresh,
  IconCornerArrow,
} from '@/components/icons'
import { haptic } from '@/lib/telegram'
import { openExternal, handleExternalClick } from '@/lib/openExternal'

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
      className="neuro-order-card"
      href={order.url}
      onClick={handleExternalClick(order.url)}
      target="_blank"
      rel="noreferrer"
      style={{ ['--exc' as string]: ex.color }}
    >
      <div className="noc-main">
        <span className="noc-src">
          <span className="noc-dot" />
          {ex.name}
        </span>
        <p className="noc-title">{order.title}</p>
        <span className="noc-budget">
          {order.budget > 0 ? `${order.budget.toLocaleString('ru')} ₽` : 'по договорённости'}
        </span>
      </div>
      <IconChevron className="noc-arrow" width={16} height={16} />
    </a>
  )
}

/** Маскот: загруженная картинка /assets/neuro-cat.png, при отсутствии — рисованный SVG-котик. */
function Mascot() {
  const [err, setErr] = useState(false)
  if (err) return <IconCatLogo width={44} height={44} />
  return <img className="neuro-mascot-img" src="/assets/neuro-cat.png" alt="KantHUB" onError={() => setErr(true)} />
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
    <div className={`neuro-usage ${low ? 'low' : ''}`}>
      <svg width="28" height="28" viewBox="0 0 28 28">
        <circle className="neuro-usage-track" cx="14" cy="14" r={r} />
        {!noLimit && (
          <circle
            className="neuro-usage-arc"
            cx="14"
            cy="14"
            r={r}
            strokeDasharray={circ}
            strokeDashoffset={circ * (1 - ratio)}
            transform="rotate(-90 14 14)"
          />
        )}
      </svg>
      <span className="neuro-usage-label">{noLimit ? '∞' : remaining}</span>
      <span className="neuro-usage-tip" role="tooltip">{tip}</span>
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

/** Выбирает самый «живой» русский голос из доступных в системе (нейронные/онлайн лучше «desktop»). */
function pickRussianVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const ru = voices.filter((v) => /ru[-_]?ru/i.test(v.lang) || /russian|русск/i.test(v.name))
  if (!ru.length) return null
  const score = (v: SpeechSynthesisVoice): number => {
    const n = v.name.toLowerCase()
    let s = 0
    if (/natural|neural|online/.test(n)) s += 120 // нейронные голоса звучат естественно
    if (/google|yandex|alena|алёна|алиса/.test(n)) s += 70
    if (/milena|pavel|irina|tatyana|maxim|dmitry|svetlana/.test(n)) s += 30
    if (/desktop|espeak|compact|robot/.test(n)) s -= 60 // старые роботизированные
    if (v.localService === false) s += 25 // онлайн-голоса обычно качественнее
    return s
  }
  return ru.slice().sort((a, b) => score(b) - score(a))[0]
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
  { title: 'Обычный заказчик', hint: 'спокойный диалог, разогрев', prompt: 'Веди себя как обычный спокойный заказчик видеомонтажа. Начни диалог.', hidden: true, Icon: IconSparkle },
  { title: 'Жёсткий торг', hint: 'будет сбивать цену', prompt: 'Веди себя как заказчик, который жёстко торгуется и говорит, что другие делают дешевле. Начни диалог.', hidden: true, Icon: IconBolt },
  { title: 'Размытое ТЗ', hint: 'сам не знает, что хочет', prompt: 'Веди себя как заказчик с очень размытым ТЗ; детали раскрывай только если их прямо спрашивают. Начни диалог.', hidden: true, Icon: IconFx },
  { title: 'Срочный заказ', hint: 'горящие сроки, давит', prompt: 'Веди себя как заказчик, которому монтаж нужен очень срочно, «на вчера», и он нервничает по срокам. Начни диалог.', hidden: true, Icon: IconClock },
  { title: 'Перфекционист', hint: 'много правок и придирок', prompt: 'Веди себя как придирчивый заказчик-перфекционист, который требует много правок и цепляется к деталям. Начни диалог.', hidden: true, Icon: IconStar },
  { title: 'Новичок-блогер', hint: 'малый бюджет, не знает терминов', prompt: 'Веди себя как начинающий блогер с маленьким бюджетом, который не знает монтажных терминов. Начни диалог.', hidden: true, Icon: IconFire },
  { title: 'Крупный бренд', hint: 'формальный, бриф и договор', prompt: 'Веди себя как представитель крупного бренда: формальный тон, говоришь про бриф, сроки, договор и оплату по этапам. Начни диалог.', hidden: true, Icon: IconUsers },
  { title: 'Подозрительный (скам-риск)', hint: 'странная схема оплаты', prompt: 'Веди себя как подозрительный заказчик с сомнительной схемой (просит сделать тест бесплатно или предлагает странную предоплату). Не признавайся прямо, что это скам. Начни диалог.', hidden: true, Icon: IconShield },
  { title: 'Постоянный клиент', hint: 'хочет скидку за объём', prompt: 'Веди себя как постоянный клиент, который хочет скидку за объём и долгое сотрудничество. Начни диалог.', hidden: true, Icon: IconGrid },
  { title: 'Молчун', hint: 'отвечает односложно', prompt: 'Веди себя как немногословный заказчик: отвечай коротко и односложно, детали приходится вытягивать вопросами. Начни диалог.', hidden: true, Icon: IconSearch },
]

const CHAT_SUGGESTS: Suggest[] = [
  { title: 'Найди заказы по Reels', hint: 'из живой ленты', prompt: 'Найди в ленте заказы по Reels.', Icon: IconChart },
  { title: 'Как поднять цену', hint: 'аргументы для заказчика', prompt: 'Как обосновать заказчику более высокую цену за монтаж?', Icon: IconBolt },
  { title: 'Шаблон отклика', hint: 'цепляющее первое сообщение', prompt: 'Напиши шаблон первого сообщения-отклика заказчику на монтаж Reels.', Icon: IconSparkle },
]

const MODE_LABEL: Record<Mode, string> = { client: 'Нейро-заказчик', chat: 'Нейро-чат' }

export default function NeuroScreen() {
  const profile = useStore((s) => s.profile)
  const name = profile.name || profile.handle || 'монтажёр'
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
  const [stopMode, setStopMode] = useState(false)
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [typing, setTyping] = useState<{ chatId: string; text: string } | null>(null)
  const [usage, setUsage] = useState<NeuroUsage | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  // Крутим фразы «размышления», пока Нейро думает.
  const [thinkIdx, setThinkIdx] = useState(0)
  useEffect(() => {
    if (!busy) return
    setThinkIdx(Math.floor(Math.random() * THINKING_PHRASES.length))
    const id = window.setInterval(() => setThinkIdx((i) => (i + 1) % THINKING_PHRASES.length), 1800)
    return () => window.clearInterval(id)
  }, [busy])

  // ---- Голосовой ввод (Web Speech API) ----
  const recognitionRef = useRef<{ stop: () => void } | null>(null)
  const [listening, setListening] = useState(false)
  const speechInputSupported =
    typeof window !== 'undefined' &&
    !!((window as unknown as Record<string, unknown>).SpeechRecognition ||
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition)

  const toggleListening = () => {
    if (!speechInputSupported) return
    haptic('light')
    if (listening) {
      recognitionRef.current?.stop()
      return
    }
    const W = window as unknown as Record<string, new () => never>
    const SR = (W.SpeechRecognition || W.webkitSpeechRecognition) as unknown as new () => {
      lang: string
      interimResults: boolean
      continuous: boolean
      onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void
      onend: () => void
      onerror: () => void
      start: () => void
      stop: () => void
    }
    const rec = new SR()
    rec.lang = 'ru-RU'
    rec.interimResults = true
    rec.continuous = false
    rec.onresult = (e) => {
      let text = ''
      for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript
      setInput(text)
    }
    rec.onend = () => setListening(false)
    rec.onerror = () => setListening(false)
    recognitionRef.current = rec
    rec.start()
    setListening(true)
  }

  // ---- Озвучка ответов Нейро-заказчика (Web Speech Synthesis) ----
  const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window
  const voicesRef = useRef<SpeechSynthesisVoice[]>([])
  useEffect(() => {
    if (!ttsSupported) return
    const load = () => {
      voicesRef.current = window.speechSynthesis.getVoices()
    }
    load()
    window.speechSynthesis.addEventListener?.('voiceschanged', load)
    return () => window.speechSynthesis.removeEventListener?.('voiceschanged', load)
  }, [ttsSupported])
  const [voiceOn, setVoiceOn] = useState(() => {
    if (typeof window === 'undefined') return false
    return localStorage.getItem('neuroVoiceOn') === '1'
  })
  const toggleVoice = () => {
    haptic('select')
    setVoiceOn((v) => {
      const next = !v
      try {
        localStorage.setItem('neuroVoiceOn', next ? '1' : '0')
      } catch {
        /* localStorage недоступен */
      }
      if (!next) stopSpeaking()
      return next
    })
  }
  const audioElRef = useRef<HTMLAudioElement | null>(null)
  const audioCtxRef = useRef<AudioContext | null>(null)
  const srcNodeRef = useRef<AudioBufferSourceNode | null>(null)
  const getCtx = (): AudioContext | null => {
    if (typeof window === 'undefined') return null
    if (!audioCtxRef.current) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (AC) audioCtxRef.current = new AC()
    }
    const ctx = audioCtxRef.current
    if (ctx && ctx.state === 'suspended') void ctx.resume().catch(() => {})
    return ctx
  }
  /** Разблокировка звука: вызывается ВНУТРИ жеста (отправка сообщения). */
  const primeAudio = () => {
    if (!voiceOn) return
    getCtx() // создаём/возобновляем AudioContext в рамках жеста
  }
  const stopSpeaking = () => {
    try {
      srcNodeRef.current?.stop()
    } catch {
      /* уже остановлен */
    }
    srcNodeRef.current = null
    if (audioElRef.current) audioElRef.current.pause()
    if (ttsSupported) window.speechSynthesis.cancel()
  }
  const browserSpeak = (clean: string) => {
    if (!ttsSupported) return
    try {
      window.speechSynthesis.cancel()
      const u = new SpeechSynthesisUtterance(clean)
      const voice = pickRussianVoice(voicesRef.current)
      if (voice) u.voice = voice
      u.lang = voice?.lang || 'ru-RU'
      window.speechSynthesis.speak(u)
    } catch {
      /* синтез недоступен */
    }
  }
  /** Декодирует data-URL wav и проигрывает через Web Audio (надёжнее автозапуска <audio> в webview). */
  const playViaWebAudio = async (dataUrl: string): Promise<boolean> => {
    const ctx = getCtx()
    if (!ctx) return false
    try {
      const b64 = dataUrl.split(',')[1] ?? ''
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
      const audioBuf = await ctx.decodeAudioData(bytes.buffer)
      stopSpeaking()
      const node = ctx.createBufferSource()
      node.buffer = audioBuf
      node.connect(ctx.destination)
      node.start()
      srcNodeRef.current = node
      return true
    } catch {
      return false
    }
  }
  const speak = async (text: string) => {
    if (!voiceOn) return
    getCtx() // на случай вызова по тапу кнопки — возобновим контекст в жесте
    stopSpeaking()
    const clean = stripMarkdown(text)
    const { url, error } = await neuroSpeak(clean).catch(() => ({ url: null, error: 'network' as string | undefined }))
    if (!voiceOn) return
    if (error === 'tts_limit') {
      notify('Лимит озвучки на сегодня исчерпан')
      return
    }
    if (url) {
      // 1) Web Audio (надёжно). 2) обычный <audio>. 3) браузерный синтез.
      if (await playViaWebAudio(url)) return
      try {
        const a = audioElRef.current ?? (audioElRef.current = new Audio())
        a.src = url
        await a.play()
        return
      } catch {
        /* автозапуск заблокирован — упадём на браузерный голос */
      }
    }
    browserSpeak(clean)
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
      recognitionRef.current?.stop()
      try {
        srcNodeRef.current?.stop()
      } catch {
        /* уже остановлен */
      }
      if (audioElRef.current) audioElRef.current.pause()
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel()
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
    const res = await neuroChat(sendMode, payload, sendMode === 'client' && stopMode)
    setBusy(false)
    if (res.usage) setUsage(res.usage)
    if (res.ok && res.reply) {
      setChatMessages(chatId, [
        ...baseMsgs,
        { role: 'assistant', content: res.reply, orders: res.orders, followups: res.followups },
      ])
      setTyping({ chatId, text: res.reply })
      if (sendMode === 'client' && !/^\s*стоп\b/i.test(res.reply)) speak(res.reply)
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
    // В момент жеста разблокируем автозапуск аудио (для озвучки ответа заказчика).
    if ((activeChat?.mode ?? heroMode) === 'client') primeAudio()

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
    <div className="neuro-folder">
      <div className="neuro-folder-head">
        <Icon width={14} height={14} />
        <span>{MODE_LABEL[m]}</span>
        <button className="neuro-folder-add" onClick={() => newChat(m)} title="Новый чат" aria-label="Новый чат">
          <IconPlus width={14} height={14} />
        </button>
      </div>
      <div className="neuro-folder-list">
        {chats.length === 0 ? (
          <p className="neuro-folder-empty">Пусто</p>
        ) : (
          chats.map((c) => (
            <button
              key={c.id}
              className={`neuro-chat-item ${c.id === activeChatId ? 'active' : ''}`}
              onClick={() => openChat(c.id)}
            >
              <span className="neuro-chat-item-title">{c.title}</span>
              <span className="neuro-chat-item-del" onClick={(e) => removeChat(e, c.id)} title="Удалить">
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
      <div className="neuro-starter">
        {m === 'client' && <p className="neuro-starter-title">Выбери, какого заказчика сыграет Нейро</p>}
        <div className={`neuro-suggests ${m === 'client' ? 'grid' : ''}`}>
          {items.map((s) => (
            <button key={s.title} className="neuro-suggest" onClick={() => void send(s.prompt, s.hidden)} disabled={busy}>
              <s.Icon width={16} height={16} />
              <b>{s.title}</b>
              <span>{s.hint}</span>
            </button>
          ))}
        </div>
      </div>
    )
  }

  // ---- Гейт доступа: «Нейро» только для PRO/владельца ----
  if (!subLoading && sub && !sub.neuro) {
    return (
      <div className="screen neuro-screen">
        <div className="neuro-hero">
          <div className="neuro-mascot">
            <Mascot />
          </div>
          <h1 className="neuro-greeting">
            Нейро в <span className="accent">PRO</span>
          </h1>
          <p className="neuro-sub">
            Тренажёр переговоров с ИИ-заказчиком и умный чат-помощник доступны на тарифе <b>KantHUB PRO</b>.
          </p>
          <div className="neuro-pro-card">
            <div className="neuro-pro-feat"><IconSparkle width={16} height={16} /> Нейро-заказчик: тренировка переговоров и СТОП-режим с разбором</div>
            <div className="neuro-pro-feat"><IconBolt width={16} height={16} /> Нейро-чат: цены, отклики, поиск заказов прямо в ленте</div>
          </div>
          {sub.proUrl ? (
            <button className="btn-primary neuro-pro-cta" onClick={() => { haptic('light'); openExternal(sub.proUrl!) }}>
              <IconStar width={16} height={16} />
              Перейти на PRO
            </button>
          ) : (
            <p className="neuro-sub">Тариф PRO скоро появится — следи за обновлениями.</p>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="screen neuro-screen">
      <div className={`neuro-layout ${sidebarOpen ? 'open' : ''}`}>
        <aside className="neuro-sidebar">
          <div className="neuro-sidebar-title">
            <IconCatLogo width={20} height={20} />
            История
          </div>
          <button className="neuro-newchat" onClick={() => newChat(mode)}>
            <IconPlus width={16} height={16} />
            Новый чат
          </button>
          <div className="neuro-folders">
            {renderFolder('client', clientChats, IconSparkle)}
            {renderFolder('chat', chatChats, IconBolt)}
          </div>
        </aside>
        <div className="neuro-scrim" onClick={() => setSidebarOpen(false)} />

        <div className="neuro-main">
          {started ? (
            <div className="neuro-chat" ref={scrollRef}>
              <div className="neuro-chat-top">
                <button className="neuro-menu-btn" onClick={() => setSidebarOpen(true)} aria-label="История">
                  <IconMenu width={16} height={16} />
                </button>
                <span className={`neuro-chat-badge ${mode}`}>{MODE_LABEL[mode]}</span>
              </div>

              {visible.length === 0 && !busy ? (
                starter(mode)
              ) : (
                visible.map((m, i) => {
                  const isCoach = m.role === 'assistant' && /^\s*стоп\b/i.test(m.content)
                  const isLastAssistant = m.role === 'assistant' && i === visible.length - 1
                  const animate =
                    isLastAssistant && typing && typing.chatId === activeChat?.id && typing.text === m.content
                  return (
                    <Fragment key={i}>
                      <div className={`neuro-msg ${m.role} ${isCoach ? 'coach' : ''}`}>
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
                      {m.role === 'assistant' && mode === 'client' && !isCoach && (
                        <button
                          className="neuro-replay"
                          onClick={() => void speak(m.content)}
                          title="Озвучить голосом"
                        >
                          <IconVolume width={13} height={13} />
                          Озвучить
                        </button>
                      )}
                      {m.role === 'assistant' && mode === 'chat' && !animate && (
                        <div className="neuro-actions">
                          <button className="neuro-act" title="Копировать" onClick={() => void copyReply(m.content)}>
                            <IconCopy width={15} height={15} />
                          </button>
                          <button
                            className={`neuro-act ${m.feedback === 'up' ? 'on up' : ''}`}
                            title="Хороший ответ"
                            onClick={() => rateReply(i, 'up')}
                          >
                            <IconLike width={15} height={15} />
                          </button>
                          <button
                            className={`neuro-act ${m.feedback === 'down' ? 'on down' : ''}`}
                            title="Плохой ответ"
                            onClick={() => rateReply(i, 'down')}
                          >
                            <IconDislike width={15} height={15} />
                          </button>
                          {isLastAssistant && (
                            <button
                              className="neuro-act"
                              title="Сгенерировать заново"
                              onClick={() => void regenerate()}
                              disabled={busy}
                            >
                              <IconRefresh width={15} height={15} />
                            </button>
                          )}
                        </div>
                      )}
                      {m.role === 'assistant' && m.orders && m.orders.length > 0 && !animate && (
                        <div className="neuro-orders">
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
                          <div className="neuro-followups">
                            {m.followups.map((f, fi) => (
                              <button
                                key={fi}
                                className="neuro-followup"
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
                <div className="neuro-thinking">
                  <span className="neuro-thinking-cat">
                    <IconCatLogo width={26} height={26} />
                  </span>
                  <span className="neuro-thinking-text">{THINKING_PHRASES[thinkIdx]}</span>
                  <span className="neuro-thinking-dots">
                    <span />
                    <span />
                    <span />
                  </span>
                </div>
              )}
              {error && <div className="neuro-error">{error}</div>}
            </div>
          ) : (
            <div className="neuro-hero">
              <button className="neuro-menu-btn floating" onClick={() => setSidebarOpen(true)} aria-label="История">
                <IconMenu width={16} height={16} />
              </button>
              <div className="neuro-mascot">
                <Mascot />
              </div>
              <h1 className="neuro-greeting">
                Дарова, <span className={heroMode === 'chat' ? 'plain' : 'accent'}>{name}</span>!
              </h1>
              <p className="neuro-sub">
                {heroMode === 'client'
                  ? 'Тренируй переговоры — Нейро играет заказчика. Выбери тип ниже или просто напиши.'
                  : 'Помощник монтажёра: цены, отклики, общение с клиентом, поиск заказов в ленте.'}
              </p>
              {heroMode === 'client' && (
                <p className={`neuro-stop-hint ${stopMode ? 'on' : ''}`}>
                  {stopMode
                    ? '🔴 СТОП-режим включён: Нейро остановит тебя на слабом ответе и разберёт ошибку.'
                    : 'Включи «СТОП» в строке ввода — Нейро будет прерывать слабые ответы и подсказывать, как лучше.'}
                </p>
              )}
              {starter(heroMode)}
              {error && <div className="neuro-error">{error}</div>}
            </div>
          )}

          <form
            className="neuro-bar"
            onSubmit={(e) => {
              e.preventDefault()
              void send(input)
            }}
          >
            {!started && (
              <button
                type="button"
                className={`neuro-chip ${heroMode === 'client' ? 'client' : 'chat'}`}
                onClick={() => { haptic('select'); setHeroMode((v) => (v === 'client' ? 'chat' : 'client')) }}
                title="Переключить режим"
              >
                {heroMode === 'client' ? <IconSparkle width={14} height={14} /> : <IconBolt width={14} height={14} />}
                {heroMode === 'client' ? 'Заказчик' : 'Чат'}
              </button>
            )}
            {mode === 'client' && (
              <button
                type="button"
                className={`neuro-stop ${stopMode ? 'on' : ''}`}
                onClick={() => {
                  haptic('select')
                  setStopMode((v) => !v)
                }}
                title="СТОП-режим: Нейро прервёт слабый ответ разбором"
              >
                <IconShield width={14} height={14} />
                <span className="neuro-stop-label">СТОП</span>
              </button>
            )}
            {mode === 'client' && (
              <button
                type="button"
                className={`neuro-voice ${voiceOn ? 'on' : ''}`}
                onClick={toggleVoice}
                title={voiceOn ? 'Озвучка ответов включена' : 'Озвучка ответов выключена'}
                aria-pressed={voiceOn}
                aria-label="Озвучка ответов заказчика"
              >
                {voiceOn ? <IconVolume width={15} height={15} /> : <IconVolumeOff width={15} height={15} />}
              </button>
            )}
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={mode === 'client' ? 'Ответь заказчику…' : 'Опиши, что нужно…'}
              disabled={busy}
            />
            {speechInputSupported && (
              <button
                type="button"
                className={`neuro-mic ${listening ? 'on' : ''}`}
                onClick={toggleListening}
                title={listening ? 'Идёт запись — нажми, чтобы остановить' : 'Голосовой ввод'}
                aria-label="Голосовой ввод"
              >
                <IconMic width={16} height={16} />
              </button>
            )}
            {usage && <UsageRing usage={usage} mode={mode} />}
            <button type="submit" className="neuro-send" disabled={busy || !input.trim()} aria-label="Отправить">
              <IconBolt width={16} height={16} />
            </button>
          </form>
          <p className="neuro-disclaimer">Нейро может ошибаться — проверяй важную информацию.</p>
        </div>
      </div>
    </div>
  )
}
