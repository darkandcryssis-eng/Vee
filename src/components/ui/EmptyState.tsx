import type { ReactNode } from 'react'

interface EmptyStateProps {
  icon?: ReactNode
  title?: ReactNode
  subtitle?: ReactNode
  action?: ReactNode
  className?: string
}

export default function EmptyState({
  icon,
  title,
  subtitle,
  action,
  className = '',
}: EmptyStateProps) {
  return (
    <div className={`sc-empty ${className}`.trim()}>
      {icon && <span className="sc-empty__icon">{icon}</span>}
      {title && <span className="sc-empty__title">{title}</span>}
      {subtitle && <span className="sc-empty__sub">{subtitle}</span>}
      {action}
    </div>
  )
}
