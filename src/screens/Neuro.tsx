import { useEffect, useMemo, useRef, useState } from 'react'
import { neuroChat, fetchMe, type NeuroMessage, type SubscriptionState } from '@/lib/api'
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

/** Убираем сырой markdown из ответа модели (звёздочки, решётки, бэктики). */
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
function renderContent(text: string) {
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

interface Suggest {
  title: string
  hint: string
  prompt: string
  hidden?: boolean
  Icon: typeof IconSparkle
}

const SUGGESTS: Record<Mode, Suggest[]> = {
  client: [
    { title: 'Обычный заказчик', hint: 'разогрев, спокойный диалог', prompt: 'Начни диалог как обычный заказчик видеомонтажа.', hidden: true, Icon: IconSparkle },
    { title: 'Жёсткий торг', hint: 'будет сбивать цену', prompt: 'Начни диалог как заказчик, который жёстко торгуется по цене и говорит, что другие делают дешевле.', hidden: true, Icon: IconBolt },
    { title: 'Размытое ТЗ', hint: 'непонятно, что нужно', prompt: 'Начни диалог как заказчик с очень размытым ТЗ, детали выдавай только если их спрашивают.', hidden: true, Icon: IconFx },
    { title: 'Срочный заказ', hint: 'давит по срокам', prompt: 'Начни диалог как заказчик, которому нужен монтаж очень срочно, на вчера.', hidden: true, Icon: IconShield },
  ],
  chat: [
    { title: 'Найди заказы по Reels', hint: 'из живой ленты', prompt: 'Найди в ленте заказы по Reels.', Icon: IconChart },
    { title: 'Как поднять цену', hint: 'аргументы для заказчика', prompt: 'Как обосновать заказчику более высокую цену за монтаж?', Icon: IconBolt },
    { title: 'Шаблон отклика', hint: 'цепляющее первое сообщение', prompt: 'Напиши шаблон первого сообщения-отклика заказчику на монтаж Reels.', Icon: IconSparkle },
  ],
}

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
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    fetchMe().then((res) => {
      if (res.ok && res.subscription) setSub(res.subscription)
      setSubLoading(false)
    })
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

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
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
    if (res.ok && res.reply) {
      setChatMessages(chatId, [...next, { role: 'assistant', content: res.reply }])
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
              {visible.map((m, i) => {
                const isCoach = m.role === 'assistant' && /^\s*стоп\b/i.test(m.content)
                return (
                  <div key={i} className={`neuro-msg ${m.role} ${isCoach ? 'coach' : ''}`}>
                    {m.role === 'assistant' ? renderContent(m.content) : m.content}
                  </div>
                )
              })}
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
              <div className="neuro-mascot">
                <Mascot />
              </div>
              <h1 className="neuro-greeting">
                Дарова, <span className={heroMode === 'chat' ? 'plain' : 'accent'}>{name}</span>!
              </h1>
              <p className="neuro-sub">
                {heroMode === 'client'
                  ? 'Тренируй переговоры — ИИ играет заказчика. Выбери сценарий или напиши сам.'
                  : 'Помощник монтажёра: цены, отклики, общение с клиентом, поиск заказов в ленте.'}
              </p>
              {heroMode === 'client' && (
                <p className={`neuro-stop-hint ${stopMode ? 'on' : ''}`}>
                  {stopMode
                    ? '🔴 СТОП-режим включён: ИИ остановит тебя на слабом ответе и разберёт ошибку.'
                    : 'Включи «СТОП» в строке ввода — ИИ будет прерывать слабые ответы словом СТОП и подсказывать, как лучше.'}
                </p>
              )}

              <div className="neuro-suggests">
                {SUGGESTS[heroMode].map((s) => (
                  <button key={s.title} className="neuro-suggest" onClick={() => void send(s.prompt, s.hidden)} disabled={busy}>
                    <s.Icon width={16} height={16} />
                    <b>{s.title}</b>
                    <span>{s.hint}</span>
                  </button>
                ))}
              </div>
              {busy && <div className="neuro-hero-loading">Печатает…</div>}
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
                title="СТОП-режим: ИИ прервёт слабый ответ разбором"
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
