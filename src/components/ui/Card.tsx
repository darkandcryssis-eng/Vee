import { forwardRef, type HTMLAttributes } from 'react'

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  interactive?: boolean
  elevated?: boolean
  flat?: boolean
  pad?: 'sm' | 'md' | 'lg'
}

const Card = forwardRef<HTMLDivElement, CardProps>(function Card(
  { interactive, elevated, flat, pad = 'lg', className = '', children, ...rest },
  ref,
) {
  const cls = [
    'sc-card',
    interactive ? 'sc-card--interactive' : '',
    elevated ? 'sc-card--elev' : '',
    flat ? 'sc-card--flat' : '',
    `sc-card--pad-${pad}`,
    className,
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <div ref={ref} className={cls} {...rest}>
      {children}
    </div>
  )
})

export default Card
