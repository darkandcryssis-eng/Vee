import type { ReactNode } from 'react'

interface StatCardProps {
  label: ReactNode
  value: ReactNode
  delta?: ReactNode
  deltaDir?: 'up' | 'down'
  className?: string
}

export default function StatCard({
  label,
  value,
  delta,
  deltaDir,
  className = '',
}: StatCardProps) {
  return (
    <div className={`sc-stat ${className}`.trim()}>
      <span className="sc-stat__label">{label}</span>
      <span className="sc-stat__value">{value}</span>
      {delta !== undefined && (
        <span
          className={`sc-stat__delta ${
            deltaDir === 'up' ? 'is-up' : deltaDir === 'down' ? 'is-down' : ''
          }`.trim()}
        >
          {delta}
        </span>
      )}
    </div>
  )
}
