import { useEffect, useMemo, useState } from 'react'
import { marketList, marketCreate, marketDelete, type MarketListing } from '@/lib/api'
import { openExternal } from '@/lib/openExternal'
import { haptic } from '@/lib/telegram'
import { useStore } from '@/store/useStore'
import { IconBolt, IconExternal, IconPlus, IconCheck, IconCoins } from '@/components/icons'
import { Button, FilterPill, Modal, PageHeader, Textarea } from '@/components/ui'

const ERRORS: Record<string, string> = {
  bad_username: 'Укажи корректный Telegram-юзернейм (без @, 4–32 символа).',
  bad_price: 'Укажи стоимость заказа больше 0.',
  bad_percent: 'Процент должен быть от 1 до 90.',
  bad_description: 'Опиши, что нужно сделать (минимум 5 символов).',
  too_many_listings: 'Слишком много твоих объявлений. Удали старые.',
  network: 'Сеть недоступна, попробуй ещё раз.',
}

type MarketFilter = 'all' | 'mine'

function TransferCard({
  listing,
  onTake,
  onRemove,
}: {
  listing: MarketListing
  onTake: () => void
  onRemove: () => void
}) {
  const payout = Math.round(listing.price * (1 - listing.percent / 100))
  const commission = listing.price - payout
  return (
    <article className="sc-transfer-card">
      <header className="sc-transfer-card__head">
        <span className={`sc-transfer-badge ${listing.mine ? 'sc-transfer-badge--mine' : 'sc-transfer-badge--active'}`}>
          {listing.mine ? 'Мой заказ' : 'Активно'}
        </span>
        <span className="sc-transfer-badge sc-transfer-badge--percent">−{listing.percent}%</span>
      </header>

      <p className="sc-transfer-card__desc">{listing.description}</p>

      <div className="sc-transfer-price">
        <div className="sc-transfer-price__main">
          <b>{listing.price.toLocaleString('ru')} ₽</b>
          <span>бюджет заказа</span>
        </div>
        <div className="sc-transfer-price__split">
          <span>
            исполнителю <b>{payout.toLocaleString('ru')} ₽</b>
          </span>
          <span>
            комиссия <b>{commission.toLocaleString('ru')} ₽</b>
          </span>
        </div>
      </div>

      <footer className="sc-transfer-card__foot">
        <button type="button" className="sc-transfer-card__contact" onClick={onTake}>
          <IconExternal width={12} height={12} />
          @{listing.username}
        </button>
        {listing.mine ? (
          <Button variant="ghost" size="sm" onClick={onRemove}>
            Удалить
          </Button>
        ) : (
          <Button variant="primary" size="sm" onClick={onTake}>
            Забрать заказ
          </Button>
        )}
      </footer>
    </article>
  )
}

