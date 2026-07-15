import type { ReactNode } from 'react'

interface PageHeaderProps {
  eyebrow?: ReactNode
  title: ReactNode
  subtitle?: ReactNode
  actions?: ReactNode
  className?: string
}

export default function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
  className = '',
}: PageHeaderProps) {
  return (
    <header className={`sc-page-header ${className}`.trim()}>
      <div className="sc-page-header__top">
        <div className="sc-page-header__title-block">
          {eyebrow && <span className="sc-h-eyebrow">{eyebrow}</span>}
          <h1 className="sc-h1">{title}</h1>
        </div>
        {actions && <div className="sc-page-header__actions">{actions}</div>}
      </div>
      {subtitle && <p className="sc-page-header__desc">{subtitle}</p>}
    </header>
  )
}
