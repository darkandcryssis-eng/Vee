import { type CSSProperties, useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useStore } from '@/store/useStore'
import type { Order } from '@/data/catalog'
import TitleBar from '@/components/TitleBar'
import Toast from '@/components/Toast'
import Onboarding from '@/screens/Onboarding'
import OrdersScreen from '@/screens/Orders'
import SavedScreen from '@/screens/Saved'
import AnalyticsScreen from '@/screens/Analytics'
import ArenaScreen from '@/screens/Arena'
import MarketScreen from '@/screens/Market'
import BloggersScreen from '@/screens/Bloggers'
import NeuroScreen from '@/screens/Neuro'
import ProfileScreen from '@/screens/Profile'
import AdminScreen from '@/screens/Admin'
import Lock from '@/screens/Lock'
import Paywall from '@/screens/Paywall'
import Tutorial from '@/screens/Tutorial'
import ResponseModal from '@/components/ResponseModal'
import EditionsBackground from '@/components/EditionsBackground'
import { parseLiveOrders } from '@/lib/liveBackend'
import { authInit, type SecurityState, type SubscriptionState } from '@/lib/api'
import { initTelegramUi, setBackButton } from '@/lib/telegram'
import { screenTransition } from '@/lib/motion'
import './styles/chrome.css'
import './styles/app.css'
import './styles/renaissance.css'
import './styles/screens.css'
import './styles/lock.css'
import './styles/mobile.css'

type AuthStage = 'init' | 'error' | 'setup' | 'verify' | 'ready'

/** Контрастный цвет текста для акцента: тёмный на светлом акценте, белый на тёмном. */
function accentInk(hex: string): string {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return '#ffffff'
  let h = m[1]
  if (h.length === 3) h = h.split('').map((c) => c + c).join('')
  const r = parseInt(h.slice(0, 2), 16)
  const g = parseInt(h.slice(2, 4), 16)
  const b = parseInt(h.slice(4, 6), 16)
  // Перцептивная яркость; светлый акцент (напр. белый) → тёмный текст.
  const luminance = 0.299 * r + 0.587 * g + 0.114 * b
  return luminance > 165 ? '#0b0b12' : '#ffffff'
}

async function withTimeout<T>(promise: Promise<T> | undefined, timeoutMs: number): Promise<T | undefined> {
  if (!promise) return undefined
  let timer: number | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<undefined>((resolve) => {
        timer = window.setTimeout(() => resolve(undefined), timeoutMs)
      }),
    ])
  } finally {
    if (timer) window.clearTimeout(timer)
  }
}

