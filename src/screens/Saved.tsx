import { motion, useReducedMotion } from 'framer-motion'
import { useState } from 'react'
import { IconBolt, IconBookmark, IconClock, IconExternal } from '@/components/icons'
import OrderDescription from '@/components/OrderDescription'
import { ScoutMatchBadge, ScoutMatchSheet } from '@/components/ScoutMatch'
import { Badge, Button, EmptyState, PageHeader, StatCard, Textarea } from '@/components/ui'
import { type Order, exchangeById } from '@/data/catalog'
import { formatOrderBudget } from '@/lib/money'
import { staggerContainer, staggerItem } from '@/lib/motion'
import { handleExternalClick } from '@/lib/openExternal'
import { useStore, type SavedOrderStatus } from '@/store/useStore'

const STATUS_LABELS: Record<SavedOrderStatus, string> = {
  saved: 'Сохранён',
  review: 'Разобрать',
  responded: 'Откликнулся',
  waiting: 'Жду ответ',
  won: 'В работе',
  archived: 'Архив',
}

function plainOrderPreview(text: string) {
  return text
    .replace(/\r/g, '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

export default function SavedScreen({
  onRespond,
  canScoutMatch,
  onUpgrade,
  onConfigureScout,
}: {
  onRespond: (order: Order) => void
  canScoutMatch: boolean
  onUpgrade: () => void
  onConfigureScout: () => void
}) {
  const shouldReduceMotion = useReducedMotion()
  const discovered = useStore((state) => state.discoveredOrders)
  const savedIds = useStore((state) => state.savedOrderIds)
  const savedMeta = useStore((state) => state.savedOrders ?? [])
  const toggleSave = useStore((state) => state.toggleSave)
  const updateSavedOrder = useStore((state) => state.updateSavedOrder)
  const sentResponses = useStore((state) => state.sentResponses)
  const scoutProfile = useStore((state) => state.profile.scoutMatch)
  const [openDescriptions, setOpenDescriptions] = useState<Record<string, boolean>>({})
  const [matchOrder, setMatchOrder] = useState<Order | null>(null)

  const savedOrders = savedIds
    .map((id) => {
      const meta = savedMeta.find((item) => item.orderId === id) ?? {
        orderId: id,
        savedAt: Date.now(),
        note: '',
        deadline: '',
        status: 'saved' as SavedOrderStatus,
        remindLater: false,
      }
      const order = discovered.find((item) => item.id === id) ?? meta.snapshot
      if (!order) return null
      return { order, meta }
    })
    .filter(Boolean) as { order: Order; meta: NonNullable<(typeof savedMeta)[number]> }[]

  const laterCount = savedOrders.filter(({ meta }) => meta.remindLater).length
  const deadlineCount = savedOrders.filter(({ meta }) => meta.deadline).length

  return (
    <div className="screen sc-screen">
      <PageHeader
        eyebrow="Scout · сохранённые"
        title="Избранное"
        subtitle="Заказы, к которым стоит вернуться. Заметки, дедлайны и статусы — всё в одном месте."
      />

      <div className="sc-grid-3">
        <StatCard label="Сохранено" value={savedOrders.length} />
        <StatCard label="Вернуться позже" value={laterCount} />
        <StatCard label="С дедлайном" value={deadlineCount} />
      </div>

      {savedOrders.length === 0 ? (
        <EmptyState
          icon={<IconBookmark width={22} height={22} />}
          title="Хорошие заказы будут здесь"
          subtitle="Жми закладку на карточке заказа, потом добавляй заметку, дедлайн и статус."
        />
      ) : (
        <motion.div
          className="sc-grid-auto"
          variants={shouldReduceMotion ? undefined : staggerContainer}
          initial={shouldReduceMotion ? false : 'initial'}
          animate={shouldReduceMotion ? undefined : 'animate'}
        >
          {savedOrders.map(({ order, meta }) => {
            const source = exchangeById(order.exchangeId)
            const response = sentResponses.find((item) => item.orderId === order.id)
            const since = response?.sentAt ?? meta.savedAt
            const daysSince = Math.floor((Date.now() - since) / 86_400_000)
            const needsFollowup =
              (meta.status === 'responded' || meta.status === 'waiting') && daysSince >= 2
            const descOpen = !!openDescriptions[order.id]
            const preview = plainOrderPreview(order.description)

            return (
              <motion.article
                key={order.id}
                className="sc-order sc-saved-card"
                variants={shouldReduceMotion ? undefined : staggerItem}
                style={{ ['--exc' as string]: source.color }}
              >
                <div className="sc-order__meta">
                  <span className="sc-order__source">{source.name}</span>
                  <button
                    type="button"
                    className="sc-btn sc-btn--ghost sc-btn--sm"
                    onClick={() => toggleSave(order.id)}
                  >
                    Убрать
                  </button>
                </div>

                <h3 className="sc-order__title">{order.title}</h3>

                <div className="sc-saved-desc">
                  {descOpen ? (
                    <OrderDescription text={order.description} compact />
                  ) : (
                    <p className="sc-order__desc">
                      {preview.length > 220 ? `${preview.slice(0, 220)}…` : preview}
                    </p>
                  )}
                  <button
                    type="button"
                    className="sc-btn sc-btn--link"
                    onClick={() =>
                      setOpenDescriptions((prev) => ({ ...prev, [order.id]: !prev[order.id] }))
                    }
                  >
                    {descOpen ? 'Свернуть детали' : 'Показать детали'}
                  </button>
                </div>

                <div className="sc-order__tags">
                  <span className="sc-tag">{order.niche}</span>
                  <span className="sc-tag">{order.language === 'ru' ? 'RU' : 'EN'}</span>
                  <Badge tone="accent">{formatOrderBudget(order)}</Badge>
                </div>

                <ScoutMatchBadge
                  order={order}
                  profile={scoutProfile}
                  isPro={canScoutMatch}
                  onOpen={setMatchOrder}
                  onUpgrade={onUpgrade}
                  onConfigure={onConfigureScout}
                />

                {needsFollowup && (
                  <div className="sc-followup">
                    <span className="sc-app-icon sc-app-icon--warn">
                      <IconClock width={16} height={16} />
                    </span>
                    <div className="sc-followup__body">
                      <b>Прошло {daysSince} дн., а заказчик молчит</b>
                      <span>Напомни о себе — короткое повторное сообщение часто возвращает диалог.</span>
                    </div>
                    <Button size="sm" onClick={() => onRespond(order)}>
                      Написать снова
                    </Button>
                  </div>
                )}

                <label className="sc-field">
                  <span className="sc-field__label">Заметка</span>
                  <Textarea
                    value={meta.note}
                    placeholder="Почему заказ хороший, что спросить, какую цену дать…"
                    rows={2}
                    onChange={(event) => updateSavedOrder(order.id, { note: event.target.value })}
                  />
                </label>

                <div className="sc-field-row">
                  <label className="sc-field">
                    <span className="sc-field__label">Дедлайн</span>
                    <input
                      type="date"
                      className="sc-input"
                      value={meta.deadline}
                      onChange={(event) => updateSavedOrder(order.id, { deadline: event.target.value })}
                    />
                  </label>

                  <label className="sc-field">
                    <span className="sc-field__label">Статус</span>
                    <select
                      className="sc-input sc-select"
                      value={meta.status}
                      onChange={(event) =>
                        updateSavedOrder(order.id, { status: event.target.value as SavedOrderStatus })
                      }
                    >
                      {Object.entries(STATUS_LABELS).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="sc-order__actions">
                  <button
                    type="button"
                    className={`sc-btn sc-btn--ghost sc-btn--sm ${meta.remindLater ? 'is-toggled' : ''}`}
                    onClick={() => updateSavedOrder(order.id, { remindLater: !meta.remindLater })}
                  >
                    <IconClock width={14} height={14} />
                    <span>Вернуться позже</span>
                  </button>

                  <a
                    className="sc-icon-btn sc-icon-btn--sm"
                    href={order.url}
                    onClick={handleExternalClick(order.url)}
                    target="_blank"
                    rel="noreferrer"
                    title="Открыть на источнике"
                  >
                    <IconExternal width={14} height={14} />
                  </a>

                  <Button
                    size="md"
                    variant="primary"
                    iconLeft={<IconBolt width={14} height={14} />}
                    onClick={() => onRespond(order)}
                  >
                    Отклик
                  </Button>
                </div>
              </motion.article>
            )
          })}
        </motion.div>
      )}
      <ScoutMatchSheet
        order={matchOrder}
        profile={scoutProfile}
        onClose={() => setMatchOrder(null)}
        onRespond={onRespond}
        onConfigure={onConfigureScout}
      />
    </div>
  )
}
