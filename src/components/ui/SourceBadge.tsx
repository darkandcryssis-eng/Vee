interface SourceBadgeProps {
  name: string
  color?: string
  className?: string
}

/** Источник заказа: цветная точка + название в pill (стиль REFERENCE.png). */
export default function SourceBadge({ name, color, className = '' }: SourceBadgeProps) {
  return (
    <span
      className={`sc-source-badge ${className}`.trim()}
      style={color ? ({ ['--src' as string]: color }) : undefined}
    >
      <span className="sc-source-badge__dot" aria-hidden="true" />
      {name}
    </span>
  )
}
