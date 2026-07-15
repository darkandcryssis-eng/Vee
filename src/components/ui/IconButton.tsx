import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react'

type BaseProps = {
  label: string
  size?: 'sm' | 'md'
  active?: boolean
  children: ReactNode
  className?: string
}

type ButtonProps = BaseProps & ButtonHTMLAttributes<HTMLButtonElement> & { href?: undefined }
type AnchorProps = BaseProps & AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }

/** Круглая icon-кнопка UI-kit'а (sc-round-btn). label обязателен — уходит в
 *  aria-label и title. С href рендерится как <a> (открытие источника). */
export default function IconButton(props: ButtonProps | AnchorProps) {
  const { label, size = 'md', active, children, className = '', ...rest } = props
  const cls = [
    'sc-round-btn',
    size === 'sm' ? 'sc-round-btn--sm' : '',
    active ? 'is-active' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ')

  if ('href' in props && props.href) {
    const anchorRest = rest as AnchorHTMLAttributes<HTMLAnchorElement>
    return (
      <a aria-label={label} data-tooltip={label} className={cls} {...anchorRest}>
        {children}
      </a>
    )
  }
  const buttonRest = rest as ButtonHTMLAttributes<HTMLButtonElement>
  return (
    <button type="button" aria-label={label} data-tooltip={label} className={cls} {...buttonRest}>
      {children}
    </button>
  )
}
