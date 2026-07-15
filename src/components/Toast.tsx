import { useEffect, useState } from 'react'
import { useStore } from '@/store/useStore'

const EXIT_MS = 220 // синхронизировано с @keyframes sc-toast-out в scout-ui.css

export default function Toast() {
  const toast = useStore((s) => s.toast)
  const clearToast = useStore((s) => s.clearToast)
  const [leaving, setLeaving] = useState(false)

  useEffect(() => {
    if (!toast) return
    setLeaving(false)
    const dur = toast.kind === 'ban' ? 6000 : 3200
    // Плавный уход: сначала помечаем leaving (запускается exit-анимация),
    // затем чистим стор, чтобы размонтировать элемент после анимации.
    const enter = window.setTimeout(() => setLeaving(true), dur - EXIT_MS)
    const exit = window.setTimeout(clearToast, dur)
    return () => {
      window.clearTimeout(enter)
      window.clearTimeout(exit)
    }
  }, [toast, clearToast])

  if (!toast) return null
  return (
    <div className="toast-wrap">
      <div className={`toast ${toast.kind} ${leaving ? 'is-leaving' : ''}`} key={toast.id}>
        <span className="toast-dot" />
        {toast.text}
      </div>
    </div>
  )
}
