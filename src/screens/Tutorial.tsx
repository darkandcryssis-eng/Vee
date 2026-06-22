import { useState, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { useStore } from '@/store/useStore'
import type { SubscriptionState } from '@/lib/api'
import NotifyNichesPicker from '@/components/NotifyNichesPicker'
import { IconGrid, IconBell, IconSparkle, IconFx, IconCheck, IconBolt } from '@/components/icons'
import { haptic } from '@/lib/telegram'

interface Step {
  tab: string
  kicker: string
  title: string
  Icon: typeof IconGrid
  body: ReactNode
}

export default function Tutorial({ subscription, onDone }: { subscription: SubscriptionState | null; onDone: () => void }) {
  const profile = useStore((s) => s.profile)
  const appOpacity = useStore((s) => s.appOpacity)
  const bgSpeed = useStore((s) => s.bgSpeed)
  const setAppOpacity = useStore((s) => s.setAppOpacity)
  const setBgSpeed = useStore((s) => s.setBgSpeed)
  const name = profile.name || profile.handle || 'монтажёр'
  const [step, setStep] = useState(0)

  const steps: Step[] = [
    {
      tab: 'Старт',
      kicker: 'KANT HUB',
      title: `Добро пожаловать, ${name}`,
      Icon: IconSparkle,
      body: (
        <>
          <p className="tut-text">
            <b>KantHUB</b> — радар фриланс-заказов по видеомонтажу. Собираем заказы со всех бирж и Telegram-каналов в одно
            окно, подсказываем честную цену и помогаем откликаться быстрее.
          </p>
          <div className="tut-profile">
            <div className="prof-ava" style={{ ['--tc' as string]: 'var(--accent)' }}>
              {profile.avatarUrl ? <img src={profile.avatarUrl} alt="" /> : name.charAt(0)}
            </div>
            <div>
              <b>{name}</b>
              <span>@{profile.handle || 'user'}</span>
            </div>
          </div>
        </>
      ),
    },
    {
      tab: 'Заказы',
      kicker: 'РАДАР ЗАКАЗОВ',
      title: 'Заказы со всех площадок в одном месте',
      Icon: IconGrid,
      body: (
        <p className="tut-text">
          Во вкладке <b>«Заказы»</b> — живая лента: фильтры по нишам, рекомендованная цена по рынку, отметка избранного.
          Нажми «Отклик» — текст готового сообщения скопируется, а заказ откроется. В <b>«Маркете»</b> можно сливать
          свои заказы за процент, а в <b>«Арене»</b> — соревноваться в топе.
        </p>
      ),
    },
    {
      tab: 'Уведомления',
      kicker: 'TELEGRAM',
      title: 'Выбери, что присылать в чат',
      Icon: IconBell,
      body: (
        <>
          <p className="tut-text">Бот будет писать в Telegram о новых заказах. Выбери категории — чтобы не сыпались лишние.</p>
          <NotifyNichesPicker proUrl={subscription?.proUrl ?? ''} />
        </>
      ),
    },
    {
      tab: 'Нейро',
      kicker: 'НЕЙРО · PRO',
      title: 'Тренажёр переговоров и AI-помощник',
      Icon: IconBolt,
      body: (
        <p className="tut-text">
          В разделе <b>«Нейро»</b> можно тренировать переговоры с ИИ-заказчиком (со СТОП-режимом и разбором ошибок) и
          спрашивать совета у умного чата — он даже находит заказы в ленте. AI-отклик и разбор заказа доступны прямо в
          окне отклика. {subscription?.neuro ? 'У тебя есть доступ ✨' : 'Доступно на тарифе PRO.'}
        </p>
      ),
    },
    {
      tab: 'Внешний вид',
      kicker: 'ОФОРМЛЕНИЕ',
      title: 'Настрой фон под себя',
      Icon: IconFx,
      body: (
        <div className="tut-sliders">
          <label className="opacity-setting" style={{ ['--op' as string]: `${Math.round(appOpacity * 100)}%` }}>
            <span>Непрозрачность фона</span>
            <input className="opacity-range" type="range" min="0" max="1" step="0.05" value={appOpacity} onChange={(e) => setAppOpacity(Number(e.target.value))} />
            <b>{Math.round(appOpacity * 100)}%</b>
          </label>
          <label className="opacity-setting" style={{ ['--op' as string]: `${Math.round((bgSpeed / 1.5) * 100)}%` }}>
            <span>Скорость анимации фона</span>
            <input className="opacity-range" type="range" min="0" max="1.5" step="0.05" value={bgSpeed} onChange={(e) => setBgSpeed(Number(e.target.value))} />
            <b>{bgSpeed === 0 ? 'стоп' : `${bgSpeed.toFixed(2)}×`}</b>
          </label>
          <p className="tut-text">Это всё можно поменять потом в профиле.</p>
        </div>
      ),
    },
    {
      tab: 'Готово',
      kicker: 'ВСЁ ГОТОВО',
      title: 'Лови заказы 🎉',
      Icon: IconCheck,
      body: (
        <p className="tut-text">
          Доступ открыт. Открывай вкладку <b>«Заказы»</b> и откликайся первым. Удачных проектов и высоких чеков!
        </p>
      ),
    },
  ]

  const last = step === steps.length - 1
  const cur = steps[step]

  const next = () => {
    haptic('light')
    if (last) onDone()
    else setStep((s) => s + 1)
  }

  return (
    <div className="screen tut-screen">
      <div className="tut-tabs">
        {steps.map((s, i) => (
          <button
            key={s.tab}
            className={`tut-tab ${i === step ? 'cur' : ''} ${i < step ? 'done' : ''}`}
            onClick={() => i <= step && setStep(i)}
          >
            <span className="tut-tab-bar" />
            {s.tab}
          </button>
        ))}
      </div>

      <motion.div key={step} className="tut-body" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
        <div className="tut-icon">
          <cur.Icon width={22} height={22} />
        </div>
        <p className="kicker">{cur.kicker}</p>
        <h1 className="tut-title">{cur.title}</h1>
        {cur.body}
      </motion.div>

      <div className="tut-foot">
        <button className="tut-skip" onClick={onDone}>
          Пропустить
        </button>
        <button className="btn-primary tut-next" onClick={next}>
          {last ? 'Начать' : 'Далее'}
        </button>
      </div>
    </div>
  )
}
