import { useEffect, useRef, type FormEvent } from 'react'
import { Button, Textarea } from '@/components/ui'
import { IconCheck, IconSparkle } from '@/components/icons'
import {
  SCOUT_DURATIONS,
  SCOUT_EXCLUDED_TASKS,
  SCOUT_FORMATS,
  SCOUT_NICHES,
  SCOUT_SOFTWARE,
  type ScoutMatchProfile,
  type ScoutUrgencyPreference,
} from '@/lib/scoutMatch'

type Props = {
  value: ScoutMatchProfile
  onChange: (profile: ScoutMatchProfile) => void
  onSubmit: () => void
  onSkip?: () => void
  submitLabel?: string
}

function toggle(items: string[], item: string): string[] {
  return items.includes(item) ? items.filter((value) => value !== item) : [...items, item]
}

function ChipGroup({
  label,
  options,
  selected,
  onToggle,
}: {
  label: string
  options: readonly string[]
  selected: string[]
  onToggle: (item: string) => void
}) {
  return (
    <fieldset className="sc-match-form__section">
      <legend>{label}</legend>
      <div className="sc-match-form__chips">
        {options.map((option) => {
          const active = selected.includes(option)
          return (
            <button
              key={option}
              type="button"
              className={`sc-match-chip ${active ? 'is-active' : ''}`}
              aria-pressed={active}
              onClick={() => onToggle(option)}
            >
              {active && <IconCheck width={13} height={13} />}
              <span>{option}</span>
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}

export default function ScoutMatchForm({ value, onChange, onSubmit, onSkip, submitLabel = 'Сохранить Scout Match' }: Props) {
  // Быстрые тапы по чипам могут прийти до ре-рендера родителя — тогда `value`
  // в замыкании устаревает и предыдущие выборы теряются. Держим актуальное
  // состояние в ref и патчим от него, а не от пропса.
  const latest = useRef(value)
  useEffect(() => {
    latest.current = value
  }, [value])
  const patch = (next: Partial<ScoutMatchProfile>) => {
    latest.current = { ...latest.current, ...next }
    onChange(latest.current)
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    onSubmit()
  }

  const setBudget = (minBudget: number, preferredBudget: number) => patch({ minBudget, preferredBudget })

  return (
    <form className="sc-match-form" onSubmit={submit}>
      <div className="sc-match-form__grid">
        <ChipGroup
          label="Форматы"
          options={SCOUT_FORMATS}
          selected={value.formats}
          onToggle={(item) => patch({ formats: toggle(latest.current.formats, item) })}
        />
        <ChipGroup
          label="Программы"
          options={SCOUT_SOFTWARE}
          selected={value.software}
          onToggle={(item) => patch({ software: toggle(latest.current.software, item) })}
        />
        <ChipGroup
          label="Предпочтительные ниши"
          options={SCOUT_NICHES}
          selected={value.niches}
          onToggle={(item) => patch({ niches: toggle(latest.current.niches, item) })}
        />

        <fieldset className="sc-match-form__section">
          <legend>Комфортный бюджет</legend>
          <div className="sc-match-form__presets" aria-label="Быстрый выбор бюджета">
            {[
              [1500, 4000],
              [3000, 8000],
              [7000, 15000],
              [15000, 30000],
            ].map(([min, preferred]) => (
              <button
                key={min}
                type="button"
                className={`sc-match-preset ${value.minBudget === min && value.preferredBudget === preferred ? 'is-active' : ''}`}
                onClick={() => setBudget(min, preferred)}
              >
                от {min.toLocaleString('ru')} ₽
              </button>
            ))}
          </div>
          <div className="sc-match-form__budget">
            <label>
              <span>Минимум</span>
              <input
                className="sc-input"
                type="number"
                inputMode="numeric"
                min={0}
                step={500}
                value={value.minBudget}
                onChange={(event) => {
                  const minBudget = Math.max(0, Number(event.target.value) || 0)
                  patch({ minBudget, preferredBudget: Math.max(value.preferredBudget, minBudget) })
                }}
              />
            </label>
            <label>
              <span>Желаемый</span>
              <input
                className="sc-input"
                type="number"
                inputMode="numeric"
                min={value.minBudget}
                step={500}
                value={value.preferredBudget}
                onChange={(event) => patch({ preferredBudget: Math.max(value.minBudget, Number(event.target.value) || 0) })}
              />
            </label>
            <label>
              <span>Валюта</span>
              <select
                className="sc-input sc-select"
                value={value.currency}
                onChange={(event) => patch({ currency: event.target.value === 'USD' ? 'USD' : 'RUB' })}
              >
                <option value="RUB">RUB</option>
                <option value="USD">USD</option>
              </select>
            </label>
          </div>
        </fieldset>

        <ChipGroup
          label="Длительность роликов"
          options={SCOUT_DURATIONS}
          selected={value.durations}
          onToggle={(item) => patch({ durations: toggle(latest.current.durations, item) })}
        />

        <fieldset className="sc-match-form__section">
          <legend>Срочные заказы</legend>
          <div className="sc-match-form__segmented">
            {([
              ['take', 'Беру'],
              ['sometimes', 'Иногда'],
              ['avoid', 'Не беру'],
            ] as Array<[ScoutUrgencyPreference, string]>).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={value.urgencyPreference === id ? 'is-active' : ''}
                aria-pressed={value.urgencyPreference === id}
                onClick={() => patch({ urgencyPreference: id })}
              >
                {label}
              </button>
            ))}
          </div>
        </fieldset>

        <ChipGroup
          label="Что не хочется делать"
          options={SCOUT_EXCLUDED_TASKS}
          selected={value.excludedTasks}
          onToggle={(item) => patch({ excludedTasks: toggle(latest.current.excludedTasks, item) })}
        />

        <label className="sc-match-form__section sc-match-form__about">
          <span>Какие проекты тебе нравятся</span>
          <Textarea
            rows={3}
            maxLength={500}
            value={value.about}
            placeholder="Например: динамичные Reels для экспертов, чистый звук и минимум сложного VFX"
            onChange={(event) => patch({ about: event.target.value })}
          />
        </label>
      </div>

      <div className="sc-match-form__actions">
        {onSkip && (
          <Button type="button" variant="ghost" onClick={onSkip}>
            Пропустить
          </Button>
        )}
        <Button type="submit" variant="primary" iconLeft={<IconSparkle width={15} height={15} />}>
          {submitLabel}
        </Button>
      </div>
    </form>
  )
}
