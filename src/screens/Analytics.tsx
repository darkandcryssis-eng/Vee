import { motion } from 'framer-motion'
import { EXCHANGES, type Order, exchangeById, orderAgeMinutes, tierMeta } from '@/data/catalog'
import { useStore, type SentResponse } from '@/store/useStore'
import { IconBolt, IconClock, IconShield, IconTags, IconUsers } from '@/components/icons'
import { staggerContainer, staggerItem } from '@/lib/motion'

function topBy<T extends string>(items: T[]) {
  const map = new Map<T, number>()
  items.forEach((item) => map.set(item, (map.get(item) ?? 0) + 1))
  return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5)
}

function responseSource(response: SentResponse, orders: Order[]) {
  const order = orders.find((item) => item.id === response.orderId)
  return response.sourceId ?? order?.exchangeId ?? 'unknown'
}

function sourceName(sourceId: string) {
  if (sourceId === 'unknown') return 'Неизвестно'
  return EXCHANGES.find((source) => source.id === sourceId)?.name ?? sourceId
}

function formatHours(ms: number) {
  const hours = ms / 3_600_000
  if (hours >= 1) return `${hours.toFixed(1)} ч`
  const minutes = Math.round(ms / 60_000)
  return `${minutes} мин`
}

export default function AnalyticsScreen() {
  const orders = useStore((s) => s.discoveredOrders)
  const sentResponses = useStore((s) => s.sentResponses)
  const savedIds = useStore((s) => s.savedOrderIds)
  const timeSpentMs = useStore((s) => s.timeSpentMs)

  const today = orders.filter((order) => orderAgeMinutes(order) <= 24 * 60)
  const avgResponse = sentResponses.length
    ? Math.round(sentResponses.reduce((sum, response) => sum + response.price, 0) / sentResponses.length)
    : 0

  const responseSources = sentResponses.map((response) => responseSource(response, orders))
  const topResponseSources = topBy(responseSources)
  const topNiches = topBy(today.map((order) => order.niche))
  const suitable = today.filter((order) => order.budget >= tierMeta(order.tier).minFairBudget)
  const avgBudget = today.length ? Math.round(today.reduce((sum, order) => sum + order.budget, 0) / today.length) : 0
  const bestSource = topResponseSources[0]?.[0]

  return (
    <div className="screen analytics-screen">
      <div className="analytics-head glow-bg">
        <div>
          <p className="kicker">KANT HUB · АНАЛИТИКА</p>
          <h1 className="display-title">
            Активность<em>отклики и источники</em>
          </h1>
        </div>
        <div className="analytics-head-grid">
          <div>
            <b>{sentResponses.length}</b>
            <span>откликов отправлено</span>
          </div>
          <div>
            <b>{savedIds.length}</b>
            <span>сохранено</span>
          </div>
          <div>
            <b>{formatHours(timeSpentMs)}</b>
            <span>в приложении</span>
          </div>
        </div>
      </div>

      <motion.div className="analytics-grid" variants={staggerContainer} initial="initial" animate="animate">
        <motion.section className="analytics-card metric-wide" variants={staggerItem}>
          <div className="metric-row">
            <div>
              <p className="kicker">ПО ОТКЛИКАМ</p>
              <h2>Твоя активность</h2>
            </div>
            <IconBolt width={22} height={22} />
          </div>
          <div className="pipeline">
            <div>
              <b>{sentResponses.length}</b>
              <span>откликов</span>
            </div>
            <div>
              <b>{savedIds.length}</b>
              <span>сохранено</span>
            </div>
            <div>
              <b>{formatHours(timeSpentMs)}</b>
              <span>в приложении</span>
            </div>
            <div>
              <b>{avgResponse.toLocaleString('ru')} ₽</b>
              <span>средняя цена отклика</span>
            </div>
          </div>
        </motion.section>

        <motion.section className="analytics-card" variants={staggerItem}>
          <div className="metric-row">
            <div>
              <p className="kicker">ГДЕ ОТКЛИКАЕШЬСЯ</p>
              <h2>Источники откликов</h2>
            </div>
            <IconUsers width={22} height={22} />
          </div>
          <div className="rank-list">
            {(topResponseSources.length ? topResponseSources : [['unknown', 0] as [string, number]]).map(([sourceId, count], index) => {
              const source = sourceId === 'unknown' ? undefined : exchangeById(sourceId)
              const width = Math.max(18, (count / Math.max(topResponseSources[0]?.[1] ?? 1, 1)) * 100)
              return (
                <div key={sourceId} className="rank-row" style={{ ['--exc' as string]: source?.color ?? 'var(--accent)' }}>
                  <span>{String(index + 1).padStart(2, '0')}</span>
                  <b>{sourceName(sourceId)}</b>
                  <em>{count}</em>
                  <i style={{ width: `${width}%` }} />
                </div>
              )
            })}
          </div>
        </motion.section>

        <motion.section className="analytics-card" variants={staggerItem}>
          <div className="metric-row">
            <div>
              <p className="kicker">НИШИ</p>
              <h2>Что чаще попадается</h2>
            </div>
            <IconTags width={22} height={22} />
          </div>
          <div className="niche-grid">
            {(topNiches.length ? topNiches : [['Пока нет данных', 0] as [string, number]]).map(([niche, count], index) => (
              <div key={niche} className="niche-item">
                <span>{String(index + 1).padStart(2, '0')}</span>
                <b>{niche}</b>
                <em>{count} заказов</em>
              </div>
            ))}
          </div>
        </motion.section>

        <motion.section className="analytics-card" variants={staggerItem}>
          <div className="metric-row">
            <div>
              <p className="kicker">ПУЛЬС</p>
              <h2>Сегодняшняя лента</h2>
            </div>
            <IconShield width={22} height={22} />
          </div>
          <div className="quality-grid">
            <div>
              <b>{today.length}</b>
              <span>найдено сегодня</span>
            </div>
            <div>
              <b>{avgBudget.toLocaleString('ru')} ₽</b>
              <span>средний бюджет</span>
            </div>
            <div>
              <b>{suitable.length}</b>
              <span>по рынку и выше</span>
            </div>
          </div>
          <div className="ai-hint analytics-hint">
            <IconClock width={14} height={14} />
            <span>
              {bestSource
                ? `Чаще всего откликаешься: ${sourceName(bestSource)}. Средняя цена отклика — ${avgResponse.toLocaleString('ru')} ₽.`
                : 'Отправь первые отклики — здесь появится твоя статистика по источникам и ценам.'}
            </span>
          </div>
        </motion.section>
      </motion.div>
    </div>
  )
}
