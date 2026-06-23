import { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { ACHIEVEMENTS, levelFromScore, scoreFrom } from '@/data/templates'
import { useStore } from '@/store/useStore'
import { arenaOverview, arenaComplete, type ArenaEntry } from '@/lib/api'
import { IconFire, IconCheck, IconBolt, IconClock } from '@/components/icons'
import { haptic } from '@/lib/telegram'
import { staggerContainer, staggerItem } from '@/lib/motion'

export default function ArenaScreen() {
  const streak = useStore((s) => s.streak)
  const completedOrders = useStore((s) => s.completedOrders)
  const completedOrderIds = useStore((s) => s.completedOrderIds)
  const markCompleted = useStore((s) => s.markCompleted)
  const sentResponses = useStore((s) => s.sentResponses)
  const unlocked = useStore((s) => s.unlockedAchievements)
  const profile = useStore((s) => s.profile)

  const [showAllAchievements, setShowAllAchievements] = useState(false)
  const [board, setBoard] = useState<ArenaEntry[]>([])
  const [myRank, setMyRank] = useState(1)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [cooldownUntil, setCooldownUntil] = useState(0)
  const [dailyLeft, setDailyLeft] = useState(12)
  const [dailyCap, setDailyCap] = useState(12)
  const [now, setNow] = useState(Date.now())

  const cooldownLeft = Math.max(0, cooldownUntil - now)
  const onCooldown = cooldownLeft > 0
  const noDaily = dailyLeft <= 0
  const fmtTimer = (ms: number) => {
    const s = Math.ceil(ms / 1000)
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
  }

  // Тик для обратного отсчёта кулдауна.
  useEffect(() => {
    if (!onCooldown) return
    const t = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(t)
  }, [onCooldown])

  const score = scoreFrom(completedOrders, streak)
  const lvl = levelFromScore(score)

  // Отклики без повторов по заказу — из них отмечаем выполненные.
  const responses = useMemo(() => {
    const seen = new Set<string>()
    return sentResponses.filter((r) => {
      if (!r.orderId || seen.has(r.orderId)) return false
      seen.add(r.orderId)
      return true
    })
  }, [sentResponses])

  const refresh = async () => {
    const res = await arenaOverview()
    if (res.ok) {
      setBoard(res.leaderboard ?? [])
      setMyRank(res.me?.rank ?? 1)
      if (res.me?.cooldownUntil !== undefined) setCooldownUntil(res.me.cooldownUntil)
      if (res.me?.dailyLeft !== undefined) setDailyLeft(res.me.dailyLeft)
      if (res.me?.dailyCap !== undefined) setDailyCap(res.me.dailyCap)
      setNow(Date.now())
    }
  }

  useEffect(() => {
    void refresh()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const errorText = (error?: string, retryMs?: number) => {
    if (error === 'cooldown') return `Между отметками нужна пауза — подожди ${Math.ceil((retryMs ?? 0) / 60000)} мин.`
    if (error === 'daily_cap') return 'Достигнут дневной лимит отметок. Продолжишь завтра.'
    if (error === 'already_completed') return 'Этот заказ уже зачтён.'
    if (error === 'order_required') return 'Можно отметить только заказ, на который ты откликался.'
    return 'Не удалось отметить. Попробуй позже.'
  }

  const completeOrder = async (orderId: string) => {
    if (busy) return
    setBusy(true)
    setMsg('')
    const res = await arenaComplete(orderId, 1, streak)
    setBusy(false)
    if (res.ok) {
      markCompleted(orderId, 1)
      haptic('success')
      if (res.cooldownUntil !== undefined) setCooldownUntil(res.cooldownUntil)
      if (res.dailyLeft !== undefined) setDailyLeft(res.dailyLeft)
      setNow(Date.now())
      await refresh()
    } else {
      haptic('error')
      if (res.error === 'cooldown' && res.retryMs) {
        setCooldownUntil(Date.now() + res.retryMs)
        setNow(Date.now())
      }
      setMsg(errorText(res.error, res.retryMs))
    }
  }

  const undoOrder = async (orderId: string) => {
    if (busy) return
    setBusy(true)
    setMsg('')
    const res = await arenaComplete(orderId, -1, streak)
    setBusy(false)
    if (res.ok) {
      markCompleted(orderId, -1)
      haptic('light')
      await refresh()
    }
  }

  const visibleAchievements = showAllAchievements ? ACHIEVEMENTS : ACHIEVEMENTS.slice(0, 10)

  // Награды за топ-3 в конце месяца + статус текущего места пользователя.
  const REWARDS = [
    { place: 1, label: 'Месяц подписки', sub: 'первое место' },
    { place: 2, label: '2 недели подписки', sub: 'второе место' },
    { place: 3, label: 'Неделя подписки', sub: 'третье место' },
  ]
  const thirdScore = board[2]?.score ?? 0
  const gapToTop3 = myRank > 3 && thirdScore > score ? thirdScore - score + 1 : 0
  const rankStatus =
    myRank === 1
      ? 'Ты лидер месяца — держи первое место'
      : myRank <= 3
        ? 'Ты в топ-3 — награда твоя в конце месяца'
        : gapToTop3 > 0
          ? `До топ-3: +${gapToTop3.toLocaleString('ru')} очков`
          : 'Отмечай выполненные заказы и поднимайся в топ-3'

  return (
    <div className="screen arena-screen">
      <div className="arena-head glow-bg">
        <p className="kicker">KANT ARENA · ПРОГРЕСС</p>
        <h1 className="display-title">
          Арена<em>прогресс и топ</em>
        </h1>
      </div>

      {/* Сигнатурный блок: место в топе + награды за топ-3 */}
      <section className="arena-rank">
        <div className="arena-rank-main">
          <span className="arena-rank-label">твоё место</span>
          <span className="arena-rank-value">#{myRank}</span>
          <span className={`arena-rank-status ${myRank <= 3 ? 'in' : ''}`}>{rankStatus}</span>
        </div>
        <div className="arena-rewards">
          {REWARDS.map((r) => (
            <div key={r.place} className={`arena-reward place-${r.place} ${myRank === r.place ? 'current' : ''}`}>
              <span className="arena-reward-pos">{r.place}</span>
              <div className="arena-reward-text">
                <b>{r.label}</b>
                <span>{r.sub}</span>
              </div>
              {myRank === r.place && <span className="arena-reward-you">ты здесь</span>}
            </div>
          ))}
        </div>
        <p className="arena-rank-note">
          В конце месяца топ-3 получают бесплатные дни подписки. Для подтверждения отправь в поддержку скриншоты
          выполненных заказов.
        </p>
      </section>

      <div className="arena-grid">
        <div className="arena-col">
          <div className="xp-card">
            <div className="xp-ring">
              <svg viewBox="0 0 120 120">
                <circle cx="60" cy="60" r="52" className="xp-ring-bg" />
                <circle
                  cx="60"
                  cy="60"
                  r="52"
                  className="xp-ring-fg"
                  strokeDasharray={2 * Math.PI * 52}
                  strokeDashoffset={2 * Math.PI * 52 * (1 - lvl.progress)}
                />
              </svg>
              <div className="xp-ring-center">
                <span className="xp-lvl">{lvl.level}</span>
                <span className="xp-lvl-lbl">LVL</span>
              </div>
            </div>
            <div className="xp-info">
              <div className="xp-row">
                <span>Очки</span>
                <b>{score.toLocaleString('ru')}</b>
              </div>
              <div className="xp-row">
                <span>До {lvl.level + 1} уровня</span>
                <b>{(lvl.needed - lvl.current).toLocaleString('ru')}</b>
              </div>
              <div className="xp-bar">
                <span style={{ width: `${lvl.progress * 100}%` }} />
              </div>
              <span className="xp-next">Стрик-бонус к очкам: +{Math.round(Math.min(streak * 0.02, 0.5) * 100)}%</span>
            </div>
          </div>

          <div className="arena-complete">
            <div className="arena-complete-head">
              <b>{completedOrders}</b>
              <span>выполненных заказов</span>
              <span className="arena-daily">осталось сегодня: {dailyLeft}/{dailyCap}</span>
            </div>
            {onCooldown && (
              <div className="arena-cooldown">
                <IconClock width={14} height={14} />
                Следующая отметка через {fmtTimer(cooldownLeft)}
              </div>
            )}
            {responses.length === 0 ? (
              <p className="arena-complete-hint">
                Сначала откликнись на заказ в ленте — потом отметишь его выполненным здесь. Засчитываются только заказы,
                на которые ты реально откликался, поэтому топ честный.
              </p>
            ) : (
              <div className="arena-resp-list">
                {responses.map((r) => {
                  const done = completedOrderIds.includes(r.orderId)
                  const blocked = busy || (!done && (onCooldown || noDaily))
                  return (
                    <div key={r.orderId} className={`arena-resp ${done ? 'done' : ''}`}>
                      <div className="arena-resp-info">
                        <b>{r.orderTitle}</b>
                        <span>{r.sourceName || 'отклик'}</span>
                      </div>
                      {done ? (
                        <button className="arena-resp-undo" onClick={() => undoOrder(r.orderId)} disabled={busy}>
                          Отменить
                        </button>
                      ) : (
                        <button className="arena-resp-done" onClick={() => completeOrder(r.orderId)} disabled={blocked}>
                          {onCooldown ? (
                            fmtTimer(cooldownLeft)
                          ) : (
                            <>
                              <IconCheck width={14} height={14} />
                              Выполнен
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
            {msg && <p className="arena-complete-msg">{msg}</p>}
            <span className="arena-complete-hint">
              Между отметками — короткая пауза, плюс дневной лимит. Один заказ засчитывается один раз.
            </span>
          </div>

          <motion.div className="mini-stats" variants={staggerContainer} initial="initial" animate="animate">
            <motion.div className="mini-stat" variants={staggerItem}>
              <IconFire width={20} height={20} style={{ color: 'var(--amber)' }} />
              <b>{streak}</b>
              <span>стрик дней</span>
            </motion.div>
            <motion.div className="mini-stat" variants={staggerItem}>
              <IconBolt width={20} height={20} style={{ color: 'var(--accent)' }} />
              <b>{completedOrders}</b>
              <span>заказов</span>
            </motion.div>
          </motion.div>

          <div className="ach-card">
            <div className="ach-head">
              <h3>Достижения</h3>
              <div className="ach-head-right">
                <span>
                  {unlocked.length}/{ACHIEVEMENTS.length}
                </span>
                <button className="ach-toggle" onClick={() => setShowAllAchievements((value) => !value)}>
                  {showAllAchievements ? 'Свернуть до 10' : 'Показать все'}
                </button>
              </div>
            </div>
            <div className="ach-grid">
              {visibleAchievements.map((a) => {
                const got = unlocked.includes(a.id)
                return (
                  <div key={a.id} className={`ach ${got ? 'got' : ''}`} title={a.description}>
                    <span className="ach-emoji">{a.emoji}</span>
                    <span className="ach-title">{a.title}</span>
                    <span className="ach-xp">+{a.xp}</span>
                  </div>
                )
              })}
            </div>
          </div>
        </div>

        <div className="arena-col">
          <div className="lb-card">
            <div className="lb-head">
              <h3>Лидерборд</h3>
              <span className="lb-myrank">Ты #{myRank}</span>
            </div>
            <div className="lb-list">
              {board.map((b, i) => (
                <motion.div
                  key={b.telegramId}
                  className={`lb-row ${b.isMe ? 'me' : ''}`}
                  initial={{ opacity: 0, x: 16 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.03, duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                >
                  <span className={`lb-pos ${i < 3 ? 'top' : ''}`}>{i + 1}</span>
                  <div className="lb-ava">{(b.name || 'K').charAt(0)}</div>
                  <div className="lb-name">
                    <b>{b.isMe ? profile.name || b.name : b.name}</b>
                    <span>{b.username ? `@${b.username}` : `${b.completed} вып.`}</span>
                  </div>
                  <span className="lb-completed">{b.completed} вып.</span>
                  <span className="lb-xp">{b.score.toLocaleString('ru')}</span>
                  <span className="lb-lvl">LVL {b.level}</span>
                </motion.div>
              ))}
            </div>
            {board.length <= 1 && (
              <p className="lb-empty">
                Отмечай выполненные заказы — поднимайся в топе. Здесь появятся другие монтажёры KantHUB.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
