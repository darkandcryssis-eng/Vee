import type { ReactNode } from 'react'

interface PaywallCardProps {
  logo?: ReactNode
  eyebrow?: ReactNode
  title: ReactNode
  subtitle?: ReactNode
  tabs?: ReactNode
  features?: ReactNode
  plans?: ReactNode
  cta?: ReactNode
  footer?: ReactNode
  className?: string
}

/**
 * Композиционный компонент под paywall.
 * Внутри — блок с индиго-градиентом сверху, ниже структура: логотип → заголовок → tabs → фичи → планы → CTA.
 */
export default function PaywallCard({
  logo,
  eyebrow,
  title,
  subtitle,
  tabs,
  features,
  plans,
  cta,
  footer,
  className = '',
}: PaywallCardProps) {
  return (
    <section className={`sc-paywall ${className}`.trim()}>
      <div className="sc-paywall__card">
        {logo && <div className="sc-paywall__logo">{logo}</div>}
        <div className="sc-paywall__intro">
          {eyebrow && <span className="sc-h-eyebrow">{eyebrow}</span>}
          <h1 className="sc-h2" style={{ fontSize: 'clamp(24px, 5vw, 32px)' }}>{title}</h1>
          {subtitle && <p className="sc-text-mute" style={{ lineHeight: 'var(--sc-lh-relax)' }}>{subtitle}</p>}
        </div>
        {tabs}
        {features && <div className="sc-paywall__features">{features}</div>}
        {plans && <div className="sc-paywall__plans">{plans}</div>}
        {cta && <div className="sc-paywall__cta-row">{cta}</div>}
        {footer}
      </div>
    </section>
  )
}
