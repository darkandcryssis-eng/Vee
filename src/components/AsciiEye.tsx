import { useEffect, useRef } from 'react'

/**
 * Живой ASCII-глаз — брендовый motion-центр Scout.
 * Рендерится в <pre> монофоном; зрачок сканирует поле, периодически моргает.
 * Пишем прямо в textContent (без ре-рендеров React) — дёшево для Telegram-webview.
 * Уважает prefers-reduced-motion: показывает статичный кадр.
 */

const ROWS = 7
const COLS = 23
const CX = (COLS - 1) / 2
const CY = (ROWS - 1) / 2

// Символ по расстоянию от зрачка: ядро → радужка → зерно поля.
function glyph(dist: number): string {
  if (dist < 1.15) return '◉' // ◉ ядро зрачка
  if (dist < 2.2) return '█' // █ радужка
  if (dist < 3.4) return '·' // · мягкое поле
  return ' '
}

function renderFrame(px: number, py: number, lid: number): string {
  const rows: string[] = []
  for (let r = 0; r < ROWS; r++) {
    // lid: 0 — открыт, 1 — закрыт. Верхнее/нижнее веко «съедают» крайние строки.
    const lidReach = lid * (CY + 0.6)
    const closedTop = r < CY - (CY - lidReach)
    const closedBottom = r > CY + (CY - lidReach)
    if (lid > 0.06 && (closedTop || closedBottom)) {
      rows.push(' '.repeat(COLS))
      continue
    }
    if (lid > 0.82 && r === Math.round(CY)) {
      // почти закрыт — тонкая линия
      rows.push('─'.repeat(COLS)) // ─
      continue
    }
    let line = ''
    for (let c = 0; c < COLS; c++) {
      const dx = (c - px) * 0.62 // ячейки уже, чем выше → сжимаем по X
      const dy = r - py
      line += glyph(Math.hypot(dx, dy))
    }
    rows.push(line)
  }
  return rows.join('\n')
}

export default function AsciiEye({ className = '' }: { className?: string }) {
  const ref = useRef<HTMLPreElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const reduce =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reduce) {
      el.textContent = renderFrame(CX, CY, 0)
      return
    }

    let raf = 0
    const start = performance.now()
    let nextBlink = 2200 + Math.random() * 2600
    let blinkStart = -1

    const loop = (now: number) => {
      const t = now - start
      // Плавный «взгляд»: сумма двух синусов даёт живое, неповторяющееся движение.
      const px = CX + Math.sin(t / 1100) * (CX * 0.34) + Math.sin(t / 430) * (CX * 0.08)
      const py = CY + Math.sin(t / 1700) * (CY * 0.28)

      let lid = 0
      if (blinkStart < 0 && t > nextBlink) blinkStart = t
      if (blinkStart >= 0) {
        const bt = t - blinkStart
        const dur = 190
        // 0→1→0 треугольником: закрыл и открыл
        lid = bt < dur / 2 ? bt / (dur / 2) : Math.max(0, 1 - (bt - dur / 2) / (dur / 2))
        if (bt > dur) {
          blinkStart = -1
          nextBlink = t + 2400 + Math.random() * 3200
        }
      }
      el.textContent = renderFrame(px, py, lid)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [])

  return <pre ref={ref} className={`ascii-eye ${className}`.trim()} aria-hidden="true" />
}
