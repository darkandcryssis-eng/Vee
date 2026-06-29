import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/**
 * Рендерит детей в document.body — вне стек-контекста .app-body (z-index: 2),
 * чтобы модалки/оверлеи перекрывали шапку и всё приложение на любом разрешении.
 */
export default function Portal({ children }: { children: ReactNode }) {
  const [el] = useState(() => document.createElement('div'))
  useEffect(() => {
    el.className = 'kant-portal'
    document.body.appendChild(el)
    return () => {
      document.body.removeChild(el)
    }
  }, [el])
  return createPortal(children, el)
}
