import { motion } from 'framer-motion'

export type SceneKind = 'radar' | 'feed' | 'tools' | 'bell' | 'neuro' | 'friends' | 'done'

const loop = (duration: number, delay = 0) => ({ duration, delay, repeat: Infinity, ease: 'easeInOut' as const })
const SPRING = { type: 'spring' as const, stiffness: 220, damping: 18 }

/** Радар: пульсирующие кольца, луч-развёртка и блипы, проявляющиеся на ходу. */
function Radar() {
  return (
    <div className="ts-radar">
      {[0, 0.8, 1.6].map((d, i) => (
        <motion.span
          key={i}
          className="ts-ring"
          initial={{ scale: 0.3, opacity: 0.7 }}
          animate={{ scale: 1.7, opacity: 0 }}
          transition={{ duration: 2.4, delay: d, repeat: Infinity, ease: 'easeOut' }}
        />
      ))}
      <span className="ts-grid-ring" />
      <motion.span
        className="ts-sweep"
        animate={{ rotate: 360 }}
        transition={{ duration: 3.4, repeat: Infinity, ease: 'linear' }}
      />
      {/* Блипы — заказы, найденные радаром */}
      {[
        { x: 38, y: -26, d: 0.4 },
        { x: -30, y: 18, d: 1.6 },
        { x: 24, y: 34, d: 2.6 },
      ].map((b, i) => (
        <motion.span
          key={i}
          className="ts-blip"
          style={{ x: b.x, y: b.y }}
          animate={{ scale: [0, 1.3, 1, 0], opacity: [0, 1, 1, 0] }}
          transition={{ duration: 3.4, delay: b.d, repeat: Infinity, ease: 'easeOut' }}
        />
      ))}
      <span className="ts-core" />
    </div>
  )
}

/** Лента заказов: стек карточек дышит, золотой скан-луч проходит сверху вниз. */
function Feed() {
  return (
    <div className="ts-feed">
      <motion.span
        className="ts-feed-scan"
        animate={{ top: ['-10%', '110%'] }}
        transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
      />
      {[0, 1, 2].map((i) => (
        <motion.div
          key={i}
          className={`ts-card ${i === 0 ? 'hot' : ''}`}
          initial={{ opacity: 0, x: -18 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ ...SPRING, delay: 0.15 + i * 0.12 }}
        >
          <motion.span
            className="ts-card-dot"
            animate={{ opacity: [0.5, 1, 0.5] }}
            transition={loop(2, i * 0.4)}
          />
          <span className="ts-card-lines">
            <span className="ts-card-line" />
            <span className="ts-card-line short" />
          </span>
          <b className="ts-card-price" />
        </motion.div>
      ))}
    </div>
  )
}

/** Калькулятор: стрелка-гейдж качается по дуге, заполнение тянется, кончик светится. */
function Tools() {
  return (
    <svg viewBox="0 0 120 84" className="ts-gauge">
      <path d="M14 70 A46 46 0 0 1 106 70" className="ts-gauge-track" />
      <motion.path
        d="M14 70 A46 46 0 0 1 106 70"
        className="ts-gauge-fill"
        animate={{ pathLength: [0.18, 0.82, 0.18] }}
        transition={loop(3.2)}
      />
      <motion.g
        style={{ originX: '60px', originY: '70px' }}
        animate={{ rotate: [-50, 50, -50] }}
        transition={loop(3.2)}
      >
        <line x1="60" y1="70" x2="60" y2="30" className="ts-needle" />
        <circle cx="60" cy="28" r="3.4" className="ts-needle-tip" />
      </motion.g>
      <circle cx="60" cy="70" r="5" className="ts-needle-hub" />
    </svg>
  )
}

/** Уведомления: колокольчик качается, расходятся пинг-кольца, падает «искра». */
function Bell() {
  return (
    <div className="ts-bell">
      {[0, 0.9].map((d, i) => (
        <motion.span
          key={i}
          className="ts-ping"
          initial={{ scale: 0.4, opacity: 0.7 }}
          animate={{ scale: 1.6, opacity: 0 }}
          transition={{ duration: 2, delay: d, repeat: Infinity, ease: 'easeOut' }}
        />
      ))}
      <motion.svg
        viewBox="0 0 24 24"
        className="ts-bell-icon"
        style={{ originX: '50%', originY: '12%' }}
        animate={{ rotate: [0, 13, -10, 8, -5, 0] }}
        transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut', repeatDelay: 0.5 }}
      >
        <path d="M6 9a6 6 0 0 1 12 0c0 7 2 8 2 8H4s2-1 2-8" />
        <path d="M10 21a2 2 0 0 0 4 0" />
      </motion.svg>
      <motion.span
        className="ts-bell-badge"
        animate={{ scale: [0, 1.2, 1], opacity: [0, 1, 1] }}
        transition={{ duration: 2.4, repeat: Infinity, ease: 'easeOut', times: [0, 0.2, 1] }}
      />
    </div>
  )
}

