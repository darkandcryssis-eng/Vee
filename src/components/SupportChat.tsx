import { useEffect, useRef, useState } from 'react'
import Portal from '@/components/Portal'
import { fetchSupportThread, sendSupportMessage, type SupportMsg } from '@/lib/api'
import { IconShield, IconBolt } from '@/components/icons'
import { haptic } from '@/lib/telegram'
import { useStore } from '@/store/useStore'

function timeShort(ts: number): string {
  return new Date(ts).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' })
}

export default function SupportChat({ onClose }: { onClose: () => void }) {
  const [messages, setMessages] = useState<SupportMsg[]>([])
  const [loading, setLoading] = useState(true)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const bodyRef = useRef<HTMLDivElement>(null)
  const theme = useStore((s) => s.theme)

  const load = async () => {
    const list = await fetchSupportThread()
    setMessages(list)
    setLoading(false)
  }

  useEffect(() => {
    void load()
    // Лёгкий опрос — чтобы ответ оператора появлялся без перезахода.
    const id = window.setInterval(() => void load(), 8000)
    return () => window.clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    bodyRef.current?.scrollTo({ top: bodyRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages.length, loading])

  const send = async () => {
    const value = text.trim()
    if (!value || sending) return
    haptic('light')
    setSending(true)
    // Оптимистично показываем сообщение сразу.
    const optimistic: SupportMsg = { id: `tmp-${Date.now()}`, from: 'user', text: value, at: Date.now() }
    setMessages((prev) => [...prev, optimistic])
    setText('')
    const res = await sendSupportMessage(value)
    setSending(false)
    if (res.ok) {
      haptic('success')
      void load()
    } else {
      haptic('error')
      // Откатываем оптимистичное сообщение при ошибке.
      setMessages((prev) => prev.filter((m) => m.id !== optimistic.id))
      setText(value)
    }
  }

  return (
    <Portal>
      <div className={`modal-overlay theme-${theme}`} onClick={onClose}>
        <div className="modal modal-narrow support-modal" onClick={(e) => e.stopPropagation()}>
          <div className="modal-head">
            <div className="support-modal-head">
              <span className="support-modal-icon">
                <IconShield width={17} height={17} />
              </span>
              <div>
                <p className="kicker">ПОДДЕРЖКА KANTHUB</p>
                <h2 className="modal-title">Чат с поддержкой</h2>
              </div>
            </div>
            <button className="modal-x" onClick={onClose} aria-label="Закрыть">
              ✕
            </button>
          </div>

          <div className="support-chat-body" ref={bodyRef}>
            {loading ? (
              <div className="support-chat-loading">
                <span className="spinner" />
              </div>
            ) : messages.length === 0 ? (
              <div className="support-chat-empty">
                <IconShield width={22} height={22} />
                <b>Чем помочь?</b>
                <span>Напиши вопрос по приложению, оплате или работе — оператор ответит прямо здесь.</span>
              </div>
            ) : (
              messages.map((m) => (
                <div key={m.id} className={`support-msg ${m.from}`}>
                  <span className="support-msg-text">{m.text}</span>
                  <span className="support-msg-time">{timeShort(m.at)}</span>
                </div>
              ))
            )}
          </div>

          <div className="support-chat-input">
            <textarea
              placeholder="Опиши свой вопрос…"
              value={text}
              rows={1}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  void send()
                }
              }}
            />
            <button className="support-send" onClick={send} disabled={sending || !text.trim()} aria-label="Отправить">
              <IconBolt width={16} height={16} />
            </button>
          </div>
        </div>
      </div>
    </Portal>
  )
}
