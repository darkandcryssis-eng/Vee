import type { MouseEventHandler, ReactNode } from 'react'
import { IconChevron } from '@/components/icons'

interface SettingsTileProps {
  icon: ReactNode
  title: string
  subtitle?: string
  active?: boolean
  onClick?: MouseEventHandler<HTMLButtonElement>
  variant?: 'tile' | 'row'
}

/** Плитка настроек в профиле (blueprint: extended pack sc-tile).
 *  Новый класс sc-settings-tile — легаси-CSS его не знает. */
export default function SettingsTile({ icon, title, subtitle, active, onClick, variant = 'tile' }: SettingsTileProps) {
  return (
    <button
      type="button"
      className={`sc-settings-tile ${variant === 'row' ? 'sc-settings-tile--row' : ''} ${active ? 'is-active' : ''}`}
      onClick={onClick}
    >
      <span className="sc-settings-tile__icon">{icon}</span>
      <b className="sc-settings-tile__title">{title}</b>
      {subtitle && <span className="sc-settings-tile__sub">{subtitle}</span>}
      {variant === 'row' && <IconChevron className="sc-settings-tile__chevron" width={16} height={16} />}
    </button>
  )
}
