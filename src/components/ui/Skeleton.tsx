type SkelSize = 'sm' | 'lg' | 'card' | 'card-market' | 'card-bloggers' | 'card-order'

interface SkeletonProps {
  width?: number | string
  height?: number | string
  round?: boolean
  size?: SkelSize
  className?: string
  style?: React.CSSProperties
}

export default function Skeleton({
  width,
  height,
  round,
  size,
  className = '',
  style,
}: SkeletonProps) {
  const cls = [
    'sc-skel',
    size ? `sc-skel--${size}` : '',
    className,
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <span
      className={cls}
      style={{
        width,
        height,
        borderRadius: round ? '999px' : undefined,
        ...style,
      }}
    />
  )
}
