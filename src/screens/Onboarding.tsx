import { useMemo, useState } from 'react'
import { useStore } from '@/store/useStore'
import { IconShield } from '@/components/icons'
import { haptic } from '@/lib/telegram'
import RenaissanceShowcase from '@/components/renaissance/RenaissanceShowcase'
import HoldButton from '@/components/HoldButton'
import type { EditionSectionConfig } from '@/components/renaissance/EditionSection'

/**
 * Онбординг KantHUB как «Renaissance Edition»: издательский scroll-разворот,
 * где каждая секция-полотно представляет фичу радара. Финальная секция —
 * форма входа (опыт монтажа), запускающая приложение.
 *
 * Поле `art` у любой секции можно заменить на URL собственного/лицензионного
 * полотна — разметка и анимации не изменятся. Сейчас используются процедурные
 * ренессанс-градиенты, чтобы не тянуть проприетарные ассеты.
 */
export default function Onboarding() {
  const complete = useStore((s) => s.completeOnboarding)
  const profile = useStore((s) => s.profile)
  const [years, setYears] = useState(profile.years || 1)

  const displayName = profile.name || profile.handle || 'монтажёр'

  const finish = () => {
    haptic('success')
    complete({ years })
  }

  const scrollToGate = () => {
    const root = document.querySelector('.ren-scroll')
    const last = root?.querySelectorAll<HTMLElement>('.ren-section')
    last?.[last.length - 1]?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const sections = useMemo<EditionSectionConfig[]>(
    () => [
      {
        id: 'radar',
        eyebrow: 'Радар',
        headline: 'Online',
        align: 'left',
        sub: 'Живая лента фриланс-заказов для монтажёров — собранная по источникам в реальном времени.',
        art: '/assets/renaissance/online-sky.jpg',
        gradient:
          'radial-gradient(130% 100% at 70% 20%, #5b4a3a 0%, #2a2018 42%, #0c0a09 100%)',
        objects: [
          { img: '/assets/renaissance/objects/clapperboard.png', imgWidth: 'clamp(110px, 18vw, 240px)', top: '22%', left: '8%', depth: 2.4, rotate: -8 },
          { img: '/assets/renaissance/objects/monitor.png', imgWidth: 'clamp(120px, 22vw, 300px)', top: '26%', left: '64%', depth: 1.2, rotate: 5 },
          { chip: '+47 заказов сегодня', top: '60%', left: '60%', depth: 2.8 },
          { orb: true, top: '16%', left: '48%', depth: 0.8 },
        ],
        cta: [{ label: 'Открыть радар', onClick: scrollToGate }],
      },
      {
        id: 'neuro',
        eyebrow: 'Нейро',
        headline: 'Agentic',
        align: 'left',
        sub: 'Нейро сам находит заказы по твоему профилю и пишет отклик, который читают до конца.',
        art: '/assets/renaissance/agentic-interior.jpg',
        gradient:
          'radial-gradient(120% 100% at 30% 30%, #3a2336 0%, #1d141c 46%, #0c0a09 100%)',
        objects: [
          { img: '/assets/renaissance/objects/phone.png', imgWidth: 'clamp(96px, 16vw, 220px)', top: '30%', left: '12%', depth: 1.6, rotate: -8 },
          { chip: 'Сделай монтаж reels под бренд', top: '30%', left: '56%', depth: 2.6 },
          { orb: true, top: '18%', left: '76%', depth: 0.9 },
        ],
      },
      {
        id: 'sidekick',
        eyebrow: 'Sidekick',
        headline: 'Эксперт',
        script: true,
        align: 'center',
        sub: 'AI-помощник, одержимый твоими сделками не меньше тебя самого.',
        lede: 'Подсказывает цену по похожим заказам, ловит демпинг и помогает закрывать клиента в переписке.',
        art: '/assets/renaissance/sidekick-night.jpg',
        gradient:
          'radial-gradient(120% 100% at 50% 18%, #1a2440 0%, #11162a 44%, #06070d 100%)',
        objects: [
          { spark: true, top: '38%', left: '42%', depth: 1 },
          { img: '/assets/renaissance/objects/mask.png', imgWidth: 'clamp(110px, 18vw, 250px)', top: '20%', left: '62%', depth: 1.8, rotate: 8 },
          { orb: true, top: '60%', left: '18%', depth: 2.4 },
        ],
      },
      {
        id: 'market',
        eyebrow: 'Маркет',
        headline: 'Сделки',
        align: 'left',
        sub: 'Витрина услуг и шаблонов: упакуй монтаж в продукт и продавай без торга.',
        art: '/assets/renaissance/market-portrait.jpg',
        gradient:
          'radial-gradient(130% 100% at 24% 70%, #4a3b22 0%, #241c10 44%, #0c0a09 100%)',
        objects: [
          { img: '/assets/renaissance/objects/shopping-bag.png', imgWidth: 'clamp(110px, 18vw, 250px)', top: '26%', left: '64%', depth: 2.4, rotate: 8 },
          { chip: 'Пакет «Reels x10»', top: '58%', left: '14%', depth: 1.6 },
        ],
      },
      {
        id: 'bloggers',
        eyebrow: 'Блогеры',
        headline: 'Коллабы',
        align: 'left',
        sub: 'База блогеров и клиентов, которым нужен постоянный монтажёр.',
        art: '/assets/renaissance/marketing-pastoral.jpg',
        gradient:
          'radial-gradient(120% 100% at 70% 40%, #2c3b2a 0%, #161f15 46%, #0a0c09 100%)',
        objects: [
          { img: '/assets/renaissance/objects/microphone.png', imgWidth: 'clamp(90px, 14vw, 190px)', top: '22%', left: '12%', depth: 2, rotate: -6 },
          { img: '/assets/renaissance/objects/skateboard.png', imgWidth: 'clamp(120px, 22vw, 300px)', top: '58%', left: '50%', depth: 2.8, rotate: -14 },
          { img: '/assets/renaissance/objects/sneaker.png', imgWidth: 'clamp(80px, 13vw, 170px)', top: '40%', left: '74%', depth: 1.6, rotate: 12 },
          { orb: true, top: '20%', left: '66%', depth: 1 },
        ],
      },
      {
        id: 'arena',
        eyebrow: 'Арена',
        headline: 'Лига',
        script: true,
        align: 'center',
        sub: 'Опыт, стрики и ачивки — рейтинг тех, кто берёт заказы быстрее всех.',
        art: '/assets/renaissance/arena-figures.jpg',
        gradient:
          'radial-gradient(120% 100% at 50% 24%, #3b2440 0%, #1c1322 46%, #08070d 100%)',
        objects: [
          { img: '/assets/renaissance/objects/trophy.png', imgWidth: 'clamp(120px, 20vw, 270px)', top: '18%', left: '44%', depth: 2.6 },
          { orb: true, top: '60%', left: '22%', depth: 1.4 },
          { orb: true, top: '54%', left: '74%', depth: 2 },
        ],
      },
      {
        id: 'analytics',
        eyebrow: 'Аналитика',
        headline: 'Метрики',
        align: 'left',
        sub: 'Отклики, отклик-рейт, выручка и активность — на одном развороте.',
        art: '/assets/renaissance/analytics-architecture.jpg',
        gradient:
          'radial-gradient(130% 100% at 30% 30%, #213a3f 0%, #111e21 46%, #08070d 100%)',
        objects: [
          { img: '/assets/renaissance/objects/chart.png', imgWidth: 'clamp(120px, 20vw, 270px)', top: '24%', left: '62%', depth: 2.2, rotate: 4 },
          { chip: 'Отклик-рейт 38%', top: '58%', left: '16%', depth: 1.6 },
        ],
      },
      {
        id: 'gate',
        eyebrow: 'Старт',
        headline: 'Начни',
        script: true,
        align: 'center',
        art: '/assets/renaissance/gate-clouds.jpg',
        gradient:
          'radial-gradient(120% 110% at 50% 12%, #4a3a26 0%, #241a10 44%, #0a0807 100%)',
        objects: [{ orb: true, top: '16%', left: '50%', depth: 1.2 }],
        children: (
          <div className="ren-gate">
            <div className="ren-gate-card">
              <span className="ren-gate-label">
                Привет, {displayName}. Сколько лет ты в монтаже?
              </span>
              <div className="ren-gate-years">
                <b>{years}</b>
                <span>{years === 1 ? 'год' : years > 1 && years < 5 ? 'года' : 'лет'}</span>
              </div>
              <input
                type="range"
                min={0}
                max={15}
                value={years}
                onChange={(e) => setYears(Number(e.target.value))}
                className="ren-range"
                aria-label="Опыт в монтаже, лет"
              />
              <div className="ren-range-marks">
                <span>Новичок</span>
                <span>15+ лет</span>
              </div>
              <div className="ren-gate-note">
                <IconShield width={15} height={15} />
                <span>
                  KantHUB подскажет рекомендованную цену по похожим заказам, но финальную ставку ты
                  выбираешь сам.
                </span>
              </div>
              <HoldButton
                className="ren-gate-hold"
                label="Зажми, чтобы запустить"
                holdingLabel="Держи…"
                onComplete={finish}
              />
            </div>
          </div>
        ),
      },
    ],
    [displayName, years],
  )

  return <RenaissanceShowcase sections={sections} onStart={scrollToGate} />
}
