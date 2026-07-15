import { useState } from 'react'
import { IconBolt, IconChart, IconCheck, IconGrid, IconShield, IconSparkle, IconUsers } from '@/components/icons'
import { startTrialSubscription, type SubscriptionState } from '@/lib/api'
import { APP_BRAND } from '@/lib/brand'
import { haptic } from '@/lib/telegram'

const TRIAL_FEATURES = [
  {
    Icon: IconGrid,
    title: 'Живая лента заказов',
    text: 'Telegram-каналы, Kwork и другие источники в одном окне с фильтрами по нишам, источникам и цене.',
  },
  {
    Icon: IconShield,
    title: 'Анти-демпинг и скам-метки',
    text: `${APP_BRAND} подсказывает честную цену и показывает репорты, которые прошли проверку поддержки.`,
  },
  {
    Icon: IconSparkle,
    title: 'Нейро в PRO',
    text: 'AI-отклик, разбор заказа, Нейро-чат и тренажёр переговоров с ИИ-заказчиком.',
  },
  {
    Icon: IconUsers,
    title: 'Блогеры и прямые лиды',
    text: 'База YouTube-каналов с контактами, чтобы писать тёплым клиентам первым.',
  },
  {
    Icon: IconChart,
    title: 'Маркет, Арена и Новости',
    text: 'Передавай заказы за процент, отмечай выполненные работы в рейтинге и следи за новостями монтажа.',
  },
]

const TRIAL_SUMMARY = [
  'Полный PRO-доступ',
  '72 часа с момента активации',
  'Потом сам выбираешь тариф',
]

export default function TrialStart({ onActivated }: { onActivated: (next: SubscriptionState) => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const activate = async () => {
    if (busy) return
    haptic('light')
    setBusy(true)
    setError('')
    const res = await startTrialSubscription()
    setBusy(false)
    if (res.ok && res.subscription?.active) {
      haptic('success')
      onActivated(res.subscription)
      return
    }
    haptic('error')
    setError(
      res.error === 'trial_not_available'
        ? 'Пробный период уже использован. Можно выбрать тариф ниже.'
        : 'Не удалось активировать пробный период. Попробуй ещё раз.',
    )
  }

  return (
    <div className="trial-start sc-trial">
      <section className="sc-trial__card">
        <div className="sc-trial__logo">{APP_BRAND.charAt(0)}</div>
        <span className="sc-h-eyebrow">Scout · старт</span>
        <h1 className="sc-h1 sc-trial__title">3 дня PRO бесплатно</h1>
        <p className="sc-trial__sub">
          Активируй пробный период и спокойно проверь, как {APP_BRAND} ищет заказы, помогает с ценой,
          пишет отклики и тренирует переговоры. Без оплаты и без автосписания внутри приложения.
        </p>

        <ul className="sc-trial__summary">
          {TRIAL_SUMMARY.map((item) => (
            <li key={item}>
              <IconCheck width={14} height={14} />
              {item}
            </li>
          ))}
        </ul>

        <div className="sc-trial__features">
          {TRIAL_FEATURES.map((feature) => (
            <div key={feature.title} className="sc-trial__feature">
              <span className="sc-app-icon">
                <feature.Icon width={16} height={16} />
              </span>
              <div className="sc-trial__feature-body">
                <b>{feature.title}</b>
                <span>{feature.text}</span>
              </div>
            </div>
          ))}
        </div>

        <button
          type="button"
          className="sc-btn sc-btn--primary sc-btn--lg sc-btn--full sc-trial__cta"
          onClick={activate}
          disabled={busy}
        >
          <IconBolt width={16} height={16} />
          <span>{busy ? 'Активируем…' : 'Активировать 3 дня PRO'}</span>
        </button>
        <p className="sc-trial__note">Пробный период доступен один раз на Telegram-аккаунт.</p>
        {error && <p className="sc-form-error">{error}</p>}
      </section>
    </div>
  )
}
