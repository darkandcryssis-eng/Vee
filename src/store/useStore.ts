import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Order, OrderLanguage, SkillTier } from '@/data/catalog'
import { orderAgeMinutes } from '@/data/catalog'
import {
  ACHIEVEMENTS,
  XP_REWARDS,
  RESPONSE_TEMPLATES,
  type ResponseTemplate,
  levelFromXp,
} from '@/data/templates'

export type Screen = 'orders' | 'saved' | 'analytics' | 'arena' | 'market' | 'bloggers' | 'neuro' | 'profile' | 'admin'
export type SavedOrderStatus = 'saved' | 'review' | 'responded' | 'waiting' | 'won' | 'archived'

/** Сообщение в истории «Нейро» (хранится локально у пользователя). */
export interface NeuroMsg {
  role: 'user' | 'assistant'
  content: string
  hidden?: boolean
  /** Карточки заказов из живой ленты (когда Нейро находит заказы по запросу). */
  orders?: Order[]
  /** Контекстные подсказки-продолжения (Нейро-чат). */
  followups?: string[]
  /** Оценка ответа пользователем. */
  feedback?: 'up' | 'down'
}

/** Отдельный чат-сессия с «Нейро» (заказчик или помощник). */
export interface NeuroChat {
  id: string
  mode: 'client' | 'chat'
  title: string
  messages: NeuroMsg[]
  updatedAt: number
}

export interface FeedFilters {
  mode: 'all' | 'saved'
  sourceFilter: string
  tierFilter: 'all' | SkillTier
  sort: 'match' | 'new' | 'budget'
  safeOnly: boolean
  /** Направление сортировки по бюджету: false — дорогие сверху, true — дешёвые сверху. */
  budgetAsc: boolean
  /** Выбранные ниши (пусто — все). */
  niches: string[]
  /** Диапазон бюджета, ₽ (0 — не задано). */
  budgetMin: number
  budgetMax: number
}

const DEFAULT_FEED_FILTERS: FeedFilters = {
  mode: 'all',
  sourceFilter: 'all',
  tierFilter: 'all',
  sort: 'match',
  safeOnly: false,
  budgetAsc: false,
  niches: [],
  budgetMin: 0,
  budgetMax: 0,
}

export interface UserProfile {
  name: string
  handle: string
  telegramId: string
  telegramConnected: boolean
  avatarUrl?: string
  tier: SkillTier
  years: number
  bio: string
  services: string
  portfolioFilled: boolean
}

export interface SentResponse {
  orderId: string
  orderTitle: string
  sourceId?: string
  sourceName?: string
  price: number
  templateId: string
  sentAt: number
  replyReceived?: boolean
}

export interface SavedOrderMeta {
  orderId: string
  savedAt: number
  note: string
  deadline: string
  status: SavedOrderStatus
  remindLater: boolean
  /** Снапшот заказа: избранное живёт, даже если заказ ушёл из живой ленты. */
  snapshot?: Order
}

interface KantState {
  // onboarding
  onboarded: boolean
  banned: boolean
  banReason: string | null

  // profile
  profile: UserProfile

  // gamification
  xp: number
  streak: number
  lastActiveDay: string | null
  unlockedAchievements: string[]
  dampingStrikes: number
  activityLog: number[] // 7 дней, кол-во запусков/действий
  launchLog: Record<string, number> // история запусков: дата (YYYY-MM-DD) → кол-во открытий
  timeSpentMs: number // суммарное активное время в приложении
  completedOrders: number // выполненные заказы (ручная отметка в Арене)
  completedOrderIds: string[] // id зачтённых заказов (дедуп, нельзя зачесть один дважды)

  // orders interaction
  savedOrderIds: string[]
  savedOrders: SavedOrderMeta[]
  sentResponses: SentResponse[]
  discoveredOrders: Order[]
  lastOrdersSyncAt: number | null
  ordersSyncStatus: 'idle' | 'syncing' | 'ok' | 'empty' | 'error'
  ordersSyncMessage: string
  newOrdersCount: number
  languageFilter: 'all' | OrderLanguage
  feedFilters: FeedFilters
  dismissedOrderIds: string[]
  disabledSources: string[]
  pushEnabled: boolean
  responseTemplates: ResponseTemplate[]
  /** Личный шаблон отклика пользователя (пусто — используется дефолт). */
  myTemplate: string
  /** Ссылка на портфолио — подставляется в отклик. */
  portfolioUrl: string

