import { motion } from 'framer-motion'
import { IconBolt } from '@/components/icons'
import { staggerContainer, staggerItem } from '@/lib/motion'

const TOOLS = [
  { n: '01', title: 'СУБ\nТИТРЫ', desc: 'Авто-субтитры под Reels' },
  { n: '02', title: 'PREMIERE\nTOOLS', desc: 'Пресеты и расширения' },
  { n: '03', title: 'МЕТКИ\nБИТЫ', desc: 'Маркеры под музыку' },
  { n: '04', title: 'AUDIO\nPACK', desc: 'Звуки и SFX-библиотека' },
  { n: '05', title: 'VIDEO\nPACK', desc: 'Футажи и оверлеи' },
  { n: '06', title: 'ЗАГРУЗКА\nВИДЕО', desc: 'Скачивание исходников' },
  { n: '07', title: 'УДАЛЕНИЕ\nФОНА', desc: 'AI rotoscoping' },
  { n: '08', title: 'AI\nENHANCE', desc: 'Апскейл и шумодав' },
  { n: '09', title: 'STICK\nEDITOR', desc: 'Стикеры и подписи' },
  { n: '10', title: 'TIKTOK\nUPLOAD', desc: 'Прямая выгрузка' },
]

export default function ToolsScreen() {
  return (
    <div className="screen tools-screen">
      <div className="tools-head glow-bg">
        <p className="kicker">KANT SYSTEM</p>
        <h1 className="display-title">
          Инструменты<em>workspace</em>
        </h1>
      </div>
      <motion.div className="tools-grid" variants={staggerContainer} initial="initial" animate="animate">
        {TOOLS.map((t, i) => (
          <motion.button
            key={t.n}
            className={`tool-card ${i === 0 ? 'big' : ''} ${i === 4 ? 'big' : ''}`}
            variants={staggerItem}
            whileHover={{ y: -3 }}
            whileTap={{ scale: 0.98 }}
          >
            <span className="tool-num">{t.n}</span>
            <div className="tool-orb">
              <span className="tool-orb-inner" />
            </div>
            <div className="tool-info">
              <span className="tool-title">{t.title}</span>
              <span className="tool-desc">{t.desc}</span>
            </div>
            <span className="tool-go">
              <IconBolt width={14} height={14} />
            </span>
          </motion.button>
        ))}
      </motion.div>
    </div>
  )
}
