import { haptic } from '@/lib/telegram'

interface ToggleProps {
  checked: boolean
  onChange: (next: boolean) => void
  ariaLabel?: string
  disabled?: boolean
  className?: string
}

export default function Toggle({
  checked,
  onChange,
  ariaLabel,
  disabled,
  className = '',
}: ToggleProps) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      className={`sc-toggle ${checked ? 'is-on' : ''} ${className}`.trim()}
      onClick={() => {
        haptic('light')
        onChange(!checked)
      }}
    />
  )
}
