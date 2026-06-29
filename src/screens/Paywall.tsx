import { useEffect, useState } from 'react'
import type { SubscriptionState, SubPlan } from '@/lib/api'
import { fetchMe } from '@/lib/api'
import { openExternal } from '@/lib/openExternal'
import { haptic } from '@/lib/telegram'
import { IconBolt, IconShield, IconFire, IconSparkle, IconCheck, IconUsers, IconChart, IconGrid } from '@/components/icons'

const PLAN_LABELS: Record<string, string> = { month: 'Месяц', '6m': 'Полгода', year: 'Год' }

const DEFAULT_BASE: SubPlan[] = [
  { id: 'month', months: 1, price: 250, url: '' },
  { id: '6m', months: 6, price: 1190, url: '' },
  { id: 'year', months: 12, price: 1990, url: '' },
]
const DEFAULT_PRO: SubPlan[] = [
  { id: 'month', months: 1, price: 490, url: '' },
  { id: '6m', months: 6, price: 2490, url: '' },
  { id: 'year', months: 12, price: 3990, url: '' },
]

type Feature = { Icon: typeof IconBolt; title: string; text: string }

const BASE_FEATURES: Feature[] = [
  { Icon: IconBolt, title: 'Все заказы в одном окне', text: 'Живая лента монтажа: 25+ Telegram-каналов, биржи и hh.ru — больше не нужно мониторить вручную.' },
  { Icon: IconFire, title: 'Откликаешься первым', text: 'Мгновенные уведомления о новых заказах. Кто первый написал — тот и забрал клиента.' },
  { Icon: IconShield, title: 'Не работаешь за копейки', text: 'Анти-демпинг подсказывает честную цену и метит скам-заказы от сообщества.' },
  { Icon: IconGrid, title: 'Фильтры под себя', text: 'Ниши, источники, язык и цена «от–до» — видишь только то, что тебе подходит.' },
]
const PRO_FEATURES: Feature[] = [
  { Icon: IconCheck, title: 'Всё из базового', text: 'Радар заказов, уведомления, фильтры, Маркет и Арена — включено.' },
  { Icon: IconSparkle, title: 'Нейро: AI-отклик и разбор', text: 'Цепляющий отклик под конкретный заказ в твоём стиле за секунду + риск-скоринг (скам/демпинг) до старта.' },
  { Icon: IconBolt, title: 'Тренажёр переговоров', text: 'ИИ играет заказчика, СТОП-режим разбирает твои слабые ответы — с живой озвучкой. Учишься продавать дороже.' },
  { Icon: IconUsers, title: 'Блогеры — тёплые клиенты', text: 'База растущих YouTube-каналов, которым нужен монтажёр, с контактами для прямых продаж.' },
  { Icon: IconChart, title: 'Умный Нейро-чат', text: 'Цены, шаблоны, советы и поиск заказов прямо в ленте — помощник всегда под рукой.' },
]

export default function Paywall({
  subscription,
  onActivated,
  owner = false,
  onSkip,
}: {
  subscription: SubscriptionState
  onActivated: (next: SubscriptionState) => void
  owner?: boolean
  onSkip?: () => void
}) {
  const [checking, setChecking] = useState(false)
  const [hint, setHint] = useState('')
  const [tier, setTier] = useState<'base' | 'pro'>('base')
  const [planId, setPlanId] = useState('year')

  // Авто-проверка: после оплаты доступ открывается сам, без кнопки «Я оплатил».
  useEffect(() => {
    let stopped = false
    const id = window.setInterval(async () => {
      const me = await fetchMe()
      if (stopped) return
      if (me.ok && me.subscription?.active) {
        window.clearInterval(id)
        onActivated(me.subscription)
      }
    }, 5000)
    return () => {
      stopped = true
      window.clearInterval(id)
    }
  }, [onActivated])

  const basePlans = subscription.plans?.length ? subscription.plans : DEFAULT_BASE
  const proPlans = subscription.proPlans?.length ? subscription.proPlans : DEFAULT_PRO
  const plans = tier === 'pro' ? proPlans : basePlans
  const selected = plans.find((p) => p.id === planId) ?? plans[0]
  const features = tier === 'pro' ? PRO_FEATURES : BASE_FEATURES
  const baseMonth = (tier === 'pro' ? proPlans : basePlans).find((p) => p.id === 'month')?.price ?? 1

  const perMonth = (p: SubPlan) => Math.round(p.price / p.months)
  const savePercent = (p: SubPlan) => Math.round((1 - p.price / (baseMonth * p.months)) * 100)

  const subscribe = () => {
    haptic('light')
    const url = selected.url || (tier === 'pro' ? subscription.proUrl : subscription.subscribeUrl)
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
    if (me.ok && me.subscription?.active) onActivated(me.subscription)
    else setHint('Подписка пока не активна. Если только что оплатил — подожди несколько секунд и нажми ещё раз.')
  }

  return (
    <div className="paywall">
      <div className="paywall-card">
        <div className="paywall-logo">K</div>
        <p className="kicker">KANTHUB · ПОДПИСКА</p>
        <h1 className="paywall-title">Открой радар заказов</h1>
        <p className="paywall-sub">
          {tier === 'pro'
            ? 'PRO — это не просто лента, а ИИ-помощник, который пишет отклики, разбирает заказы и приводит тёплых клиентов. Окупается с первого заказа.'
            : 'Все заказы на монтаж в одном месте + уведомления, чтобы откликаться первым. Один взятый заказ окупает подписку на год.'}
        </p>

        <div className="paywall-tier">
          <button
            className={`paywall-tier-btn ${tier === 'base' ? 'on' : ''}`}
            onClick={() => { haptic('light'); setTier('base') }}
          >
            Базовый
          </button>
          <button
            className={`paywall-tier-btn ${tier === 'pro' ? 'on' : ''}`}
            onClick={() => { haptic('light'); setTier('pro') }}
          >
            <IconSparkle width={13} height={13} />
            PRO · Нейро
          </button>
        </div>

        <div className="paywall-features">
          {features.map((f, i) => (
            <div key={i} className="paywall-feature">
              <f.Icon width={18} height={18} />
              <div className="paywall-feature-body">
                <b>{f.title}</b>
                <span>{f.text}</span>
              </div>
            </div>
          ))}
        </div>

        <div className="plan-grid">
          {plans.map((p) => {
            const save = savePercent(p)
            return (
              <button
                key={p.id}
                className={`plan-card ${planId === p.id ? 'on' : ''}`}
                onClick={() => { haptic('light'); setPlanId(p.id) }}
              >
                {save > 0 && <span className="plan-badge">−{save}%</span>}
                <b className="plan-name">{PLAN_LABELS[p.id] ?? `${p.months} мес`}</b>
                <span className="plan-price">{p.price.toLocaleString('ru')} ₽</span>
                <span className="plan-note">{perMonth(p).toLocaleString('ru')} ₽/мес</span>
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
        {owner && (
          <button className="btn-ghost paywall-recheck" onClick={() => { haptic('light'); onSkip?.() }}>
            Продолжить как владелец
          </button>
        )}
        {hint && <p className="paywall-hint">{hint}</p>}
      </div>
    </div>
  )
}
