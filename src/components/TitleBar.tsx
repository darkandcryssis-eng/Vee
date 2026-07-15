import { useEffect, useMemo, useRef, useState } from 'react'
import {
  IconBell,
  IconBookmark,
  IconBriefcase,
  IconGear,
  IconGrid,
  IconNews,
  IconRefresh,
  IconShield,
  IconSparkle,
  IconTrophy,
  IconUsers,
} from './icons'
import { AnimatedThemeToggler } from '@/components/ui/animated-theme-toggler'
import { useStore } from '@/store/useStore'
import type { Screen } from '@/store/useStore'
import { parseLiveOrders } from '@/lib/liveBackend'
import { APP_BRAND } from '@/lib/brand'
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

type NavItem = {
  id: Exclude<Screen, 'profile' | 'legal'>
  label: string
  Icon: typeof IconGrid
}

const NAV: NavItem[] = [
  { id: 'orders',    label: 'Заказы',    Icon: IconGrid },
  { id: 'saved',     label: 'Избранное', Icon: IconBookmark },
  // Briefcase = «передача заказа», а не share: share путал с «поделиться»
  { id: 'market',    label: 'Маркет',    Icon: IconBriefcase },
  { id: 'bloggers',  label: 'Блогеры',   Icon: IconUsers },
  { id: 'neuro',     label: 'Нейро',     Icon: IconSparkle },
  { id: 'news',      label: 'Новости',   Icon: IconNews },
  { id: 'arena',     label: 'Арена',     Icon: IconTrophy },
]

export default function TitleBar({ isAdmin = false }: { isAdmin?: boolean }) {
  const screen = useStore((s) => s.screen)
  const setScreen = useStore((s) => s.setScreen)
  const theme = useStore((s) => s.theme)
  const setTheme = useStore((s) => s.setTheme)
  const profile = useStore((s) => s.profile)
  const newOrdersCount = useStore((s) => s.newOrdersCount)
  const lastOrdersSyncAt = useStore((s) => s.lastOrdersSyncAt)
  const clearNewOrders = useStore((s) => s.clearNewOrders)
  const setDiscoveredOrders = useStore((s) => s.setDiscoveredOrders)
  const setOrdersSyncState = useStore((s) => s.setOrdersSyncState)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const notifyRef = useRef<HTMLDivElement>(null)
  const railRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!notificationsOpen) return
    const onDown = (event: MouseEvent) => {
      if (notifyRef.current && !notifyRef.current.contains(event.target as Node)) {
        setNotificationsOpen(false)
        clearNewOrders()
      }
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [notificationsOpen, clearNewOrders])

  // Центрируем активный таб в rail при смене экрана.
  useEffect(() => {
    const rail = railRef.current
    if (!rail) return
    const active = rail.querySelector<HTMLElement>('[data-active="true"]')
    if (!active) return
    const target = active.offsetLeft - rail.clientWidth / 2 + active.offsetWidth / 2
    rail.scrollTo({ left: Math.max(0, target), behavior: 'smooth' })
  }, [screen])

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
        setDiscoveredOrders(parsed, true)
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

  const initial = (profile.name || APP_BRAND).charAt(0).toUpperCase()
  const avatar = profile.avatarUrl?.trim()

  const navItems = useMemo(() => {
    if (!isAdmin) return NAV
    return [...NAV, { id: 'admin' as const, label: 'Админ', Icon: IconShield }]
  }, [isAdmin])

  return (
    <header className="sc-titlebar">
      <div className="sc-titlebar__row">
        <button
          type="button"
          className="sc-titlebar__brand"
          onClick={() => { haptic('select'); setNotificationsOpen(false); setScreen('profile') }}
          aria-label="Открыть профиль"
        >
          <span className="sc-titlebar__avatar">
            {avatar ? <img src={avatar} alt="" /> : <span>{initial}</span>}
          </span>
          <span className="sc-titlebar__brand-text">
            <span className="sc-titlebar__brand-name">{profile.name || APP_BRAND}</span>
            <span className="sc-titlebar__brand-sub">
              <span className="sc-titlebar__dot" />
              онлайн
            </span>
          </span>
        </button>

        <div className="sc-titlebar__actions">
          <AnimatedThemeToggler
            theme={theme}
            onThemeChange={(next) => { haptic('select'); setTheme(next) }}
            className="sc-icon-btn"
            title="Светлая / тёмная тема"
            aria-label="Переключить тему"
          />
          <button
            type="button"
            className={`sc-icon-btn ${syncing ? 'is-spin' : ''}`}
            onClick={refreshOrders}
            title="Обновить заказы"
            aria-label="Обновить заказы"
            disabled={syncing}
          >
            <IconRefresh width={16} height={16} />
          </button>
          <div className="sc-titlebar__notify" ref={notifyRef}>
            <button
              type="button"
              className={`sc-icon-btn ${notificationsOpen ? 'is-on' : ''}`}
              onClick={() => {
                haptic('light')
                setNotificationsOpen((open) => {
                  if (open) clearNewOrders()
                  return !open
                })
              }}
              title="Уведомления"
              aria-label="Уведомления"
            >
              <IconBell width={16} height={16} />
              {newOrdersCount > 0 && <span className="sc-titlebar__badge" />}
            </button>
            {notificationsOpen && (
              <div className="sc-titlebar__popover" role="dialog">
                <p className="sc-h-eyebrow">Уведомления</p>
                <button
                  type="button"
                  className="sc-titlebar__popover-row"
                  onClick={() => openScreenFromNotify('orders')}
                >
                  <span className="sc-titlebar__popover-num">{newOrdersCount}</span>
                  <span>{newOrdersCount ? 'Появились новые заказы.' : 'Новых заказов пока нет.'}</span>
                </button>
                <div className="sc-titlebar__popover-row is-static">
                  <span className="sc-titlebar__popover-num">
                    {lastOrdersSyncAt
                      ? new Date(lastOrdersSyncAt).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' })
                      : '—'}
                  </span>
                  <span>последнее обновление источников</span>
                </div>
              </div>
            )}
          </div>
          <button
            type="button"
            className={`sc-icon-btn ${screen === 'profile' ? 'is-on' : ''}`}
            onClick={() => { haptic('select'); setNotificationsOpen(false); setScreen('profile') }}
            title="Профиль и настройки"
            aria-label="Профиль и настройки"
          >
            <IconGear width={16} height={16} />
          </button>
        </div>
      </div>

      <nav className="sc-navrail" aria-label="Разделы Scout">
        <div className="sc-navrail__scroll" ref={railRef}>
          {navItems.map((item) => {
            const active = screen === item.id
            return (
              <button
                key={item.id}
                type="button"
                data-active={active}
                aria-current={active ? 'page' : undefined}
                className={`sc-navrail__item ${active ? 'is-active' : ''}`}
                onClick={() => { haptic('select'); setNotificationsOpen(false); setScreen(item.id) }}
              >
                <item.Icon width={14} height={14} />
                <span>{item.label}</span>
              </button>
            )
          })}
        </div>
      </nav>
    </header>
  )
}