export default function App() {
  const onboarded = useStore((s) => s.onboarded)
  const screen = useStore((s) => s.screen)
  const setScreen = useStore((s) => s.setScreen)
  const registerDailyActivity = useStore((s) => s.registerDailyActivity)
  const registerLaunch = useStore((s) => s.registerLaunch)
  const addActiveTime = useStore((s) => s.addActiveTime)
  const tutorialSeen = useStore((s) => s.tutorialSeen)
  const setTutorialSeen = useStore((s) => s.setTutorialSeen)
  const setDiscoveredOrders = useStore((s) => s.setDiscoveredOrders)
  const setOrdersSyncState = useStore((s) => s.setOrdersSyncState)
  const connectTelegram = useStore((s) => s.connectTelegram)
  const accentColor = useStore((s) => s.accentColor)
  const appOpacity = useStore((s) => s.appOpacity)
  const theme = useStore((s) => s.theme)
  const [respondOrder, setRespondOrder] = useState<Order | null>(null)
  const [skipPaywall, setSkipPaywall] = useState(false)

  const [stage, setStage] = useState<AuthStage>('init')
  const [security, setSecurity] = useState<SecurityState | null>(null)
  const [subscription, setSubscription] = useState<SubscriptionState | null>(null)
  const [authError, setAuthError] = useState('')
  const isAdmin = !!subscription?.owner

  const themeStyle = useMemo(() => {
    const bgOpacity = Math.min(1, Math.max(0, appOpacity))
    return {
      '--accent': accentColor,
      '--accent-2': accentColor,
      '--accent-soft': `${accentColor}29`,
      '--accent-glow': `${accentColor}73`,
      '--accent-ink': accentInk(accentColor),
      '--bg-opacity': bgOpacity,
      '--bg-lines-opacity': bgOpacity * 0.92,
      '--bg-grid-opacity': bgOpacity * 0.34,
      '--bg-shade-top': 0.9 - bgOpacity * 0.24,
      '--bg-shade-bottom': 0.94 - bgOpacity * 0.16,
    } as CSSProperties
  }, [accentColor, appOpacity])

  // 1) Инициализация Telegram + первый фактор (подпись initData).
  const runAuth = async () => {
    setStage('init')
    setAuthError('')
    const result = await authInit()
    if (!result.ok || !result.user || !result.security) {
      setAuthError(
        result.error === 'invalid_init_data' || result.error === 'bad_signature'
          ? 'Не удалось подтвердить Telegram. Открой KantHUB через кнопку в боте.'
          : 'Сервер KantHUB недоступен. Проверь соединение и попробуй снова.',
      )
      setStage('error')
      return
    }
    connectTelegram({
      telegramId: result.user.telegramId,
      username: result.user.username,
      firstName: result.user.firstName,
      avatarUrl: result.user.avatarUrl,
    })
    setSecurity(result.security)
    setSubscription(result.subscription ?? null)
    setStage(result.security.pinSet ? 'verify' : 'setup')
  }

  useEffect(() => {
    initTelegramUi()
    // Dev/QA: открыть KantHUB с ?tutorial — сбрасывает «обучение пройдено» и снова
    // показывает экран обучения. Прод не затрагивается без параметра.
    try {
      const params = new URLSearchParams(window.location.search)
      if (params.has('tutorial')) setTutorialSeen(false)
    } catch {
      /* нет window.location — игнорируем */
    }
    void runAuth()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const onUnlocked = (nextSecurity: SecurityState) => {
    setSecurity(nextSecurity)
    setStage('ready')
  }

  useEffect(() => {
    if (stage === 'ready' && onboarded) registerDailyActivity()
  }, [stage, onboarded, registerDailyActivity])

  // Считаем «открытие» приложения — один запуск за сессию (для блока «Запуски» в профиле).
  useEffect(() => {
    if (stage === 'ready' && onboarded) registerLaunch()
  }, [stage, onboarded, registerLaunch])

  // Учёт активного времени в приложении (для аналитики). Считаем только пока вкладка видима.
  useEffect(() => {
    if (stage !== 'ready' || !onboarded) return
    let last = Date.now()
    const flush = () => {
      if (document.visibilityState === 'visible') {
        addActiveTime(Date.now() - last)
      }
      last = Date.now()
    }
    const timer = window.setInterval(flush, 20000)
    document.addEventListener('visibilitychange', flush)
    return () => {
      flush()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', flush)
    }
  }, [stage, onboarded, addActiveTime])

  // Нативная кнопка «Назад» Telegram: закрывает модалку или возвращает на ленту заказов.
  useEffect(() => {
    if (stage !== 'ready' || !onboarded) {
      setBackButton(false)
      return
    }
    if (respondOrder) {
      setBackButton(true, () => setRespondOrder(null))
    } else if (screen !== 'orders') {
      setBackButton(true, () => setScreen('orders'))
    } else {
      setBackButton(false)
    }
  }, [stage, onboarded, respondOrder, screen, setScreen])

  // 2) Живая лента заказов — только после полной аутентификации и онбординга.
  useEffect(() => {
    if (stage !== 'ready' || !onboarded) return
    if (subscription?.required && !subscription.active) return // нет подписки — ленту не тянем

    let cancelled = false
    const syncOrders = async () => {
      setOrdersSyncState('syncing', 'Сканируем источники')
      const parsed = await withTimeout(parseLiveOrders(), 40000)
      if (cancelled) return
      if (parsed?.length) {
        setDiscoveredOrders(parsed)
        setOrdersSyncState('ok')
      } else {
        setOrdersSyncState('empty', 'Источники временно не отдали новых заказов. Лента не блокируется.')
      }
    }

    syncOrders().catch(() => {
      if (!cancelled) setOrdersSyncState('error', 'Не удалось обновить источники. Попробуй ещё раз.')
    })
    const timer = window.setInterval(() => {
      syncOrders().catch(() => {
        if (!cancelled) setOrdersSyncState('error', 'Не удалось обновить источники. Попробуй ещё раз.')
      })
    }, 45000)

    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [stage, onboarded, setDiscoveredOrders, setOrdersSyncState, subscription])
  const Background = (
    <div className="app-bg-static" aria-hidden="true">
      <EditionsBackground accent={accentColor} />
      <div className="app-ren-ambient" />
      <div className="app-bg-glow" />
      <div className="app-vignette" />
      <div className="app-grain" />
    </div>
  )

  // ---- Экран загрузки / ошибки авторизации ----
  if (stage === 'init') {
    return (
      <div className={`app theme-${theme}`} style={themeStyle}>
        {Background}
        <div className="app-boot">
          <div className="app-boot-logo">K</div>
          <span className="spinner" />
          <p>Подключаем KantHUB…</p>
        </div>
      </div>
    )
  }

  if (stage === 'error') {
    return (
      <div className={`app theme-${theme}`} style={themeStyle}>
        {Background}
        <div className="app-boot">
          <div className="app-boot-logo">K</div>
          <p className="app-boot-error">{authError}</p>
          <button className="btn-primary" onClick={() => void runAuth()}>
            Повторить
          </button>
        </div>
        <Toast />
      </div>
    )
  }

  // ---- Второй фактор: установка/проверка PIN ----
  if ((stage === 'setup' || stage === 'verify') && security) {
    return (
      <div className={`app theme-${theme}`} style={themeStyle}>
        {Background}
        <Lock mode={stage === 'setup' ? 'setup' : 'verify'} security={security} onUnlocked={onUnlocked} />
        <Toast />
      </div>
    )
  }

  // ---- Онбординг ----
  if (!onboarded) {
    return (
      <div className={`app theme-${theme}`} style={themeStyle}>
        {Background}
        <Onboarding />
        <Toast />
      </div>
    )
  }

  // ---- Пейволл: нет активной подписки. Владельцу показываем всегда (для проверки), но даём пройти. ----
  const showPaywall =
    subscription?.required && ((!subscription.active && !skipPaywall) || (subscription.owner && !skipPaywall))
  if (showPaywall && subscription) {
    return (
      <div className={`app theme-${theme}`} style={themeStyle}>
        {Background}
        <Paywall
          subscription={subscription}
          owner={subscription.owner}
          onSkip={() => setSkipPaywall(true)}
          onActivated={(next) => setSubscription(next)}
        />
        <Toast />
      </div>
    )
  }

  // ---- Стартовое обучение после получения доступа (один раз) ----
  if (!tutorialSeen) {
    return (
      <div className={`app theme-${theme}`} style={themeStyle}>
        {Background}
        <Tutorial subscription={subscription} onDone={() => setTutorialSeen(true)} />
        <Toast />
      </div>
    )
  }

  // ---- Основное приложение ----
  return (
    <div className={`app theme-${theme}`} style={themeStyle}>
      {Background}
      <TitleBar isAdmin={isAdmin} />
      <main className="app-body">
        <AnimatePresence mode="wait">
          <motion.div
            key={screen}
            initial={screenTransition.initial}
            animate={screenTransition.animate}
            exit={screenTransition.exit}
            transition={screenTransition.transition}
          >
            {screen === 'orders' && <OrdersScreen onRespond={setRespondOrder} />}
            {screen === 'saved' && <SavedScreen onRespond={setRespondOrder} />}
            {screen === 'market' && <MarketScreen />}
            {screen === 'bloggers' && <BloggersScreen />}
            {screen === 'neuro' && <NeuroScreen />}
            {screen === 'analytics' && <AnalyticsScreen />}
            {screen === 'arena' && <ArenaScreen />}
            {screen === 'profile' && <ProfileScreen />}
            {screen === 'admin' && isAdmin && <AdminScreen />}
          </motion.div>
        </AnimatePresence>
      </main>
      {respondOrder && (
        <ResponseModal
          order={respondOrder}
          canNeuro={!!subscription?.neuro}
          proUrl={subscription?.proUrl ?? ''}
          onClose={() => setRespondOrder(null)}
        />
      )}
      <Toast />
    </div>
  )
}