  // appearance
  accentColor: string
  appOpacity: number
  bgSpeed: number
  theme: 'dark' | 'light'

  // neuro
  neuroChats: NeuroChat[]
  activeChatId: string | null

  // onboarding/tutorial
  tutorialSeen: boolean

  // ui
  screen: Screen
  toast: { id: number; text: string; kind: 'xp' | 'achievement' | 'warn' | 'ban' } | null

  // ---- actions ----
  completeOnboarding: (p: Partial<UserProfile>) => void
  connectTelegram: (user: { telegramId: string | number; username?: string; firstName?: string; avatarUrl?: string }) => void
  setScreen: (s: Screen) => void
  toggleSave: (orderId: string, order?: Order) => void
  updateSavedOrder: (orderId: string, patch: Partial<Omit<SavedOrderMeta, 'orderId' | 'savedAt'>>) => void
  sendResponse: (r: Omit<SentResponse, 'sentAt'>, recommendedPrice: number, hot: boolean) => boolean
  setDiscoveredOrders: (orders: Order[]) => void
  setOrdersSyncState: (status: KantState['ordersSyncStatus'], message?: string) => void
  setLanguageFilter: (language: 'all' | OrderLanguage) => void
  setFeedFilters: (patch: Partial<FeedFilters>) => void
  toggleSource: (id: string) => void
  updateProfile: (patch: Partial<UserProfile>) => void
  dismissOrder: (orderId: string) => void
  restoreDismissed: () => void
  setPushEnabled: (enabled: boolean) => void
  updateResponseTemplate: (id: string, patch: Partial<Omit<ResponseTemplate, 'id'>>) => void
  setMyTemplate: (body: string) => void
  setPortfolioUrl: (url: string) => void
  setAccentColor: (color: string) => void
  setAppOpacity: (opacity: number) => void
  setBgSpeed: (speed: number) => void
  setTheme: (theme: 'dark' | 'light') => void
  toggleTheme: () => void
  createNeuroChat: (mode: 'client' | 'chat') => string
  setActiveChat: (id: string | null) => void
  setChatMessages: (chatId: string, messages: NeuroMsg[]) => void
  renameNeuroChat: (chatId: string, title: string) => void
  deleteNeuroChat: (chatId: string) => void
  setTutorialSeen: (seen: boolean) => void
  clearNewOrders: () => void
  addXp: (amount: number, reason?: string) => void
  registerDailyActivity: () => void
  registerLaunch: () => void
  addActiveTime: (ms: number) => void
  markCompleted: (orderId: string, delta: 1 | -1) => void
  unlock: (id: string) => void
  clearToast: () => void
  notify: (text: string, kind?: 'xp' | 'achievement' | 'warn' | 'ban') => void
  resetAll: () => void
}

const todayKey = () => new Date().toISOString().slice(0, 10)
let toastSeq = 0

