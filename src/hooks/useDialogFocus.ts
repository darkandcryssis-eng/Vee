import { useEffect, useRef, type RefObject } from 'react'

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

function focusableWithin(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((element) => {
    const style = window.getComputedStyle(element)
    return !element.hidden && style.visibility !== 'hidden' && style.display !== 'none' && element.getClientRects().length > 0
  })
}

/** Keeps keyboard focus inside a portal dialog and restores it to the opener. */
export default function useDialogFocus<T extends HTMLElement>(active: boolean, onClose: () => void): RefObject<T> {
  const rootRef = useRef<T>(null)
  const closeRef = useRef(onClose)

  useEffect(() => {
    closeRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!active) return

    const root = rootRef.current
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const app = document.querySelector<HTMLElement>('.app')
    const appWasInert = app?.hasAttribute('inert') ?? false
    if (app && !appWasInert) app.setAttribute('inert', '')

    const frame = window.requestAnimationFrame(() => {
      const first = root ? focusableWithin(root)[0] : null
      ;(first ?? root)?.focus({ preventScroll: true })
    })

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeRef.current()
        return
      }
      if (event.key !== 'Tab' || !root) return

      const focusable = focusableWithin(root)
      if (focusable.length === 0) {
        event.preventDefault()
        root.focus({ preventScroll: true })
        return
      }

      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const current = document.activeElement
      if (event.shiftKey && (current === first || !root.contains(current))) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (current === last || !root.contains(current))) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      window.cancelAnimationFrame(frame)
      document.removeEventListener('keydown', onKeyDown, true)
      if (app && !appWasInert) app.removeAttribute('inert')
      window.requestAnimationFrame(() => previousFocus?.focus({ preventScroll: true }))
    }
  }, [active])

  return rootRef
}
