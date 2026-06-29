import { useEffect, useState } from 'react'
import { getNotifyPrefs, setNotifyNiches, setPush } from '@/lib/api'
import { IconBell, IconStar } from '@/components/icons'
import { haptic } from '@/lib/telegram'

const NICHE_LABELS: Record<string, string> = {
  'Reels / Shorts': 'Reels / Shorts',
  YouTube: 'YouTube',
  'Motion Design': 'Моушн / анимация',
  Wedding: 'Свадьбы',
  Gaming: 'Гейминг',
  Subtitles: 'Субтитры',
  'Video Editing': 'Прочий монтаж',
}

export default function NotifyNichesPicker({ proUrl = '' }: { proUrl?: string }) {
  const [available, setAvailable] = useState<string[]>([])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [pushOn, setPushOn] = useState(true)
  const [pro, setPro] = useState(false)
  const [loading, setLoading] = useState(true)
  const [minBudget, setMinBudget] = useState(0)

  useEffect(() => {
    getNotifyPrefs().then((p) => {
      if (p) {
        setAvailable(p.available)
        setPushOn(p.pushEnabled)
        setPro(p.pro)
        setMinBudget(p.minBudget ?? 0)
        // Пусто = все категории включены.
        setSelected(new Set(p.niches.length ? p.niches : p.available))
      }
      setLoading(false)
    })
  }, [])

  const persist = (next: Set<string>, min = minBudget) => {
    // Если выбраны все — отправляем пусто (= все).
    const arr = next.size === available.length ? [] : [...next]
    void setNotifyNiches(arr, min)
  }
  const onMinBudget = (val: number) => {
    const v = Math.max(0, val || 0)
    setMinBudget(v)
    persist(selected, v)
  }

  const toggleNiche = (n: string) => {
    if (!pro) return
    haptic('light')
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(n)) next.delete(n)
      else next.add(n)
      persist(next)
      return next
    })
  }

  const togglePush = async () => {
    haptic('light')
    const next = !pushOn
    setPushOn(next)
    await setPush(next)
  }

  if (loading) return <div className="notify-card"><span className="notify-loading">Загрузка…</span></div>

  return (
    <div className="notify-card">
      <div className="notify-row-main">
        <IconBell width={18} height={18} />
        <div>
          <b>Уведомления о заказах</b>
          <span>Бот пишет в Telegram, когда появляются новые заказы</span>
        </div>
        <button className={`kant-switch ${pushOn ? 'on' : ''}`} onClick={togglePush} role="switch" aria-checked={pushOn}>
          <span className="kant-switch-knob" />
        </button>
      </div>

      <div className={`notify-niches ${!pushOn ? 'dim' : ''}`}>
        <div className="notify-niches-head">
          <span>Какие категории присылать</span>
          {!pro && <span className="notify-pro-tag"><IconStar width={11} height={11} /> PRO</span>}
        </div>
        <div className="notify-niches-grid">
          {available.map((n) => {
            const on = selected.has(n)
            return (
              <button
                key={n}
                className={`notify-chip ${on ? 'on' : ''} ${!pro ? 'locked' : ''}`}
                onClick={() => toggleNiche(n)}
                disabled={!pro || !pushOn}
              >
                {NICHE_LABELS[n] ?? n}
              </button>
            )
          })}
        </div>
        {pro ? (
          <span className="notify-hint">Если ничего не выбрано — приходят все категории.</span>
        ) : (
          <span className="notify-hint">
            Выбор категорий — в тарифе PRO.{' '}
            {proUrl && (
              <a href={proUrl} target="_blank" rel="noreferrer">
                Перейти на PRO
              </a>
            )}
          </span>
        )}

        {pro && (
          <label className="notify-minbudget">
            <span>Слать только заказы дороже, ₽</span>
            <input
              type="number"
              inputMode="numeric"
              placeholder="0 = все"
              value={minBudget || ''}
              disabled={!pushOn}
              onChange={(e) => onMinBudget(Number(e.target.value))}
            />
          </label>
        )}
      </div>
    </div>
  )
}
