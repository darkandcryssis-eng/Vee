import { useMemo, useState } from 'react'
import { haptic } from '@/lib/telegram'
import ElasticSlider from '@/components/ElasticSlider'

type TypeId = 'reels' | 'youtube' | 'wedding' | 'motion' | 'gaming'
type Market = 'cis' | 'intl'

/**
 * Ставки — ориентир по реальным ценам монтажёров-фрилансеров.
 * cis  — рынок СНГ (₽, типичные ставки Kwork/TG/бирж).
 * intl — зарубежный рынок ($, типичные ставки Upwork/Fiverr).
 * base — за саму работу, perMin — надбавка за минуту готового видео.
 */
const TYPES: {
  id: TypeId
  label: string
  cis: { base: number; perMin: number }
  intl: { base: number; perMin: number }
}[] = [
  { id: 'reels', label: 'Reels / Shorts', cis: { base: 500, perMin: 1000 }, intl: { base: 25, perMin: 80 } },
  { id: 'youtube', label: 'YouTube-ролик', cis: { base: 1500, perMin: 350 }, intl: { base: 60, perMin: 30 } },
  { id: 'gaming', label: 'Игровое / нарезка', cis: { base: 1000, perMin: 200 }, intl: { base: 40, perMin: 18 } },
  { id: 'motion', label: 'Motion / анимация', cis: { base: 3000, perMin: 4000 }, intl: { base: 150, perMin: 220 } },
  { id: 'wedding', label: 'Свадьба / событие', cis: { base: 8000, perMin: 250 }, intl: { base: 300, perMin: 15 } },
]

const MARKETS: { id: Market; label: string; cur: string; step: number; locale: string }[] = [
  { id: 'cis', label: 'СНГ · ₽', cur: '₽', step: 100, locale: 'ru' },
  { id: 'intl', label: 'Зарубеж · $', cur: '$', step: 5, locale: 'en' },
]

const COMPLEXITY: { id: string; label: string; k: number; desc: string }[] = [
  { id: 'low', label: 'Простой', k: 1, desc: 'Базовая нарезка: склейки, обрезка, простые титры и музыка. Без сложной графики и эффектов.' },
  { id: 'mid', label: 'Средний', k: 1.4, desc: 'Динамичный монтаж: переходы, субтитры, цветокор, работа со звуком и лёгкая графика.' },
  { id: 'high', label: 'Сложный', k: 1.9, desc: 'Motion-графика, VFX и анимация, саунд-дизайн, тонкая постобработка и много правок.' },
]

const URGENCY: { id: string; label: string; k: number; desc: string }[] = [
  { id: 'normal', label: 'Обычно', k: 1, desc: 'Комфортный срок — несколько дней на работу и правки.' },
  { id: 'fast', label: 'Срочно (24–48 ч)', k: 1.5, desc: 'Горящий дедлайн: работа в приоритете над другими, отсюда наценка за срочность.' },
]

/** Хронометраж: «45 мин» / «1 ч» / «1 ч 30 мин». */
const fmtDuration = (m: number) =>
  m < 60 ? `${m} мин` : m % 60 === 0 ? `${m / 60} ч` : `${Math.floor(m / 60)} ч ${m % 60} мин`

export default function PriceCalculator() {
  const [market, setMarket] = useState<Market>('cis')
  const [type, setType] = useState<TypeId>('reels')
  const [minutes, setMinutes] = useState(1)
  const [complexity, setComplexity] = useState('mid')
  const [urgency, setUrgency] = useState('normal')

  const mk = MARKETS.find((m) => m.id === market)!
  const money = (n: number) =>
    mk.id === 'cis' ? `${n.toLocaleString('ru')} ₽` : `$${n.toLocaleString('en')}`

  const result = useMemo(() => {
    const t = TYPES.find((x) => x.id === type)!
    const rate = t[market]
    const k = COMPLEXITY.find((c) => c.id === complexity)!.k
    const u = URGENCY.find((x) => x.id === urgency)!.k
    const mid = (rate.base + rate.perMin * Math.max(0, minutes)) * k * u
    const step = mk.step
    const r = (n: number) => Math.round(n / step) * step
    return { low: r(mid * 0.85), high: r(mid * 1.2), mid: r(mid) }
  }, [type, minutes, complexity, urgency, market, mk.step])

  return (
    <div className="sc-calc">
      <p className="sc-calc__hint">
        Прикинь честную вилку цены за проект — чтобы не продешевить и не отпугнуть заказчика.
      </p>

      <div className="sc-calc-row">
        <span className="sc-calc-row__label">Рынок</span>
        <div className="sc-calc-row__chips">
          {MARKETS.map((m) => (
            <button
              key={m.id}
              type="button"
              className={`sc-calc-chip ${market === m.id ? 'is-on' : ''}`}
              onClick={() => { haptic('select'); setMarket(m.id) }}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      <div className="sc-calc-row">
        <span className="sc-calc-row__label">Тип проекта</span>
        <div className="sc-calc-row__chips">
          {TYPES.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`sc-calc-chip ${type === t.id ? 'is-on' : ''}`}
              onClick={() => { haptic('select'); setType(t.id) }}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="sc-calc-row">
        <span className="sc-calc-row__label">
          Хронометраж готового видео: <b className="sc-calc-row__value">{fmtDuration(minutes)}</b>
        </span>
        <div className="sc-calc-slider">
          <ElasticSlider
            startingValue={1}
            maxValue={120}
            value={minutes}
            isStepped
            stepSize={1}
            leftIcon={<span className="sc-calc-slider__bound">1 мин</span>}
            rightIcon={<span className="sc-calc-slider__bound">120 мин</span>}
            formatValue={fmtDuration}
            ariaLabel="Длительность готового видео"
            onChange={(next) => setMinutes(Math.round(next))}
          />
        </div>
      </div>

      <div className="sc-calc-row">
        <span className="sc-calc-row__label">Сложность</span>
        <div className="sc-calc-row__chips">
          {COMPLEXITY.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`sc-calc-chip ${complexity === c.id ? 'is-on' : ''}`}
              onClick={() => { haptic('select'); setComplexity(c.id) }}
            >
              {c.label}
            </button>
          ))}
        </div>
        <p className="sc-calc-row__desc">{COMPLEXITY.find((c) => c.id === complexity)?.desc}</p>
      </div>

      <div className="sc-calc-row">
        <span className="sc-calc-row__label">Срочность</span>
        <div className="sc-calc-row__chips">
          {URGENCY.map((x) => (
            <button
              key={x.id}
              type="button"
              className={`sc-calc-chip ${urgency === x.id ? 'is-on' : ''}`}
              onClick={() => { haptic('select'); setUrgency(x.id) }}
            >
              {x.label}
            </button>
          ))}
        </div>
        <p className="sc-calc-row__desc">{URGENCY.find((x) => x.id === urgency)?.desc}</p>
      </div>

      <div className="sc-calc-result">
        <span className="sc-calc-result__label">Рекомендованная вилка</span>
        <div className="sc-calc-price">
          {money(result.low)} – {money(result.high)}
        </div>
        <span className="sc-calc-result__hint">
          Ориентир ~{money(result.mid)} по типичным ставкам {mk.id === 'cis' ? 'на рынке СНГ' : 'на зарубежном рынке'}.
          Точная цена зависит от исходников, числа правок и срочности.
        </span>
      </div>
    </div>
  )
}
