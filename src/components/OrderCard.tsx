import { useState } from 'react'
import { type Order, analyzeMarketFloor, exchangeById, orderAgeMinutes, tierMeta } from '@/data/catalog'
import { useStore } from '@/store/useStore'
import { handleExternalClick } from '@/lib/openExternal'
import { shareToTelegram, haptic } from '@/lib/telegram'
import {
  IconBookmark,
  IconClock,
  IconUsers,
  IconStar,
  IconFire,
  IconExternal,
  IconShield,
  IconBolt,
  IconShare,
  IconEyeOff,
} from '@/components/icons'

function timeAgo(min: number) {
  if (min < 60) return `${min} мин назад`
  const h = Math.floor(min / 60)
  if (h < 24) return `${h} ч назад`
  return `${Math.floor(h / 24)} дн назад`
}

function fitMeta(orderRank: number, userRank: number) {
  const delta = orderRank - userRank
  if (delta > 1) return { label: 'выше уровня', className: 'hard' }
  if (delta < -1) return { label: 'легко', className: 'easy' }
  if (delta === 1) return { label: 'рост', className: 'stretch' }
  if (delta === -1) return { label: 'быстро', className: 'easy' }
  return { label: 'match', className: 'match' }
}

export default function OrderCard({ order, onRespond }: { order: Order; onRespond: (o: Order) => void }) {
  const ex = exchangeById(order.exchangeId)
  const tier = tierMeta(order.tier)
  const profile = useStore((s) => s.profile)
  const discoveredOrders = useStore((s) => s.discoveredOrders)
  const profileTier = tierMeta(profile.tier)
  const saved = useStore((s) => s.savedOrderIds.includes(order.id))
  const toggleSave = useStore((s) => s.toggleSave)
  const dismissOrder = useStore((s) => s.dismissOrder)
  const responded = useStore((s) => s.sentResponses.some((r) => r.orderId === order.id))
  const [open, setOpen] = useState(false)

  const priceAnalysis = analyzeMarketFloor(order, discoveredOrders ?? [])
  const lowball = order.budget < priceAnalysis.suggested
  const fit = fitMeta(tier.rank, profileTier.rank)
  const orderNo = order.id.replace(/\D/g, '').slice(-2).padStart(2, '0')

  return (
    <article
      className={`oc ${order.hot ? 'oc-hot' : ''} ${lowball ? 'oc-risk' : ''}`}
      style={{ ['--exc' as string]: ex.color, ['--tc' as string]: tier.color }}
    >
      <div className="oc-index">{orderNo}</div>

      <div className="oc-main">
        <div className="oc-top">
          <div className="oc-src">
            <span className="oc-ex">{ex.short}</span>
            <span className="oc-ex-name">{ex.name}</span>
            <span className="oc-time">
              <IconClock width={12} height={12} /> {timeAgo(orderAgeMinutes(order))}
            </span>
            {order.hot && (
              <span className="oc-hotbadge">
                <IconFire width={12} height={12} /> HOT
              </span>
            )}
            <span className={`oc-fit ${fit.className}`}>{fit.label}</span>
          </div>
          <button
            className={`oc-save ${saved ? 'on' : ''}`}
            onClick={() => toggleSave(order.id, order)}
            title="В избранное"
          >
            <IconBookmark width={16} height={16} />
          </button>
          <button
            className="oc-hide"
            onClick={() => {
              haptic('light')
              dismissOrder(order.id)
            }}
            title="Скрыть заказ из ленты"
          >
            <IconEyeOff width={15} height={15} />
          </button>
        </div>

        <h3 className="oc-title" onClick={() => setOpen((v) => !v)}>
          {order.title}
        </h3>
        <p className={`oc-desc ${open ? 'open' : ''}`}>{order.description}</p>

        <div className="oc-tags">
          <span className="oc-tier">{tier.name}</span>
          {order.tags.map((t) => (
            <span key={t} className="oc-tag">
              {t}
            </span>
          ))}
        </div>

        <div className="oc-meta">
          <span className="oc-info">
            <IconUsers width={13} height={13} /> {order.responses} откл.
          </span>
          <span className="oc-info">
            <IconClock width={13} height={13} /> {order.deadlineDays} дн
          </span>
          <span className="oc-info">
            <IconStar width={13} height={13} /> {order.customerRating.toFixed(1)}
          </span>
          <span className={`oc-cust ${order.verified ? 'ver' : ''}`}>
            {order.customerName}
            {order.verified && ' ✓'}
          </span>
        </div>
      </div>

      <aside className="oc-aside">
        <div className="oc-budget-box">
          <span className="oc-budget">{order.budget.toLocaleString('ru')} ₽</span>
          <span className="oc-floor">рекомендовано {priceAnalysis.suggested.toLocaleString('ru')} ₽</span>
          {lowball && (
            <span className="oc-warn" title="Бюджет ниже рекомендации по похожим заказам">
              <IconShield width={12} height={12} /> ниже рынка
            </span>
          )}
        </div>

        <div className="oc-actions">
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
          <button
            className="oc-src-btn"
            onClick={() => {
              haptic('light')
              shareToTelegram(order.url, order.title)
            }}
            title="Поделиться заказом в Telegram"
          >
            <IconShare width={14} height={14} />
          </button>
          <button
            className={`oc-respond ${responded ? 'done' : ''}`}
            onClick={() => onRespond(order)}
            disabled={responded}
          >
            {responded ? (
              'Отправлен'
            ) : (
              <>
                <IconBolt width={14} height={14} />
                Отклик
              </>
            )}
          </button>
        </div>
      </aside>
    </article>
  )
}
