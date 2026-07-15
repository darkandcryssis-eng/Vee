import { type CSSProperties, lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useStore } from '@/store/useStore'
import type { Order } from '@/data/catalog'
import TitleBar from '@/components/TitleBar'
import Toast from '@/components/Toast'
import AsciiEye from '@/components/AsciiEye'
import GradualBlur from '@/components/GradualBlur'
import SoftHardwareBackdrop from '@/components/SoftHardwareBackdrop'
import OrdersScreen from '@/screens/Orders'
import { parseLiveOrders } from '@/lib/liveBackend'
import { authInit, type SubscriptionState } from '@/lib/api'
import { APP_BRAND } from '@/lib/brand'
import { initTelegramUi, setBackButton } from '@/lib/telegram'
import { screenTransition } from '@/lib/motion'
import { normalizeScoutMatchProfile } from '@/lib/scoutMatch'
import './styles/chrome.css'
import './styles/app.css'
import './styles/screens.css'
import './styles/mobile.css'
import './styles/premium.css'
// Scout premium design system — загружается ПОСЛЕДНЕЙ,
// переопределяет цвета/шрифты/радиусы/тени легаси-стилей.
import './styles/tokens.css'
import './styles/scout-ui.css'
// Fresh editorial visual system. Loaded last and independent from legacy styling.
// Настоящая тёмная тема — перекрывает светлый editorial-слой через .app.theme-dark.
import './styles/fonts-ppnm.css'
import './styles/soft-hardware.css'

const SavedScreen = lazy(() => import('@/screens/Saved'))
const ArenaScreen = lazy(() => import('@/screens/Arena'))
const MarketScreen = lazy(() => import('@/screens/Market'))
const BloggersScreen = lazy(() => import('@/screens/Bloggers'))
const NeuroScreen = lazy(() => import('@/screens/Neuro'))
const NewsScreen = lazy(() => import('@/screens/News'))
const ProfileScreen = lazy(() => import('@/screens/Profile'))
const LegalScreen = lazy(() => import('@/screens/Legal'))
const AdminScreen = lazy(() => import('@/screens/Admin'))
const Onboarding = lazy(() => import('@/screens/Onboarding'))
const Paywall = lazy(() => import('@/screens/Paywall'))
const TrialStart = lazy(() => import('@/screens/TrialStart'))
const Tutorial = lazy(() => import('@/screens/Tutorial'))
const ResponseModal = lazy(() => import('@/components/ResponseModal'))

type AuthStage = 'init' | 'error' | 'ready'

