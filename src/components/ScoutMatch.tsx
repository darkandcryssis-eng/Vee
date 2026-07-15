import { memo, useEffect, useMemo, useState } from 'react'
import Portal from '@/components/Portal'
import { Button } from '@/components/ui'
import { IconCheck, IconLock, IconSparkle, IconX } from '@/components/icons'
import type { Order } from '@/data/catalog'
import { fetchScoutMatchExplanation } from '@/lib/api'
import { calculateScoutMatch, type ScoutMatchProfile } from '@/lib/scoutMatch'
import { haptic } from '@/lib/telegram'
import useDialogFocus from '@/hooks/useDialogFocus'

type BadgeProps = {
  order: Order
  profile: ScoutMatchProfile
  isPro: boolean
  onOpen: (order: Order) => void
  onUpgrade: () => void
  onConfigure: () => void
  className?: string
}

export const ScoutMatchBadge = memo(function ScoutMatchBadge({
  order,
  profile,
  isPro,
  onOpen,
  onUpgrade,
  onConfigure,
  className = '',
}: BadgeProps) {
  const result = useMemo(() => calculateScoutMatch(order, profile), [order, profile])
  const ready = profile.completed
  const click = () => {
    haptic('light')
    if (!isPro) onUpgrade()
    else if (!ready) onConfigure()
    else onOpen(order)
  }

  return (
    <button
      type="button"
      className={`sc-match-badge ${isPro && ready ? `is-${result.tone}` : 'is-locked'} ${className}`}
      onClick={click}
      aria-label={
        !isPro
          ? 'Scout Match доступен в PRO'
          : ready
            ? `Scout Match: ${result.score} процентов, ${result.label}`
            : 'Настроить Scout Match'
      }
    >
      {!isPro ? <IconLock width={13} height={13} /> : <IconSparkle width={13} height={13} />}
      <span>Scout Match</span>
      <b>{!isPro ? 'PRO' : ready ? `${result.score}%` : 'Настроить'}</b>
    </button>
  )
})

type SheetProps = {
  order: Order | null
  profile: ScoutMatchProfile
  onClose: () => void
  onRespond: (order: Order) => void
  onConfigure: () => void
}

export function ScoutMatchSheet({ order, profile, onClose, onRespond, onConfigure }: SheetProps) {
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'fallback'>('idle')
  const [explanation, setExplanation] = useState('')
  const dialogRef = useDialogFocus<HTMLElement>(!!order, onClose)
  const result = useMemo(() => (order ? calculateScoutMatch(order, profile) : null), [order, profile])

  useEffect(() => {
    if (!order) return
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = overflow
    }
  }, [order])

  useEffect(() => {
    setStatus('idle')
    setExplanation('')
  }, [order?.id])

  if (!order || !result) return null

  const loadExplanation = async () => {
    if (status === 'loading') return
    haptic('light')
    setStatus('loading')
    const response = await fetchScoutMatchExplanation(order)
    if (response.ok && response.explanation) {
      setExplanation(response.explanation)
      setStatus('ready')
    } else {
      setExplanation(
        `Перед откликом уточни ${result.risks[0]?.replace(/[.!]$/, '').toLowerCase() || 'сроки и объём правок'}. ` +
          'Сопоставь финальный объём с бюджетом и назови цену только после короткого уточнения ТЗ.',
      )
      setStatus('fallback')
    }
  }

  return (
    <Portal>
      <div className="sc-match-sheet" role="presentation" onMouseDown={onClose}>
        <section
          ref={dialogRef}
          className="sc-match-sheet__panel"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sc-match-title"
          tabIndex={-1}
          onMouseDown={(event) => event.stopPropagation()}
        >
          <div className="sc-match-sheet__handle" aria-hidden="true" />
          <header className="sc-match-sheet__head">
            <div>
              <span>Scout Match</span>
              <div className="sc-match-sheet__score">
                <b id="sc-match-title">{result.score}%</b>
                <em className={`is-${result.tone}`}>{result.label}</em>
              </div>
            </div>
            <button
              type="button"
              className="sc-round-btn sc-round-btn--sm"
              aria-label="Закрыть Scout Match"
              data-tooltip="Закрыть"
              onClick={onClose}
            >
              <IconX width={17} height={17} />
            </button>
          </header>

          <div className="sc-match-sheet__body">
            <section className="sc-match-sheet__section">
              <h3>Почему подходит</h3>
              <ul>
                {result.pros.slice(0, 5).map((reason) => (
                  <li key={reason}>
                    <IconCheck width={15} height={15} />
                    <span>{reason}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="sc-match-sheet__section is-risk">
              <h3>Что проверить</h3>
              <ul>
                {result.risks.slice(0, 4).map((reason) => (
                  <li key={reason}>
                    <span className="sc-match-sheet__dot" />
                    <span>{reason}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="sc-match-sheet__advice" aria-live="polite">
              <div>
                <span className="sc-app-icon"><IconSparkle width={16} height={16} /></span>
                <div>
                  <b>Совет Scout</b>
                  <span>AI-разбор запускается только по твоему запросу.</span>
                </div>
              </div>
              {status === 'idle' ? (
                <Button size="sm" variant="secondary" onClick={() => void loadExplanation()}>
                  Получить совет
                </Button>
              ) : status === 'loading' ? (
                <div className="sc-match-sheet__loading"><span className="spinner" /> Анализируем заказ...</div>
              ) : (
                <p>{explanation}</p>
              )}
            </section>
          </div>

          <footer className="sc-match-sheet__actions">
            <Button variant="secondary" onClick={() => { onClose(); onConfigure() }}>
              Настроить Scout Match
            </Button>
            <Button variant="primary" onClick={() => { onClose(); onRespond(order) }}>
              Откликнуться
            </Button>
          </footer>
        </section>
      </div>
    </Portal>
  )
}
