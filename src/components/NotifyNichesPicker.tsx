import { useEffect, useState } from 'react'
import { getNotifyPrefs, setNotifyNiches, setPush } from '@/lib/api'
import { IconBell, IconStar } from '@/components/icons'
import { haptic } from '@/lib/telegram'
import { AppleSwitch } from '@/components/ui'

const NICHE_LABELS: Record<string, string> = {
  'Reels / Shorts': 'Reels / Shorts',
  YouTube: 'YouTube',
  'Motion Design': 'Моушн / анимация',
  Wedding: 'Свадьбы',
  Gaming: 'Гейминг',
  Subtitles: 'Субтитры',
  'Video Editing': 'Прочий монтаж',
}

export default function NotifyNichesPicker({ proUrl = '', compact = false }: { proUrl?: string; compact?: boolean }) {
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

  const togglePush = async (next: boolean) => {
    setPushOn(next)
    await setPush(next)
  }

  if (loading) {
    return (
      <div className="sc-notify">
        <span className="sc-notify__loading">Загрузка…</span>
      </div>
    )
  }

  return (
    <div className={`sc-notify ${compact ? 'is-compact' : ''}`}>
      <div className="sc-notify__main">
        <span className="sc-notify__icon">
          <IconBell width={18} height={18} />
        </span>
        <div className="sc-notify__text">
          <b>Уведомления о заказах</b>
          <span>Бот пишет в Telegram, когда появляются новые заказы</span>
        </div>
        <AppleSwitch on={pushOn} onChange={togglePush} ariaLabel="Уведомления о заказах" />
      </div>

      <div className={`sc-notify__niches ${!pushOn ? 'is-dim' : ''}`}>
        <div className="sc-notify__head">
          <span>Какие категории присылать</span>
          {!pro && (
            <span className="sc-notify__pro-tag">
              <IconStar width={11} height={11} /> PRO
            </span>
          )}
        </div>
        <div className="sc-notify__grid">
          {(compact ? available.slice(0, 3) : available).map((n) => {
            const on = selected.has(n)
            return (
              <button
                key={n}
                type="button"
                className={`sc-notify__chip ${on ? 'is-on' : ''}`}
                onClick={() => toggleNiche(n)}
                disabled={!pro || !pushOn}
              >
                {NICHE_LABELS[n] ?? n}
              </button>
            )
          })}
        </div>
        {!compact && (pro ? (
          <span className="sc-notify__hint">Если ничего не выбрано — приходят все категории.</span>
        ) : (
          <span className="sc-notify__hint">
            Выбор категорий — в тарифе PRO.{' '}
            {proUrl && (
              <a href={proUrl} target="_blank" rel="noreferrer">
                Перейти на PRO
              </a>
            )}
          </span>
        ))}
      </div>
    </div>
  )
}
