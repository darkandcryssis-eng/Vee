import { useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import ElasticSlider from '@/components/ElasticSlider'
import { MorphingText } from '@/components/ui/morphing-text'
import ScoutMatchForm from '@/components/ScoutMatchForm'
import { IconBolt, IconChart, IconGrid, IconNews, IconSparkle } from '@/components/icons'
import { markOnboarded, saveScoutMatchProfile } from '@/lib/api'
import { APP_BRAND } from '@/lib/brand'
import { normalizeScoutMatchProfile } from '@/lib/scoutMatch'
import { haptic } from '@/lib/telegram'
import { useStore } from '@/store/useStore'

type Step = 'welcome' | 'tour' | 'experience' | 'match' | 'ready'
const STEPS: Step[] = ['welcome', 'tour', 'experience', 'match', 'ready']

function yearsWord(value: number) {
  if (value === 1) return 'год'
  if (value > 1 && value < 5) return 'года'
  return 'лет'
}

function yearsValueLabel(value: number) {
  if (value <= 0) return 'нет опыта'
  return `${value} ${yearsWord(value)}`
}

const tour = [
  { Icon: IconGrid, n: '01', title: 'Лента', text: 'Заказы из Telegram, бирж и прямых источников — в одном живом потоке.' },
  { Icon: IconSparkle, n: '02', title: 'Нейро', text: 'Разбирает задачу, риски и помогает собрать сильный отклик.' },
  { Icon: IconNews, n: '03', title: 'Контекст', text: 'Новости индустрии, лиды и инструменты для роста монтажёра.' },
]

export default function Onboarding() {
  const shouldReduceMotion = useReducedMotion()
  const complete = useStore((s) => s.completeOnboarding)
  const profile = useStore((s) => s.profile)
  const [step, setStep] = useState<Step>('welcome')
  const [years, setYears] = useState(profile.years || 1)
  const [profileCompleted, setProfileCompleted] = useState(false)
  const [matchProfile, setMatchProfile] = useState(() =>
    normalizeScoutMatchProfile(profile.scoutMatch, profile.years || 1),
  )
  const displayName = profile.name || profile.handle || 'монтажёр'
  const index = STEPS.indexOf(step)

  const go = (next: Step) => {
    haptic('select')
    setStep(next)
  }

  const finish = () => {
    haptic('success')
    const scoutMatch = {
      ...matchProfile,
      experienceYears: years,
      completed: profileCompleted,
      updatedAt: Date.now(),
    }
    void saveScoutMatchProfile(scoutMatch)
    void markOnboarded()
    complete({ years, scoutMatch })
  }

  return (
    <section className="ed-onboarding">
      <header className="ed-onboarding__nav">
        <span className="ed-wordmark">{APP_BRAND}<i /></span>
        <span className="ed-step-counter">0{index + 1} / 0{STEPS.length}</span>
      </header>

      <div className="ed-progress" aria-hidden="true">
        {STEPS.map((item, itemIndex) => <i key={item} className={itemIndex <= index ? 'is-active' : ''} />)}
      </div>

      <AnimatePresence mode={shouldReduceMotion ? 'sync' : 'wait'} initial={false}>
        <motion.div
          key={step}
          className={`ed-onboarding__stage is-${step}`}
          initial={shouldReduceMotion ? false : { opacity: 0, y: 18, filter: 'blur(8px)' }}
          animate={shouldReduceMotion ? undefined : { opacity: 1, y: 0, filter: 'blur(0px)' }}
          exit={shouldReduceMotion ? undefined : { opacity: 0, y: -12, filter: 'blur(6px)' }}
          transition={shouldReduceMotion ? undefined : { duration: .42, ease: [0.22, 1, 0.36, 1] }}
        >
          {step === 'welcome' && (
            <div className="ed-welcome">
              <div className="ed-videoword" role="img" aria-label="Мягкая скульптура Scout в монтажной студии">
                <div className="ed-videoword__front" aria-hidden="true">
                  <img src="/assets/soft-hardware-s-v1.jpg" alt="" />
                </div>
              </div>
              <div className="ed-onboarding__copy">
                <span className="ed-kicker">LIVE JOB INTELLIGENCE</span>
                <h1>Ищи заказы<br /><MorphingText className="ed-morphing-text" texts={['по новому', 'легко', 'уверенно', '67']} /></h1>
                <p>Рабочая среда для видеомонтажёров, которая замечает сильные проекты раньше.</p>
              </div>
              <button className="ed-primary" onClick={() => go('tour')}>
                Начать <IconBolt width={18} height={18} />
              </button>
            </div>
          )}

          {step === 'tour' && (
            <div className="ed-tour">
              <div className="ed-onboarding__copy">
                <span className="ed-kicker">КАК ЭТО РАБОТАЕТ</span>
                <h2>Всё важное.<br /><span>Без шума.</span></h2>
              </div>
              <div className="ed-tour__list">
                {tour.map(({ Icon, n, title, text }) => (
                  <article key={title}>
                    <span className="ed-tour__n">{n}</span>
                    <Icon width={21} height={21} />
                    <div><b>{title}</b><p>{text}</p></div>
                  </article>
                ))}
              </div>
              <button className="ed-primary" onClick={() => go('experience')}>Настроить под себя</button>
            </div>
          )}

          {step === 'experience' && (
            <div className="ed-experience">
              <div className="ed-onboarding__copy">
                <span className="ed-kicker">ПЕРСОНАЛИЗАЦИЯ · 01</span>
                <h2>Привет, {displayName}.<br /><span>Как давно ты монтируешь?</span></h2>
                <p>Опыт станет одним из параметров персональной оценки Scout Match.</p>
              </div>
              <div className="ed-experience__value"><b>{yearsValueLabel(years)}</b><span>опыт работы</span></div>
              <div className="ed-slider">
                <ElasticSlider value={years} startingValue={0} maxValue={15} isStepped stepSize={1}
                  onChange={(next) => setYears(Math.round(next))} ariaLabel="Опыт в монтаже, лет"
                  formatValue={(value) => String(Math.round(value))} />
                <div><span>Новичок</span><span>15+ лет</span></div>
              </div>
              <button className="ed-primary" onClick={() => {
                setMatchProfile((current) => ({ ...current, experienceYears: years }))
                go('match')
              }}>Продолжить</button>
            </div>
          )}

          {step === 'match' && (
            <div className="ed-match-step">
              <div className="ed-onboarding__copy">
                <span className="ed-kicker">ПЕРСОНАЛИЗАЦИЯ · 02</span>
                <h2>Расскажи<br /><span>о своей работе.</span></h2>
                <p>Форматы, софт, ниши и бюджет — чтобы каждый заказ получил честный Scout Match.</p>
              </div>
              <ScoutMatchForm value={matchProfile} onChange={setMatchProfile}
                onSubmit={() => { setProfileCompleted(true); go('ready') }}
                onSkip={() => { setProfileCompleted(false); go('ready') }}
                submitLabel="Собрать мой Scout Match" />
            </div>
          )}

          {step === 'ready' && (
            <div className="ed-ready">
              <div className="ed-ready__score"><IconChart width={22} height={22} /><strong>92%</strong><span>DEMO MATCH</span></div>
              <div className="ed-onboarding__copy">
                <span className="ed-kicker">SCOUT ГОТОВ</span>
                <h2>Твоя лента<br /><span>уже становится точнее.</span></h2>
                <p>{profileCompleted ? 'Профиль собран. Scout будет объяснять совпадения, риски и лучший угол для отклика.' : 'Можно начать сейчас и заполнить Scout Match позже в профиле.'}</p>
              </div>
              <div className="ed-ready__features"><span><IconGrid /> Живая лента</span><span><IconSparkle /> AI-анализ</span><span><IconChart /> Match-оценка</span></div>
              <button className="ed-primary" onClick={finish}>Открыть Scout <IconBolt width={18} height={18} /></button>
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </section>
  )
}
