// Тонкая типизированная обёртка над Telegram.WebApp (SDK загружается в index.html).
// Все обращения безопасны вне Telegram (например, в обычном браузере при разработке).

export interface TelegramThemeParams {
  bg_color?: string
  text_color?: string
  hint_color?: string
  link_color?: string
  button_color?: string
  button_text_color?: string
  secondary_bg_color?: string
}

interface BiometricManager {
  isInited: boolean
  isBiometricAvailable: boolean
  isAccessGranted: boolean
  isAccessRequested: boolean
  biometricType?: 'finger' | 'face' | 'unknown'
  init: (cb?: () => void) => void
  requestAccess: (params: { reason?: string }, cb?: (granted: boolean) => void) => void
  authenticate: (params: { reason?: string }, cb?: (ok: boolean, token?: string) => void) => void
  updateBiometricToken: (token: string, cb?: (applied: boolean) => void) => void
  openSettings: () => void
}

interface HapticFeedback {
  impactOccurred: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void
  notificationOccurred: (type: 'error' | 'success' | 'warning') => void
  selectionChanged: () => void
}

export interface TelegramWebApp {
  initData: string
  initDataUnsafe: { user?: { id: number; username?: string; first_name?: string; photo_url?: string } }
  version: string
  platform: string
  colorScheme: 'light' | 'dark'
  themeParams: TelegramThemeParams
  isExpanded: boolean
  viewportHeight: number
  viewportStableHeight: number
  headerColor: string
  backgroundColor: string
  BackButton: { show: () => void; hide: () => void; onClick: (cb: () => void) => void; offClick: (cb: () => void) => void }
  HapticFeedback: HapticFeedback
  BiometricManager: BiometricManager
  ready: () => void
  expand: () => void
  close: () => void
  openLink: (url: string, options?: { try_instant_view?: boolean }) => void
  openTelegramLink: (url: string) => void
  setHeaderColor: (color: string) => void
  setBackgroundColor: (color: string) => void
  showAlert: (message: string, cb?: () => void) => void
  showConfirm: (message: string, cb?: (ok: boolean) => void) => void
  enableClosingConfirmation: () => void
  disableVerticalSwipes?: () => void
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp }
  }
}

export function getWebApp(): TelegramWebApp | undefined {
  return typeof window !== 'undefined' ? window.Telegram?.WebApp : undefined
}

export function isInsideTelegram(): boolean {
  const wa = getWebApp()
  return !!wa && typeof wa.initData === 'string' && wa.initData.length > 0
}

export function getInitData(): string {
  return getWebApp()?.initData ?? ''
}

/** Готовит viewport: разворачивает на весь экран, фиксирует закрытие и тему. */
export function initTelegramUi() {
  const wa = getWebApp()
  if (!wa) return
  try {
    wa.ready()
    wa.expand()
    wa.disableVerticalSwipes?.()
    wa.enableClosingConfirmation()
    wa.setHeaderColor('#08070d')
    wa.setBackgroundColor('#08070d')
  } catch {
    // вне Telegram — игнорируем
  }
}

export function haptic(kind: 'light' | 'medium' | 'heavy' | 'success' | 'warning' | 'error' | 'select' = 'light') {
  const hf = getWebApp()?.HapticFeedback
  if (!hf) return
  try {
    if (kind === 'success' || kind === 'warning' || kind === 'error') hf.notificationOccurred(kind)
    else if (kind === 'select') hf.selectionChanged()
    else hf.impactOccurred(kind)
  } catch {
    // нет поддержки
  }
}

/** Открыть внешнюю ссылку правильным способом: t.me — внутри Telegram, остальное — во внешнем браузере. */
export function openLink(url: string) {
  if (!url || !/^https?:\/\//.test(url)) return
  const wa = getWebApp()
  if (wa) {
    if (/^https?:\/\/(t\.me|telegram\.me)\//i.test(url)) wa.openTelegramLink(url)
    else wa.openLink(url)
    return
  }
  window.open(url, '_blank', 'noopener,noreferrer')
}

export function showAlert(message: string) {
  const wa = getWebApp()
  if (wa) wa.showAlert(message)
  else if (typeof window !== 'undefined') window.alert(message)
}

export function getBiometric(): BiometricManager | undefined {
  return getWebApp()?.BiometricManager
}

export function biometricAvailable(): boolean {
  const bm = getBiometric()
  return !!bm
}

function initBiometric(bm: BiometricManager): Promise<void> {
  return new Promise((resolve) => {
    if (bm.isInited) return resolve()
    try {
      bm.init(() => resolve())
    } catch {
      resolve()
    }
    setTimeout(resolve, 1500)
  })
}

/** Включает биометрию: запрашивает доступ и сохраняет PIN в защищённом хранилище Telegram. */
export async function enableBiometricWithPin(pin: string): Promise<boolean> {
  const bm = getBiometric()
  if (!bm) return false
  await initBiometric(bm)
  if (!bm.isBiometricAvailable) return false
  const granted = await new Promise<boolean>((resolve) => {
    if (bm.isAccessGranted) return resolve(true)
    bm.requestAccess({ reason: 'Быстрый вход в KantHUB по биометрии' }, (ok) => resolve(ok))
  })
  if (!granted) return false
  return new Promise<boolean>((resolve) => {
    try {
      bm.updateBiometricToken(pin, (applied) => resolve(applied))
    } catch {
      resolve(false)
    }
  })
}

/** Аутентификация по биометрии: возвращает сохранённый PIN-токен либо null. */
export async function authenticateBiometric(): Promise<string | null> {
  const bm = getBiometric()
  if (!bm) return null
  await initBiometric(bm)
  if (!bm.isBiometricAvailable) return null
  return new Promise<string | null>((resolve) => {
    try {
      bm.authenticate({ reason: 'Вход в KantHUB' }, (ok, token) => resolve(ok && token ? token : null))
    } catch {
      resolve(null)
    }
  })
}

let backButtonHandler: (() => void) | null = null

/** Управляет нативной кнопкой «Назад» Telegram. visible=false скрывает её. */
export function setBackButton(visible: boolean, onClick?: () => void) {
  const wa = getWebApp()
  if (!wa?.BackButton) return
  try {
    if (backButtonHandler) {
      wa.BackButton.offClick(backButtonHandler)
      backButtonHandler = null
    }
    if (visible && onClick) {
      backButtonHandler = onClick
      wa.BackButton.onClick(onClick)
      wa.BackButton.show()
    } else {
      wa.BackButton.hide()
    }
  } catch {
    // вне Telegram — игнорируем
  }
}

/** Поделиться заказом в Telegram (переслать ссылку в чат). */
export function shareToTelegram(url: string, text = '') {
  if (!url) return
  const share = `https://t.me/share/url?url=${encodeURIComponent(url)}${text ? `&text=${encodeURIComponent(text)}` : ''}`
  const wa = getWebApp()
  if (wa) wa.openTelegramLink(share)
  else window.open(share, '_blank', 'noopener,noreferrer')
}