export const useStore = create<KantState>()(
  persist(
    (set, get) => ({
      onboarded: false,
      banned: false,
      banReason: null,

      profile: {
        name: '',
        handle: '',
        telegramId: '',
        telegramConnected: false,
        avatarUrl: '',
        tier: 'novice',
        years: 1,
        bio: '',
        services: '',
        portfolioFilled: false,
      },

      xp: 0,
      streak: 0,
      lastActiveDay: null,
      unlockedAchievements: [],
      dampingStrikes: 0,
      activityLog: [0, 0, 0, 0, 0, 0, 0],
      launchLog: {},
      timeSpentMs: 0,
      completedOrders: 0,
      completedOrderIds: [],

      savedOrderIds: [],
      savedOrders: [],
      sentResponses: [],
      discoveredOrders: [],
      lastOrdersSyncAt: null,
      ordersSyncStatus: 'idle',
      ordersSyncMessage: '',
      newOrdersCount: 0,
      languageFilter: 'all',
      feedFilters: DEFAULT_FEED_FILTERS,
      dismissedOrderIds: [],
      disabledSources: [],
      pushEnabled: true,
      responseTemplates: RESPONSE_TEMPLATES,
      myTemplate: '',
      portfolioUrl: '',
      accentColor: '#d3ab57',
      appOpacity: 1,
      bgSpeed: 0.3,
      theme: 'dark',

      neuroChats: [],
      activeChatId: null,
      tutorialSeen: false,

      screen: 'orders',
      toast: null,

      completeOnboarding: (p) => {
        set((s) => ({
          onboarded: true,
          profile: { ...s.profile, ...p },
        }))
        get().registerDailyActivity()
        get().addXp(XP_REWARDS.completeProfile, 'Профиль создан')
      },

      connectTelegram: (user) =>
        set((s) => {
          const handle = user.username || s.profile.handle
          const name = user.firstName || handle || s.profile.name
          return {
            profile: {
              ...s.profile,
              name: name || s.profile.name,
              handle,
              telegramId: String(user.telegramId),
              telegramConnected: true,
              avatarUrl: user.avatarUrl || s.profile.avatarUrl,
            },
            toast: { id: ++toastSeq, text: 'Telegram подключён через бота', kind: 'xp' },
          }
        }),

      setScreen: (screen) => set({ screen }),

      toggleSave: (orderId, order) =>
        set((s) => {
          const has = s.savedOrderIds.includes(orderId)
          if (!has) get().addXp(XP_REWARDS.saveOrder)
          const savedOrders = has
            ? s.savedOrders.filter((item) => item.orderId !== orderId)
            : [
                {
                  orderId,
                  savedAt: Date.now(),
                  note: '',
                  deadline: '',
                  status: 'saved' as SavedOrderStatus,
                  remindLater: false,
                  snapshot: order,
                },
                ...s.savedOrders,
              ]
          return {
            savedOrderIds: has
              ? s.savedOrderIds.filter((id) => id !== orderId)
              : [...s.savedOrderIds, orderId],
            savedOrders,
          }
        }),

      updateSavedOrder: (orderId, patch) => {
        set((s) => {
          const exists = s.savedOrders.some((item) => item.orderId === orderId)
          const base: SavedOrderMeta = {
            orderId,
            savedAt: Date.now(),
            note: '',
            deadline: '',
            status: 'saved',
            remindLater: false,
          }
          return {
            savedOrderIds: s.savedOrderIds.includes(orderId) ? s.savedOrderIds : [...s.savedOrderIds, orderId],
            savedOrders: exists
              ? s.savedOrders.map((item) => (item.orderId === orderId ? { ...item, ...patch } : item))
              : [{ ...base, ...patch }, ...s.savedOrders],
          }
        })
        if (patch.note?.trim()) get().unlock('note_added')
        if (patch.deadline) get().unlock('deadline_set')
      },

      sendResponse: (r, recommendedPrice, hot) => {
        const state = get()
        if (state.banned) {
          set({ banned: false, banReason: null, dampingStrikes: 0 })
        }

        if (r.price <= 0) {
          set({ toast: { id: ++toastSeq, text: 'Укажи цену больше 0 ₽', kind: 'warn' } })
          return false
        }

        const belowRecommendation = recommendedPrice > 0 && r.price < recommendedPrice
        const sent: SentResponse = {
          ...r,
          sentAt: Date.now(),
          replyReceived: hot || r.price >= recommendedPrice * 0.9,
        }
        set((s) => ({ sentResponses: [sent, ...s.sentResponses] }))
        get().registerDailyActivity()
        get().addXp(XP_REWARDS.sendResponse, 'Отклик отправлен')
        if (belowRecommendation) {
          set({
            toast: {
              id: ++toastSeq,
              text: `Отклик отправлен ниже рекомендации (${Math.round(recommendedPrice).toLocaleString('ru')} ₽)`,
              kind: 'warn',
            },
          })
        }

        // ачивки
        const after = get()
        if (after.sentResponses.length === 1) get().unlock('first_response')
        if (after.sentResponses.length >= 3) get().unlock('responses_3')
        if (after.sentResponses.length >= 10) get().unlock('responses_10')
        if (after.sentResponses.length >= 50) get().unlock('responses_50')
        if (after.savedOrderIds.length >= 5) get().unlock('saved_5')
        if (after.sentResponses.some((response) => response.replyReceived)) get().unlock('first_reply')
        if (after.dampingStrikes === 0 && after.sentResponses.length >= 5) get().unlock('fair_player')
        if (hot) get().unlock('hot_catch')
        const hour = new Date().getHours()
        if (hour >= 0 && hour < 5) get().unlock('night_owl')

        return true
      },

      setLanguageFilter: (languageFilter) => {
        set({ languageFilter })
        if (languageFilter === 'en') get().unlock('foreign_filter')
      },

      setFeedFilters: (patch) => set((s) => ({ feedFilters: { ...s.feedFilters, ...patch } })),

      toggleSource: (id) =>
        set((s) => ({
          disabledSources: s.disabledSources.includes(id)
            ? s.disabledSources.filter((x) => x !== id)
            : [...s.disabledSources, id],
        })),

      updateProfile: (patch) => set((s) => ({ profile: { ...s.profile, ...patch } })),

      dismissOrder: (orderId) =>
        set((s) => ({
          dismissedOrderIds: s.dismissedOrderIds.includes(orderId)
            ? s.dismissedOrderIds
            : [orderId, ...s.dismissedOrderIds].slice(0, 500),
        })),

      restoreDismissed: () => set({ dismissedOrderIds: [] }),

      setPushEnabled: (pushEnabled) => set({ pushEnabled }),

      setDiscoveredOrders: (orders) =>
        set((s) => {
          const now = Date.now()
          // Лента авторитетна: показываем то, что сервер прислал в этом ответе (он уже отфильтрован).
          // Старые заказы НЕ тянем за собой — иначе отфильтрованный мусор «залипал» бы в кэше.
          // Сохранённые заказы живут отдельно в savedOrders[].snapshot, так что не теряются.
          const prevById = new Map(s.discoveredOrders.map((order) => [order.id, order]))
          const freshIds: string[] = []
          const next = orders
            .filter((order) => !order.id.startsWith('live-'))
            .map((order) => {
              const prev = prevById.get(order.id)
              if (!prev) freshIds.push(order.id)
              return { ...order, discoveredAt: prev?.discoveredAt ?? now }
            })
          next.sort((a, b) => orderAgeMinutes(a) - orderAgeMinutes(b))

          return {
            discoveredOrders: next,
            lastOrdersSyncAt: now,
            ordersSyncStatus: orders.length ? 'ok' : s.ordersSyncStatus,
            ordersSyncMessage: orders.length ? '' : s.ordersSyncMessage,
            newOrdersCount: s.lastOrdersSyncAt ? s.newOrdersCount + freshIds.length : s.newOrdersCount,
            toast:
              freshIds.length > 0 && s.lastOrdersSyncAt
                ? { id: ++toastSeq, text: `Появились новые заказы: ${freshIds.length}`, kind: 'xp' }
                : s.toast,
          }
        }),

      setOrdersSyncState: (ordersSyncStatus, ordersSyncMessage = '') =>
        set({
          ordersSyncStatus,
          ordersSyncMessage,
          lastOrdersSyncAt: ordersSyncStatus === 'syncing' ? get().lastOrdersSyncAt : Date.now(),
        }),

      setAccentColor: (accentColor) => set({ accentColor }),
      setAppOpacity: (appOpacity) => set({ appOpacity: Math.min(1, Math.max(0, appOpacity)) }),
      setBgSpeed: (bgSpeed) => set({ bgSpeed: Math.min(2, Math.max(0, bgSpeed)) }),
      setTheme: (theme) => set({ theme }),
      toggleTheme: () => set((s) => ({ theme: s.theme === 'dark' ? 'light' : 'dark' })),
      createNeuroChat: (mode) => {
        const id = `chat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
        const chat: NeuroChat = {
          id,
          mode,
          title: mode === 'client' ? 'Новый диалог' : 'Новый чат',
          messages: [],
          updatedAt: Date.now(),
        }
        set((s) => ({ neuroChats: [chat, ...s.neuroChats], activeChatId: id }))
        return id
      },
      setActiveChat: (activeChatId) => set({ activeChatId }),
      setChatMessages: (chatId, messages) =>
        set((s) => ({
          neuroChats: s.neuroChats.map((c) => {
            if (c.id !== chatId) return c
            const trimmed = messages.slice(-60)
            // Заголовок чата — из первого видимого сообщения пользователя.
            let title = c.title
            if (c.title === 'Новый диалог' || c.title === 'Новый чат') {
              const firstUser = trimmed.find((m) => m.role === 'user' && !m.hidden)
              if (firstUser) {
                title = firstUser.content.trim().slice(0, 40) || title
              }
            }
            return { ...c, messages: trimmed, title, updatedAt: Date.now() }
          }),
        })),
      renameNeuroChat: (chatId, title) =>
        set((s) => ({
          neuroChats: s.neuroChats.map((c) => (c.id === chatId ? { ...c, title: title.slice(0, 60) } : c)),
        })),
      deleteNeuroChat: (chatId) =>
        set((s) => {
          const neuroChats = s.neuroChats.filter((c) => c.id !== chatId)
          return {
            neuroChats,
            activeChatId: s.activeChatId === chatId ? neuroChats[0]?.id ?? null : s.activeChatId,
          }
        }),
      setTutorialSeen: (tutorialSeen) => set({ tutorialSeen }),
      clearNewOrders: () => set({ newOrdersCount: 0 }),

      updateResponseTemplate: (id, patch) =>
        set((s) => ({
          responseTemplates: s.responseTemplates.map((template) =>
            template.id === id ? { ...template, ...patch } : template,
          ),
        })),

      setMyTemplate: (body) => set({ myTemplate: body.slice(0, 1200) }),
      setPortfolioUrl: (url) => set({ portfolioUrl: url.trim().slice(0, 300) }),

      addXp: (amount, reason) => {
        const before = levelFromXp(get().xp).level
        set((s) => ({ xp: s.xp + amount }))
        const after = levelFromXp(get().xp).level
        if (after > before) {
          set({
            toast: { id: ++toastSeq, text: `Новый уровень ${after}! 🎉`, kind: 'achievement' },
          })
        } else if (reason) {
          set({ toast: { id: ++toastSeq, text: `+${amount} XP · ${reason}`, kind: 'xp' } })
        }
      },

      registerDailyActivity: () => {
        const state = get()
        const today = todayKey()
        if (state.lastActiveDay === today) return

        const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10)
        const newStreak = state.lastActiveDay === yesterday ? state.streak + 1 : 1

        // сдвигаем activityLog
        const log = [...state.activityLog.slice(1), 1]

        set({ lastActiveDay: today, streak: newStreak, activityLog: log })
        get().addXp(XP_REWARDS.dailyLogin, 'Заход в KantHUB')

        if (newStreak >= 3) get().unlock('streak_3')
        if (newStreak >= 7) get().unlock('streak_7')
      },

      registerLaunch: () => {
        const today = todayKey()
        set((s) => ({ launchLog: { ...s.launchLog, [today]: (s.launchLog[today] ?? 0) + 1 } }))
      },

      addActiveTime: (ms) => {
        if (ms <= 0 || ms > 5 * 60_000) return // защита от скачков (сон/фон)
        set((s) => ({ timeSpentMs: s.timeSpentMs + ms }))
      },

      markCompleted: (orderId, delta) => {
        const already = get().completedOrderIds.includes(orderId)
        if (delta > 0 && already) return
        set((s) =>
          delta > 0
            ? {
                completedOrders: s.completedOrders + 1,
                completedOrderIds: [orderId, ...s.completedOrderIds].slice(0, 500),
              }
            : {
                completedOrders: Math.max(0, s.completedOrders - 1),
                completedOrderIds: s.completedOrderIds.filter((id) => id !== orderId),
              },
        )
        if (delta > 0) {
          get().registerDailyActivity()
          get().addXp(XP_REWARDS.completeOrder, 'Заказ выполнен')
          const count = get().completedOrders
          if (count >= 1) get().unlock('first_response')
          if (count >= 10) get().unlock('responses_10')
          if (count >= 50) get().unlock('responses_50')
        }
      },

      unlock: (id) => {
        const state = get()
        if (state.unlockedAchievements.includes(id)) return
        const ach = ACHIEVEMENTS.find((a) => a.id === id)
        if (!ach) return
        set((s) => ({
          unlockedAchievements: [...s.unlockedAchievements, id],
          xp: s.xp + ach.xp,
          toast: { id: ++toastSeq, text: `Ачивка «${ach.title}» ${ach.emoji} +${ach.xp} XP`, kind: 'achievement' },
        }))
      },

      clearToast: () => set({ toast: null }),
      notify: (text, kind = 'xp') => set({ toast: { id: ++toastSeq, text, kind } }),

      resetAll: () =>
        set({
          onboarded: false,
          banned: false,
          banReason: null,
          profile: {
            name: '',
            handle: '',
            telegramId: '',
            telegramConnected: false,
            avatarUrl: '',
            tier: 'novice',
            years: 1,
            bio: '',
            services: '',
            portfolioFilled: false,
          },
          xp: 0,
          streak: 0,
          lastActiveDay: null,
          unlockedAchievements: [],
          dampingStrikes: 0,
          activityLog: [0, 0, 0, 0, 0, 0, 0],
          launchLog: {},
          timeSpentMs: 0,
          completedOrders: 0,
          completedOrderIds: [],
          savedOrders: [],
          sentResponses: [],
          discoveredOrders: [],
          lastOrdersSyncAt: null,
          ordersSyncStatus: 'idle',
          ordersSyncMessage: '',
          newOrdersCount: 0,
          languageFilter: 'all',
          feedFilters: DEFAULT_FEED_FILTERS,
          dismissedOrderIds: [],
          disabledSources: [],
          pushEnabled: true,
          responseTemplates: RESPONSE_TEMPLATES,
          myTemplate: '',
          portfolioUrl: '',
          accentColor: '#d3ab57',
          appOpacity: 1,
          bgSpeed: 0.3,
          theme: 'dark',
          neuroChats: [],
          activeChatId: null,
          tutorialSeen: false,
          screen: 'orders',
          toast: null,
        }),
    }),
    {
      name: 'kanthub-store',
      version: 11,
      migrate: (persisted) => {
        const state = persisted as Partial<KantState>
        const launchLog = state.launchLog && typeof state.launchLog === 'object' ? state.launchLog : {}
        const templates = state.responseTemplates ?? RESPONSE_TEMPLATES
        // Освежаем шаблоны, в которых ещё упоминается уровень ({tier}).
        const responseTemplates = templates.some((t) => t.body.includes('{tier}')) ? RESPONSE_TEMPLATES : templates
        // Сбрасываем старый общий сид активности — теперь активность копится у каждого своя.
        const oldSeed = [3, 5, 2, 6, 4, 1, 0]
        const activityLog =
          Array.isArray(state.activityLog) && JSON.stringify(state.activityLog) === JSON.stringify(oldSeed)
            ? [0, 0, 0, 0, 0, 0, 0]
            : state.activityLog ?? [0, 0, 0, 0, 0, 0, 0]
        // Схлопываем старые 5 уровней до двух: novice/master.
        const mapTier = (t: string): SkillTier => (t === 'master' || t === 'expert' || t === 'pro' ? 'master' : 'novice')
        const profile = state.profile ? { ...state.profile, tier: mapTier(state.profile.tier as string) } : state.profile
        const ff = state.feedFilters
        const feedFilters = ff
          ? { ...ff, tierFilter: ff.tierFilter === 'all' ? 'all' : mapTier(ff.tierFilter as string), niches: Array.isArray(ff.niches) ? ff.niches : [], budgetAsc: ff.budgetAsc ?? false, budgetMin: ff.budgetMin ?? 0, budgetMax: ff.budgetMax ?? 0 }
          : ff
        // Старые заказы в ленте могли иметь несуществующие уровни — нормализуем.
        const discoveredOrders = Array.isArray(state.discoveredOrders)
          ? state.discoveredOrders.map((o) => ({ ...o, tier: mapTier((o as Order).tier as string) }))
          : state.discoveredOrders
        void discoveredOrders
        // Миграция акцента: старые дефолтные (фиолет/синий/роза) → золото ренессанс-издания.
        // Если пользователь выбрал свой цвет — он сохраняется.
        const legacyAccents = ['#7c4dff', '#8b5cf6', '#3b82f6', '#ba6a87', '#d68aa6']
        const accentColor = legacyAccents.includes((state.accentColor ?? '').toLowerCase())
          ? '#d3ab57'
          : state.accentColor ?? '#d3ab57'
        return {
          ...state,
          banned: false,
          banReason: null,
          dampingStrikes: 0,
          responseTemplates,
          activityLog,
          launchLog,
          profile,
          feedFilters,
          accentColor,
          // v9: сбрасываем залипший фильтр языка — у части пользователей он застрял на EN
          // и показывал почти пустую ленту (русских заказов большинство).
          languageFilter: 'all',
          // v7: чистим кэш ленты разово — чтобы ранее отфильтрованный мусор (резюме/реклама) исчез сразу.
          discoveredOrders: [],
          ordersSyncStatus: state.ordersSyncStatus ?? 'idle',
          ordersSyncMessage: state.ordersSyncMessage ?? '',
        }
      },
    },
  ),
)
