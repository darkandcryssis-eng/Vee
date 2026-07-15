import { useRef } from 'react'
import { flushSync } from 'react-dom'
import { IconMoon, IconSun } from '@/components/icons'

/**
 * AnimatedThemeToggler — эстетичный переключатель темы.
 * Порт magicui-компонента под этот проект: без next-themes/tailwind, работает
 * с нашим store (theme / setTheme). Смена темы раскрывается круговым View
 * Transition из точки кнопки; при отсутствии API — мгновенное переключение.
 */
type Theme = 'light' | 'dark'

type Props = {
  theme: Theme
  onThemeChange: (theme: Theme) => void
  duration?: number
  /** Раскрывать из центра экрана, а не из кнопки. */
  fromCenter?: boolean
  className?: string
  title?: string
  'aria-label'?: string
}

export function AnimatedThemeToggler({
  theme,
  onThemeChange,
  duration = 500,
  fromCenter = false,
  className = '',
  title = 'Переключить тему',
  'aria-label': ariaLabel = 'Переключить тему',
}: Props) {
  const ref = useRef<HTMLButtonElement>(null)

  const toggle = async () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark'
    const btn = ref.current
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => { ready: Promise<void> }
    }
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    // Fallback: без View Transitions или при reduce-motion — просто меняем тему.
    if (!btn || typeof doc.startViewTransition !== 'function' || reduceMotion) {
      onThemeChange(next)
      return
    }

    // Важно: вызываем метод НА document, иначе теряется this → «Illegal invocation».
    await doc.startViewTransition(() => {
      flushSync(() => onThemeChange(next))
    }).ready

    const { top, left, width, height } = btn.getBoundingClientRect()
    const x = fromCenter ? window.innerWidth / 2 : left + width / 2
    const y = fromCenter ? window.innerHeight / 2 : top + height / 2
    const fromRight = x > window.innerWidth / 2
    const fromBottom = y > window.innerHeight / 2
    const closed = fromRight
      ? fromBottom
        ? 'polygon(100% 100%, 100% 100%, 100% 100%, 100% 100%)'
        : 'polygon(100% 0%, 100% 0%, 100% 0%, 100% 0%)'
      : fromBottom
        ? 'polygon(0% 100%, 0% 100%, 0% 100%, 0% 100%)'
        : 'polygon(0% 0%, 0% 0%, 0% 0%, 0% 0%)'

    document.documentElement.animate(
      {
        clipPath: [
          closed,
          'polygon(-30% -30%, 130% -30%, 130% 130%, -30% 130%)',
        ],
      },
      {
        duration,
        easing: 'ease-in-out',
        pseudoElement: '::view-transition-new(root)',
      },
    )
  }

  return (
    <button ref={ref} type="button" onClick={toggle} className={className} title={title} aria-label={ariaLabel}>
      {theme === 'dark' ? <IconSun width={16} height={16} /> : <IconMoon width={16} height={16} />}
    </button>
  )
}

export default AnimatedThemeToggler
