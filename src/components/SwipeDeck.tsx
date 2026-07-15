import { AnimatePresence, motion, useMotionValue, useReducedMotion, useTransform, animate as motionAnimate } from 'framer-motion'
import { useState, type ReactNode } from 'react'
import { haptic } from '@/lib/telegram'

/** Направления свайпа. */
export type SwipeDirection = 'left' | 'right'

export type SwipeControls = {
  skip: () => void
  fav: () => void
}

export type SwipeCardRender<T> = (item: T, controls: SwipeControls) => ReactNode

type SwipeDeckProps<T extends { id: string }> = {
  items: T[]
  onSwipe: (item: T, direction: SwipeDirection) => void
  renderCard: SwipeCardRender<T>
  renderEmpty?: ReactNode
  swipeThreshold?: number
  /** true — рендерить только активную карточку без декоративного стека под ней
   *  (Apple-like focus mode). По умолчанию false — классический stack-эффект. */
  flat?: boolean
}

/** Свайп-колода. В классическом режиме показываем 3 карточки в глубину
 *  (Tinder-like), в flat-режиме — только одну активную с мягким cross-fade. */
export default function SwipeDeck<T extends { id: string }>({
  items,
  onSwipe,
  renderCard,
  renderEmpty,
  swipeThreshold = 90,
  flat = false,
}: SwipeDeckProps<T>) {
  const shouldReduceMotion = useReducedMotion()
  const [pointer, setPointer] = useState(0)
  const active = items[pointer]

  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const rotate = useTransform(x, [-260, 0, 260], [-15, 0, 15])
  const skipOpacity = useTransform(x, [-swipeThreshold * 0.35, -15], [1, 0])
  const favOpacity = useTransform(x, [15, swipeThreshold * 0.35], [0, 1])

  const doSwipe = (dir: SwipeDirection) => {
    if (!active) return
    haptic(dir === 'right' ? 'success' : 'light')
    if (shouldReduceMotion) {
      onSwipe(active, dir)
      x.set(0)
      y.set(0)
      setPointer((idx) => idx + 1)
      return
    }
    const to = dir === 'right' ? 520 : -520
    motionAnimate(x, to, {
      type: 'spring',
      stiffness: 340,
      damping: 28,
      onComplete: () => {
        onSwipe(active, dir)
        x.set(0)
        y.set(0)
        setPointer((idx) => idx + 1)
      },
    })
  }

  if (!active) {
    return (
      <div className="orders-swipe-empty">
        {renderEmpty ?? <span>Больше заказов пока нет. Обнови ленту или вернись позже.</span>}
      </div>
    )
  }

  // Классический stack — показываем до 2 карточек «в глубину».
  // В flat-режиме стек отключён: пользователь видит только активную карточку.
  const depth = flat ? [] : items.slice(pointer + 1, pointer + 3)

  return (
    <div
      className={`orders-swipe-stage${flat ? ' is-flat' : ''}`}
      data-count={items.length - pointer}
    >
      {/* Декоративные карточки-глубина: рендерятся снизу вверх, обратные scale/y. */}
      {depth.reverse().map((item, index) => {
        const layer = depth.length - index // 1..2
        const scale = 1 - layer * 0.05
        const yOff = layer * 14
        return (
          <motion.div
            key={`depth-${item.id}`}
            className="orders-swipe-card decor"
            initial={false}
            animate={shouldReduceMotion ? undefined : { scale, y: yOff, opacity: 1 - layer * 0.15 }}
            transition={shouldReduceMotion ? undefined : { type: 'spring', stiffness: 260, damping: 26 }}
            style={{
              zIndex: 1 - layer,
              transformOrigin: '50% 100%',
              ...(shouldReduceMotion ? { scale, y: yOff, opacity: 1 - layer * 0.15 } : {}),
            }}
          >
            {renderCard(item, { skip: () => undefined, fav: () => undefined })}
          </motion.div>
        )
      })}

      <AnimatePresence initial={false} mode="popLayout">
        <motion.div
          key={active.id}
          className="orders-swipe-card"
          drag
          dragConstraints={{ top: -80, right: 0, bottom: 80, left: 0 }}
          dragElastic={0.6}
          style={{ x, y, rotate, zIndex: 5 }}
          initial={shouldReduceMotion ? false : (flat ? { opacity: 0, y: 10 } : { opacity: 0, scale: 0.94, y: -10 })}
          animate={shouldReduceMotion ? undefined : (flat ? { opacity: 1, y: 0 } : { opacity: 1, scale: 1, y: 0 })}
          exit={shouldReduceMotion ? undefined : { opacity: 0 }}
          transition={
            shouldReduceMotion
              ? undefined
              : flat
              ? { duration: 0.24, ease: [0.22, 1, 0.36, 1] }
              : { type: 'spring', stiffness: 340, damping: 28 }
          }
          onDragStart={() => haptic('light')}
          onDragEnd={(_event, info) => {
            if (info.offset.x > swipeThreshold) {
              doSwipe('right')
            } else if (info.offset.x < -swipeThreshold) {
              doSwipe('left')
            } else {
              if (shouldReduceMotion) {
                x.set(0)
                y.set(0)
              } else {
                motionAnimate(x, 0, { type: 'spring', stiffness: 320, damping: 26 })
                motionAnimate(y, 0, { type: 'spring', stiffness: 320, damping: 26 })
              }
            }
          }}
        >
          <motion.span className="orders-swipe-badge skip" style={{ opacity: skipOpacity }}>
            СКИП
          </motion.span>
          <motion.span className="orders-swipe-badge fav" style={{ opacity: favOpacity }}>
            В ИЗБРАННОЕ
          </motion.span>
          {renderCard(active, { skip: () => doSwipe('left'), fav: () => doSwipe('right') })}
        </motion.div>
      </AnimatePresence>
    </div>
  )
}