/** Нейро: входящий пузырь печатает, исходящий отвечает голосовой волной. */
function Neuro() {
  return (
    <div className="ts-neuro">
      <motion.div
        className="ts-bubble in"
        initial={{ opacity: 0, y: 10, scale: 0.9 }}
        animate={{ opacity: [0, 1, 1, 0], y: [10, 0, 0, 0], scale: [0.9, 1, 1, 1] }}
        transition={{ duration: 3.4, repeat: Infinity, ease: 'easeOut', times: [0, 0.15, 0.45, 0.55] }}
      >
        <span className="ts-dots">
          {[0, 0.18, 0.36].map((d, i) => (
            <motion.i key={i} animate={{ y: [0, -5, 0] }} transition={loop(0.9, d)} />
          ))}
        </span>
      </motion.div>
      <motion.div
        className="ts-bubble out"
        initial={{ opacity: 0, y: 10, scale: 0.9 }}
        animate={{ opacity: [0, 0, 1, 1], y: [10, 10, 0, 0], scale: [0.9, 0.9, 1, 1] }}
        transition={{ duration: 3.4, repeat: Infinity, ease: 'easeOut', times: [0, 0.5, 0.65, 1] }}
      >
        <span className="ts-wave">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <motion.i key={i} animate={{ scaleY: [0.35, 1, 0.35] }} transition={loop(0.85, i * 0.08)} />
          ))}
        </span>
      </motion.div>
    </div>
  )
}

/** Рефералка: импульс бежит по связи, у узлов лёгкое дыхание, искра «+7». */
function Friends() {
  return (
    <div className="ts-friends">
      <motion.span
        className="ts-node left"
        animate={{ scale: [1, 1.06, 1] }}
        transition={loop(2.2)}
      >
        K
      </motion.span>
      <div className="ts-link">
        <motion.span
          className="ts-pulse"
          animate={{ left: ['4%', '96%'], opacity: [0, 1, 1, 0] }}
          transition={{ duration: 1.9, repeat: Infinity, ease: 'easeInOut' }}
        />
      </div>
      <motion.span
        className="ts-node right"
        animate={{ scale: [1, 1.12, 1] }}
        transition={loop(1.9, 0.95)}
      >
        +
      </motion.span>
      <motion.span
        className="ts-spark"
        animate={{ y: [8, -10, 8], opacity: [0, 1, 0] }}
        transition={{ duration: 1.9, delay: 0.9, repeat: Infinity, ease: 'easeOut' }}
      >
        +7
      </motion.span>
    </div>
  )
}

/** Готово: галочка прорисовывается в золотом кольце с короткой вспышкой. */
function Done() {
  return (
    <div className="ts-done">
      <motion.span
        className="ts-done-glow"
        animate={{ scale: [0.7, 1.25, 0.7], opacity: [0.2, 0.5, 0.2] }}
        transition={loop(2.8)}
      />
      <svg viewBox="0 0 64 64" className="ts-check">
        <motion.circle
          cx="32"
          cy="32"
          r="26"
          className="ts-check-ring"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1.1, repeat: Infinity, repeatDelay: 1.6, ease: 'easeInOut' }}
        />
        <motion.path
          d="M20 33 l9 9 l16 -18"
          className="ts-check-mark"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: [0, 1] }}
          transition={{ duration: 0.55, delay: 0.55, repeat: Infinity, repeatDelay: 2.1, ease: 'easeOut' }}
        />
      </svg>
    </div>
  )
}

const SCENES: Record<SceneKind, () => JSX.Element> = {
  radar: Radar,
  feed: Feed,
  tools: Tools,
  bell: Bell,
  neuro: Neuro,
  friends: Friends,
  done: Done,
}

export default function TutorialScene({ kind }: { kind: SceneKind }) {
  const Scene = SCENES[kind] ?? Radar
  return (
    <motion.div
      className={`tut-scene ts-${kind}`}
      aria-hidden="true"
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
    >
      <Scene />
    </motion.div>
  )
}
