import { useState } from 'react'
import { motion } from 'framer-motion'
import { useStore } from '@/store/useStore'
import { IconBolt, IconCheck, IconShield } from '@/components/icons'
import { haptic } from '@/lib/telegram'

export default function Onboarding() {
  const complete = useStore((s) => s.completeOnboarding)
  const profile = useStore((s) => s.profile)
  const [years, setYears] = useState(profile.years || 1)

  const displayName = profile.name || profile.handle || 'монтажёр'

  const finish = () => {
    haptic('success')
    complete({ years })
  }

  return (
    <div className="onb">
      <div className="onb-bg" />
      <motion.div
        className="onb-card"
        initial={{ opacity: 0, y: 24, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="onb-head">
          <div className="onb-logo">
            <span>K</span>
          </div>
          <p className="kicker">KANT SYSTEM · ONBOARDING</p>
          <h1 className="display-title">
            Привет, {displayName}<em>добро пожаловать в KantHUB</em>
          </h1>
        </div>

        <div className="onb-note onb-welcome">
          <IconCheck width={15} height={15} />
          <span>
            Telegram подтверждён{profile.handle ? ` (@${profile.handle})` : ''}, доступ защищён. Остался один шаг.
          </span>
        </div>

        <div className="onb-body">
          <label className="onb-label">Сколько лет занимаешься монтажом?</label>
          <div className="onb-years">
            <span className="onb-years-val">{years}</span>
            <span className="onb-years-unit">{years === 1 ? 'год' : years < 5 ? 'года' : 'лет'}</span>
          </div>
          <input
            type="range"
            min={0}
            max={15}
            value={years}
            onChange={(e) => setYears(Number(e.target.value))}
            className="onb-range"
          />
          <div className="onb-range-marks">
            <span>Новичок</span>
            <span>15+ лет</span>
          </div>
          <div className="onb-note">
            <IconShield width={15} height={15} />
            <span>
              KantHUB подскажет рекомендованную цену по похожим заказам, но финальную ставку ты выбираешь сам.
            </span>
          </div>
        </div>

        <div className="onb-actions">
          <button className="btn-primary" onClick={finish}>
            <IconBolt width={16} height={16} />
            Запустить KantHUB
          </button>
        </div>
      </motion.div>
    </div>
  )
}
