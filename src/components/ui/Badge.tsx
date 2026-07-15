import type { HTMLAttributes, ReactNode } from 'react'

type Tone = 'neutral' | 'accent' | 'success' | 'warn' | 'danger' | 'info'

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: Tone
  dot?: boolean
  children?: ReactNode
}

export default function Badge({
  tone = 'neutral',
  dot,
  className = '',
  children,
  ...rest
}: BadgeProps) {
  const cls = [
    'sc-badge',
    tone !== 'neutral' ? `sc-badge--${tone}` : '',
    dot ? 'sc-badge--dot' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <span className={cls} {...rest}>
      {children}
    </span>
  )
}
