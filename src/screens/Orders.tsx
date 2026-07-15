import { useMemo, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { EXCHANGES, type Order, tierMeta, orderAgeMinutes } from '@/data/catalog'
import { useStore } from '@/store/useStore'
import OrderCard from '@/components/OrderCard'
import { ScoutMatchSheet } from '@/components/ScoutMatch'
import HorizontalScroller from '@/components/HorizontalScroller'
import { GooeyInput } from '@/components/ui/gooey-input'
import { BlurFade } from '@/components/ui/blur-fade'
import { IconShield } from '@/components/icons'

type SortMode = 'new' | 'old' | 'budget'

const NICHE_OPTIONS: { id: string; label: string }[] = [
  { id: 'Reels / Shorts', label: 'Reels' },
  { id: 'Motion Design', label: 'Моушн' },
  { id: 'YouTube', label: 'YouTube' },
  { id: 'Gaming', label: 'Игровые' },
  { id: 'Wedding', label: 'Свадьбы' },
  { id: 'Video Editing', label: 'Прочее' },
]

const isLowball = (order: Order) => order.budget < Math.max(order.marketFloor ?? 0, tierMeta(order.tier).minFairBudget)

function orderScore(order: Order) {
  const tier = tierMeta(order.tier)
  const fresh = Math.max(0, 160 - orderAgeMinutes(order))
  const fairBudget = Math.min(80, order.budget / Math.max(tier.minFairBudget, 1) * 18)
  const responseLoad = Math.max(0, 40 - order.responses * 2)
  const trust = (order.verified ? 18 : 0) + order.customerRating * 4
  return fresh + fairBudget + responseLoad + trust + (order.hot ? 34 : 0) - (isLowball(order) ? 80 : 0)
}

export default function OrdersScreen({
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
  const discoveredOrders = useStore((s) => s.discoveredOrders)
  const ordersSyncStatus = useStore((s) => s.ordersSyncStatus)
  const ordersSyncMessage = useStore((s) => s.ordersSyncMessage)
  const languageFilter = useStore((s) => s.languageFilter)
  const setLanguageFilter = useStore((s) => s.setLanguageFilter)
  const dismissedOrderIds = useStore((s) => s.dismissedOrderIds)
  const restoreDismissed = useStore((s) => s.restoreDismissed)
  const disabledSources = useStore((s) => s.disabledSources)
  const feedFilters = useStore((s) => s.feedFilters)
  const setFeedFilters = useStore((s) => s.setFeedFilters)
  const scoutProfile = useStore((s) => s.profile.scoutMatch)
  const [matchOrder, setMatchOrder] = useState<Order | null>(null)

  const { sourceFilter, tierFilter, safeOnly } = feedFilters
  const sort = feedFilters.sort === 'match' ? 'new' : feedFilters.sort
  const niches = feedFilters.niches ?? []
  const budgetAsc = feedFilters.budgetAsc ?? false
  const budgetMin = feedFilters.budgetMin ?? 0
  const budgetMax = feedFilters.budgetMax ?? 0
  const setSort = (value: SortMode) => setFeedFilters({ sort: value })
  const onBudgetSort = () => {
    if (sort === 'budget') setFeedFilters({ budgetAsc: !budgetAsc })
    else setFeedFilters({ sort: 'budget' })
  }
  const toggleNiche = (id: string) => {
    const set = new Set(niches)
    if (set.has(id)) set.delete(id)
    else set.add(id)
    setFeedFilters({ niches: [...set] })
  }
  const [query, setQuery] = useState('')
  const allOrders = useMemo(
    () =>
      (discoveredOrders ?? []).filter((o) => {
        if (dismissedOrderIds.includes(o.id)) return false
        const sourceKey = o.exchangeId.startsWith('tg-') ? 'telegram' : o.exchangeId
        return !disabledSources.includes(sourceKey)
      }),
    [discoveredOrders, dismissedOrderIds, disabledSources],
  )
  const hiddenCount = useMemo(
    () =>
      (discoveredOrders ?? []).filter((o) => {
        if (!dismissedOrderIds.includes(o.id)) return false
        const sourceKey = o.exchangeId.startsWith('tg-') ? 'telegram' : o.exchangeId
        return !disabledSources.includes(sourceKey)
      }).length,
    [discoveredOrders, dismissedOrderIds, disabledSources],
  )

  const baseOrders = useMemo(() => {
    let list = [...allOrders]
    if (tierFilter !== 'all') list = list.filter((o) => o.tier === tierFilter)
    if (niches.length) list = list.filter((o) => niches.includes(o.niche))
    if (languageFilter !== 'all') list = list.filter((o) => o.language === languageFilter)
    if (safeOnly) list = list.filter((o) => !isLowball(o))
    if (budgetMin > 0) list = list.filter((o) => o.budget >= budgetMin)
    if (budgetMax > 0) list = list.filter((o) => o.budget > 0 && o.budget <= budgetMax)
    if (query.trim()) {
      const q = query.trim().toLowerCase()
      list = list.filter((o) => {
        const source = EXCHANGES.find((e) => e.id === o.exchangeId)?.name.toLowerCase() ?? ''
        return (
          o.title.toLowerCase().includes(q) ||
          o.description.toLowerCase().includes(q) ||
          o.customerName.toLowerCase().includes(q) ||
          source.includes(q) ||
          o.tags.some((t) => t.toLowerCase().includes(q))
        )
      })
    }
    return list
  }, [allOrders, query, safeOnly, languageFilter, tierFilter, niches, budgetMin, budgetMax])

  const filtered = useMemo(() => {
    const list =
      sourceFilter === 'all'
        ? [...baseOrders]
        : baseOrders.filter((o) => {
            const source = EXCHANGES.find((e) => e.id === o.exchangeId)
            return sourceFilter === 'telegram' ? source?.type === 'telegram' : o.exchangeId === sourceFilter
          })
    list.sort((a, b) => {
      if (sort === 'new') return orderAgeMinutes(a) - orderAgeMinutes(b) || (a.id < b.id ? -1 : 1)
      if (sort === 'old') return orderAgeMinutes(b) - orderAgeMinutes(a) || (a.id < b.id ? -1 : 1)
      if (sort === 'budget') return (budgetAsc ? a.budget - b.budget : b.budget - a.budget) || (a.id < b.id ? -1 : 1)
      return orderScore(b) - orderScore(a) || (a.id < b.id ? -1 : 1)
    })
    return list
  }, [baseOrders, sourceFilter, sort, budgetAsc])
  const vw = typeof window !== 'undefined' ? window.innerWidth : 800
  const compactSearch = vw < 480
  // Expanded search must fit the console (≈ viewport minus paddings), or it
  // slides out from under the hero plaque on phones.
  const searchExpanded = compactSearch ? Math.max(180, Math.min(236, vw - 116)) : 262
  const searchOffset = compactSearch ? 46 : 52
  // Phones: one full-width column in correct order (2-col masonry would be cramped).
  const singleColumn = vw < 640

  const sourceRows = useMemo(() => {
    const tgCount = baseOrders.filter(
      (order) => EXCHANGES.find((source) => source.id === order.exchangeId)?.type === 'telegram',
    ).length
    const marketplaceRows = EXCHANGES.filter((source) => source.type === 'marketplace')
      .map((source) => ({
        id: source.id,
        name: source.name,
        color: source.color,
        count: baseOrders.filter((order) => order.exchangeId === source.id).length,
      }))
      .filter((row) => row.count > 0)
    return [{ id: 'telegram', name: 'TG', color: '#0ea5e9', count: tgCount }, ...marketplaceRows]
  }, [baseOrders])

  return (
    <div className="screen orders-screen">
      <div className="orders-hero glow-bg">
        <div className="oh-left">
          <p className="kicker">SCOUT · ЛЕНТА ЗАКАЗОВ</p>
          <h1 className="display-title">Заказы</h1>
          <div className="orders-search-console">
            <GooeyInput
              placeholder="Поиск заказов…"
              value={query}
              onValueChange={setQuery}
              collapsedWidth={compactSearch ? 150 : 176}
              expandedWidth={searchExpanded}
              expandedOffset={searchOffset}
              className="sc-gooey-search"
            />
          </div>
        </div>
      </div>

      <section className="orders-feed">
        <HorizontalScroller className="feed-filters">
            <div className="fbar-group">
              <button
                className={`fbar-chip ${niches.length === 0 ? 'on' : ''}`}
                onClick={() => setFeedFilters({ niches: [] })}
              >
                Все ниши
              </button>
              {NICHE_OPTIONS.map((n) => (
                <button
                  key={n.id}
                  className={`fbar-chip ${niches.includes(n.id) ? 'on' : ''}`}
                  onClick={() => toggleNiche(n.id)}
                >
                  {n.label}
                </button>
              ))}
            </div>

            <span className="fbar-div" />

            <div className="fbar-group">
              <button
                className={`fbar-chip ${sourceFilter === 'all' ? 'on' : ''}`}
                onClick={() => setFeedFilters({ sourceFilter: 'all' })}
              >
                Все источники
              </button>
              {sourceRows.map((source) => (
                <button
                  key={source.id}
                  className={`fbar-chip ${sourceFilter === source.id ? 'on' : ''}`}
                  onClick={() =>
                    setFeedFilters({ sourceFilter: sourceFilter === source.id ? 'all' : source.id })
                  }
                  style={{ ['--exc' as string]: source.color }}
                >
                  <span className="fbar-dot src" />
                  {source.name}
                  <i className="fbar-count">{source.count}</i>
                </button>
              ))}
            </div>

            <span className="fbar-div" />

            <button
              className={`fbar-chip ${safeOnly ? 'on' : ''}`}
              onClick={() => setFeedFilters({ safeOnly: !safeOnly })}
              title="Скрывать заказы ниже рынка"
            >
              <IconShield width={13} height={13} />
              Без демпинга
            </button>

            <span className="fbar-div" />

            <div className="fbar-group">
              <button
                className={`fbar-chip ${languageFilter === 'all' ? 'on' : ''}`}
                onClick={() => setLanguageFilter('all')}
              >
                Все
              </button>
              <button
                className={`fbar-chip ${languageFilter === 'ru' ? 'on' : ''}`}
                onClick={() => setLanguageFilter('ru')}
              >
                RU
              </button>
              <button
                className={`fbar-chip ${languageFilter === 'en' ? 'on' : ''}`}
                onClick={() => setLanguageFilter('en')}
              >
                EN
              </button>
            </div>

            <span className="fbar-div" />

            <div className="fbar-group">
              <button className={`fbar-chip ${sort === 'new' ? 'on' : ''}`} onClick={() => setSort('new')}>
                Новые
              </button>
              <button className={`fbar-chip ${sort === 'old' ? 'on' : ''}`} onClick={() => setSort('old')}>
                Старые
              </button>
              <button className={`fbar-chip ${sort === 'budget' ? 'on' : ''}`} onClick={onBudgetSort}>
                Бюджет
                {sort === 'budget' && <span className={`sort-arrow ${budgetAsc ? 'up' : ''}`}>▼</span>}
              </button>
            </div>

            {hiddenCount > 0 && (
              <>
                <span className="fbar-div" />
                <button className="fbar-chip ghost" onClick={restoreDismissed}>
                  Показать скрытые ({hiddenCount})
                </button>
              </>
            )}
        </HorizontalScroller>

        <motion.div
          className="orders-listmode"
          initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
          animate={shouldReduceMotion ? undefined : { opacity: 1, y: 0 }}
          transition={shouldReduceMotion ? undefined : { duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        >
              {allOrders.length === 0 ? (
                <div className="orders-listmode__empty">
                  {ordersSyncStatus === 'syncing' && <span className="sc-loading-orb" />}
                  <b>
                    {ordersSyncStatus === 'syncing'
                      ? 'Сканируем источники…'
                      : 'Пока нет заказов'}
                  </b>
                  <span>
                    {ordersSyncStatus === 'syncing'
                      ? 'Собираем свежие заказы из Telegram-каналов и бирж.'
                      : ordersSyncMessage ||
                        'Нажми обновление вверху, чтобы просканировать источники ещё раз.'}
                  </span>
                </div>
              ) : filtered.length === 0 ? (
                <div className="orders-listmode__empty">
                  <b>Нет заказов под выбранные фильтры</b>
                  <span>Сбрось фильтры или подожди новую партию заказов.</span>
                </div>
              ) : (
                <div className={`orders-listmode__list ${singleColumn ? 'is-single' : ''}`}>
                  {(singleColumn
                    ? [filtered]
                    : [0, 1].map((col) => filtered.filter((_, i) => i % 2 === col))
                  ).map((colOrders, colIdx) => (
                    <div className="orders-col" key={colIdx}>
                      {colOrders.map((order, i) => {
                        const animIndex = singleColumn ? i : i * 2 + colIdx
                        return (
                          <BlurFade
                            key={order.id}
                            delay={shouldReduceMotion ? 0 : Math.min(0.25 + animIndex * 0.05, 0.75)}
                            duration={shouldReduceMotion ? 0 : 0.4}
                            offset={shouldReduceMotion ? 0 : 6}
                            blur={shouldReduceMotion ? '0px' : '6px'}
                            inView
                          >
                            <OrderCard
                              order={order}
                              onRespond={onRespond}
                              scoutProfile={scoutProfile}
                              canScoutMatch={canScoutMatch}
                              onOpenScoutMatch={setMatchOrder}
                              onUpgrade={onUpgrade}
                              onConfigureScout={onConfigureScout}
                            />
                          </BlurFade>
                        )
                      })}
                    </div>
                  ))}
                </div>
              )}
        </motion.div>
      </section>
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
