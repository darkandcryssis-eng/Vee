import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'

export default function HorizontalScroller({ children, className = '' }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const drag = useRef({ active: false, moved: false, suppressClick: false, startX: 0, scrollLeft: 0 })
  const [edges, setEdges] = useState({ left: false, right: false })

  const updateEdges = () => {
    const element = ref.current
    if (!element) return
    setEdges({
      left: element.scrollLeft > 3,
      right: element.scrollLeft + element.clientWidth < element.scrollWidth - 3,
    })
  }

  useEffect(() => {
    const element = ref.current
    if (!element) return
    updateEdges()
    const observer = new ResizeObserver(updateEdges)
    observer.observe(element)
    const onWheel = (event: WheelEvent) => {
      if (element.scrollWidth <= element.clientWidth + 2) return
      const rawDelta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY
      const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE
        ? 18
        : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
          ? element.clientWidth
          : 1
      const delta = rawDelta * unit
      if (!delta) return
      const atStart = element.scrollLeft <= 0
      const atEnd = element.scrollLeft + element.clientWidth >= element.scrollWidth - 1
      if ((delta < 0 && atStart) || (delta > 0 && atEnd)) return
      event.preventDefault()
      element.scrollLeft += delta
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      observer.disconnect()
      element.removeEventListener('wheel', onWheel)
    }
  }, [])

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return
    // A regular click on a filter must stay owned by the button. Capturing it on
    // the rail makes Chromium retarget pointerup/click to the viewport instead.
    if ((event.target as HTMLElement).closest('button, a, input, select, textarea, [role="tab"]')) return
    const element = event.currentTarget
    drag.current = { active: true, moved: false, suppressClick: false, startX: event.clientX, scrollLeft: element.scrollLeft }
    element.setPointerCapture(event.pointerId)
  }

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current.active) return
    const delta = event.clientX - drag.current.startX
    if (Math.abs(delta) > 8) drag.current.moved = true
    event.currentTarget.scrollLeft = drag.current.scrollLeft - delta
  }

  const finishPointer = (event: PointerEvent<HTMLDivElement>) => {
    drag.current.suppressClick = drag.current.moved
    drag.current.moved = false
    drag.current.active = false
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
  }

  const cancelPointer = (event: PointerEvent<HTMLDivElement>) => {
    drag.current.active = false
    drag.current.moved = false
    drag.current.suppressClick = false
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const element = event.currentTarget
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault()
      element.scrollBy({ left: event.key === 'ArrowRight' ? 180 : -180, behavior: 'smooth' })
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      element.scrollTo({ left: event.key === 'Home' ? 0 : element.scrollWidth, behavior: 'smooth' })
    }
  }

  return (
    <div className={`sc-hscroll ${edges.left ? 'has-left' : ''} ${edges.right ? 'has-right' : ''}`}>
      <div
        ref={ref}
        className={`sc-hscroll__viewport ${className}`}
        tabIndex={0}
        onScroll={updateEdges}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finishPointer}
        onPointerCancel={cancelPointer}
        onLostPointerCapture={() => {
          drag.current.active = false
          drag.current.moved = false
        }}
        onClickCapture={(event) => {
          if (drag.current.suppressClick) {
            event.preventDefault()
            event.stopPropagation()
            drag.current.suppressClick = false
            return
          }
          const target = (event.target as HTMLElement).closest<HTMLElement>('button, [role="tab"]')
          target?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' })
        }}
        onKeyDown={onKeyDown}
      >
        {children}
      </div>
    </div>
  )
}