function ScreenFallback() {
  return (
    <div className="screen screen-loading" role="status" aria-label="Загружаем рабочую сцену">
      <div className="sh-screen-loader">
        <span>CUTROOM / BUFFER</span>
        <b>LOAD<br />00:00:04</b>
        <i aria-hidden="true" />
      </div>
    </div>
  )
}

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
  return luminance > 165 ? '#0b0b0c' : '#ffffff'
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
  const shouldReduceMotion = useReducedMotion()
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
  const [upgradePaywallOpen, setUpgradePaywallOpen] = useState(false)

  const [stage, setStage] = useState<AuthStage>('init')
  const [subscription, setSubscription] = useState<SubscriptionState | null>(null)
  const [authError, setAuthError] = useState('')
  const isAdmin = !!subscription?.owner
  const canScoutMatch = !!subscription?.neuro
  const openScoutProfile = useCallback(() => {
    try { window.sessionStorage.setItem('sc-profile-panel', 'scoutMatch') } catch { /* storage may be blocked */ }
    setScreen('profile')
  }, [setScreen])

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
    if (!result.ok || !result.user) {
      setAuthError(
        result.error === 'invalid_init_data' || result.error === 'bad_signature'
          ? `Не удалось подтвердить Telegram. Открой ${APP_BRAND} через кнопку в боте.`
          : `Сервер ${APP_BRAND} недоступен. Проверь соединение и попробуй снова.`,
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
    const serverScoutMatch = result.user.scoutMatchProfile
    if (serverScoutMatch) {
      useStore.setState((state) => ({
        profile: {
          ...state.profile,
          scoutMatch: normalizeScoutMatchProfile(serverScoutMatch, state.profile.years),
        },
      }))
    }
    // Серверный флаг онбординга — источник правды: переживает переустановку клиента
    // и сбрасывается при удалении пользователя из бота. Если сервер говорит, что
    // пользователь НЕ онбордился (новый / удалён) — принудительно показываем онбординг.
    // Visual QA: `?onboarding` opens the complete flow in development only.
    const viteEnv = (import.meta as ImportMeta & { env?: { DEV?: boolean } }).env
    const forceOnboarding = !!viteEnv?.DEV && new URLSearchParams(window.location.search).has('onboarding')
    const serverOnboarded = forceOnboarding ? false : !!result.user.onboarded
    useStore.setState({ onboarded: serverOnboarded })
    if (!serverOnboarded) useStore.setState({ tutorialSeen: false })
    setSubscription(result.subscription ?? null)
    setStage('ready')
  }

  useEffect(() => {
    initTelegramUi()
    // Dev/QA: открыть Scout с ?tutorial — сбрасывает «обучение пройдено» и снова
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
    let syncing = false
    const syncOrders = async (background = false) => {
      if (syncing || cancelled) return
      syncing = true
      const hasSavedOrders = useStore.getState().discoveredOrders.length > 0
      if (!background || !hasSavedOrders) setOrdersSyncState('syncing', 'Сканируем источники')
      try {
        const parsed = await withTimeout(parseLiveOrders(), 40000)
        if (cancelled) return
        if (parsed?.length) {
          // После удаления Radar больше нет отдельной кнопки «показать новые»:
          // актуальная серверная лента должна применяться сразу.
          setDiscoveredOrders(parsed, true)
          setOrdersSyncState('ok')
        } else if (useStore.getState().discoveredOrders.length > 0) {
          setOrdersSyncState('ok', 'Показываем последние найденные заказы; источники обновляются.')
        } else {
          setOrdersSyncState('empty', 'Источники временно не отдали новых заказов. Повторим автоматически.')
        }
      } catch {
        if (!cancelled) {
          const message = useStore.getState().discoveredOrders.length
            ? 'Не удалось обновить источники. Последняя сохранённая лента остаётся на месте.'
            : 'Не удалось загрузить заказы. Повторим автоматически.'
          setOrdersSyncState('error', message)
        }
      } finally {
        syncing = false
      }
    }

    void syncOrders()
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void syncOrders(true)
    }, 60_000)
    const onVisible = () => {
      if (document.visibilityState === 'visible') void syncOrders(true)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      cancelled = true
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [stage, onboarded, setDiscoveredOrders, setOrdersSyncState, subscription])
  // Каждый продуктовый этап получает собственную композицию физического сет-дизайна.

  // ---- Экран загрузки / ошибки авторизации ----
  if (stage === 'init') {
    return (
      <div className={`app theme-${theme}`} data-screen="splash" style={themeStyle}>
        <SoftHardwareBackdrop screen="splash" />
        <div className="ed-splash">
          <div className="ed-splash__eye">
            <span className="ed-eye__ring" aria-hidden="true" />
            <AsciiEye className="ed-eye__ascii" />
          </div>
          <div className="ed-splash__foot">
            <span className="ed-wordmark">{APP_BRAND}<i /></span>
            <span className="ed-splash__status">
              <span className="ed-splash__bar" aria-hidden="true"><i /></span>
              ПОДКЛЮЧАЕМ ИСТОЧНИКИ
            </span>
          </div>
        </div>
      </div>
    )
  }

  if (stage === 'error') {
    return (
      <div className={`app theme-${theme}`} data-screen="splash-error" style={themeStyle}>
        <SoftHardwareBackdrop screen="splash-error" />
        <div className="ed-splash is-error">
          <div className="ed-splash__eye">
            <span className="ed-eye__ring" aria-hidden="true" />
            <AsciiEye className="ed-eye__ascii" />
          </div>
          <div className="ed-splash__foot">
            <span className="ed-wordmark">{APP_BRAND}<i /></span>
            <p className="ed-splash__error">{authError}</p>
            <button className="ed-primary ed-splash__retry" onClick={() => void runAuth()}>
              Повторить
            </button>
          </div>
        </div>
        <Toast />
      </div>
    )
  }

  // ---- Второй фактор: установка/проверка PIN ----
  if (false) {
    return null
  }

  // ---- Онбординг ----
  if (!onboarded) {
    return (
      <div className={`app theme-${theme}`} data-screen="onboarding" style={themeStyle}>
        <SoftHardwareBackdrop screen="onboarding" />
        <Suspense fallback={<ScreenFallback />}>
          <Onboarding />
        </Suspense>
        <Toast />
      </div>
    )
  }

  // ---- Пейволл: нет активной подписки. Владельцу показываем всегда (для проверки), но даём пройти. ----
  const showTrialStart =
    subscription?.required &&
    !subscription.active &&
    !subscription.frozen &&
    !!subscription.trialAvailable &&
    !skipPaywall
  if (showTrialStart) {
    return (
      <div className={`app theme-${theme}`} data-screen="trial" style={themeStyle}>
        <SoftHardwareBackdrop screen="trial" />
        <Suspense fallback={<ScreenFallback />}>
          <TrialStart onActivated={(next) => setSubscription(next)} />
        </Suspense>
        <Toast />
      </div>
    )
  }

  const showPaywall =
    !!subscription &&
    (upgradePaywallOpen ||
      (subscription.required &&
        (((!subscription.active && !subscription.frozen) && !skipPaywall) || (subscription.owner && !skipPaywall))))
  if (showPaywall && subscription) {
    return (
      <div className={`app theme-${theme}`} data-screen="paywall" style={themeStyle}>
        <SoftHardwareBackdrop screen="paywall" />
        <Suspense fallback={<ScreenFallback />}>
          <Paywall
            subscription={subscription}
            owner={subscription.owner}
            onSkip={() => {
              setSkipPaywall(true)
              setUpgradePaywallOpen(false)
            }}
            onActivated={(next) => {
              setSubscription(next)
              setUpgradePaywallOpen(false)
            }}
          />
        </Suspense>
        <Toast />
      </div>
    )
  }

  // ---- Стартовое обучение после получения доступа (один раз) ----
  if (!tutorialSeen) {
    return (
      <div className={`app theme-${theme}`} data-screen="tutorial" style={themeStyle}>
        <SoftHardwareBackdrop screen="tutorial" />
        <Suspense fallback={<ScreenFallback />}>
          <Tutorial subscription={subscription} onDone={() => setTutorialSeen(true)} />
        </Suspense>
        <Toast />
      </div>
    )
  }

  // ---- Основное приложение ----
  return (
    <div className={`app theme-${theme}`} data-screen={screen} style={themeStyle}>
      <SoftHardwareBackdrop screen={screen} />
      <TitleBar isAdmin={isAdmin} />
      <main className="app-body">
        <AnimatePresence mode={shouldReduceMotion ? 'sync' : 'wait'} initial={!shouldReduceMotion}>
          <motion.div
            key={screen}
            initial={shouldReduceMotion ? false : screenTransition.initial}
            animate={shouldReduceMotion ? undefined : screenTransition.animate}
            exit={shouldReduceMotion ? undefined : screenTransition.exit}
            transition={shouldReduceMotion ? undefined : screenTransition.transition}
          >
            <Suspense fallback={<ScreenFallback />}>
              {screen === 'orders' && (
                <OrdersScreen
                  onRespond={setRespondOrder}
                  canScoutMatch={canScoutMatch}
                  onUpgrade={() => setUpgradePaywallOpen(true)}
                  onConfigureScout={openScoutProfile}
                />
              )}
              {screen === 'saved' && (
                <SavedScreen
                  onRespond={setRespondOrder}
                  canScoutMatch={canScoutMatch}
                  onUpgrade={() => setUpgradePaywallOpen(true)}
                  onConfigureScout={openScoutProfile}
                />
              )}
              {screen === 'market' && <MarketScreen />}
              {screen === 'bloggers' && (
                <BloggersScreen pro={!!subscription?.neuro} proUrl={subscription?.proUrl ?? ''} />
              )}
              {screen === 'neuro' && <NeuroScreen />}
              {screen === 'news' && <NewsScreen />}
              {screen === 'arena' && <ArenaScreen />}
              {screen === 'profile' && <ProfileScreen onUpgrade={() => setUpgradePaywallOpen(true)} />}
              {screen === 'legal' && <LegalScreen />}
              {screen === 'admin' && isAdmin && <AdminScreen />}
            </Suspense>
          </motion.div>
        </AnimatePresence>
      </main>
      {respondOrder && (
        <Suspense fallback={null}>
          <ResponseModal
            order={respondOrder}
            canNeuro={!!subscription?.neuro}
            proUrl={subscription?.proUrl ?? ''}
            onClose={() => setRespondOrder(null)}
          />
        </Suspense>
      )}
      {/* Плавное размытие у нижнего края — контент «растворяется» при прокрутке.
          На Нейро выключено: снизу закреплено поле ввода, блюр его перекрывал. */}
      {screen !== 'neuro' && (
        <GradualBlur
          target="parent"
          position="bottom"
          height="4rem"
          strength={0.9}
          divCount={4}
          curve="bezier"
          exponential
          opacity={0.72}
          zIndex={35}
        />
      )}
      <Toast />
    </div>
  )
}
