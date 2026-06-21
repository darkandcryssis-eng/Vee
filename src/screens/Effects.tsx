import { useState } from 'react'
import { motion } from 'framer-motion'
import { staggerContainer, staggerItem } from '@/lib/motion'

const CATS = [
  { n: '01', name: 'CC' },
  { n: '02', name: 'EFFECTS' },
  { n: '03', name: 'SHAKES' },
  { n: '04', name: 'ONE FRAMES' },
  { n: '05', name: 'TRANSITIONS' },
]

export default function EffectsScreen() {
  const [editor, setEditor] = useState<'AE' | 'PR'>('AE')
  const [cat, setCat] = useState('01')
  const items = Array.from({ length: 9 }, (_, i) => i + 1)

  return (
    <div className="screen effects-screen">
      <div className="fx-head glow-bg">
        <div>
          <p className="kicker">KANT FX</p>
          <h1 className="display-title">
            Эффекты<em>workspace</em>
          </h1>
        </div>
        <div className="fx-toggle">
          <button className={editor === 'AE' ? 'on' : ''} onClick={() => setEditor('AE')}>
            AE
          </button>
          <button className={editor === 'PR' ? 'on' : ''} onClick={() => setEditor('PR')}>
            PR
          </button>
        </div>
      </div>

      <div className="fx-body">
        <div className="fx-cats">
          {CATS.map((c) => (
            <button key={c.n} className={`fx-cat ${cat === c.n ? 'on' : ''}`} onClick={() => setCat(c.n)}>
              <span className="fx-cat-num">{c.n}</span>
              <span className="fx-cat-name">{c.name}</span>
              <span className="fx-cat-orb" />
            </button>
          ))}
        </div>
        <motion.div
          className="fx-grid"
          variants={staggerContainer}
          initial="initial"
          animate="animate"
          key={`${editor}-${cat}`}
        >
          {items.map((i) => (
            <motion.button key={i} className="fx-item" variants={staggerItem} whileHover={{ y: -2 }}>
              <div className="fx-thumb">
                <span className="fx-play">▶</span>
              </div>
              <span className="fx-label">
                {editor} · CC {i}
              </span>
            </motion.button>
          ))}
        </motion.div>
      </div>
    </div>
  )
}
