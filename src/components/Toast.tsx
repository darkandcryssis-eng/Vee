import { useEffect } from 'react'
import { useStore } from '@/store/useStore'

export default function Toast() {
  const toast = useStore((s) => s.toast)
  const clearToast = useStore((s) => s.clearToast)

  useEffect(() => {
    if (!toast) return
    const dur = toast.kind === 'ban' ? 6000 : 3200
    const t = setTimeout(clearToast, dur)
    return () => clearTimeout(t)
  }, [toast, clearToast])

  if (!toast) return null
  return (
    <div className="toast-wrap">
      <div className={`toast ${toast.kind}`} key={toast.id}>
        <span className="toast-dot" />
        {toast.text}
      </div>
    </div>
  )
}
