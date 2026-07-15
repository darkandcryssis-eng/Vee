import { type ReactNode, type RefObject, useEffect, useRef, useState } from 'react'
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion'

/** Один «сюрреалистичный» объект, плывущий поверх полотна с собственной глубиной параллакса. */
export interface FloatingObject {
  /** Эмодзи-ассет (быстрый плейсхолдер) ИЛИ текстовый чип. */
  emoji?: string
  chip?: string
  /** Вырезанный PNG с альфа-каналом (объект/фигура). Путь от public. */
  img?: string
  /** Ширина PNG-объекта (CSS, напр. 'clamp(80px, 14vw, 200px)') — для НЕзакреплённых объектов. */
  imgWidth?: string
  /** Декоративный «шар» или световая вспышка. */
  orb?: boolean
  spark?: boolean
  /** Позиция в процентах от секции (для параллакс-объектов). */
  top?: string
  left?: string
  /** Глубина параллакса: 1 — медленно (даль), 3 — быстро (передний план). */
  depth?: number
  /** Базовый поворот, deg. */
  rotate?: number
  /** Доп. CSS-стиль. */
  style?: React.CSSProperties
  /**
   * ЗАКРЕПЛЕНИЕ НА ПОЛОТНЕ. Координаты 0..1 в пространстве самой картины
   * (0,0 — левый верх картины, 1,1 — правый низ). Объект приклеивается к точке
   * картины и не съезжает при любом ресайзе/кропе (cover) — центрируется на точке.
   */
  anchor?: { x: number; y: number }
  /** Ширина закреплённого объекта как доля от ШИРИНЫ отображаемой картины (0..1). */
  aw?: number
}

export interface EditionSectionConfig {
  id: string
  eyebrow?: string
  headline: string
  script?: boolean
  sub?: string
  lede?: string
  align?: 'left' | 'center'
  art?: string
  gradient?: string
  /** Фокус кропа полотна (0..1) — какая точка картины держится в центре кадра при cover. */
  focus?: { x: number; y: number }
  objects?: FloatingObject[]
  cta?: { label: string; kind?: 'solid' | 'ghost'; onClick?: () => void }[]
  children?: ReactNode
  /** Показывать рваный бумажный край сверху секции (переход между полотнами). */
  tear?: boolean
  /** Обложка: только полотно, без текста/объектов (стартовый экран под центральную плашку). */
  cover?: boolean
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
  const range = reduce ? 0 : depth * 90
  const y = useTransform(scrollYProgress, [0, 1], [range, -range])
  return (
    <motion.div className={className} style={{ ...style, y }}>
      {children}
    </motion.div>
  )
}

interface CoverMap {
  ready: boolean
  dw: number
  dh: number
  ox: number
  oy: number
}

