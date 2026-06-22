import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { neuroChat, fetchMe, fetchNeuroUsage, type NeuroMessage, type SubscriptionState, type NeuroUsage } from '@/lib/api'
import { useStore, type NeuroMsg, type NeuroChat } from '@/store/useStore'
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
} from '@/components/icons'
import { haptic } from '@/lib/telegram'
import { openExternal, handleExternalClick } from '@/lib/openExternal'

type Mode = 'client' | 'chat'

/** Маскот: загруженная картинка /assets/neuro-cat.png, при отсутствии — рисованный SVG-котик. */
function Mascot() {
  const [err, setErr] = useState(false)
  if (err) return <IconCatLogo width={44} height={44} />
  return <img className="neuro-mascot-img" src="/assets/neuro-cat.png" alt="KantHUB" onError={() => setErr(true)} />
}

/** Минималистичное кольцо остатка дневного лимита сообщений Нейро. */
function UsageRing({ usage }: { usage: NeuroUsage }) {
  const r = 11
  const circ = 2 * Math.PI * r
  const used = Math.min(usage.used, usage.limit)
  const remaining = usage.unlimited ? Infinity : Math.max(0, usage.limit - usage.used)
  const ratio = usage.unlimited ? 0 : used / usage.limit
  const low = !usage.unlimited && remaining <= 5
  const title = usage.unlimited
    ? 'Без лимита'
    : `Осталось ${remaining} из ${usage.limit} сообщений Нейро сегодня`
  return (
    <div className={`neuro-usage ${low ? 'low' : ''}`} title={title}>
      <svg width="28" height="28" viewBox="0 0 28 28">
        <circle className="neuro-usage-track" cx="14" cy="14" r={r} />
        {!usage.unlimited && (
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
      <span className="neuro-usage-label">{usage.unlimited ? '∞' : remaining}</span>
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

  useEffect(() => {
    fetchMe().then((res) => {
      if (res.ok && res.subscription) setSub(res.subscription)
      setSubLoading(false)
    })
    fetchNeuroUsage().then((u) => u && setUsage(u))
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
    setBusy(true)
    const payload: NeuroMessage[] = next.map((m) => ({ role: m.role, content: m.content }))
    const res = await neuroChat(sendMode, payload, sendMode === 'client' && stopMode)
    setBusy(false)
    if (res.usage) setUsage(res.usage)
    if (res.ok && res.reply) {
      setChatMessages(chatId, [...next, { role: 'assistant', content: res.reply }])
      setTyping({ chatId, text: res.reply }) // запускаем анимацию печати последнего ответа
    } else if (res.error === 'limit_reached') {
      setError('Дневной лимит сообщений Нейро исчерпан. Возвращайся завтра — лимит обновится.')
    } else {
      setError(
        res.error === 'neuro_not_configured'
          ? 'Нейросеть ещё не подключена. Добавь ключ на сервере.'
          : 'Не удалось получить ответ. Попробуй ещё раз.',
      )
    }
  }

  const newChat = (m: Mode) => {
    if (busy) return
    haptic('select')
    setError('')
    setHeroMode(m)
    createNeuroChat(m)
    setSidebarOpen(false)
  }

  const openChat = (id: string) => {
    if (busy) return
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
                {usage && <UsageRing usage={usage} />}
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
                    <div key={i} className={`neuro-msg ${m.role} ${isCoach ? 'coach' : ''}`}>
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
                  )
                })
              )}
              {busy && (
                <div className="neuro-msg assistant neuro-typing">
                  <span /> <span /> <span />
                </div>
              )}
              {error && <div className="neuro-error">{error}</div>}
            </div>
          ) : (
            <div className="neuro-hero">
              <button className="neuro-menu-btn floating" onClick={() => setSidebarOpen(true)} aria-label="История">
                <IconMenu width={16} height={16} />
              </button>
              {usage && (
                <div className="neuro-hero-usage">
                  <UsageRing usage={usage} />
                </div>
              )}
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
                СТОП
              </button>
            )}
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={mode === 'client' ? 'Ответь заказчику…' : 'Опиши, что нужно…'}
              disabled={busy}
            />
            <button type="submit" className="neuro-send" disabled={busy || !input.trim()} aria-label="Отправить">
              <IconBolt width={16} height={16} />
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
