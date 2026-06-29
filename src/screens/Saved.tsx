import { motion } from 'framer-motion'
import { type Order, exchangeById } from '@/data/catalog'
import { useStore, type SavedOrderStatus } from '@/store/useStore'
import { IconBolt, IconClock, IconExternal, IconShield } from '@/components/icons'
import { staggerContainer, staggerItem } from '@/lib/motion'
import { handleExternalClick } from '@/lib/openExternal'

const STATUS_LABELS: Record<SavedOrderStatus, string> = {
  saved: 'Сохранён',
  review: 'Разобрать',
  responded: 'Откликнулся',
  waiting: 'Жду ответ',
  won: 'В работе',
  archived: 'Архив',
}

export default function SavedScreen({ onRespond }: { onRespond: (order: Order) => void }) {
  const discovered = useStore((s) => s.discoveredOrders)
  const savedIds = useStore((s) => s.savedOrderIds)
  const savedMeta = useStore((s) => s.savedOrders ?? [])
  const toggleSave = useStore((s) => s.toggleSave)
  const updateSavedOrder = useStore((s) => s.updateSavedOrder)
  const sentResponses = useStore((s) => s.sentResponses)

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
      // Живой заказ из ленты, либо снапшот — сохранённое не пропадает.
      const order = discovered.find((item) => item.id === id) ?? meta.snapshot
      if (!order) return null
      return { order, meta }
    })
    .filter(Boolean) as { order: Order; meta: NonNullable<(typeof savedMeta)[number]> }[]

  return (
    <div className="screen saved-screen">
      <div className="saved-head glow-bg">
        <div className="saved-head-text">
          <p className="kicker">KANT HUB · СОХРАНЁННЫЕ ЗАКАЗЫ</p>
          <h1 className="display-title">
            Избранное<em>вернуться позже</em>
          </h1>
        </div>
        <div className="saved-head-stats">
          <span>{savedOrders.length} сохранено</span>
          <span>{savedOrders.filter(({ meta }) => meta.remindLater).length} вернуться позже</span>
          <span>{savedOrders.filter(({ meta }) => meta.deadline).length} с дедлайном</span>
        </div>
      </div>

      {savedOrders.length === 0 ? (
        <div className="saved-empty">
          <IconShield width={22} height={22} />
          <b>Хорошие заказы будут здесь</b>
          <span>Жми закладку на карточке заказа, потом добавляй заметку, дедлайн и статус.</span>
        </div>
      ) : (
        <motion.div className="saved-grid" variants={staggerContainer} initial="initial" animate="animate">
          {savedOrders.map(({ order, meta }, index) => {
            const source = exchangeById(order.exchangeId)
            const resp = sentResponses.find((r) => r.orderId === order.id)
            const since = resp?.sentAt ?? meta.savedAt
            const daysSince = Math.floor((Date.now() - since) / 86_400_000)
            const needsFollowup =
              (meta.status === 'responded' || meta.status === 'waiting') && daysSince >= 2
            return (
              <motion.article
                key={order.id}
                className="saved-card"
                style={{ ['--exc' as string]: source.color }}
                variants={staggerItem}
              >
                <div className="saved-card-top">
                  <span className="saved-num">{String(index + 1).padStart(2, '0')}</span>
                  <span className="saved-source">{source.name}</span>
                  <button className="saved-remove" onClick={() => toggleSave(order.id)}>
                    Убрать
                  </button>
                </div>

                <h3>{order.title}</h3>
                <p>{order.description}</p>

                <div className="saved-tags">
                  <span>{order.niche}</span>
                  <span>{order.language === 'ru' ? 'RU' : 'EN'}</span>
                  <span>{order.budget.toLocaleString('ru')} ₽</span>
                </div>

                {needsFollowup && (
                  <div className="saved-followup">
                    <IconClock width={14} height={14} />
                    <span>
                      Прошло {daysSince} дн, а заказчик молчит. Напомни о себе — короткое повторное сообщение часто решает.
                    </span>
                    <button onClick={() => onRespond(order)}>Написать снова</button>
                  </div>
                )}

                <label className="saved-field">
                  <span>Заметка</span>
                  <textarea
                    value={meta.note}
                    placeholder="Почему заказ хороший, что спросить, какую цену дать..."
                    onChange={(e) => updateSavedOrder(order.id, { note: e.target.value })}
                  />
                </label>

                <div className="saved-controls">
                  <label className="saved-field">
                    <span>Дедлайн</span>
                    <input
                      type="date"
                      value={meta.deadline}
                      onChange={(e) => updateSavedOrder(order.id, { deadline: e.target.value })}
                    />
                  </label>
                  <label className="saved-field">
                    <span>Статус</span>
                    <select
                      value={meta.status}
                      onChange={(e) => updateSavedOrder(order.id, { status: e.target.value as SavedOrderStatus })}
                    >
                      {Object.entries(STATUS_LABELS).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="saved-actions">
                  <button
                    className={`later-toggle ${meta.remindLater ? 'on' : ''}`}
                    onClick={() => updateSavedOrder(order.id, { remindLater: !meta.remindLater })}
                  >
                    <IconClock width={14} height={14} />
                    Вернуться позже
                  </button>
                  <a
                    className="oc-src-btn"
                    href={order.url}
                    onClick={handleExternalClick(order.url)}
                    target="_blank"
                    rel="noreferrer"
                    title="Открыть заказ на источнике"
                  >
                    <IconExternal width={14} height={14} />
                  </a>
                  <button className="oc-respond" onClick={() => onRespond(order)}>
                    <IconBolt width={14} height={14} />
                    Отклик
                  </button>
                </div>
              </motion.article>
            )
          })}
        </motion.div>
      )}
    </div>
  )
}
