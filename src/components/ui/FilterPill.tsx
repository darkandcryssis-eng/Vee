import type { ButtonHTMLAttributes, MouseEvent, ReactNode } from 'react'
import { haptic } from '@/lib/telegram'

interface FilterPillProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean
  count?: number
  iconLeft?: ReactNode
}

export default function FilterPill({
  active,
  count,
  iconLeft,
  children,
  className = '',
  onClick,
  ...rest
}: FilterPillProps) {
  const cls = ['sc-pill', active ? 'is-active' : '', className].filter(Boolean).join(' ')
  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    haptic('select')
    onClick?.(event)
  }
  return (
    <button type="button" className={cls} onClick={handleClick} {...rest}>
      {iconLeft}
      <span>{children}</span>
      {typeof count === 'number' && <span className="sc-pill-count">{count}</span>}
    </button>
  )
}
