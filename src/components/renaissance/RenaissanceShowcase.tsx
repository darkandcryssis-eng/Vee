import { useEffect, useMemo, useRef, useState } from 'react'
import EditionSection, { type EditionSectionConfig } from './EditionSection'
import { haptic, openLink } from '@/lib/telegram'

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']

/**
 * RenaissanceShowcase — издательский разворот в духе Shopify Editions Winter '26.
 * Вертикальный скролл по полноэкранным секциям-«полотнам», левый индекс с
 * римскими цифрами, мастхед-вордмарк. Каждая секция привязана к реальной
 * фиче Scout. Заголовки/фоны передаются конфигом — арт можно заменить на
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
  const [editionsOpen, setEditionsOpen] = useState(false)
  const activeRef = useRef(0)
  const lockRef = useRef(false)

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
          if (idx >= 0) {
            activeRef.current = idx
            setActive(idx)
          }
        }
      },
      { root, threshold: [0.4, 0.6], rootMargin: '-20% 0px -20% 0px' },
    )
    els.forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [sections.length])

  // Десктоп (мышь): один прокрут колеса = одна страница (scroll-jack с блокировкой).
  // На телефоне (тач) не трогаем — работает плавный нативный scroll-snap.
  useEffect(() => {
    const root = scrollRef.current
    if (!root) return
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches
    if (!finePointer) return

    const els = () => Array.from(root.querySelectorAll<HTMLElement>('.ren-section'))
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) < 6) return
      e.preventDefault()
      if (lockRef.current) return
      const dir = e.deltaY > 0 ? 1 : -1
      const list = els()
      const target = Math.min(list.length - 1, Math.max(0, activeRef.current + dir))
      if (target === activeRef.current) return
      lockRef.current = true
      activeRef.current = target
      setActive(target)
      list[target]?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      window.setTimeout(() => {
        lockRef.current = false
      }, 850)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'PageDown' && e.key !== 'PageUp') return
      e.preventDefault()
      if (lockRef.current) return
      const dir = e.key === 'ArrowDown' || e.key === 'PageDown' ? 1 : -1
      const list = els()
      const target = Math.min(list.length - 1, Math.max(0, activeRef.current + dir))
      if (target === activeRef.current) return
      lockRef.current = true
      activeRef.current = target
      setActive(target)
      list[target]?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      window.setTimeout(() => {
        lockRef.current = false
      }, 850)
    }
    root.addEventListener('wheel', onWheel, { passive: false })
    window.addEventListener('keydown', onKey)
    return () => {
      root.removeEventListener('wheel', onWheel)
      window.removeEventListener('keydown', onKey)
    }
  }, [sections.length])

  const goTo = (idx: number) => {
    const root = scrollRef.current
    if (!root) return
    const el = root.querySelectorAll<HTMLElement>('.ren-section')[idx]
    if (el) {
      haptic('select')
      activeRef.current = idx
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  // Обложка (cover) не входит в индекс: строим список только по контент-секциям
  // и держим смещение, чтобы клики/подсветка попадали в нужную DOM-секцию.
  const firstContent = useMemo(() => {
    const i = sections.findIndex((s) => !s.cover)
    return i < 0 ? 0 : i
  }, [sections])
  const labels = useMemo(
    () => sections.filter((s) => !s.cover).map((s) => s.eyebrow || s.headline),
    [sections],
  )

  return (
    <div className={`ren ${active === 0 ? 'at-hero' : ''}`}>
      {/* ---- Мастхед ---- */}
      <header className="ren-masthead">
        <div className="ren-mast-group">
          <span className="ren-mast-link ren-mast-brand">
            <span className="ren-mast-mark">K</span>
            Scout Editions
          </span>
          <div className="ren-mast-dd">
            <button
              className="ren-mast-link"
              onClick={() => setEditionsOpen((v) => !v)}
              aria-expanded={editionsOpen}
            >
              Издания <span className="ren-mast-caret">▾</span>
            </button>
            {editionsOpen && (
              <>
                <div className="ren-mast-dd-scrim" onClick={() => setEditionsOpen(false)} />
                <div className="ren-mast-menu" role="menu">
                  <a
                    className="ren-mast-menu-item"
                    href="https://kant.tools/"
                    onClick={(e) => {
                      e.preventDefault()
                      setEditionsOpen(false)
                      openLink('https://kant.tools/')
                    }}
                  >
                    <span className="ren-mast-menu-mark">↗</span>
                    <span>
                      <b>Scout Tools</b>
                      <i>Приложение для монтажа</i>
                    </span>
                  </a>
                  <a
                    className="ren-mast-menu-item"
                    href="https://t.me/KantHUBbot"
                    onClick={(e) => {
                      e.preventDefault()
                      setEditionsOpen(false)
                      openLink('https://t.me/KantHUBbot')
                    }}
                  >
                    <span className="ren-mast-menu-mark">S</span>
                    <span>
                      <b>Scout в Telegram</b>
                      <i>Открыть бота в Telegram</i>
                    </span>
                  </a>
                </div>
              </>
            )}
          </div>
          <button className="ren-mast-link" onClick={() => goTo(sections.length - 1)}>
            Войти
          </button>
        </div>
        <div className="ren-mast-group">
          <button className="ren-mast-cta" onClick={onStart}>
            Открыть ленту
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
      <nav className={`ren-index ${active === 0 ? 'is-hero' : ''}`} aria-label="Разделы издания">
        <p className="ren-index-title">
          Новый мир заказов
          <span>{labels.length} разделов · Renaissance</span>
        </p>
        <div className="ren-index-lists">
          <div className="ren-index-col">
            {labels.map((label, i) => (
              <button
                key={i}
                className={`ren-index-item ${i + firstContent === active ? 'active' : ''}`}
                onClick={() => goTo(i + firstContent)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="ren-index-roman" aria-hidden="true">
            {labels.map((_, i) => (
              <span key={i} className={i + firstContent === active ? 'active' : ''}>
                {ROMAN[i] ?? i + 1}
              </span>
            ))}
          </div>
        </div>
      </nav>

      {/* ---- Колофон ---- */}
      <div className="ren-colophon">
        <span>© SCOUT SYSTEM</span>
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
