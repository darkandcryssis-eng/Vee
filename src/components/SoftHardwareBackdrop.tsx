import { useEffect, useRef } from 'react'
import type { Screen } from '@/store/useStore'

type BackdropScreen = Screen | 'splash' | 'splash-error' | 'onboarding' | 'trial' | 'paywall' | 'tutorial'

export default function SoftHardwareBackdrop({ screen }: { screen: BackdropScreen }) {
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const node = rootRef.current
    if (!node || window.matchMedia('(pointer: coarse), (prefers-reduced-motion: reduce)').matches) return

    let frame = 0
    const update = (event: PointerEvent) => {
      window.cancelAnimationFrame(frame)
      frame = window.requestAnimationFrame(() => {
        const x = event.clientX / Math.max(window.innerWidth, 1) - 0.5
        const y = event.clientY / Math.max(window.innerHeight, 1) - 0.5
        node.style.setProperty('--sh-pointer-x', x.toFixed(3))
        node.style.setProperty('--sh-pointer-y', y.toFixed(3))
      })
    }

    window.addEventListener('pointermove', update, { passive: true })
    return () => {
      window.cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', update)
    }
  }, [])

  return (
    <div ref={rootRef} className="sh-backdrop" data-art-screen={screen} aria-hidden="true">
      <div className="sh-backdrop__paper" />
      <div className="sh-backdrop__image sh-backdrop__image--light" />
      <div className="sh-backdrop__image sh-backdrop__image--dark" />
      <div className="sh-backdrop__grid" />
      <div className="sh-backdrop__plate" />
      <div className="sh-backdrop__crop sh-backdrop__crop--a"><i /><i /></div>
      <div className="sh-backdrop__crop sh-backdrop__crop--b"><i /><i /></div>
      <div className="sh-backdrop__folio">K/25 · CUTROOM · LIVE</div>
      <div className="sh-backdrop__tape"><span>BRIEF / CUT / MAKE / DELIVER / BRIEF / CUT / MAKE / DELIVER /</span></div>
    </div>
  )
}
