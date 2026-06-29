import { useState, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { useStore } from '@/store/useStore'
import type { SubscriptionState } from '@/lib/api'
import NotifyNichesPicker from '@/components/NotifyNichesPicker'
import TutorialScene, { type SceneKind } from '@/components/TutorialScene'
import HoldButton from '@/components/HoldButton'
import { IconCheck, IconUsers, IconStar } from '@/components/icons'
import { haptic } from '@/lib/telegram'

interface Step {
  tab: string
  kicker: string
  title: string
  scene: SceneKind
  body: ReactNode
}

export default function Tutorial({ subscription, onDone }: { subscription: SubscriptionState | null; onDone: () => void }) {
  const profile = useStore((s) => s.profile)
  const name = profile.name || profile.handle || 'монтажёр'
  const [step, setStep] = useState(0)

  const steps: Step[] = [
    {
      tab: 'Старт',
      kicker: 'KANT HUB',
      title: `Добро пожаловать, ${name}`,
      scene: 'radar',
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
      scene: 'feed',
      body: (
        <p className="tut-text">
          Во вкладке <b>«Заказы»</b> — живая лента со всех Telegram-каналов, бирж и hh.ru. Фильтруй по нишам, языку и
          цене «от–до», смотри рекомендованную цену по рынку и метки скам-заказов. Нажми «Отклик» — готовый текст
          скопируется, а заказ откроется. Понравившиеся складывай в <b>«Сейвы»</b> — там же видно, по каким заказам пора
          напомнить о себе заказчику.
        </p>
      ),
    },
    {
      tab: 'Инструменты',
      kicker: 'ПОЛЕЗНОЕ',
      title: 'Калькулятор, гайды и база клиентов',
      scene: 'tools',
      body: (
        <div className="tut-feats">
          <div className="tut-feat">
            <IconStar width={16} height={16} />
            <div>
              <b>Калькулятор цены</b>
              <span>Хронометраж, сложность и срочность → честная вилка цены. Не продешеви.</span>
            </div>
          </div>
          <div className="tut-feat">
            <IconCheck width={16} height={16} />
            <div>
              <b>Гайды</b>
              <span>Как брать предоплату, поднимать цену, распознавать скам и составлять договор.</span>
            </div>
          </div>
          <div className="tut-feat">
            <IconUsers width={16} height={16} />
            <div>
              <b>Блогеры <span className="tut-pro">PRO</span></b>
              <span>База растущих YouTube-каналов с контактами — пиши напрямую тем, кому нужен монтажёр.</span>
            </div>
          </div>
        </div>
      ),
    },
    {
      tab: 'Уведомления',
      kicker: 'TELEGRAM',
      title: 'Выбери, что присылать в чат',
      scene: 'bell',
      body: (
        <>
          <p className="tut-text">
            Бот пишет в Telegram о новых заказах, а по утрам присылает сводку. Выбери категории и порог цены — чтобы не
            сыпались лишние.
          </p>
          <NotifyNichesPicker proUrl={subscription?.proUrl ?? ''} />
        </>
      ),
    },
    {
      tab: 'Нейро',
      kicker: 'НЕЙРО · PRO',
      title: 'Тренажёр переговоров и AI-помощник',
      scene: 'neuro',
      body: (
        <p className="tut-text">
          В разделе <b>«Нейро»</b> тренируй переговоры с ИИ-заказчиком: он играет разные типы клиентов, отвечает живым
          голосом, а СТОП-режим разбирает твои слабые места. Умный <b>Нейро-чат</b> подсказывает цены, шаблоны и находит
          заказы в ленте — можно говорить голосом, а к ответам идут кнопки-подсказки. AI-отклик и разбор риска заказа —
          прямо в окне отклика. {subscription?.neuro ? 'У тебя есть доступ ✨' : 'Доступно на тарифе PRO.'}
        </p>
      ),
    },
    {
      tab: 'Друзья',
      kicker: 'РЕФЕРАЛКА',
      title: 'Приведи друга — получи дни',
      scene: 'friends',
      body: (
        <p className="tut-text">
          В <b>профиле → «Подписка»</b> есть твоя реферальная ссылка. Поделись ей в один тап: друг приходит по ссылке —
          и <b>вам обоим начисляются бонусные дни</b> (другу — PRO). Зови сколько угодно, бонусы суммируются.
        </p>
      ),
    },
    {
      tab: 'Готово',
      kicker: 'ВСЁ ГОТОВО',
      title: 'Лови заказы 🎉',
      scene: 'done',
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
        <TutorialScene kind={cur.scene} />
        <p className="kicker">{cur.kicker}</p>
        <h1 className="tut-title">{cur.title}</h1>
        {cur.body}
      </motion.div>

      <div className="tut-foot">
        <button className="tut-skip" onClick={onDone}>
          Пропустить
        </button>
        <HoldButton
          key={step}
          className="tut-next"
          label={last ? 'Зажми, чтобы начать' : 'Зажми'}
          holdingLabel="Держи…"
          onComplete={next}
        />
      </div>
    </div>
  )
}
