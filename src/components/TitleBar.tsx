import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { IconBell, IconChart, IconGear, IconGrid, IconRefresh, IconShare, IconShield, IconTrophy, IconSparkle, IconUsers, IconBookmark, IconSun, IconMoon } from './icons'
import { useStore } from '@/store/useStore'
import type { Screen } from '@/store/useStore'
import { parseLiveOrders } from '@/lib/liveBackend'
import { haptic } from '@/lib/telegram'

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

const NAV: {
  id: Exclude<Screen, 'profile'>
  label: string
  Icon: typeof IconGrid
}[] = [
  { id: 'orders', label: 'Заказы', Icon: IconGrid },
  { id: 'saved', label: 'Сейвы', Icon: IconBookmark },
  { id: 'market', label: 'Маркет', Icon: IconShare },
  { id: 'bloggers', label: 'Блогеры', Icon: IconUsers },
  { id: 'neuro', label: 'Нейро', Icon: IconSparkle },
  { id: 'analytics', label: 'Аналитика', Icon: IconChart },
  { id: 'arena', label: 'Арена', Icon: IconTrophy },
]

export default function TitleBar({ isAdmin = false }: { isAdmin?: boolean }) {
  const screen = useStore((s) => s.screen)
  const setScreen = useStore((s) => s.setScreen)
  const profile = useStore((s) => s.profile)
  const theme = useStore((s) => s.theme)
  const toggleTheme = useStore((s) => s.toggleTheme)
  const newOrdersCount = useStore((s) => s.newOrdersCount)
  const lastOrdersSyncAt = useStore((s) => s.lastOrdersSyncAt)
  const clearNewOrders = useStore((s) => s.clearNewOrders)
  const setDiscoveredOrders = useStore((s) => s.setDiscoveredOrders)
  const setOrdersSyncState = useStore((s) => s.setOrdersSyncState)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const notifyRef = useRef<HTMLDivElement>(null)

  // Закрываем поповер уведомлений по клику вне него.
  useEffect(() => {
    if (!notificationsOpen) return
    const onDown = (e: MouseEvent) => {
      if (notifyRef.current && !notifyRef.current.contains(e.target as Node)) {
        setNotificationsOpen(false)
        clearNewOrders()
      }
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [notificationsOpen, clearNewOrders])

  const openScreenFromNotify = (target: Screen) => {
    setNotificationsOpen(false)
    clearNewOrders()
    setScreen(target)
  }

  const refreshOrders = async () => {
    if (syncing) return
    haptic('light')
    setSyncing(true)
    try {
      setOrdersSyncState('syncing', 'Сканируем источники')
      const parsed = await withTimeout(parseLiveOrders(), 40000)
      if (parsed?.length) {
        setDiscoveredOrders(parsed)
        setOrdersSyncState('ok')
      } else {
        setOrdersSyncState('empty', 'Источники временно не отдали новых заказов.')
      }
    } catch {
      setOrdersSyncState('error', 'Не удалось обновить источники.')
    } finally {
      setSyncing(false)
    }
  }

  const initial = (profile.name || 'K').charAt(0).toUpperCase()
  const avatar = profile.avatarUrl?.trim()

  const navItems = isAdmin
    ? [...NAV, { id: 'admin' as const, label: 'Админ', Icon: IconShield }]
    : NAV

  return (
    <header className="titlebar">
      <div
        className="tb-left tb-left-clickable"
        onClick={() => {
          haptic('select')
          setNotificationsOpen(false)
          setScreen('profile')
        }}
        title="Открыть профиль"
      >
        <div className="tb-avatar">{avatar ? <img src={avatar} alt="" /> : initial}</div>
        <div className="tb-app">
          <span className="tb-app-name">{profile.name || 'KantHUB'} · Renaissance Edition</span>
          <span className="tb-app-dot" title="онлайн" />
        </div>
      </div>

      <nav className="tb-nav">
        {navItems.map((n) => {          const active = screen === n.id
          return (
            <button
              key={n.id}
              className={`tb-pill ${active ? 'active' : ''}`}
              onClick={() => {
                haptic('select')
                setNotificationsOpen(false)
                setScreen(n.id)
              }}
            >
              {active && (
                <motion.span
                  layoutId="tb-pill-bg"
                  className="tb-pill-bg"
                  transition={{ type: 'spring', stiffness: 480, damping: 38 }}
                />
              )}
              <n.Icon width={15} height={15} />
              <span className="tb-pill-label">{n.label}</span>
            </button>
          )
        })}
      </nav>

      <div className="tb-right">
        <button
          className="tb-icon"
          onClick={() => {
            haptic('light')
            toggleTheme()
          }}
          title={theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
          aria-label="Переключить тему"
        >
          {theme === 'dark' ? <IconSun width={16} height={16} /> : <IconMoon width={16} height={16} />}
        </button>
        <button
          className={`tb-icon ${syncing ? 'spin' : ''}`}
          onClick={refreshOrders}
          title="Обновить заказы"
          disabled={syncing}
        >
          <IconRefresh width={16} height={16} />
        </button>
        <div className="notify-wrap" ref={notifyRef}>
          <button
            className={`tb-icon ${notificationsOpen ? 'on' : ''}`}
            onClick={() => {
              haptic('light')
              setNotificationsOpen((open) => {
                if (open) clearNewOrders()
                return !open
              })
            }}
            title="Уведомления"
          >
            <IconBell width={17} height={17} />
            {newOrdersCount > 0 && <span className="tb-badge" />}
          </button>
          {notificationsOpen && (
            <div className="notify-popover">
              <p className="kicker">УВЕДОМЛЕНИЯ</p>
              <button className="notify-row" onClick={() => openScreenFromNotify('orders')}>
                <b>{newOrdersCount}</b>
                <span>{newOrdersCount ? 'Появились новые заказы.' : 'Новых заказов пока нет.'}</span>
              </button>
              <div className="notify-row notify-row-static">
                <b>
                  {lastOrdersSyncAt
                    ? new Date(lastOrdersSyncAt).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' })
                    : '—'}
                </b>
                <span>последнее обновление источников</span>
              </div>
            </div>
          )}
        </div>
        <button
          className={`tb-icon ${screen === 'profile' ? 'on' : ''}`}
          onClick={() => {
            haptic('select')
            setNotificationsOpen(false)
            setScreen('profile')
          }}
          title="Профиль и настройки"
        >
          <IconGear width={17} height={17} />
        </button>
      </div>
    </header>
  )
}
