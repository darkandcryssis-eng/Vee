import { haptic } from '@/lib/telegram'

export interface SegmentedOption<T extends string> {
  value: T
  label: string
}

interface SegmentedControlProps<T extends string> {
  value: T
  options: SegmentedOption<T>[]
  onChange: (value: T) => void
  className?: string
  ariaLabel?: string
}

/** Apple-like segmented control с плавающим индиго-thumb.
 *  Разметка и стиль — из scout_ui_objects_extended_pack (sc-segmented). */
export default function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  className = '',
  ariaLabel,
}: SegmentedControlProps<T>) {
  const activeIndex = Math.max(0, options.findIndex((o) => o.value === value))
  return (
    <div
      className={`sc-segmented sc-segmented--${options.length} ${className}`.trim()}
      role="tablist"
      aria-label={ariaLabel}
    >
      <span
        className="sc-segmented__thumb"
        aria-hidden="true"
        style={{
          width: `calc(${100 / options.length}% - 4px)`,
          transform: `translateX(${activeIndex * 100}%)`,
        }}
      />
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="tab"
          aria-selected={option.value === value}
          className={`sc-segmented__btn ${option.value === value ? 'is-active' : ''}`}
          onClick={() => {
            if (option.value === value) return
            haptic('select')
            onChange(option.value)
          }}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
