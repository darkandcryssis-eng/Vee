import { useEffect, useRef, useState, type ReactNode } from 'react'
import NotifyNichesPicker from '@/components/NotifyNichesPicker'
import HoldButton from '@/components/HoldButton'
import Stepper, { Step } from '@/components/Stepper'
import TutorialScene, { type SceneKind } from '@/components/TutorialScene'
import { IconCheck, IconStar, IconUsers } from '@/components/icons'
import type { SubscriptionState } from '@/lib/api'
import { haptic } from '@/lib/telegram'
import { useStore } from '@/store/useStore'

interface TutorialStep {
  tab: string
  kicker: string
  title: string
  scene: SceneKind
  body: ReactNode
  hold?: boolean
}

export default function Tutorial({
  subscription,
  onDone,
}: {
  subscription: SubscriptionState | null
  onDone: () => void
}) {
  const profile = useStore((state) => state.profile)
  const name = profile.name || profile.handle || 'монтажёр'
  const [step, setStep] = useState(0)
  const screenRef = useRef<HTMLDivElement>(null)

  const steps: TutorialStep[] = [
    {
      tab: 'Старт',
      kicker: 'SCOUT',
      title: `Добро пожаловать, ${name}`,
      scene: 'brief',
      body: (
        <>
          <p className="tut-text">
            <b>Scout</b> собирает заказы на видеомонтаж в одном окне: Telegram, биржи, прямые лиды и полезные
            подсказки по цене. Задача простая: быстрее видеть нормальные проекты, не демпинговать и отвечать
            заказчику уже с готовой позицией.
          </p>
          <div className="tut-profile sc-motion-card">
            <div className="prof-ava" style={{ ['--tc' as string]: 'var(--sc-accent)' }}>
              {profile.avatarUrl ? <img src={profile.avatarUrl} alt="" /> : name.charAt(0).toUpperCase()}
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
      kicker: 'ЛЕНТА ЗАКАЗОВ',
      title: 'Вся лента заказов в одном месте',
      scene: 'feed',
      hold: true,
      body: (
        <p className="tut-text">
          Во вкладке <b>«Заказы»</b> живёт общая лента со всех источников. Фильтруй по нишам, языку и бюджету, смотри
          рекомендованную цену, пометки по риску и быстро открывай отклик. Понравившиеся заказы отправляй в{' '}
          <b>«Избранное»</b>, чтобы не терять хорошие варианты и возвращаться к ним позже.
        </p>
      ),
    },
    {
      tab: 'Инструменты',
      kicker: 'ПОЛЕЗНОЕ',
      title: 'Цена, гайды и база клиентов',
      scene: 'tools',
      body: (
        <div className="tut-feats sc-motion-stagger">
          <div className="tut-feat sc-motion-card">
            <IconStar width={16} height={16} />
            <div>
              <b>Калькулятор цены</b>
              <span>Хронометраж, сложность, срочность и формат помогают быстро выйти на адекватную вилку.</span>
            </div>
          </div>
          <div className="tut-feat sc-motion-card">
            <IconCheck width={16} height={16} />
            <div>
              <b>Гайды</b>
              <span>Шаблоны поведения с клиентом: предоплата, бриф, защита от скама и рост среднего чека.</span>
            </div>
          </div>
          <div className="tut-feat sc-motion-card">
            <IconUsers width={16} height={16} />
            <div>
              <b>
                Блогеры <span className="tut-pro">PRO</span>
              </b>
              <span>Тёплая база каналов и авторов, которым можно писать напрямую без лишней конкуренции.</span>
            </div>
          </div>
        </div>
      ),
    },
    {
      tab: 'Уведомления',
      kicker: 'TELEGRAM',
      title: 'Оставь только нужные сигналы',
      scene: 'bell',
      body: (
        <>
          <p className="tut-text">
            Бот присылает новые заказы и утренние сводки прямо в Telegram. Настрой категории и порог цены, чтобы в чат
            прилетало только то, что реально интересно тебе.
          </p>
          <NotifyNichesPicker proUrl={subscription?.proUrl ?? ''} compact />
        </>
      ),
    },
    {
      tab: 'Нейро',
      kicker: 'НЕЙРО · PRO',
      title: 'Тренажёр переговоров и AI-помощник',
      scene: 'neuro',
      hold: true,
      body: (
        <p className="tut-text">
          В разделе <b>«Нейро»</b> есть AI-заказчик для тренировки переговоров, разбор диалога и нейро-чат, который
          помогает с ценой, откликом и поиском по ленте. {subscription?.neuro ? 'У тебя доступ уже открыт.' : 'Функции доступны на тарифе PRO.'}
        </p>
      ),
    },
    {
      tab: 'Друзья',
      kicker: 'РЕФЕРАЛКА',
      title: 'Приглашай друзей и получай бонусные дни',
      scene: 'friends',
      body: (
        <p className="tut-text">
          В профиле, во вкладке подписки, лежит твоя реферальная ссылка. Поделился ей, друг зарегистрировался —
          бонусные дни получают оба. Хороший способ продлевать доступ без лишней магии.
        </p>
      ),
    },
    {
      tab: 'Готово',
      kicker: 'ВСЁ ГОТОВО',
      title: 'Можно начинать ловить заказы',
      scene: 'done',
      body: (
        <p className="tut-text">
          Всё на месте. Открывай вкладку <b>«Заказы»</b>, фильтруй ленту под себя и откликайся первым, пока заказ ещё
          тёплый.
        </p>
      ),
    },
  ]

  const current = steps[step]
  const isLast = step === steps.length - 1

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const screen = screenRef.current
      if (!screen) return
      screen.scrollTop = 0
    })
    return () => window.cancelAnimationFrame(frame)
  }, [step])

  const next = () => {
    haptic('light')
    if (isLast) {
      onDone()
      return
    }
    setStep((value) => value + 1)
  }

  const goBack = () => {
    if (step === 0) return
    haptic('light')
    setStep((value) => value - 1)
  }

  return (
    <div ref={screenRef} className="screen tut-screen">
      <Stepper
        className="tut-stepper"
        currentStep={step + 1}
        stepLabels={steps.map((item) => item.tab)}
        onStepChange={(nextStep) => {
          const nextIndex = nextStep - 1
          if (nextIndex <= step) {
            haptic('select')
            setStep(nextIndex)
          }
        }}
        renderFooter={({ isFirst }) => (
          <div className="tut-foot">
            <button className="tut-skip sc-motion-pressable" onClick={onDone}>
              Пропустить
            </button>
            <div className="tut-foot-actions">
              {!isFirst && (
                <button className="tut-back sc-motion-pressable" onClick={goBack}>
                  Назад
                </button>
              )}
              {current.hold ? (
                <HoldButton
                  key={current.tab}
                  className="tut-next sc-motion-pressable"
                  label={isLast ? 'Зажми, чтобы начать' : 'Зажми'}
                  holdingLabel="Держи..."
                  onComplete={next}
                />
              ) : (
                <button className="tut-next sc-motion-pressable" onClick={next}>
                  {isLast ? 'Начать' : 'Вперёд'}
                </button>
              )}
            </div>
          </div>
        )}
      >
        {steps.map((item) => (
          <Step key={item.tab}>
            <div className="tut-step-layout">
              <div className="tut-step-visual tut-step-visual--motion sc-motion-fade-up sc-motion-delay-1">
                <TutorialScene kind={item.scene} />
              </div>
              <div className="tut-step-copy sc-motion-stagger">
                <p className="kicker">{item.kicker}</p>
                <h1 className="tut-title">{item.title}</h1>
                {item.body}
              </div>
            </div>
          </Step>
        ))}
      </Stepper>
    </div>
  )
}
