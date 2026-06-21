import { useState } from 'react'
import type { SubscriptionState } from '@/lib/api'
import { fetchMe } from '@/lib/api'
import { openExternal } from '@/lib/openExternal'
import { haptic } from '@/lib/telegram'
import { IconBolt, IconShield, IconFire } from '@/components/icons'

const FEATURES = [
  { icon: IconBolt, text: 'Живая лента заказов по монтажу со всех бирж и Telegram-каналов' },
  { icon: IconFire, text: 'Мгновенные уведомления о новых заказах прямо в Telegram' },
  { icon: IconShield, text: 'Анти-демпинг: подсказки честной цены по похожим заказам' },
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

  const subscribe = () => {
    haptic('light')
    if (subscription.subscribeUrl) openExternal(subscription.subscribeUrl)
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

        <div className="paywall-price">
          <b>199 ₽</b>
          <span>в месяц · отмена в любой момент</span>
        </div>

        <button className="btn-primary paywall-cta" onClick={subscribe}>
          <IconBolt width={16} height={16} />
          Оформить подписку
        </button>
        <button className="btn-ghost paywall-recheck" onClick={recheck} disabled={checking}>
          {checking ? 'Проверяем…' : 'Я оплатил — обновить доступ'}
        </button>
        {hint && <p className="paywall-hint">{hint}</p>}
      </div>
    </div>
  )
}
