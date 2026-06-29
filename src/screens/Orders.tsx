import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { EXCHANGES, type Order, TIERS, tierMeta, orderAgeMinutes } from '@/data/catalog'
import { useStore } from '@/store/useStore'
import { levelFromScore, scoreFrom } from '@/data/templates'
import OrderCard from '@/components/OrderCard'
import { staggerContainer, staggerItem } from '@/lib/motion'
import { IconSearch, IconShield, IconBack } from '@/components/icons'

type SortMode = 'match' | 'new' | 'budget'

const NICHE_OPTIONS: { id: string; label: string }[] = [
  { id: 'Reels / Shorts', label: 'Reels' },
  { id: 'Motion Design', label: 'Моушн' },
  { id: 'YouTube', label: 'YouTube' },
  { id: 'Gaming', label: 'Игровые' },
  { id: 'Wedding', label: 'Свадьбы' },
  { id: 'Subtitles', label: 'Субтитры' },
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

export default function OrdersScreen({ onRespond }: { onRespond: (o: Order) => void }) {
  const savedIds = useStore((s) => s.savedOrderIds)
  const discoveredOrders = useStore((s) => s.discoveredOrders)
  const ordersSyncStatus = useStore((s) => s.ordersSyncStatus)
  const ordersSyncMessage = useStore((s) => s.ordersSyncMessage)
  const lastOrdersSyncAt = useStore((s) => s.lastOrdersSyncAt)
  const languageFilter = useStore((s) => s.languageFilter)
  const setLanguageFilter = useStore((s) => s.setLanguageFilter)
  const dismissedOrderIds = useStore((s) => s.dismissedOrderIds)
  const restoreDismissed = useStore((s) => s.restoreDismissed)
  const disabledSources = useStore((s) => s.disabledSources)
  const feedFilters = useStore((s) => s.feedFilters)
  const setFeedFilters = useStore((s) => s.setFeedFilters)
  const streak = useStore((s) => s.streak)
  const completedOrders = useStore((s) => s.completedOrders)
  const lvl = levelFromScore(scoreFrom(completedOrders, streak))

  const { mode, sourceFilter, tierFilter, sort, safeOnly } = feedFilters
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

  // Прокрутка панели фильтров стрелками (на телефоне/узком экране).
  const filtersRef = useRef<HTMLDivElement>(null)
  const [ff, setFf] = useState({ left: false, right: false })
  const updateFf = () => {
    const el = filtersRef.current
    if (!el) return
    setFf({
      left: el.scrollLeft > 4,
      right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4,
    })
  }
  useEffect(() => {
    updateFf()
    const onResize = () => updateFf()
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const scrollFilters = (dir: 1 | -1) => {
    filtersRef.current?.scrollBy({ left: dir * 200, behavior: 'smooth' })
  }

  // Backend уже отдает только монтажные реальные заказы с прямыми ссылками.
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

    if (mode === 'saved') {
      list = list.filter((o) => savedIds.includes(o.id))
    }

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
  }, [allOrders, mode, query, savedIds, safeOnly, languageFilter, tierFilter, niches, budgetMin, budgetMax])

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
      if (sort === 'budget') return (budgetAsc ? a.budget - b.budget : b.budget - a.budget) || (a.id < b.id ? -1 : 1)
      return orderScore(b) - orderScore(a) || (a.id < b.id ? -1 : 1)
    })
    return list
  }, [baseOrders, sourceFilter, sort, budgetAsc])

  // Показываем только источники, у которых реально есть заказы.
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

  // Пересчитываем видимость стрелок прокрутки фильтров при изменении набора фильтров/данных.
  useEffect(() => {
    const id = window.setTimeout(updateFf, 50)
    return () => window.clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceRows.length, tierFilter, query])

  const hotCount = filtered.filter((o) => o.hot).length
  const freshCount = filtered.filter((o) => orderAgeMinutes(o) <= 60).length
  const liveCount = discoveredOrders?.length ?? 0
  const avgBudget = filtered.length
    ? Math.round(filtered.reduce((sum, order) => sum + order.budget, 0) / filtered.length)
    : 0
  const syncTime = lastOrdersSyncAt
    ? new Date(lastOrdersSyncAt).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' })
    : ''
  const radarText =
    liveCount > 0
      ? `ОНЛАЙН · ${sourceRows.length} источников · ${freshCount} свежих · ${liveCount} в ленте`
      : ordersSyncStatus === 'syncing'
        ? 'СКАНИРУЕМ ИСТОЧНИКИ…'
        : ordersSyncStatus === 'error'
          ? `СЕТЬ НЕ ОТВЕТИЛА${syncTime ? ` · ${syncTime}` : ''}`
          : `ИСТОЧНИКИ ПОКА МОЛЧАТ${syncTime ? ` · ${syncTime}` : ''}`

  // Заголовок ленты по текущему фильтру (вместо статичного «Живая лента»).
  const feedLabel =
    mode === 'saved'
      ? 'ИЗБРАННОЕ'
      : sourceFilter !== 'all'
        ? (sourceFilter === 'telegram'
            ? 'TELEGRAM'
            : (EXCHANGES.find((e) => e.id === sourceFilter)?.name ?? 'Источник').toUpperCase())
        : tierFilter !== 'all'
          ? TIERS[tierFilter].name.toUpperCase()
          : 'ВСЕ ЗАКАЗЫ'

  return (
    <div className="screen orders-screen">
      <div className="orders-hero glow-bg">
        <div className="oh-left">
          <p className="kicker">KANT HUB · РАДАР ЗАКАЗОВ</p>
          <h1 className="display-title">
            Заказы<em>живая лента</em>
          </h1>
          <div className="radar-console">
            <div className="radar-search">
              <IconSearch width={16} height={16} />
              <input
                placeholder="Найти заказ, клиента, тег или биржу…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <div className="radar-status">
              <span className="parse-dot" />
              {radarText}
            </div>
          </div>
        </div>
        <div className="oh-stats">
          <div className="oh-stat">
            <span className="oh-stat-val gradient-text">{lvl.level}</span>
            <span className="oh-stat-lbl">уровень</span>
          </div>
          <div className="oh-stat">
            <span className="oh-stat-val" style={{ color: 'var(--amber)' }}>
              {streak}
            </span>
            <span className="oh-stat-lbl">стрик</span>
          </div>
          <div className="oh-stat">
            <span className="oh-stat-val" style={{ color: 'var(--green)' }}>
              {hotCount}
            </span>
            <span className="oh-stat-lbl">горящих</span>
          </div>
        </div>
      </div>

      <section className="orders-feed">
        <div className="feed-head">
          <div>
            <p className="kicker">{feedLabel}</p>
            <h2>
              {filtered.length} заказов
              <span>средний бюджет {avgBudget.toLocaleString('ru')} ₽</span>
            </h2>
          </div>

          <div className="seg sort-seg">
            <button className={sort === 'match' ? 'on' : ''} onClick={() => setSort('match')}>
              Лучшие
            </button>
            <button className={sort === 'new' ? 'on' : ''} onClick={() => setSort('new')}>
              Новые
            </button>
            <button className={sort === 'budget' ? 'on' : ''} onClick={onBudgetSort}>
              Бюджет
              {sort === 'budget' && <span className={`sort-arrow ${budgetAsc ? 'up' : ''}`}>▼</span>}
            </button>
          </div>
        </div>

        <div className={`feed-filters-wrap ${ff.left ? 'has-left' : ''} ${ff.right ? 'has-right' : ''}`}>
          <button className={`ff-arrow left ${ff.left ? 'show' : ''}`} onClick={() => scrollFilters(-1)} aria-label="Прокрутить фильтры влево">
            <IconBack width={16} height={16} />
          </button>
          <div className="feed-filters" ref={filtersRef} onScroll={updateFf}>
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
                onClick={() => setFeedFilters({ sourceFilter: sourceFilter === source.id ? 'all' : source.id })}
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
            <button className={`fbar-chip ${languageFilter === 'all' ? 'on' : ''}`} onClick={() => setLanguageFilter('all')}>
              Все
            </button>
            <button className={`fbar-chip ${languageFilter === 'ru' ? 'on' : ''}`} onClick={() => setLanguageFilter('ru')}>
              RU
            </button>
            <button className={`fbar-chip ${languageFilter === 'en' ? 'on' : ''}`} onClick={() => setLanguageFilter('en')}>
              EN
            </button>
          </div>

          <span className="fbar-div" />

          <div className={`fbar-price ${budgetMin > 0 || budgetMax > 0 ? 'on' : ''}`}>
            <span className="fbar-price-label">₽</span>
            <input
              type="number"
              inputMode="numeric"
              placeholder="от"
              value={budgetMin || ''}
              onChange={(e) => setFeedFilters({ budgetMin: Math.max(0, Number(e.target.value) || 0) })}
            />
            <span className="fbar-price-dash">–</span>
            <input
              type="number"
              inputMode="numeric"
              placeholder="до"
              value={budgetMax || ''}
              onChange={(e) => setFeedFilters({ budgetMax: Math.max(0, Number(e.target.value) || 0) })}
            />
            {(budgetMin > 0 || budgetMax > 0) && (
              <button
                className="fbar-price-clear"
                onClick={() => setFeedFilters({ budgetMin: 0, budgetMax: 0 })}
                aria-label="Сбросить цену"
              >
                ✕
              </button>
            )}
          </div>

          {hiddenCount > 0 && (
            <button className="fbar-chip ghost" onClick={restoreDismissed}>
              Показать скрытые ({hiddenCount})
            </button>
          )}
          </div>
          <button className={`ff-arrow right ${ff.right ? 'show' : ''}`} onClick={() => scrollFilters(1)} aria-label="Прокрутить фильтры вправо">
            <IconBack width={16} height={16} />
          </button>
        </div>

        <div className="orders-list">
          {allOrders.length === 0 ? (
            <div className={`empty ${ordersSyncStatus === 'syncing' ? 'scanning' : ''}`}>
              {ordersSyncStatus === 'syncing' && <span className="spinner" />}
              {ordersSyncStatus === 'syncing'
                ? 'Сканируем Telegram-каналы и биржи…'
                : ordersSyncMessage || 'Пока нет найденных заказов по монтажу. Нажми обновление вверху, чтобы просканировать источники.'}
            </div>
          ) : filtered.length === 0 ? (
            <div className="empty">Нет заказов под выбранные фильтры</div>
          ) : (
            <motion.div
              className="orders-list-inner"
              variants={staggerContainer}
              initial="initial"
              animate="animate"
              key={`${sourceFilter}-${sort}-${query}`}
            >
              {filtered.map((o) => (
                <motion.div key={o.id} variants={staggerItem}>
                  <OrderCard order={o} onRespond={onRespond} />
                </motion.div>
              ))}
            </motion.div>
          )}
        </div>
      </section>
    </div>
  )
}
