import { useEffect, useRef, useState } from 'react'
import Portal from '@/components/Portal'
import {
  fetchSupportThread,
  sendSupportMessageWithAttachments,
  type SupportAttachment,
  type SupportMsg,
} from '@/lib/api'
import { IconMessage, IconArrowUp, IconPlus, IconTrash } from '@/components/icons'
import { haptic } from '@/lib/telegram'
import { useStore } from '@/store/useStore'
import { IconButton } from '@/components/ui'
import useDialogFocus from '@/hooks/useDialogFocus'

type PendingAttachment = SupportAttachment & { dataUrl: string }

function timeShort(ts: number): string {
  return new Date(ts).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' })
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

function AttachmentView({ attachment }: { attachment: SupportAttachment }) {
  const isImage = attachment.mime.startsWith('image/')
  const isVideo = attachment.mime.startsWith('video/')
  const isAudio = attachment.mime.startsWith('audio/')

  if (isImage) {
    return <img className="sc-support__att-img" src={attachment.url} alt={attachment.name} loading="lazy" />
  }
  if (isVideo) {
    return <video className="sc-support__att-video" src={attachment.url} controls playsInline />
  }
  if (isAudio) {
    return <audio className="sc-support__att-audio" src={attachment.url} controls />
  }
  return (
    <a className="sc-support__att-file" href={attachment.url} target="_blank" rel="noreferrer">
      {attachment.name}
    </a>
  )
}

export default function SupportChat({ onClose }: { onClose: () => void }) {
  const [messages, setMessages] = useState<SupportMsg[]>([])
  const [loading, setLoading] = useState(true)
  const [text, setText] = useState('')
  const [attachments, setAttachments] = useState<PendingAttachment[]>([])
  const [sending, setSending] = useState(false)
  const bodyRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const theme = useStore((s) => s.theme)
  const notify = useStore((s) => s.notify)
  const dialogRef = useDialogFocus<HTMLDivElement>(true, onClose)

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
    if ((!value && attachments.length === 0) || sending) return
    haptic('light')
    setSending(true)
    // Оптимистично показываем сообщение сразу.
    const optimistic: SupportMsg = {
      id: `tmp-${Date.now()}`,
      from: 'user',
      text: value,
      at: Date.now(),
      attachments: attachments.map((item) => ({
        id: item.id,
        name: item.name,
        mime: item.mime,
        size: item.size,
        url: item.url,
      })),
    }
    const payload = attachments.map((item) => ({ name: item.name, mime: item.mime, dataUrl: item.dataUrl }))
    setMessages((prev) => [...prev, optimistic])
    setText('')
    setAttachments([])
    const res = await sendSupportMessageWithAttachments(value, payload)
    setSending(false)
    if (res.ok) {
      haptic('success')
      void load()
    } else {
      haptic('error')
      // Откатываем оптимистичное сообщение при ошибке.
      setMessages((prev) => prev.filter((m) => m.id !== optimistic.id))
      setText(value)
      setAttachments(attachments)
    }
  }

  const pickFiles = async (files: FileList | null) => {
    if (!files?.length) return
    const next: PendingAttachment[] = []
    for (const file of Array.from(files).slice(0, 4 - attachments.length)) {
      if (file.size > 5 * 1024 * 1024) {
        notify('Файл больше 5 МБ не прикреплён', 'warn')
        continue
      }
      try {
        const dataUrl = await readFileAsDataUrl(file)
        next.push({
          id: `local-${Date.now()}-${Math.random().toString(36).slice(2)}`,
          name: file.name,
          mime: file.type || 'application/octet-stream',
          size: file.size,
          url: dataUrl,
          dataUrl,
        })
      } catch {
        notify('Не удалось прочитать файл', 'warn')
      }
    }
    setAttachments((prev) => [...prev, ...next].slice(0, 4))
    if (fileRef.current) fileRef.current.value = ''
  }

  return (
    <Portal>
      <div className={`sc-support-overlay theme-${theme}`} onClick={onClose}>
        <div
          ref={dialogRef}
          className="sc-support"
          role="dialog"
          aria-modal="true"
          aria-label="Чат с поддержкой"
          tabIndex={-1}
          onClick={(e) => e.stopPropagation()}
        >
          <header className="sc-support__head">
            <span className="sc-support__head-icon">
              <IconMessage width={18} height={18} />
            </span>
            <div className="sc-support__head-text">
              <b>Чат с поддержкой</b>
              <span>Поддержка Scout — оператор ответит прямо здесь</span>
            </div>
            <IconButton size="sm" label="Закрыть" onClick={onClose}>
              ✕
            </IconButton>
          </header>

          <div className="sc-support__body" ref={bodyRef}>
            {loading ? (
              <div className="sc-support__loading" aria-label="Загрузка">
                <span />
                <span />
                <span />
              </div>
            ) : messages.length === 0 ? (
              <div className="sc-support__empty">
                <span className="sc-support__empty-icon">
                  <IconMessage width={22} height={22} />
                </span>
                <b>Чем помочь?</b>
                <span>Напиши вопрос по приложению, оплате или работе — оператор ответит прямо здесь.</span>
              </div>
            ) : (
              messages.map((m) => (
                <div key={m.id} className={`sc-support__msg ${m.from === 'user' ? 'is-user' : 'is-op'}`}>
                  {m.text && <span className="sc-support__msg-text">{m.text}</span>}
                  {!!m.attachments?.length && (
                    <div className="sc-support__atts">
                      {m.attachments.map((attachment) => (
                        <AttachmentView key={attachment.id} attachment={attachment} />
                      ))}
                    </div>
                  )}
                  <span className="sc-support__msg-time">{timeShort(m.at)}</span>
                </div>
              ))
            )}
          </div>

          {attachments.length > 0 && (
            <div className="sc-support__pending">
              {attachments.map((attachment) => (
                <div key={attachment.id} className="sc-support__pending-file">
                  <span>{attachment.name}</span>
                  <button
                    type="button"
                    onClick={() => setAttachments((prev) => prev.filter((item) => item.id !== attachment.id))}
                    aria-label="Убрать файл"
                  >
                    <IconTrash width={13} height={13} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="sc-support__bar">
            <input
              ref={fileRef}
              type="file"
              accept="image/*,video/*,audio/*,application/pdf"
              multiple
              className="sc-support__file-input"
              onChange={(event) => void pickFiles(event.target.files)}
            />
            <IconButton
              label="Прикрепить файл"
              onClick={() => fileRef.current?.click()}
              disabled={sending || attachments.length >= 4}
            >
              <IconPlus width={16} height={16} />
            </IconButton>
            <textarea
              className="sc-support__input"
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
            <button
              type="button"
              className="sc-support__send"
              onClick={send}
              disabled={sending || (!text.trim() && attachments.length === 0)}
              aria-label="Отправить"
            >
              <IconArrowUp width={16} height={16} />
            </button>
          </div>
        </div>
      </div>
    </Portal>
  )
}
