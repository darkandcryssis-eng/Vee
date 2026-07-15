import { useEffect, useMemo, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { ACHIEVEMENTS, levelFromScore, scoreFrom } from '@/data/templates'
import { useStore } from '@/store/useStore'
import { arenaOverview, arenaComplete, type ArenaEntry } from '@/lib/api'
import { IconCheck, IconClock, IconTrophy } from '@/components/icons'
import { haptic } from '@/lib/telegram'
import { Badge, Button, PageHeader, StatCard } from '@/components/ui'

export default function ArenaScreen() {
  const shouldReduceMotion = useReducedMotion()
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
  const [arenaMe, setArenaMe] = useState<{ completed: number; score: number } | null>(null)

  const cooldownLeft = Math.max(0, cooldownUntil - now)
  const onCooldown = cooldownLeft > 0
  const noDaily = dailyLeft <= 0
  const fmtTimer = (ms: number) => {
    const s = Math.ceil(ms / 1000)
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
  }

  useEffect(() => {
    if (!onCooldown) return
    const t = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(t)
  }, [onCooldown])

  const arenaCompleted = arenaMe?.completed ?? completedOrders
  const score = arenaMe?.score ?? scoreFrom(completedOrders, streak)
  const lvl = levelFromScore(score)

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
      if (res.me) setArenaMe({ completed: res.me.completed, score: res.me.score })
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

  const RADIUS = 52
  const CIRC = 2 * Math.PI * RADIUS

  return (
    <div className="screen sc-screen">
      <PageHeader
        eyebrow="Scout Arena · прогресс"
        title="Арена"
        subtitle="Твой уровень, выполненные заказы и место в лидерборде месяца."
      />

      {/* Rank hero */}
      <section className="sc-card sc-arena-rank">
        <div className="sc-arena-rank__main">
          <span className="sc-h-eyebrow">Твоё место</span>
          <div className="sc-arena-rank__value">
            <IconTrophy width={26} height={26} />
            <span>#{myRank}</span>
          </div>
          <p className="sc-arena-rank__status">{rankStatus}</p>
        </div>
        <div className="sc-arena-rewards">
          {REWARDS.map((r) => (
            <div
              key={r.place}
              className={`sc-arena-reward place-${r.place} ${myRank === r.place ? 'is-current' : ''}`}
            >
              <span className="sc-arena-reward__pos">{r.place}</span>
              <div className="sc-arena-reward__text">
                <b>{r.label}</b>
                <span>{r.sub}</span>
              </div>
              {myRank === r.place && <Badge tone="accent">Ты здесь</Badge>}
            </div>
          ))}
        </div>
        <p className="sc-text-mute" style={{ fontSize: 'var(--sc-fs-xs)' }}>
          В конце месяца топ-3 получают бесплатные дни подписки. Для подтверждения отправь скриншоты выполненных заказов
          в поддержку.
        </p>
      </section>

      <div className="sc-arena-grid">
        <section className="sc-card sc-level-card">
          <div className="sc-level-ring">
            <svg viewBox="0 0 120 120" width="120" height="120">
              <defs>
                {/* Совпадает с линейным градиентом .sc-progress__fill. */}
                <linearGradient id="sc-accent-gradient" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="var(--sc-accent)" />
                  <stop offset="100%" stopColor="var(--sc-accent-2)" />
                </linearGradient>
              </defs>
              <circle cx="60" cy="60" r={RADIUS} className="sc-level-ring__bg" />
              <circle
                cx="60"
                cy="60"
                r={RADIUS}
                className="sc-level-ring__fg"
                strokeDasharray={CIRC}
                strokeDashoffset={CIRC * (1 - lvl.progress)}
                transform="rotate(-90 60 60)"
              />
            </svg>
            <div className="sc-level-ring__center">
              <span className="sc-level-ring__lvl">{lvl.level}</span>
              <span className="sc-level-ring__label">LVL</span>
            </div>
          </div>
          <div className="sc-level-info">
            <div className="sc-level-row">
              <span>Очки</span>
              <b className="sc-text-num">{score.toLocaleString('ru')}</b>
            </div>
            <div className="sc-level-row">
              <span>До {lvl.level + 1} уровня</span>
              <b className="sc-text-num">{(lvl.needed - lvl.current).toLocaleString('ru')}</b>
            </div>
            <div className="sc-progress">
              <span className="sc-progress__fill" style={{ width: `${lvl.progress * 100}%` }} />
            </div>
            <span className="sc-text-mute" style={{ fontSize: 'var(--sc-fs-xs)' }}>
              Стрик-бонус: +{Math.round(Math.min(streak * 0.02, 0.5) * 100)}%
            </span>
          </div>
        </section>

        <section className="sc-card sc-arena-complete">
          <header className="sc-arena-complete__head">
            <StatCard label="Выполнено" value={arenaCompleted} />
            <StatCard label="Осталось сегодня" value={`${dailyLeft}/${dailyCap}`} />
          </header>
          {onCooldown && (
            <div className="sc-hint-row">
              <IconClock width={14} height={14} />
              Следующая отметка через {fmtTimer(cooldownLeft)}
            </div>
          )}
          {responses.length === 0 ? (
            <p className="sc-text-mute" style={{ fontSize: 'var(--sc-fs-sm)', lineHeight: 'var(--sc-lh-relax)' }}>
              Сначала откликнись на заказ в ленте — потом отметишь его выполненным здесь. Засчитываются только заказы,
              на которые ты реально откликался, чтобы топ оставался честным.
            </p>
          ) : (
            <div className="sc-stack sc-stack--sm">
              {responses.map((r) => {
                const done = completedOrderIds.includes(r.orderId)
                const blocked = busy || (!done && (onCooldown || noDaily))
                return (
                  <div key={r.orderId} className={`sc-resp-row ${done ? 'is-done' : ''}`}>
                    <div className="sc-resp-row__body">
                      <b>{r.orderTitle}</b>
                      <span>{r.sourceName || 'отклик'}</span>
                    </div>
                    {done ? (
                      <Button variant="ghost" size="sm" onClick={() => undoOrder(r.orderId)} disabled={busy}>
                        Отменить
                      </Button>
                    ) : (
                      <Button
                        variant={onCooldown ? 'secondary' : 'primary'}
                        size="sm"
                        onClick={() => completeOrder(r.orderId)}
                        disabled={blocked}
                        iconLeft={onCooldown ? undefined : <IconCheck width={14} height={14} />}
                      >
                        {onCooldown ? fmtTimer(cooldownLeft) : 'Выполнен'}
                      </Button>
                    )}
                  </div>
                )
              })}
            </div>
          )}
          {msg && <div className="sc-form-error">{msg}</div>}
          <span className="sc-text-mute" style={{ fontSize: 'var(--sc-fs-xs)' }}>
            Между отметками — короткая пауза, плюс дневной лимит. Один заказ засчитывается один раз.
          </span>
        </section>
      </div>

      <section className="sc-card">
        <header className="sc-section__head">
          <h3 className="sc-section__title">Лидерборд</h3>
          <Badge tone="accent">Ты #{myRank}</Badge>
        </header>
        <div className="sc-stack sc-stack--sm" style={{ marginTop: 12 }}>
          {board.map((b, i) => (
            <motion.div
              key={b.telegramId}
              className={`sc-leader ${b.isMe ? 'is-you' : ''}`}
              initial={shouldReduceMotion ? false : { opacity: 0, x: 12 }}
              animate={shouldReduceMotion ? undefined : { opacity: 1, x: 0 }}
              transition={shouldReduceMotion ? undefined : { delay: i * 0.03, duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            >
              <span className="sc-leader__rank">{i + 1}</span>
              <div className="sc-lead__ava" style={{ width: 34, height: 34 }}>
                <span>{(b.name || 'K').charAt(0)}</span>
              </div>
              <div className="sc-leader__body">
                <span className="sc-leader__name">{b.isMe ? profile.name || b.name : b.name}</span>
                <span className="sc-leader__sub">{b.username ? `@${b.username}` : `${b.completed} вып.`}</span>
              </div>
              <span className="sc-leader__meta">{b.completed} вып.</span>
              <span className="sc-leader__meta sc-text-num">{b.score.toLocaleString('ru')}</span>
              <Badge tone="neutral">LVL {b.level}</Badge>
            </motion.div>
          ))}
          {board.length <= 1 && (
            <p className="sc-text-mute" style={{ fontSize: 'var(--sc-fs-sm)', lineHeight: 'var(--sc-lh-relax)' }}>
              Отмечай выполненные заказы — поднимайся в топе. Здесь появятся другие монтажёры Scout.
            </p>
          )}
        </div>
      </section>

      <section className="sc-card">
        <header className="sc-section__head">
          <h3 className="sc-section__title">Достижения</h3>
          <div className="sc-row">
            <span className="sc-text-mute" style={{ fontSize: 'var(--sc-fs-xs)' }}>
              {unlocked.length}/{ACHIEVEMENTS.length}
            </span>
            <Button variant="ghost" size="sm" onClick={() => setShowAllAchievements((v) => !v)}>
              {showAllAchievements ? 'Свернуть' : 'Все'}
            </Button>
          </div>
        </header>
        <div className="sc-ach-grid">
          {visibleAchievements.map((a) => {
            const got = unlocked.includes(a.id)
            return (
              <div key={a.id} className={`sc-achievement ${got ? 'is-got' : 'is-locked'}`}>
                <span className="sc-achievement__badge"><IconTrophy width={18} height={18} /></span>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: 1, minWidth: 0 }}>
                  <div className="sc-achievement__title">{a.title}</div>
                  <div className="sc-achievement__sub">{a.description}</div>
                </div>
                <Badge tone={got ? 'accent' : 'neutral'}>+{a.xp}</Badge>
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}
