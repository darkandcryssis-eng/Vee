import { useState } from 'react'
import { type Order, analyzeMarketFloor, exchangeById, orderAgeMinutes } from '@/data/catalog'
import { useStore } from '@/store/useStore'
import { handleExternalClick } from '@/lib/openExternal'
import { reportOrderScam } from '@/lib/api'
import { shareToTelegram, haptic } from '@/lib/telegram'
import { IconExternal, IconBolt, IconShare, IconEyeOff, IconShield, IconChevron, IconBookmark } from '@/components/icons'

function timeAgo(min: number) {
  if (min < 60) return `${min} мин`
  const h = Math.floor(min / 60)
  if (h < 24) return `${h} ч`
  return `${Math.floor(h / 24)} дн`
}

export default function OrderCard({ order, onRespond }: { order: Order; onRespond: (o: Order) => void }) {
  const ex = exchangeById(order.exchangeId)
  const discoveredOrders = useStore((s) => s.discoveredOrders)
  const dismissOrder = useStore((s) => s.dismissOrder)
  const toggleSave = useStore((s) => s.toggleSave)
  const saved = useStore((s) => s.savedOrderIds.includes(order.id))
  const responded = useStore((s) => s.sentResponses.some((r) => r.orderId === order.id))
  const [open, setOpen] = useState(false)
  const [scam, setScam] = useState(!!order.scam)

  const toggleScam = async () => {
    haptic('light')
    const next = !scam
    setScam(next)
    await reportOrderScam(order.id, !next)
  }

  const priceAnalysis = analyzeMarketFloor(order, discoveredOrders ?? [])
  const hasBudget = order.budget > 0
  const lowball = hasBudget && order.budget < priceAnalysis.suggested
  const tags = order.tags.slice(0, 2)

  return (
    <article
      className={`oc ${order.hot ? 'oc-hot' : ''} ${scam ? 'oc-scam' : ''}`}
      style={{ ['--exc' as string]: ex.color }}
    >
      <div className="oc-row">
        <span className="oc-src">
          <span className="oc-dot" />
          {ex.name}
        </span>
        {scam && <span className="oc-scam-tag">СКАМ</span>}
        <span className="oc-time">
          {timeAgo(orderAgeMinutes(order))}
          {order.hot && <span className="oc-hot-tag">HOT</span>}
        </span>
        <button
          className={`oc-save ${saved ? 'on' : ''}`}
          onClick={() => {
            haptic(saved ? 'light' : 'success')
            toggleSave(order.id)
          }}
          title={saved ? 'Убрать из Сейвов' : 'Сохранить в Сейвы'}
          aria-label={saved ? 'Убрать из Сейвов' : 'Сохранить в Сейвы'}
          aria-pressed={saved}
        >
          <IconBookmark width={15} height={15} />
        </button>
        <button
          className={`oc-hide oc-report ${scam ? 'on' : ''}`}
          onClick={toggleScam}
          title={scam ? 'Снять метку скама' : 'Пометить как скам (увидят все)'}
          aria-label="Пометить как скам"
        >
          <IconShield width={15} height={15} />
        </button>
        <button
          className="oc-hide"
          onClick={() => {
            haptic('light')
            dismissOrder(order.id)
          }}
          title="Скрыть заказ"
          aria-label="Скрыть заказ"
        >
          <IconEyeOff width={15} height={15} />
        </button>
      </div>

      <h3 className="oc-title" onClick={() => setOpen((v) => !v)}>
        {order.title}
      </h3>
      <p className={`oc-desc ${open ? 'open' : ''}`} onClick={() => setOpen((v) => !v)}>
        {order.description}
      </p>
      <button
        className={`oc-expand ${open ? 'open' : ''}`}
        onClick={() => {
          haptic('light')
          setOpen((v) => !v)
        }}
        aria-expanded={open}
        aria-label={open ? 'Свернуть описание' : 'Показать полностью'}
      >
        <span>{open ? 'Свернуть' : 'Подробнее'}</span>
        <IconChevron width={14} height={14} />
      </button>

      {tags.length > 0 && (
        <div className="oc-tags">
          {tags.map((t) => (
            <span key={t} className="oc-tag">
              {t}
            </span>
          ))}
        </div>
      )}

      <div className="oc-foot">
        <div className="oc-price">
          {hasBudget ? (
            <>
              <span className="oc-budget">{order.budget.toLocaleString('ru')} ₽</span>
              <span className={`oc-floor ${lowball ? 'low' : ''}`}>
                {lowball ? 'ниже рынка' : `рек. ${priceAnalysis.suggested.toLocaleString('ru')} ₽`}
              </span>
            </>
          ) : (
            <>
              <span className="oc-budget oc-budget-deal">по договорённости</span>
              <span className="oc-floor">рек. {priceAnalysis.suggested.toLocaleString('ru')} ₽</span>
            </>
          )}
        </div>
        <div className="oc-actions">
          <a
            className="oc-icon-btn"
            href={order.url}
            onClick={handleExternalClick(order.url)}
            target="_blank"
            rel="noreferrer"
            title="Открыть заказ"
            aria-label="Открыть заказ"
          >
            <IconExternal width={15} height={15} />
          </a>
          <button
            className="oc-icon-btn"
            onClick={() => {
              haptic('light')
              shareToTelegram(order.url, order.title)
            }}
            title="Поделиться"
            aria-label="Поделиться"
          >
            <IconShare width={15} height={15} />
          </button>
          <button
            className={`oc-respond ${responded ? 'done' : ''}`}
            onClick={() => onRespond(order)}
          >
            {responded ? (
              <>
                <IconBolt width={14} height={14} />
                Открыть
              </>
            ) : (
              <>
                <IconBolt width={14} height={14} />
                Отклик
              </>
            )}
          </button>
        </div>
      </div>
    </article>
  )
}
