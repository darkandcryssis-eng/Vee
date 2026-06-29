import { useEffect, useRef, useState } from 'react'
import {
  adminOverview,
  adminBroadcast,
  adminGrant,
  adminRevoke,
  adminDeleteUser,
  fetchSupport,
  replySupport,
  markSupportRead,
  type AdminOverview,
  type SupportConversation,
} from '@/lib/api'
import { IconUsers, IconBolt, IconShield, IconRefresh, IconTrash } from '@/components/icons'

function timeAgo(ts: number) {
  if (!ts) return '—'
  const min = Math.round((Date.now() - ts) / 60000)
  if (min < 1) return 'только что'
  if (min < 60) return `${min} мин назад`
  const h = Math.floor(min / 60)
  if (h < 24) return `${h} ч назад`
  return `${Math.floor(h / 24)} дн назад`
}

export default function AdminScreen() {
  const [data, setData] = useState<AdminOverview | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [text, setText] = useState('')
  const [onlySubs, setOnlySubs] = useState(true)
  const [sending, setSending] = useState(false)
  const [sendResult, setSendResult] = useState('')

  const [grantId, setGrantId] = useState('')
  const [grantDays, setGrantDays] = useState('30')
  const [grantTier, setGrantTier] = useState<'base' | 'pro'>('base')
  const [grantResult, setGrantResult] = useState('')

  // ---- Чат поддержки ----
  const [convos, setConvos] = useState<SupportConversation[]>([])
  const [activeChat, setActiveChat] = useState<number | null>(null)
  const [reply, setReply] = useState('')
  const [replying, setReplying] = useState(false)
  const chatBodyRef = useRef<HTMLDivElement>(null)

  const loadSupport = async () => {
    const list = await fetchSupport()
    setConvos(list)
  }

  useEffect(() => {
    void loadSupport()
    const id = window.setInterval(() => void loadSupport(), 15000)
    return () => window.clearInterval(id)
  }, [])

  const active = convos.find((c) => c.telegramId === activeChat) ?? null

  useEffect(() => {
    chatBodyRef.current?.scrollTo({ top: chatBodyRef.current.scrollHeight })
  }, [active?.messages.length, activeChat])

  const openConvo = async (telegramId: number) => {
    setActiveChat(telegramId)
    setReply('')
    if (convos.find((c) => c.telegramId === telegramId)?.unread) {
      await markSupportRead(telegramId)
      void loadSupport()
    }
  }

  const sendReply = async () => {
    const text = reply.trim()
    if (!text || activeChat == null || replying) return
    setReplying(true)
    const res = await replySupport(activeChat, text)
    setReplying(false)
    if (res.ok) {
      setReply('')
      await loadSupport()
    }
  }

  const totalUnread = convos.reduce((s, c) => s + c.unread, 0)

  const load = async () => {
    setLoading(true)
    setError('')
    const res = await adminOverview()
    setLoading(false)
    if (res.ok && res.data) setData(res.data)
    else setError('Не удалось загрузить данные. Доступ только для владельца.')
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const send = async () => {
    if (!text.trim() || sending) return
    setSending(true)
    setSendResult('')
    const res = await adminBroadcast(text.trim(), onlySubs)
    setSending(false)
    if (res.ok) {
      setSendResult(`Отправлено ${res.sent} из ${res.total}`)
      setText('')
    } else {
      setSendResult('Ошибка отправки')
    }
  }

  const grant = async () => {
    const identifier = grantId.trim()
    const days = Number(grantDays)
    if (!identifier || !days) {
      setGrantResult('Укажи @username или ID и срок')
      return
    }
    const res = await adminGrant(identifier, days, grantTier)
    if (res.ok) {
      const who = res.username ? `@${res.username}` : res.telegramId
      setGrantResult(`Выдан ${grantTier === 'pro' ? 'PRO' : 'базовый'} доступ ${who} на ${days} дн`)
      void load()
    } else {
      setGrantResult(res.error === 'user_not_found' ? 'Пользователь не найден (он должен был открыть бота)' : 'Ошибка')
    }
  }

  const revoke = async () => {
    const identifier = grantId.trim()
    if (!identifier) {
      setGrantResult('Укажи @username или ID')
      return
    }
    const res = await adminRevoke(identifier)
    setGrantResult(res.ok ? `Подписка отозвана` : res.error === 'user_not_found' ? 'Пользователь не найден' : 'Ошибка')
    if (res.ok) void load()
  }

  const removeUser = async () => {
    const identifier = grantId.trim()
    if (!identifier) {
      setGrantResult('Укажи @username или ID для удаления')
      return
    }
    if (!window.confirm(`Удалить пользователя ${identifier} из бота? Все его данные сотрутся, при следующем входе он будет считаться новым.`)) {
      return
    }
    const res = await adminDeleteUser(identifier)
    if (res.ok) {
      const who = res.username ? `@${res.username}` : res.telegramId
      setGrantResult(`Пользователь ${who} удалён. При следующем входе — как новый.`)
      setGrantId('')
      void load()
    } else {
      setGrantResult(res.error === 'user_not_found' ? 'Пользователь не найден' : 'Ошибка удаления')
    }
  }

  return (
    <div className="screen admin-screen">
      <div className="admin-head glow-bg">
        <div>
          <p className="kicker">KANT ADMIN · ПАНЕЛЬ ВЛАДЕЛЬЦА</p>
          <h1 className="display-title">
            Админка<em>{data?.botUsername ? `@${data.botUsername}` : 'KantHUB'}</em>
          </h1>
        </div>
        <button className="btn-ghost admin-refresh" onClick={load} disabled={loading}>
          <IconRefresh width={15} height={15} />
          {loading ? 'Обновляем…' : 'Обновить'}
        </button>
      </div>

      {error && <div className="admin-error">{error}</div>}

      <div className="admin-stats">
        <div className="admin-stat">
          <IconUsers width={20} height={20} />
          <b>{data?.users ?? '—'}</b>
          <span>пользователей</span>
        </div>
        <div className="admin-stat">
          <IconShield width={20} height={20} style={{ color: 'var(--green)' }} />
          <b>{data?.subscribers ?? '—'}</b>
          <span>подписчиков</span>
        </div>
        <div className="admin-stat">
          <IconBolt width={20} height={20} style={{ color: 'var(--amber)' }} />
          <b>{data?.activeToday ?? '—'}</b>
          <span>активны за сутки</span>
        </div>
        <div className="admin-stat">
          <IconRefresh width={20} height={20} style={{ color: 'var(--cyan)' }} />
          <b>{data?.orders.total ?? '—'}</b>
          <span>заказов в ленте</span>
        </div>
      </div>

      <div className="admin-grid">
        <section className="admin-card">
          <h3>Рассылка</h3>
          <textarea
            className="admin-textarea"
            placeholder="Текст сообщения для рассылки…"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={5}
          />
          <label className="admin-check">
            <input type="checkbox" checked={onlySubs} onChange={(e) => setOnlySubs(e.target.checked)} />
            Только подписчикам
          </label>
          <button className="btn-primary" onClick={send} disabled={sending || !text.trim()}>
            {sending ? 'Отправляем…' : 'Отправить рассылку'}
          </button>
          {sendResult && <p className="admin-result">{sendResult}</p>}
        </section>

        <section className="admin-card">
          <h3>Выдать / отозвать подписку</h3>
          <label className="admin-field">
            <span>Пользователь</span>
            <input value={grantId} onChange={(e) => setGrantId(e.target.value)} placeholder="@username или ID" />
          </label>
          <label className="admin-field">
            <span>Срок (дней)</span>
            <input value={grantDays} onChange={(e) => setGrantDays(e.target.value)} placeholder="30" />
          </label>
          <div className="admin-field">
            <span>Тариф</span>
            <div className="admin-tier-toggle">
              <button
                type="button"
                className={`admin-tier-btn ${grantTier === 'base' ? 'on' : ''}`}
                onClick={() => setGrantTier('base')}
              >
                Базовый
              </button>
              <button
                type="button"
                className={`admin-tier-btn ${grantTier === 'pro' ? 'on' : ''}`}
                onClick={() => setGrantTier('pro')}
              >
                PRO (Нейро)
              </button>
            </div>
          </div>
          <div className="admin-btn-row">
            <button className="btn-primary" onClick={grant}>
              Выдать
            </button>
            <button className="btn-ghost" onClick={revoke}>
              Отозвать
            </button>
          </div>
          <button className="btn-ghost admin-delete-btn" onClick={removeUser}>
            <IconTrash width={15} height={15} />
            Удалить пользователя из бота
          </button>
          {grantResult && <p className="admin-result">{grantResult}</p>}
        </section>

        <section className="admin-card admin-card-wide">
          <h3>Источники ленты</h3>
          <div className="admin-sources">
            {data?.orders.bySource.map((s) => (
              <div key={s.id} className="admin-source-row">
                <span>{s.id}</span>
                <b>{s.count}</b>
              </div>
            ))}
            {!data?.orders.bySource.length && <p className="admin-muted">Лента ещё не загружена.</p>}
          </div>
          <p className="admin-muted">Последний парс: {timeAgo(data?.orders.lastSyncAt ?? 0)}</p>
        </section>

        <section className="admin-card admin-card-wide">
          <h3>
            Поддержка
            {totalUnread > 0 && <span className="admin-support-unread">{totalUnread}</span>}
          </h3>
          {convos.length === 0 ? (
            <p className="admin-muted">Обращений пока нет.</p>
          ) : (
            <div className="admin-support">
              <div className="admin-support-list">
                {convos.map((c) => (
                  <button
                    key={c.telegramId}
                    className={`admin-support-item ${c.telegramId === activeChat ? 'active' : ''} ${c.unread ? 'unread' : ''}`}
                    onClick={() => void openConvo(c.telegramId)}
                  >
                    <div className="admin-support-item-head">
                      <b>{c.firstName || c.username || c.telegramId}</b>
                      <span>{timeAgo(c.lastAt)}</span>
                    </div>
                    <p className="admin-support-item-last">
                      {c.lastFrom === 'admin' ? 'Вы: ' : ''}
                      {c.lastText}
                    </p>
                    {c.unread > 0 && <span className="admin-support-dot">{c.unread}</span>}
                  </button>
                ))}
              </div>
              <div className="admin-support-chat">
                {active ? (
                  <>
                    <div className="admin-support-chat-head">
                      <b>{active.firstName || active.username || active.telegramId}</b>
                      <span>{active.username ? `@${active.username}` : `ID ${active.telegramId}`}</span>
                    </div>
                    <div className="admin-support-body" ref={chatBodyRef}>
                      {active.messages.map((m) => (
                        <div key={m.id} className={`admin-support-msg ${m.from}`}>
                          {m.text}
                          <span className="admin-support-msg-time">{timeAgo(m.at)}</span>
                        </div>
                      ))}
                    </div>
                    <div className="admin-support-reply">
                      <textarea
                        placeholder="Ответ пользователю…"
                        value={reply}
                        onChange={(e) => setReply(e.target.value)}
                        rows={2}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void sendReply()
                        }}
                      />
                      <button className="btn-primary" onClick={sendReply} disabled={replying || !reply.trim()}>
                        {replying ? '…' : 'Ответить'}
                      </button>
                    </div>
                  </>
                ) : (
                  <p className="admin-muted admin-support-empty">Выбери диалог слева, чтобы ответить.</p>
                )}
              </div>
            </div>
          )}
        </section>

        <section className="admin-card admin-card-wide">
          <h3>Последние пользователи</h3>
          <div className="admin-users">
            {data?.recentUsers.map((u) => (
              <button
                key={u.telegramId}
                className="admin-user-row admin-user-click"
                onClick={() => setGrantId(u.username ? `@${u.username}` : String(u.telegramId))}
                title="Подставить в поле выдачи подписки"
              >
                <div className="admin-user-name">
                  <b>{u.firstName || u.username || u.telegramId}</b>
                  <span>{u.username ? `@${u.username}` : u.telegramId}</span>
                </div>
                <span className={`admin-badge ${u.subscribed ? 'on' : ''} ${u.tier === 'pro' || u.tier === 'owner' ? 'pro' : ''}`}>
                  {u.tier === 'owner'
                    ? 'владелец'
                    : !u.subscribed
                      ? 'нет'
                      : u.trial
                        ? 'free'
                        : u.tier === 'pro'
                          ? 'PRO'
                          : 'базовая'}
                </span>
                <span className="admin-user-time">{timeAgo(u.lastLoginAt)}</span>
              </button>
            ))}
            {!data?.recentUsers.length && <p className="admin-muted">Пока нет пользователей.</p>}
          </div>
        </section>
      </div>
    </div>
  )
}
