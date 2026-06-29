import { useEffect, useMemo, useRef, useState } from 'react'
import EditionSection, { type EditionSectionConfig } from './EditionSection'
import { haptic } from '@/lib/telegram'

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']

/**
 * RenaissanceShowcase — издательский разворот в духе Shopify Editions Winter '26.
 * Вертикальный скролл по полноэкранным секциям-«полотнам», левый индекс с
 * римскими цифрами, мастхед-вордмарк. Каждая секция привязана к реальной
 * фиче KantHUB. Заголовки/фоны передаются конфигом — арт можно заменить на
 * собственные изображения (поле `art`), не трогая разметку.
 */
export default function RenaissanceShowcase({
  sections,
  onStart,
}: {
  sections: EditionSectionConfig[]
  onStart?: () => void
}) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(0)

  // Активная секция = та, что занимает центр вьюпорта.
  useEffect(() => {
    const root = scrollRef.current
    if (!root) return
    const els = Array.from(root.querySelectorAll<HTMLElement>('.ren-section'))
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0]
        if (visible) {
          const idx = els.indexOf(visible.target as HTMLElement)
          if (idx >= 0) setActive(idx)
        }
      },
      { root, threshold: [0.4, 0.6], rootMargin: '-20% 0px -20% 0px' },
    )
    els.forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [sections.length])

  const goTo = (idx: number) => {
    const root = scrollRef.current
    if (!root) return
    const el = root.querySelectorAll<HTMLElement>('.ren-section')[idx]
    if (el) {
      haptic('select')
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  const labels = useMemo(() => sections.map((s) => s.eyebrow || s.headline), [sections])

  return (
    <div className="ren">
      {/* ---- Мастхед ---- */}
      <header className="ren-masthead">
        <div className="ren-mast-group">
          <span className="ren-mast-link ren-mast-brand">
            <span className="ren-mast-mark">K</span>
            KantHUB Editions
            <span style={{ opacity: 0.55 }}>·&nbsp;Winter&nbsp;'26</span>
          </span>
          <button className="ren-mast-link" onClick={() => goTo(0)}>
            Издания <span className="ren-mast-caret">▾</span>
          </button>
          <button className="ren-mast-link" onClick={() => goTo(sections.length - 1)}>
            Войти
          </button>
        </div>
        <div className="ren-mast-group">
          <button className="ren-mast-cta" onClick={onStart}>
            Запустить радар
          </button>
        </div>
      </header>

      {/* ---- Вордмарк-печатка ---- */}
      <div className="ren-wordmark" aria-hidden="true">
        The<br />
        Ren<span className="slash">//</span>ssance<br />
        Edition
      </div>

      {/* ---- Левый индекс ---- */}
      <nav className="ren-index" aria-label="Разделы издания">
        <div className="ren-index-col">
          {labels.map((label, i) => (
            <button
              key={i}
              className={`ren-index-item ${i === active ? 'active' : ''}`}
              onClick={() => goTo(i)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="ren-index-roman" aria-hidden="true">
          {labels.map((_, i) => (
            <span key={i} className={i === active ? 'active' : ''}>
              {ROMAN[i] ?? i + 1}
            </span>
          ))}
        </div>
      </nav>

      {/* ---- Колофон ---- */}
      <div className="ren-colophon">
        <span>© KANT SYSTEM</span>
        <button onClick={onStart}>Условия</button>
        <button onClick={onStart}>Приватность</button>
      </div>

      {/* ---- Скролл ---- */}
      <div className="ren-scroll" ref={scrollRef}>
        {sections.map((cfg) => (
          <EditionSection key={cfg.id} config={cfg} scrollRef={scrollRef} />
        ))}
      </div>

      {/* ---- Подсказка скролла (только на первом экране) ---- */}
      {active === 0 && (
        <div className="ren-scroll-hint" aria-hidden="true">
          <span>Листай</span>
          <i />
        </div>
      )}
    </div>
  )
}
