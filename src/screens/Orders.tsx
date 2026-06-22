import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { EXCHANGES, TIER_LIST, type Order, type SkillTier, TIERS, tierMeta, orderAgeMinutes } from '@/data/catalog'
import { useStore } from '@/store/useStore'
import { levelFromScore, scoreFrom } from '@/data/templates'
import OrderCard from '@/components/OrderCard'
import { staggerContainer, staggerItem } from '@/lib/motion'
import { IconSearch, IconBolt, IconShield } from '@/components/icons'

type FilterMode = 'all' | 'saved'
type SortMode = 'match' | 'new' | 'budget'
type TierFilter = 'all' | SkillTier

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
  const setMode = (value: FilterMode) => setFeedFilters({ mode: value })
  const setTierFilter = (value: TierFilter) => setFeedFilters({ tierFilter: value })
  const setSort = (value: SortMode) => setFeedFilters({ sort: value })
  const [query, setQuery] = useState('')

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
  const hiddenCount = (discoveredOrders ?? []).length - allOrders.length

  const baseOrders = useMemo(() => {
    let list = [...allOrders]

    if (mode === 'saved') {
      list = list.filter((o) => savedIds.includes(o.id))
    }

    if (tierFilter !== 'all') list = list.filter((o) => o.tier === tierFilter)
    if (languageFilter !== 'all') list = list.filter((o) => o.language === languageFilter)
    if (safeOnly) list = list.filter((o) => !isLowball(o))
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
  }, [allOrders, mode, query, savedIds, safeOnly, languageFilter, tierFilter])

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
      if (sort === 'budget') return b.budget - a.budget || (a.id < b.id ? -1 : 1)
      return orderScore(b) - orderScore(a) || (a.id < b.id ? -1 : 1)
    })
    return list
  }, [baseOrders, sourceFilter, sort])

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

  const hotCount = filtered.filter((o) => o.hot).length
  const freshCount = filtered.filter((o) => orderAgeMinutes(o) <= 60).length
  const hiddenRisky = allOrders.filter(isLowball).length
  const liveCount = discoveredOrders?.length ?? 0
  const avgBudget = filtered.length
    ? Math.round(filtered.reduce((sum, order) => sum + order.budget, 0) / filtered.length)
    : 0
  const syncTime = lastOrdersSyncAt
    ? new Date(lastOrdersSyncAt).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' })
    : ''
  const radarText =
    liveCount > 0
      ? `ОНЛАЙН · ${sourceRows.length} источников · ${freshCount} свежих · ${liveCount} live`
      : ordersSyncStatus === 'syncing'
        ? 'СКАНИРУЕМ ИСТОЧНИКИ...'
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
            Заказы<em>workspace</em>
          </h1>
          <div className="radar-console">
            <div className="radar-search">
              <IconSearch width={16} height={16} />
              <input
                placeholder="Найти заказ, клиента, тег или биржу..."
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
            <span className="oh-stat-lbl">hot</span>
          </div>
        </div>
      </div>

      <div className="orders-workspace">
        <aside className="orders-sidebar">
          <div className="side-section">
            <p className="side-label">Режим</p>
            <div className="mode-list">
              <button className={mode === 'all' ? 'on' : ''} onClick={() => setMode('all')}>
                <span>Все заказы</span>
              </button>
              <button className={mode === 'saved' ? 'on' : ''} onClick={() => setMode('saved')}>
                <span>Избранное</span>
              </button>
            </div>
          </div>

          <div className="side-section">
            <p className="side-label">Уровень заказа</p>
            <div className="mode-list">
              <button className={tierFilter === 'all' ? 'on' : ''} onClick={() => setTierFilter('all')}>
                <IconBolt width={14} height={14} />
                <span>Все уровни</span>
              </button>
              {TIER_LIST.map((tier) => (
                <button
                  key={tier.id}
                  className={tierFilter === tier.id ? 'on' : ''}
                  onClick={() => setTierFilter(tier.id)}
                  style={{ ['--tc' as string]: tier.color }}
                >
                  <span className="tier-filter-dot" />
                  <span>{tier.name}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="side-section">
            <p className="side-label">Источники</p>
            <button className={`source-row ${sourceFilter === 'all' ? 'on' : ''}`} onClick={() => setFeedFilters({ sourceFilter: 'all' })}>
              <span className="source-num">00</span>
              <span className="source-name">Все источники</span>
              <span className="source-count">{baseOrders.length}</span>
            </button>
            {sourceRows.map((source, index) => (
              <button
                key={source.id}
                className={`source-row ${sourceFilter === source.id ? 'on' : ''}`}
                onClick={() => setFeedFilters({ sourceFilter: sourceFilter === source.id ? 'all' : source.id })}
                style={{ ['--exc' as string]: source.color }}
              >
                <span className="source-num">{String(index + 1).padStart(2, '0')}</span>
                <span className="source-dot" />
                <span className="source-name">{source.name}</span>
                <span className="source-count">{source.count}</span>
              </button>
            ))}
          </div>

          <div className="side-section side-guard">
            <p className="side-label">Защита</p>
            <button className={`guard-toggle ${safeOnly ? 'on' : ''}`} onClick={() => setFeedFilters({ safeOnly: !safeOnly })}>
              <IconShield width={15} height={15} />
              <span>Скрывать низкий бюджет</span>
              <b>{safeOnly ? 'ON' : 'OFF'}</b>
            </button>
            <span className="guard-note">
              {safeOnly ? `${hiddenRisky} заказов ниже рынка скрыто` : `${hiddenRisky} заказов ниже рынка видно`}
            </span>
            {hiddenCount > 0 && (
              <button className="guard-note guard-restore" onClick={restoreDismissed}>
                Скрыто вручную: {hiddenCount} · показать снова
              </button>
            )}
          </div>

          <div className="side-section">
            <p className="side-label">Язык</p>
            <div className="mode-list">
              <button className={languageFilter === 'all' ? 'on' : ''} onClick={() => setLanguageFilter('all')}>
                <span>Все языки</span>
              </button>
              <button className={languageFilter === 'ru' ? 'on' : ''} onClick={() => setLanguageFilter('ru')}>
                <span>Русские</span>
              </button>
              <button className={languageFilter === 'en' ? 'on' : ''} onClick={() => setLanguageFilter('en')}>
                <span>Иностранные</span>
              </button>
            </div>
          </div>
        </aside>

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
              <button className={sort === 'budget' ? 'on' : ''} onClick={() => setSort('budget')}>
                Бюджет
              </button>
            </div>
          </div>

          <div className="orders-list">
            {allOrders.length === 0 ? (
              <div className={`empty ${ordersSyncStatus === 'syncing' ? 'scanning' : ''}`}>
                {ordersSyncStatus === 'syncing' && <span className="spinner" />}
                {ordersSyncStatus === 'syncing'
                  ? 'Сканируем Telegram-каналы и биржи...'
                  : ordersSyncMessage || 'Пока нет найденных заказов по монтажу. Нажми обновление вверху, чтобы просканировать источники.'}
              </div>
            ) : filtered.length === 0 ? (
              <div className="empty">
                {mode === 'saved' ? 'Пока ничего не сохранено' : 'Нет заказов под выбранные фильтры'}
              </div>
            ) : (
              <motion.div
                className="orders-list-inner"
                variants={staggerContainer}
                initial="initial"
                animate="animate"
                key={`${mode}-${sourceFilter}-${sort}-${query}`}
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
    </div>
  )
}
