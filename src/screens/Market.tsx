import { useEffect, useState } from 'react'
import { marketList, marketCreate, marketDelete, type MarketListing } from '@/lib/api'
import { openExternal } from '@/lib/openExternal'
import { haptic } from '@/lib/telegram'
import { useStore } from '@/store/useStore'
import Portal from '@/components/Portal'
import { IconBolt, IconExternal, IconPlus, IconCheck } from '@/components/icons'

const ERRORS: Record<string, string> = {
  bad_username: 'Укажи корректный Telegram-юзернейм (без @, 4–32 символа).',
  bad_price: 'Укажи стоимость заказа больше 0.',
  bad_percent: 'Процент должен быть от 1 до 90.',
  bad_description: 'Опиши, что нужно сделать (минимум 5 символов).',
  too_many_listings: 'Слишком много твоих объявлений. Удали старые.',
  network: 'Сеть недоступна, попробуй ещё раз.',
}

export default function MarketScreen() {
  const handle = useStore((s) => s.profile.handle)
  const [listings, setListings] = useState<MarketListing[]>([])
  const [loading, setLoading] = useState(true)
  const [formOpen, setFormOpen] = useState(false)

  const [price, setPrice] = useState('')
  const [percent, setPercent] = useState('10')
  const [description, setDescription] = useState('')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)

  const refresh = async () => {
    setLoading(true)
    const res = await marketList()
    setListings(res.listings)
    setLoading(false)
  }

  useEffect(() => {
    void refresh()
  }, [])

  const openForm = () => {
    haptic('light')
    setError('')
    setFormOpen(true)
  }

  const submit = async () => {
    if (sending) return
    setError('')
    if (!handle) {
      setError('Сначала задай @username в настройках Telegram — иначе заказчик не сможет с тобой связаться.')
      return
    }
    setSending(true)
    const res = await marketCreate({
      username: handle.replace(/^@+/, ''),
      price: Number(price),
      percent: Number(percent),
      description: description.trim(),
    })
    setSending(false)
    if (res.ok) {
      haptic('success')
      setPrice('')
      setPercent('10')
      setDescription('')
      setFormOpen(false)
      void refresh()
    } else {
      haptic('error')
      setError(ERRORS[res.error ?? 'network'] ?? 'Не удалось опубликовать.')
    }
  }

  const remove = async (id: string) => {
    haptic('light')
    const ok = await marketDelete(id)
    if (ok) void refresh()
  }

  return (
    <div className="screen market-screen">
      <div className="market-head glow-bg">
        <p className="kicker">KANT MARKET · ПЕРЕДАЧА ЗАКАЗОВ</p>
        <h1 className="display-title">
          Маркет<em>слить заказ за %</em>
        </h1>
        <p className="market-sub">
          Не успеваешь выполнить заказ? Передай его другому монтажёру и забери свой процент. Укажи контакт, цену и что
          нужно сделать.
        </p>
      </div>

      <div className="market-list">
        <div className="market-list-head">
          <h3>Доступные заказы</h3>
          <button className="market-new-btn" onClick={openForm}>
            <IconPlus width={15} height={15} />
            Разместить заказ
          </button>
        </div>
        {loading ? (
          <div className="market-empty">
            <span className="spinner" /> Загружаем маркет…
          </div>
        ) : listings.length === 0 ? (
          <div className="market-empty">Пока нет заказов на передачу. Будь первым — нажми «Разместить заказ».</div>
        ) : (
          <div className="market-cards">
            {listings.map((m) => {
              const payout = Math.round(m.price * (1 - m.percent / 100))
              return (
                <article key={m.id} className="market-card">
                  <div className="market-card-top">
                    <div className="market-price">
                      <b>{m.price.toLocaleString('ru')} ₽</b>
                      <span>исполнителю {payout.toLocaleString('ru')} ₽</span>
                    </div>
                    <span className="market-percent">−{m.percent}%</span>
                  </div>
                  <p className="market-desc">{m.description}</p>
                  <div className="market-card-foot">
                    <button className="market-contact" onClick={() => openExternal(`https://t.me/${m.username}`)}>
                      <IconExternal width={14} height={14} />@{m.username}
                    </button>
                    {m.mine ? (
                      <button className="market-take market-remove" onClick={() => remove(m.id)}>
                        Удалить
                      </button>
                    ) : (
                      <button className="market-take" onClick={() => openExternal(`https://t.me/${m.username}`)}>
                        Взять заказ
                      </button>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>

      {formOpen && (
        <Portal>
          <div className="modal-overlay" onClick={() => setFormOpen(false)}>
            <div className="modal modal-narrow" onClick={(e) => e.stopPropagation()}>
              <div className="modal-head">
                <div>
                  <p className="kicker">KANT MARKET</p>
                  <h2 className="modal-title">Разместить заказ</h2>
                </div>
                <button className="modal-x" onClick={() => setFormOpen(false)} aria-label="Закрыть">
                  ✕
                </button>
              </div>

              <div className="modal-col">
                <div className="market-contact-auto">
                  <span className="market-contact-label">Контакт для связи</span>
                  {handle ? (
                    <span className="market-contact-value">
                      <IconCheck width={13} height={13} /> @{handle.replace(/^@+/, '')}
                    </span>
                  ) : (
                    <span className="market-contact-value missing">@username не задан в Telegram</span>
                  )}
                </div>
                <div className="market-field-row">
                  <label className="market-field">
                    <span>Стоимость заказа, ₽</span>
                    <input type="number" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="5000" />
                  </label>
                  <label className="market-field">
                    <span>Твой процент, %</span>
                    <input type="number" value={percent} onChange={(e) => setPercent(e.target.value)} placeholder="10" />
                  </label>
                </div>
                <label className="market-field">
                  <span>Что нужно сделать</span>
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    rows={4}
                    placeholder="Смонтировать 3 Reels из исходников, динамичный монтаж, дедлайн 2 дня…"
                  />
                </label>
                {Number(price) > 0 && Number(percent) > 0 && (
                  <div className="market-calc">
                    Исполнителю на руки:{' '}
                    <b>{Math.round(Number(price) * (1 - Number(percent) / 100)).toLocaleString('ru')} ₽</b>
                    <span>· твой процент {Math.round((Number(price) * Number(percent)) / 100).toLocaleString('ru')} ₽</span>
                  </div>
                )}
                {error && <div className="market-error">{error}</div>}
              </div>

              <div className="modal-foot">
                <button className="btn-ghost" onClick={() => setFormOpen(false)}>
                  Отмена
                </button>
                <button className="btn-primary" onClick={submit} disabled={sending}>
                  <IconBolt width={16} height={16} />
                  {sending ? 'Публикуем…' : 'Опубликовать'}
                </button>
              </div>
            </div>
          </div>
        </Portal>
      )}
    </div>
  )
}
