import { useEffect, useState } from 'react'
import { adminOverview, adminBroadcast, adminGrant, adminRevoke, type AdminOverview } from '@/lib/api'
import { IconUsers, IconBolt, IconShield, IconRefresh } from '@/components/icons'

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
    const id = Number(grantId)
    const days = Number(grantDays)
    if (!id || !days) {
      setGrantResult('Укажи корректный Telegram ID и срок')
      return
    }
    const ok = await adminGrant(id, days, grantTier)
    setGrantResult(ok ? `Выдан ${grantTier === 'pro' ? 'PRO' : 'базовый'} доступ ${id} на ${days} дн` : 'Ошибка')
    if (ok) void load()
  }

  const revoke = async () => {
    const id = Number(grantId)
    if (!id) {
      setGrantResult('Укажи Telegram ID')
      return
    }
    const ok = await adminRevoke(id)
    setGrantResult(ok ? `Подписка отозвана у ${id}` : 'Пользователь не найден')
    if (ok) void load()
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
            <span>Telegram ID</span>
            <input value={grantId} onChange={(e) => setGrantId(e.target.value)} placeholder="напр. 123456789" />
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
          <h3>Последние пользователи</h3>
          <div className="admin-users">
            {data?.recentUsers.map((u) => (
              <div key={u.telegramId} className="admin-user-row">
                <div className="admin-user-name">
                  <b>{u.firstName || u.username || u.telegramId}</b>
                  <span>{u.username ? `@${u.username}` : u.telegramId}</span>
                </div>
                <span className={`admin-badge ${u.subscribed ? 'on' : ''}`}>
                  {u.subscribed ? 'подписка' : 'нет'}
                </span>
                <span className="admin-user-time">{timeAgo(u.lastLoginAt)}</span>
              </div>
            ))}
            {!data?.recentUsers.length && <p className="admin-muted">Пока нет пользователей.</p>}
          </div>
        </section>
      </div>
    </div>
  )
}
