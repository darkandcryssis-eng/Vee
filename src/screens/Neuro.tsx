import { useEffect, useRef, useState } from 'react'
import { neuroChat, fetchMe, type NeuroMessage, type SubscriptionState } from '@/lib/api'
import { useStore, type NeuroMsg } from '@/store/useStore'
import { IconSparkle, IconBolt, IconShield, IconFx, IconChart, IconCatLogo, IconStar } from '@/components/icons'
import { haptic } from '@/lib/telegram'
import { openExternal, handleExternalClick } from '@/lib/openExternal'

type Mode = 'client' | 'chat'

/** Маскот: загруженная картинка /assets/neuro-cat.png, при отсутствии — рисованный SVG-котик. */
function Mascot() {
  const [err, setErr] = useState(false)
  if (err) return <IconCatLogo width={44} height={44} />
  return <img className="neuro-mascot-img" src="/assets/neuro-cat.png" alt="KantHUB" onError={() => setErr(true)} />
}

const URL_RE = /(https?:\/\/[^\s]+)/g
/** Рендерит текст с кликабельными ссылками (открываются через Telegram). */
function renderContent(text: string) {
  const parts = text.split(URL_RE)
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

export default function NeuroScreen() {
  const profile = useStore((s) => s.profile)
  const name = profile.name || profile.handle || 'монтажёр'
  const neuroHistory = useStore((s) => s.neuroHistory)
  const setNeuroHistory = useStore((s) => s.setNeuroHistory)
  const clearNeuroHistory = useStore((s) => s.clearNeuroHistory)

  const [sub, setSub] = useState<SubscriptionState | null>(null)
  const [subLoading, setSubLoading] = useState(true)
  const [mode, setMode] = useState<Mode>('client')
  const [stopMode, setStopMode] = useState(false)
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    fetchMe().then((res) => {
      if (res.ok && res.subscription) setSub(res.subscription)
      setSubLoading(false)
    })
  }, [])

  const list = neuroHistory[mode]
  const visible = list.filter((m) => !m.hidden)
  const started = visible.length > 0 || (busy && list.length > 0)

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [visible.length, busy])

  const send = async (text: string, hidden = false) => {
    const content = text.trim()
    if (!content || busy) return
    haptic('light')
    setError('')
    const next: NeuroMsg[] = [...list, { role: 'user', content, hidden }]
    setNeuroHistory(mode, next)
    setInput('')
    setBusy(true)
    const payload: NeuroMessage[] = next.map((m) => ({ role: m.role, content: m.content }))
    const res = await neuroChat(mode, payload, mode === 'client' && stopMode)
    setBusy(false)
    if (res.ok && res.reply) {
      setNeuroHistory(mode, [...next, { role: 'assistant', content: res.reply }])
    } else {
      setError(
        res.error === 'neuro_not_configured'
          ? 'Нейросеть ещё не подключена. Добавь ключ на сервере.'
          : 'Не удалось получить ответ. Попробуй ещё раз.',
      )
    }
  }

  const switchMode = (next: Mode) => {
    if (next === mode || busy) return
    haptic('select')
    setError('')
    setMode(next)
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
      {started ? (
        <div className="neuro-chat" ref={scrollRef}>
          <div className="neuro-chat-top">
            <button className="neuro-clear" onClick={() => { haptic('light'); clearNeuroHistory(mode) }}>
              Очистить
            </button>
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
          <div className="neuro-mascot">
            <Mascot />
          </div>
          <h1 className="neuro-greeting">
            Дарова, <span className={mode === 'chat' ? 'plain' : 'accent'}>{name}</span>!
          </h1>
          <p className="neuro-sub">
            {mode === 'client'
              ? 'Тренируй переговоры — ИИ играет заказчика. Выбери сценарий или напиши сам.'
              : 'Помощник монтажёра: цены, отклики, общение с клиентом, поиск заказов в ленте.'}
          </p>
          {mode === 'client' && (
            <p className={`neuro-stop-hint ${stopMode ? 'on' : ''}`}>
              {stopMode
                ? '🔴 СТОП-режим включён: ИИ остановит тебя на слабом ответе и разберёт ошибку.'
                : 'Включи «СТОП» в строке ввода — ИИ будет прерывать слабые ответы словом СТОП и подсказывать, как лучше.'}
            </p>
          )}

          <div className="neuro-suggests">
            {SUGGESTS[mode].map((s) => (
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
        <button
          type="button"
          className={`neuro-chip ${mode === 'client' ? 'client' : 'chat'}`}
          onClick={() => switchMode(mode === 'client' ? 'chat' : 'client')}
          title="Переключить режим"
        >
          {mode === 'client' ? <IconSparkle width={14} height={14} /> : <IconBolt width={14} height={14} />}
          {mode === 'client' ? 'Заказчик' : 'Чат'}
        </button>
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
  )
}
