import { haptic } from '@/lib/telegram'

interface AppleSwitchProps {
  on: boolean
  onChange: (next: boolean) => void
  disabled?: boolean
  ariaLabel?: string
  className?: string
}

/** iOS-подобный переключатель (sc-switch из extended pack). */
export default function AppleSwitch({ on, onChange, disabled, ariaLabel, className = '' }: AppleSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={ariaLabel}
      disabled={disabled}
      className={`sc-switch ${on ? 'is-on' : ''} ${className}`.trim()}
      onClick={() => {
        haptic('select')
        onChange(!on)
      }}
    />
  )
}