/** Рваный бумажный край сверху секции + подсвеченная кромка (переход между полотнами). */
function TornEdge() {
  // Детерминированный «рваный» край: мелкие неровные пики по всей ширине.
  let seed = 91
  const rnd = () => {
    seed = (seed * 9301 + 49297) % 233280
    return seed / 233280
  }
  const N = 46
  const pts: { x: number; y: number }[] = []
  for (let i = 0; i <= N; i++) {
    pts.push({ x: (i / N) * 1200, y: 16 + rnd() * 26 })
  }
  const jag = pts.map((p) => `L${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
  const fillPath = `M0,0 L1200,0 L1200,${pts[N].y.toFixed(1)} ${pts
    .slice()
    .reverse()
    .map((p) => `L${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(' ')} Z`
  const edgePath = `M0,${pts[0].y.toFixed(1)} ${jag}`
  return (
    <div className="ren-tear" aria-hidden="true">
      <svg viewBox="0 0 1200 60" preserveAspectRatio="none" className="ren-tear-svg">
        <path className="ren-tear-fill" d={fillPath} />
        <path className="ren-tear-edge" d={edgePath} />
      </svg>
    </div>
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
  const imgRef = useRef<HTMLImageElement>(null)
  const reduce = useReducedMotion()

  const { scrollYProgress } = useScroll({
    container: scrollRef,
    target: sectionRef,
    offset: ['start end', 'end start'],
  })

  // Полотно: лёгкий Ken-Burns зум + вертикальный дрейф (глубина).
  const artScale = useTransform(scrollYProgress, [0, 0.5, 1], reduce ? [1, 1, 1] : [1.12, 1.04, 1.14])
  const artY = useTransform(scrollYProgress, [0, 1], reduce ? ['0%', '0%'] : ['-6%', '6%'])

  const bg = config.art
    ? undefined
    : config.gradient ??
      'radial-gradient(120% 90% at 30% 20%, #3a2d22 0%, #1d1611 45%, #0c0a09 100%)'

  // ---- Карта cover: где отображается картина внутри секции (для закреплённых объектов) ----
  const anchored = (config.objects ?? []).filter((o) => o.anchor)
  const floating = (config.objects ?? []).filter((o) => !o.anchor)
  const [map, setMap] = useState<CoverMap>({ ready: false, dw: 0, dh: 0, ox: 0, oy: 0 })

  useEffect(() => {
    if (!config.art || anchored.length === 0) return
    const sec = sectionRef.current
    const img = imgRef.current
    if (!sec || !img) return

    const compute = () => {
      const nw = img.naturalWidth
      const nh = img.naturalHeight
      if (!nw || !nh) return
      const cw = sec.clientWidth
      const ch = sec.clientHeight
      const scale = Math.max(cw / nw, ch / nh)
      const dw = nw * scale
      const dh = nh * scale
      const fx = config.focus?.x ?? 0.5
      const fy = config.focus?.y ?? 0.5
      setMap({ ready: true, dw, dh, ox: (cw - dw) * fx, oy: (ch - dh) * fy })
    }

    if (img.complete) compute()
    img.addEventListener('load', compute)
    const ro = new ResizeObserver(compute)
    ro.observe(sec)
    window.addEventListener('resize', compute)
    return () => {
      img.removeEventListener('load', compute)
      ro.disconnect()
      window.removeEventListener('resize', compute)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.art, anchored.length, config.focus?.x, config.focus?.y])

  return (
    <section className="ren-section" data-align={config.align ?? 'left'} ref={sectionRef} id={config.id}>
      {/* Полотно */}
      {config.art ? (
        <motion.img
          ref={imgRef}
          className="ren-canvas-img"
          src={config.art}
          alt=""
          aria-hidden="true"
          style={{
            scale: artScale,
            y: artY,
            objectPosition: config.focus ? `${config.focus.x * 100}% ${config.focus.y * 100}%` : 'center',
          }}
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

      {/* Рваный бумажный край сверху (скрыт на первой секции через CSS) */}
      {!config.cover && <TornEdge />}

      {/* Закреплённые на полотне объекты — двигаются вместе с картиной (тот же Ken-Burns),
          поэтому приклеены к чертам картины при любом ресайзе. */}
      {anchored.length > 0 && (
        <motion.div className="ren-anchored" aria-hidden="true" style={{ scale: artScale, y: artY }}>
          {map.ready &&
            anchored.map((obj, i) => {
              const x = map.ox + obj.anchor!.x * map.dw
              const y = map.oy + obj.anchor!.y * map.dh
              const w = (obj.aw ?? 0.22) * map.dw
              return (
                <img
                  key={`a${i}`}
                  className="ren-anchor-img"
                  src={obj.img}
                  alt=""
                  draggable={false}
                  style={{
                    left: `${x}px`,
                    top: `${y}px`,
                    width: `${w}px`,
                    transform: `translate(-50%, -50%) rotate(${obj.rotate ?? 0}deg)`,
                    ...obj.style,
                  }}
                />
              )
            })}
        </motion.div>
      )}

      {/* Параллакс-объекты (декоративные: шары, чипы, свободные предметы) */}
      {floating.length > 0 && (
        <div className="ren-objects" aria-hidden="true">
          {floating.map((obj, i) => (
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
      {!config.cover && (
        <div className="ren-content">
          {config.eyebrow && (
          <motion.p
            className="ren-eyebrow"
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ root: scrollRef, amount: 0.35 }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          >
            {config.eyebrow}
          </motion.p>
        )}
        <motion.h2
          className={`ren-headline ${config.script ? 'script' : ''}`}
          initial={{ opacity: 0, y: reduce ? 0 : 48 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ root: scrollRef, amount: 0.35 }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        >
          {config.headline}
        </motion.h2>
        {config.sub && (
          <motion.p
            className="ren-sub"
            initial={{ opacity: 0, y: reduce ? 0 : 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ root: scrollRef, amount: 0.35 }}
            transition={{ duration: 0.7, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
          >
            {config.sub}
          </motion.p>
        )}
        {config.lede && (
          <motion.p
            className="ren-lede"
            initial={{ opacity: 0, y: reduce ? 0 : 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ root: scrollRef, amount: 0.35 }}
            transition={{ duration: 0.7, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
          >
            {config.lede}
          </motion.p>
        )}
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
      )}
    </section>
  )
}
