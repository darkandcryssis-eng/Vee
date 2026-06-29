import { type ReactNode, type RefObject, useRef } from 'react'
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion'

/** Один «сюрреалистичный» объект, плывущий поверх полотна с собственной глубиной параллакса. */
export interface FloatingObject {
  /** Эмодзи-ассет (быстрый плейсхолдер) ИЛИ текстовый чип. */
  emoji?: string
  chip?: string
  /** Вырезанный PNG с альфа-каналом (объект/фигура). Путь от public, напр. '/assets/renaissance/objects/skate.png'. */
  img?: string
  /** Ширина PNG-объекта (CSS, напр. 'clamp(80px, 14vw, 200px)'). */
  imgWidth?: string
  /** Декоративный «шар» (дымчато-розовая сфера) или световая вспышка. */
  orb?: boolean
  spark?: boolean
  /** Позиция в процентах от секции. */
  top: string
  left: string
  /** Глубина параллакса: 1 — медленно (даль), 3 — быстро (передний план). */
  depth?: number
  /** Базовый поворот, deg. */
  rotate?: number
  /** Доп. CSS-стиль. */
  style?: React.CSSProperties
}

export interface EditionSectionConfig {
  id: string
  /** Надзаголовок (роль/категория). */
  eyebrow?: string
  /** Гигантский serif-заголовок. */
  headline: string
  /** Заголовок рисуется курсивом (как «Validate…» в reference). */
  script?: boolean
  /** Italic-подзаголовок. */
  sub?: string
  /** Поясняющий sans-абзац. */
  lede?: string
  /** Выравнивание контента. */
  align?: 'left' | 'center'
  /** Фон-«полотно»: готовая картинка (URL) ИЛИ процедурный градиент. */
  art?: string
  /** Процедурный CSS-фон, если нет картинки. */
  gradient?: string
  /** Плавающие объекты. */
  objects?: FloatingObject[]
  /** CTA-кнопки. */
  cta?: { label: string; kind?: 'solid' | 'ghost'; onClick?: () => void }[]
  /** Произвольный контент внутри секции (напр. форма входа). */
  children?: ReactNode
}

function Parallax({
  scrollRef,
  sectionRef,
  depth = 1.6,
  children,
  className,
  style,
}: {
  scrollRef: RefObject<HTMLElement>
  sectionRef: RefObject<HTMLElement>
  depth?: number
  children?: ReactNode
  className?: string
  style?: React.CSSProperties
}) {
  const reduce = useReducedMotion()
  const { scrollYProgress } = useScroll({
    container: scrollRef,
    target: sectionRef,
    offset: ['start end', 'end start'],
  })
  // Чем больше depth — тем сильнее смещение по мере прохождения секции.
  const range = reduce ? 0 : depth * 90
  const y = useTransform(scrollYProgress, [0, 1], [range, -range])
  return (
    <motion.div className={className} style={{ ...style, y }}>
      {children}
    </motion.div>
  )
}

export default function EditionSection({
  config,
  scrollRef,
}: {
  config: EditionSectionConfig
  scrollRef: RefObject<HTMLElement>
}) {
  const sectionRef = useRef<HTMLElement>(null)
  const reduce = useReducedMotion()

  // Скролл-прогресс самой секции — для kraskleyfeyd-фона и появления заголовка.
  const { scrollYProgress } = useScroll({
    container: scrollRef,
    target: sectionRef,
    offset: ['start end', 'end start'],
  })

  // Полотно: лёгкий Ken-Burns зум + вертикальный дрейф (глубина).
  const artScale = useTransform(scrollYProgress, [0, 0.5, 1], reduce ? [1, 1, 1] : [1.12, 1.04, 1.14])
  const artY = useTransform(scrollYProgress, [0, 1], reduce ? ['0%', '0%'] : ['-6%', '6%'])

  // Заголовок: всплывает из глубины при входе секции в кадр.
  const titleY = useTransform(scrollYProgress, [0.05, 0.42], reduce ? [0, 0] : [70, 0])
  const subY = useTransform(titleY, (v) => v * 0.6)
  const titleOpacity = useTransform(scrollYProgress, [0.04, 0.34, 0.85, 1], [0, 1, 1, 0.55])

  const bg = config.art
    ? undefined
    : config.gradient ??
      'radial-gradient(120% 90% at 30% 20%, #3a2d22 0%, #1d1611 45%, #0c0a09 100%)'

  return (
    <section className="ren-section" data-align={config.align ?? 'left'} ref={sectionRef} id={config.id}>
      {/* Полотно */}
      {config.art ? (
        <motion.img
          className="ren-canvas-img"
          src={config.art}
          alt=""
          aria-hidden="true"
          style={{ scale: artScale, y: artY }}
          draggable={false}
        />
      ) : (
        <motion.div
          className="ren-canvas"
          aria-hidden="true"
          style={{ background: bg, scale: artScale, y: artY }}
        />
      )}
      <div className="ren-shade" aria-hidden="true" />

      {/* Параллакс-объекты */}
      {config.objects && config.objects.length > 0 && (
        <div className="ren-objects" aria-hidden="true">
          {config.objects.map((obj, i) => (
            <Parallax
              key={i}
              scrollRef={scrollRef}
              sectionRef={sectionRef}
              depth={obj.depth ?? 1.6}
              className={obj.spark ? 'ren-spark' : 'ren-object'}
              style={{
                top: obj.top,
                left: obj.left,
                rotate: `${obj.rotate ?? 0}deg`,
                ...obj.style,
              }}
            >
              {obj.spark ? null : obj.orb ? (
                <span className="ren-object-orb" />
              ) : obj.img ? (
                <img
                  className="ren-object-img"
                  src={obj.img}
                  alt=""
                  draggable={false}
                  style={{ width: obj.imgWidth ?? 'clamp(80px, 14vw, 200px)' }}
                />
              ) : obj.chip ? (
                <span className="ren-object-chip">{obj.chip}</span>
              ) : (
                <span className="ren-object-emoji">{obj.emoji}</span>
              )}
            </Parallax>
          ))}
        </div>
      )}

      {/* Контент */}
      <div className="ren-content">
        {config.eyebrow && (
          <motion.p
            className="ren-eyebrow"
            style={{ opacity: titleOpacity }}
          >
            {config.eyebrow}
          </motion.p>
        )}
        <motion.h2
          className={`ren-headline ${config.script ? 'script' : ''}`}
          style={{ y: titleY, opacity: titleOpacity }}
        >
          {config.headline}
        </motion.h2>
        {config.sub && (
          <motion.p
            className="ren-sub"
            style={{ y: subY, opacity: titleOpacity }}
          >
            {config.sub}
          </motion.p>
        )}
        {config.lede && <p className="ren-lede">{config.lede}</p>}
        {config.cta && config.cta.length > 0 && (
          <div className="ren-cta-row">
            {config.cta.map((c, i) => (
              <button
                key={i}
                className={`ren-btn ${c.kind === 'ghost' ? 'ren-btn-ghost' : 'ren-btn-solid'}`}
                onClick={c.onClick}
              >
                {c.label}
              </button>
            ))}
          </div>
        )}
        {config.children}
      </div>
    </section>
  )
}
