export type SceneKind = 'brief' | 'feed' | 'tools' | 'bell' | 'neuro' | 'friends' | 'done'

function Brief() {
  return (
    <div className="sc-tutorial-motion__brief">
      <strong>BRIEF / 01<br />LIVE JOBS</strong>
      <span>00:00:12:08</span>
    </div>
  )
}

function Feed() {
  return (
    <div className="sc-tutorial-motion__feed">
      {[0, 1, 2, 3].map((index) => (
        <div key={index} className={`sc-tutorial-motion__order-row sc-tutorial-motion__order-row--${index + 1}`}>
          <span className="sc-tutorial-motion__source-dot" />
          <span className="sc-tutorial-motion__order-copy">
            <i />
            <i />
          </span>
          <span className="sc-tutorial-motion__order-pill" />
        </div>
      ))}
    </div>
  )
}

function Gauge() {
  return (
    <div className="sc-tutorial-motion__gauge">
      <svg viewBox="0 0 120 82" role="presentation">
        <path d="M15 68 A45 45 0 0 1 105 68" className="sc-tutorial-motion__gauge-track" pathLength="1" />
        <path d="M15 68 A45 45 0 0 1 105 68" className="sc-tutorial-motion__gauge-value" pathLength="1" />
        <g className="sc-tutorial-motion__gauge-needle">
          <line x1="60" y1="68" x2="60" y2="27" />
          <circle cx="60" cy="25" r="3" />
        </g>
        <circle cx="60" cy="68" r="4.5" className="sc-tutorial-motion__gauge-hub" />
      </svg>
    </div>
  )
}

function Bell() {
  return (
    <div className="sc-tutorial-motion__bell">
      <span className="sc-tutorial-motion__bell-wave sc-tutorial-motion__bell-wave--one" />
      <span className="sc-tutorial-motion__bell-wave sc-tutorial-motion__bell-wave--two" />
      <svg viewBox="0 0 28 28" className="sc-tutorial-motion__bell-icon" role="presentation">
        <path d="M7 12a7 7 0 0 1 14 0c0 7 2.2 8.5 2.2 8.5H4.8S7 19 7 12Z" />
        <path d="M11.3 24a2.8 2.8 0 0 0 5.4 0" />
      </svg>
      <span className="sc-tutorial-motion__bell-badge" />
    </div>
  )
}

function Chat() {
  return (
    <div className="sc-tutorial-motion__chat">
      <div className="sc-tutorial-motion__chat-bubble sc-tutorial-motion__chat-bubble--assistant">
        <span className="sc-tutorial-motion__typing">
          <i />
          <i />
          <i />
        </span>
        <span className="sc-tutorial-motion__chat-lines">
          <i />
          <i />
        </span>
      </div>
      <div className="sc-tutorial-motion__chat-bubble sc-tutorial-motion__chat-bubble--user">
        <span className="sc-tutorial-motion__chat-lines">
          <i />
          <i />
        </span>
      </div>
    </div>
  )
}

function Integration() {
  return (
    <div className="sc-tutorial-motion__integration">
      <span className="sc-tutorial-motion__integration-card">
        <span className="sc-tutorial-motion__integration-avatar" />
        <span className="sc-tutorial-motion__integration-copy"><i /><i /></span>
      </span>
      <span className="sc-tutorial-motion__integration-link sc-tutorial-motion__integration-link--left"><i /></span>
      <span className="sc-tutorial-motion__integration-plus">+</span>
      <span className="sc-tutorial-motion__integration-link sc-tutorial-motion__integration-link--right"><i /></span>
      <span className="sc-tutorial-motion__integration-reward">
        <svg className="sc-tutorial-motion__integration-star" viewBox="0 0 24 24" role="presentation">
          <path d="m12 3 2.55 5.17L20.25 9l-4.13 4.02.98 5.68L12 16.02 6.9 18.7l.98-5.68L3.75 9l5.7-.83L12 3Z" />
        </svg>
      </span>
    </div>
  )
}

function Success() {
  return (
    <div className="sc-tutorial-motion__success">
      <span className="sc-tutorial-motion__success-spark sc-tutorial-motion__success-spark--one" />
      <span className="sc-tutorial-motion__success-spark sc-tutorial-motion__success-spark--two" />
      <span className="sc-tutorial-motion__success-spark sc-tutorial-motion__success-spark--three" />
      <svg viewBox="0 0 64 64" role="presentation">
        <circle cx="32" cy="32" r="25" className="sc-tutorial-motion__success-ring" pathLength="1" />
        <path d="M20 33.5 28.7 42 45 23.5" className="sc-tutorial-motion__success-check" pathLength="1" />
      </svg>
    </div>
  )
}

const SCENES: Record<SceneKind, () => JSX.Element> = {
  brief: Brief,
  feed: Feed,
  tools: Gauge,
  bell: Bell,
  neuro: Chat,
  friends: Integration,
  done: Success,
}

export default function TutorialScene({ kind }: { kind: SceneKind }) {
  const Scene = SCENES[kind] ?? Brief

  return (
    <div className={`tut-scene sc-tutorial-motion sc-tutorial-motion--${kind}`} aria-hidden="true">
      <span className="sc-tutorial-motion__highlight" />
      <div className="sc-tutorial-motion__stage">
        <Scene />
      </div>
    </div>
  )
}
