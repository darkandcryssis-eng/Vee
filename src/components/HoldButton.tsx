import { useCallback, useEffect, useRef, useState } from 'react'
import { haptic } from '@/lib/telegram'

/**
 * HoldButton — кнопка «зажми и держи»: пока удерживаешь, плавно заполняется
 * слева направо; по достижении 100% срабатывает onComplete. Отпускание раньше
 * времени откатывает заполнение. Уважает prefers-reduced-motion (там обычный тап).
 */
export default function HoldButton({
  label,
  holdingLabel = 'Держи…',
  onComplete,
  duration = 850,
  className = '',
  icon,
}: {
  label: string
  holdingLabel?: string
  onComplete: () => void
  duration?: number
  className?: string
  icon?: React.ReactNode
}) {
  const [progress, setProgress] = useState(0)
  const [holding, setHolding] = useState(false)
  const raf = useRef(0)
  const startAt = useRef(0)
  const done = useRef(false)

  const reduce =
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const finish = useCallback(() => {
    if (done.current) return
    done.current = true
    haptic('success')
    onComplete()
  }, [onComplete])

  const tick = useCallback(
    (t: number) => {
      if (!startAt.current) startAt.current = t
      const p = Math.min(1, (t - startAt.current) / duration)
      setProgress(p)
      if (p >= 1) {
        finish()
        return
      }
      raf.current = requestAnimationFrame(tick)
    },
    [duration, finish],
  )

  const begin = useCallback(
    (e: React.PointerEvent) => {
      e.preventDefault()
      if (done.current) return
      if (reduce) {
        finish()
        return
      }
      setHolding(true)
      startAt.current = 0
      haptic('light')
      cancelAnimationFrame(raf.current)
      raf.current = requestAnimationFrame(tick)
    },
    [finish, reduce, tick],
  )

  const cancel = useCallback(() => {
    if (done.current) return
    setHolding(false)
    cancelAnimationFrame(raf.current)
    setProgress(0)
  }, [])

  useEffect(() => () => cancelAnimationFrame(raf.current), [])

  return (
    <button
      type="button"
      className={`hold-btn ${holding ? 'is-holding' : ''} ${className}`}
      onPointerDown={begin}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        finish()
      }}
      aria-label={label}
    >
      <span className="hold-fill" style={{ transform: `scaleX(${progress})` }} />
      <span className="hold-content">
        {icon}
        {holding ? holdingLabel : label}
      </span>
    </button>
  )
}
