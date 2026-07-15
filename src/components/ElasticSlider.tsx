import { animate, motion, useMotionValue, useMotionValueEvent, useTransform } from 'framer-motion'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import './ElasticSlider.css'

const MAX_OVERFLOW = 52

type ElasticSliderProps = {
  value?: number
  defaultValue?: number
  startingValue?: number
  maxValue?: number
  className?: string
  isStepped?: boolean
  stepSize?: number
  leftIcon?: ReactNode
  rightIcon?: ReactNode
  onChange?: (value: number) => void
  onChangeEnd?: (value: number) => void
  formatValue?: (value: number) => string
  ariaLabel?: string
}

type Region = 'left' | 'middle' | 'right'

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function snap(value: number, stepped: boolean, stepSize: number) {
  return stepped ? Math.round(value / stepSize) * stepSize : value
}

function decay(value: number, max: number) {
  if (max <= 0) return 0
  const entry = value / max
  return (2 * (1 / (1 + Math.exp(-entry)) - 0.5)) * max
}

export default function ElasticSlider({
  value,
  defaultValue = 50,
  startingValue = 0,
  maxValue = 100,
  className = '',
  isStepped = false,
  stepSize = 1,
  leftIcon = null,
  rightIcon = null,
  onChange,
  onChangeEnd,
  formatValue,
  ariaLabel = 'Elastic slider',
}: ElasticSliderProps) {
  const controlled = value !== undefined
  const [internalValue, setInternalValue] = useState(() =>
    clamp(snap(defaultValue, isStepped, stepSize), startingValue, maxValue),
  )
  const sliderRef = useRef<HTMLDivElement>(null)
  const draggingRef = useRef(false)
  const [dragging, setDragging] = useState(false)
  const [region, setRegion] = useState<Region>('middle')
  const overflow = useMotionValue(0)
  const clientX = useMotionValue(0)
  const hover = useMotionValue(0)
  const currentValue = controlled ? clamp(value, startingValue, maxValue) : internalValue

  useEffect(() => {
    if (!controlled) {
      setInternalValue(clamp(snap(defaultValue, isStepped, stepSize), startingValue, maxValue))
    }
  }, [controlled, defaultValue, isStepped, maxValue, startingValue, stepSize])

  const setNextValue = (next: number) => {
    const safe = clamp(snap(next, isStepped, stepSize), startingValue, maxValue)
    if (!controlled) setInternalValue(safe)
    onChange?.(safe)
    return safe
  }

  useMotionValueEvent(clientX, 'change', (latest) => {
    const rect = sliderRef.current?.getBoundingClientRect()
    if (!rect) return

    if (latest < rect.left) {
      setRegion('left')
      overflow.set(decay(rect.left - latest, MAX_OVERFLOW))
      return
    }

    if (latest > rect.right) {
      setRegion('right')
      overflow.set(decay(latest - rect.right, MAX_OVERFLOW))
      return
    }

    setRegion('middle')
    overflow.set(0)
  })

  const percent = useMemo(() => {
    const range = maxValue - startingValue
    if (range <= 0) return 0
    return ((currentValue - startingValue) / range) * 100
  }, [currentValue, maxValue, startingValue])

  const setFromClientX = (nextClientX: number) => {
    const rect = sliderRef.current?.getBoundingClientRect()
    if (!rect) return currentValue
    clientX.set(nextClientX)
    const raw = startingValue + ((nextClientX - rect.left) / rect.width) * (maxValue - startingValue)
    return setNextValue(raw)
  }

  const finishDrag = () => {
    if (!draggingRef.current) return
    draggingRef.current = false
    setDragging(false)
    animate(overflow, 0, { type: 'spring', stiffness: 240, damping: 22 })
    animate(hover, 0, { type: 'spring', stiffness: 220, damping: 24 })
    onChangeEnd?.(currentValue)
  }

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = true
    setDragging(true)
    event.currentTarget.setPointerCapture(event.pointerId)
    animate(hover, 1, { type: 'spring', stiffness: 260, damping: 22 })
    setFromClientX(event.clientX)
  }

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current || event.buttons === 0) return
    setFromClientX(event.clientX)
  }

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const delta = Math.max(1, stepSize)
    if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
      event.preventDefault()
      setNextValue(currentValue - delta)
      return
    }
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
      event.preventDefault()
      setNextValue(currentValue + delta)
      return
    }
    if (event.key === 'Home') {
      event.preventDefault()
      setNextValue(startingValue)
      return
    }
    if (event.key === 'End') {
      event.preventDefault()
      setNextValue(maxValue)
    }
  }

  const trackScaleX = useTransform(() => {
    const width = sliderRef.current?.getBoundingClientRect().width ?? 220
    return 1 + overflow.get() / Math.max(180, width)
  })
  const trackScaleY = useTransform(overflow, [0, MAX_OVERFLOW], [1, 0.84])
  const trackHeight = useTransform(hover, [0, 1], [10, 14])
  const knobY = useTransform(hover, [0, 1], [0, -4])
  const valueY = useTransform(hover, [0, 1], [-6, -12])
  const leftIconX = useTransform(() => (region === 'left' ? -overflow.get() * 0.18 : 0))
  const rightIconX = useTransform(() => (region === 'right' ? overflow.get() * 0.18 : 0))
  const leftIconScale = useTransform(() => (region === 'left' && overflow.get() > 0 ? 1.08 : 1))
  const rightIconScale = useTransform(() => (region === 'right' && overflow.get() > 0 ? 1.08 : 1))
  const valueLabel = formatValue ? formatValue(currentValue) : String(Math.round(currentValue))

  return (
    <div
      className={[
        'elastic-slider',
        leftIcon ? 'has-left' : '',
        rightIcon ? 'has-right' : '',
        className,
      ].filter(Boolean).join(' ')}
    >
      {leftIcon ? (
        <motion.div className="elastic-slider-side" style={{ x: leftIconX, scale: leftIconScale }}>
          {leftIcon}
        </motion.div>
      ) : null}

      <div className="elastic-slider-core">
        <div
          ref={sliderRef}
          className={`elastic-slider-root ${dragging ? 'dragging' : ''}`}
          role="slider"
          tabIndex={0}
          aria-label={ariaLabel}
          aria-valuemin={startingValue}
          aria-valuemax={maxValue}
          aria-valuenow={Math.round(currentValue)}
          aria-valuetext={valueLabel}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
          onLostPointerCapture={finishDrag}
          onMouseEnter={() => {
            if (!draggingRef.current) animate(hover, 0.55, { type: 'spring', stiffness: 220, damping: 24 })
          }}
          onMouseLeave={() => {
            if (!draggingRef.current) animate(hover, 0, { type: 'spring', stiffness: 220, damping: 24 })
          }}
          onKeyDown={handleKeyDown}
        >
          <motion.div
            className="elastic-slider-track-shell"
            style={{
              scaleX: trackScaleX,
              scaleY: trackScaleY,
              height: trackHeight,
              transformOrigin: region === 'left' ? '100% 50%' : region === 'right' ? '0% 50%' : '50% 50%',
            }}
          >
            <div className="elastic-slider-track" />
            <div className="elastic-slider-range" style={{ width: `${percent}%` }} />
          </motion.div>

          <motion.div
            className="elastic-slider-thumb"
            style={{ left: `clamp(0px, calc(${percent}% - 14px), calc(100% - 28px))`, y: knobY }}
          />
          <motion.div
            className="elastic-slider-value"
            style={{ left: `clamp(22px, ${percent}%, calc(100% - 22px))`, y: valueY }}
          >
            {valueLabel}
          </motion.div>
        </div>
      </div>

      {rightIcon ? (
        <motion.div className="elastic-slider-side" style={{ x: rightIconX, scale: rightIconScale }}>
          {rightIcon}
        </motion.div>
      ) : null}
    </div>
  )
}