export default function MarketScreen() {
  const handle = useStore((s) => s.profile.handle)
  const [listings, setListings] = useState<MarketListing[]>([])
  const [loading, setLoading] = useState(true)
  const [formOpen, setFormOpen] = useState(false)
  const [filter, setFilter] = useState<MarketFilter>('all')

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

  useEffect(() => { void refresh() }, [])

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

  const mineCount = useMemo(() => listings.filter((m) => m.mine).length, [listings])
  const shown = useMemo(
    () => (filter === 'mine' ? listings.filter((m) => m.mine) : listings),
    [listings, filter],
  )

  const previewPrice = Number(price)
  const previewPercent = Number(percent)
  const previewValid = previewPrice > 0 && previewPercent > 0 && previewPercent < 100
  const previewPayout = previewValid ? Math.round(previewPrice * (1 - previewPercent / 100)) : 0
  const previewCommission = previewValid ? previewPrice - previewPayout : 0

  return (
    <div className="screen sc-screen sc-market">
      <PageHeader
        eyebrow="Scout Market · заказы за процент"
        title="Маркет"
        subtitle="Передавай заказы другим монтажёрам и забирай процент. Укажи контакт, цену и что нужно сделать."
        actions={
          <Button
            variant="primary"
            size="sm"
            iconLeft={<IconPlus width={14} height={14} />}
            onClick={openForm}
          >
            Создать заказ
          </Button>
        }
      />

      <section className="sc-section">
        <div className="sc-section__head">
          <h3 className="sc-section__title">Доступные заказы</h3>
          <span className="sc-section__hint">{shown.length}</span>
        </div>

        {mineCount > 0 && (
          <div className="sc-filters">
            <FilterPill active={filter === 'all'} onClick={() => setFilter('all')} count={listings.length}>
              Все
            </FilterPill>
            <FilterPill active={filter === 'mine'} onClick={() => setFilter('mine')} count={mineCount}>
              Мои заказы
            </FilterPill>
          </div>
        )}

        {loading ? (
          <div className="sc-market-grid">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="sc-transfer-card sc-skel--card-market"
                style={{ gap: 10 }}
              >
                <span className="sc-skel sc-skel--lg" style={{ width: '60%' }} />
                <span className="sc-skel" style={{ width: '90%' }} />
                <span className="sc-skel" style={{ width: '75%' }} />
              </div>
            ))}
          </div>
        ) : shown.length === 0 ? (
          <div className="sc-market-empty">
            <span className="sc-market-empty__icon">
              <IconCoins width={22} height={22} />
            </span>
            <b>Пока нет заказов</b>
            <span>
              Если не успеваешь выполнить заказ — передай его другому монтажёру и получи процент.
            </span>
          </div>
        ) : (
          <div className="sc-market-grid">
            {shown.map((m) => (
              <TransferCard
                key={m.id}
                listing={m}
                onTake={() => openExternal(`https://t.me/${m.username}`)}
                onRemove={() => remove(m.id)}
              />
            ))}
          </div>
        )}
      </section>

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        eyebrow="Scout Market"
        title="Создать заказ"
        footer={
          <>
            <Button variant="ghost" onClick={() => setFormOpen(false)}>
              Отмена
            </Button>
            <Button
              variant="primary"
              iconLeft={<IconBolt width={16} height={16} />}
              onClick={submit}
              disabled={sending}
            >
              {sending ? 'Публикуем…' : 'Опубликовать'}
            </Button>
          </>
        }
      >
        <div className="sc-market-contact">
          <span className="sc-h-eyebrow">Контакт для связи</span>
          {handle ? (
            <span className="sc-market-contact__value">
              <IconCheck width={14} height={14} />@{handle.replace(/^@+/, '')}
            </span>
          ) : (
            <span className="sc-market-contact__value is-missing">
              @username не задан в Telegram
            </span>
          )}
        </div>
        <div className="sc-field-row">
          <label className="sc-field">
            <span className="sc-field__label">Стоимость, ₽</span>
            <input
              type="number"
              className="sc-input"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="5000"
            />
          </label>
          <label className="sc-field">
            <span className="sc-field__label">Твой процент, %</span>
            <input
              type="number"
              className="sc-input"
              value={percent}
              onChange={(e) => setPercent(e.target.value)}
              placeholder="10"
            />
          </label>
        </div>
        <label className="sc-field">
          <span className="sc-field__label">Что нужно сделать</span>
          <Textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={4}
            placeholder="Смонтировать 3 Reels из исходников, динамичный монтаж, дедлайн 2 дня…"
          />
        </label>
        {previewValid && (
          <div className="sc-transfer-calc">
            <div className="sc-transfer-calc__row">
              <span>Бюджет заказа</span>
              <b>{previewPrice.toLocaleString('ru')} ₽</b>
            </div>
            <div className="sc-transfer-calc__row">
              <span>Исполнителю на руки</span>
              <b>{previewPayout.toLocaleString('ru')} ₽</b>
            </div>
            <div className="sc-transfer-calc__row is-accent">
              <span>Твоя комиссия ({previewPercent}%)</span>
              <b>{previewCommission.toLocaleString('ru')} ₽</b>
            </div>
          </div>
        )}
        {error && <div className="sc-form-error">{error}</div>}
      </Modal>
    </div>
  )
}
