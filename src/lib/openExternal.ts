import type { MouseEvent } from 'react'
import { openLink } from '@/lib/telegram'

/** Открыть ссылку правильным для Telegram способом (t.me — внутри, прочее — во внешнем браузере). */
export function openExternal(url: string) {
  openLink(url)
}

/** onClick для <a>/<button>: перехватывает переход и открывает точный URL заказа. */
export function handleExternalClick(url: string) {
  return (event: MouseEvent) => {
    event.preventDefault()
    event.stopPropagation()
    openExternal(url)
  }
}
