import { useState } from 'react'
import type { SubscriptionState, SubPlan } from '@/lib/api'
import { fetchMe } from '@/lib/api'
import { openExternal } from '@/lib/openExternal'
import { haptic } from '@/lib/telegram'
import { IconBolt, IconShield, IconFire } from '@/components/icons'

const FEATURES = [
  { icon: IconBolt, text: 'Живая лента заказов по монтажу со всех бирж и Telegram-каналов' },
  { icon: IconFire, text: 'Мгновенные уведомления о новых заказах прямо в Telegram' },
  { icon: IconShield, text: 'Анти-демпинг: подсказки честной цены по похожим заказам' },
]

const BASE_PER_MONTH = 250
const PLAN_LABELS: Record<string, string> = { month: 'Месяц', '2m': '2 месяца', '6m': 'Полгода', year: 'Год' }

const DEFAULT_PLANS: SubPlan[] = [
  { id: 'month', months: 1, price: 250, url: '' },
  { id: '2m', months: 2, price: 450, url: '' },
  { id: '6m', months: 6, price: 1190, url: '' },
  { id: 'year', months: 12, price: 1990, url: '' },
]

export default function Paywall({
  subscription,
  onActivated,
}: {
  subscription: SubscriptionState
  onActivated: (next: SubscriptionState) => void
}) {
  const [checking, setChecking] = useState(false)
  const [hint, setHint] = useState('')
  const [planId, setPlanId] = useState('year')

  const plans = subscription.plans?.length ? subscription.plans : DEFAULT_PLANS
  const selected = plans.find((p) => p.id === planId) ?? plans[0]

  const planMeta = (p: SubPlan) => {
    const perMonth = Math.round(p.price / p.months)
    const savePercent = Math.round((1 - p.price / (BASE_PER_MONTH * p.months)) * 100)
    return { perMonth, savePercent }
  }

  const subscribe = () => {
    haptic('light')
    const url = selected.url || subscription.subscribeUrl
    if (url) openExternal(url)
    else setHint('Ссылка на подписку ещё не настроена. Напиши в поддержку.')
  }

  const recheck = async () => {
    if (checking) return
    haptic('light')
    setChecking(true)
    setHint('')
    const me = await fetchMe()
    setChecking(false)
    if (me.ok && me.subscription?.active) {
      onActivated(me.subscription)
    } else {
      setHint('Подписка пока не активна. Если только что оплатил — подожди несколько секунд и нажми ещё раз.')
    }
  }

  return (
    <div className="paywall">
      <div className="paywall-card glow-bg">
        <div className="paywall-logo">K</div>
        <p className="kicker">KANTHUB · ПОДПИСКА</p>
        <h1 className="paywall-title">Радар заказов по подписке</h1>
        <p className="paywall-sub">
          Доступ к ленте заказов и уведомлениям открывается по подписке. Это держит бота онлайн 24/7 и качает источники без рекламы.
        </p>

        <div className="paywall-features">
          {FEATURES.map((f, i) => (
            <div key={i} className="paywall-feature">
              <f.icon width={18} height={18} />
              <span>{f.text}</span>
            </div>
          ))}
        </div>

        <div className="plan-grid">
          {plans.map((p) => {
            const { perMonth, savePercent } = planMeta(p)
            return (
              <button
                key={p.id}
                className={`plan-card ${planId === p.id ? 'on' : ''}`}
                onClick={() => {
                  haptic('light')
                  setPlanId(p.id)
                }}
              >
                {savePercent > 0 && <span className="plan-badge">−{savePercent}%</span>}
                <b className="plan-name">{PLAN_LABELS[p.id] ?? `${p.months} мес`}</b>
                <span className="plan-price">{p.price.toLocaleString('ru')} ₽</span>
                <span className="plan-note">{perMonth.toLocaleString('ru')} ₽/мес</span>
              </button>
            )
          })}
        </div>

        <button className="btn-primary paywall-cta" onClick={subscribe}>
          <IconBolt width={16} height={16} />
          Оформить за {selected.price.toLocaleString('ru')} ₽
        </button>
        <button className="btn-ghost paywall-recheck" onClick={recheck} disabled={checking}>
          {checking ? 'Проверяем…' : 'Я оплатил — обновить доступ'}
        </button>
        {hint && <p className="paywall-hint">{hint}</p>}
      </div>
    </div>
  )
}
