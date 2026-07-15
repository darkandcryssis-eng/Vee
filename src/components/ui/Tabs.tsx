import type { ReactNode } from 'react'
import { haptic } from '@/lib/telegram'

export interface TabItem<T extends string = string> {
  id: T
  label: ReactNode
  icon?: ReactNode
}

interface TabsProps<T extends string> {
  items: TabItem<T>[]
  value: T
  onChange: (id: T) => void
  full?: boolean
  className?: string
  ariaLabel?: string
}

export default function Tabs<T extends string>({
  items,
  value,
  onChange,
  full,
  className = '',
  ariaLabel,
}: TabsProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`sc-tabs ${full ? 'sc-tabs--full' : ''} ${className}`.trim()}
    >
      {items.map((item) => {
        const active = item.id === value
        return (
          <button
            key={item.id}
            role="tab"
            aria-selected={active}
            className={`sc-tabs__item ${active ? 'is-active' : ''}`}
            onClick={() => {
              if (!active) {
                haptic('light')
                onChange(item.id)
              }
            }}
          >
            {item.icon}
            {item.label}
          </button>
        )
      })}
    </div>
  )
}
