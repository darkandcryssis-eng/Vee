import { memo, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { type Order, exchangeById, orderAgeMinutes } from '@/data/catalog'
import { useStore } from '@/store/useStore'
import { handleExternalClick } from '@/lib/openExternal'
import { reportOrderScam } from '@/lib/api'
import { shareToTelegram, haptic } from '@/lib/telegram'
import { IconArrowUpRight, IconBolt, IconShare, IconEyeOff, IconShield, IconBookmark } from '@/components/icons'
import OrderDescription from '@/components/OrderDescription'
import { IconButton, SourceBadge } from '@/components/ui'
import { formatOrderBudget } from '@/lib/money'
import { ScoutMatchBadge } from '@/components/ScoutMatch'
import type { ScoutMatchProfile } from '@/lib/scoutMatch'

function timeAgo(min: number) {
  if (min < 60) return `${min} мин`
  const h = Math.floor(min / 60)
  if (h < 24) return `${h} ч`
  return `${Math.floor(h / 24)} дн`
}

function OrderCard({
  order,
  onRespond,
  scoutProfile,
  canScoutMatch,
  onOpenScoutMatch,
  onUpgrade,
  onConfigureScout,
}: {
  order: Order
  onRespond: (order: Order) => void
  scoutProfile: ScoutMatchProfile
  canScoutMatch: boolean
  onOpenScoutMatch: (order: Order) => void
  onUpgrade: () => void
  onConfigureScout: () => void
}) {
  const ex = exchangeById(order.exchangeId)
  const dismissOrder = useStore((s) => s.dismissOrder)
  const toggleSave = useStore((s) => s.toggleSave)
  const markReportPending = useStore((s) => s.markReportPending)
  const pendingReport = useStore((s) => s.pendingReportOrderIds.includes(order.id))
  const notify = useStore((s) => s.notify)
  const saved = useStore((s) => s.savedOrderIds.includes(order.id))
  const responded = useStore((s) => s.sentResponses.some((r) => r.orderId === order.id))
  const [open, setOpen] = useState(false)
  const [reporting, setReporting] = useState(false)
  const shouldReduceMotion = useReducedMotion()
  const scam = !!order.scam
  const saveLabel = saved ? 'Убрать из избранного' : 'Добавить в избранное'
  const reportLabel = scam
    ? 'Репорт одобрен поддержкой'
    : pendingReport
      ? 'Репорт на проверке в поддержке'
      : 'Отправить репорт в поддержку'

  const submitReport = async () => {
    if (scam || pendingReport || reporting) return
    haptic('light')
    setReporting(true)
    const result = await reportOrderScam(order)
    setReporting(false)
    if (result.ok) {
      if (result.pending !== false) markReportPending(order.id)
      haptic('success')
      notify(
        result.scam
          ? 'Репорт уже одобрен поддержкой'
          : 'Репорт отправлен в поддержку и ждёт проверки',
        'warn',
      )
    } else {
      haptic('error')
      notify('Не удалось отправить репорт. Попробуй ещё раз.', 'warn')
    }
  }

  const hasBudget = order.budget > 0
  const tags = order.tags.slice(0, 3)
  const toggleOpen = () => {
    haptic('light')
    setOpen((v) => !v)
  }

  return (
    <article
      className={`sc-order-tile ${open ? 'is-open' : ''} ${order.hot ? 'is-hot' : ''} ${scam ? 'is-scam' : ''}`}
      style={{ ['--src' as string]: ex.color }}
    >
      <header className="sc-order-tile__head">
        <div className="sc-order-tile__source">
          <SourceBadge name={ex.name} color={ex.color} />
          <span className="sc-order-tile__time">{timeAgo(orderAgeMinutes(order))}</span>
        </div>
        <a
          className="sc-order-tile__open"
          href={order.url}
          onClick={handleExternalClick(order.url)}
          target="_blank"
          rel="noreferrer"
          aria-label="Открыть на источнике"
        >
          <IconArrowUpRight width={19} height={19} />
        </a>
      </header>

      {(order.hot || scam || (pendingReport && !scam)) && (
        <div className="sc-order-tile__flags">
          {order.hot && <span className="sc-flag sc-flag--hot">HOT</span>}
          {scam && <span className="sc-flag sc-flag--scam">Скам</span>}
          {!scam && pendingReport && <span className="sc-flag sc-flag--review">На проверке</span>}
        </div>
      )}

      <h3 className="sc-order-tile__title" onClick={toggleOpen}>
        {order.title}
      </h3>

      <AnimatePresence initial={false}>
      {open && (
        <motion.div
          className="sc-order-tile__detail"
          initial={shouldReduceMotion ? false : { height: 0, opacity: 0 }}
          animate={shouldReduceMotion ? { opacity: 1 } : { height: 'auto', opacity: 1, transitionEnd: { overflow: 'visible' } }}
          exit={shouldReduceMotion ? { opacity: 0 } : { height: 0, opacity: 0, overflow: 'hidden' }}
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          style={{ overflow: 'hidden' }}
        >
          <OrderDescription text={order.description} />
          {tags.length > 0 && (
            <div className="sc-order-tile__tags">
              {tags.map((t) => (
                <span key={t} className="sc-order-tile__tag">
                  {t}
                </span>
              ))}
            </div>
          )}
          <div className="sc-order-tile__utils">
            <IconButton
              size="sm"
              label="Поделиться"
              onClick={() => {
                haptic('light')
                shareToTelegram(order.url, order.title)
              }}
            >
              <IconShare width={15} height={15} />
            </IconButton>
            <IconButton
              size="sm"
              label={reportLabel}
              active={scam || pendingReport}
              disabled={scam || pendingReport || reporting}
              onClick={submitReport}
            >
              <IconShield width={15} height={15} />
            </IconButton>
            <IconButton
              size="sm"
              label="Скрыть заказ"
              onClick={() => {
                haptic('light')
                dismissOrder(order.id)
              }}
            >
              <IconEyeOff width={15} height={15} />
            </IconButton>
          </div>
        </motion.div>
      )}
      </AnimatePresence>

      <button
        type="button"
        className={`sc-order-tile__toggle ${open ? 'is-open' : ''}`}
        onClick={toggleOpen}
        aria-expanded={open}
      >
        {open ? 'Свернуть' : 'Подробнее'}
      </button>

      <footer className="sc-order-tile__foot">
        <div className="sc-order-tile__pricerow">
          {hasBudget ? (
            <span className="sc-price">{formatOrderBudget(order)}</span>
          ) : (
            <span className="sc-price sc-price--deal">Договорная</span>
          )}
          <IconButton
            size="sm"
            label={saveLabel}
            active={saved}
            aria-pressed={saved}
            onClick={() => {
              haptic(saved ? 'light' : 'success')
              toggleSave(order.id, order)
            }}
          >
            <IconBookmark width={15} height={15} />
          </IconButton>
        </div>

        <ScoutMatchBadge
          order={order}
          profile={scoutProfile}
          isPro={canScoutMatch}
          onOpen={onOpenScoutMatch}
          onUpgrade={onUpgrade}
          onConfigure={onConfigureScout}
        />

        <button
          type="button"
          className={`sc-order-tile__cta ${responded ? 'is-done' : ''}`}
          onClick={() => onRespond(order)}
        >
          <IconBolt width={15} height={15} />
          {responded ? 'Открыть отклик' : 'Отклик'}
        </button>
      </footer>
    </article>
  )
}

export default memo(OrderCard)
