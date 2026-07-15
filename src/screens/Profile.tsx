import { useEffect, useMemo, useState } from 'react'
import { EXCHANGES, experienceStatus } from '@/data/catalog'
import { useStore } from '@/store/useStore'
import { levelFromScore, scoreFrom } from '@/data/templates'
import { IconBolt, IconShield, IconUser, IconGear, IconCheck, IconStar, IconCoins, IconFx, IconShare, IconSparkle, IconMessage, IconSnowflake, IconNews, IconPulse } from '@/components/icons'
import { AppleSwitch, Button, PageHeader, SettingsTile, Textarea } from '@/components/ui'
import { fetchMe, fetchReferral, freezeSubscription, saveScoutMatchProfile, unfreezeSubscription, type SubscriptionState } from '@/lib/api'
import { haptic, shareToTelegram } from '@/lib/telegram'
import NotifyNichesPicker from '@/components/NotifyNichesPicker'
import PriceCalculator from '@/components/PriceCalculator'
import GuidesPanel from '@/components/GuidesPanel'
import SupportChat from '@/components/SupportChat'
import ScoutMatchForm from '@/components/ScoutMatchForm'
import { normalizeScoutMatchProfile, scoutMatchCompletion, type ScoutMatchProfile } from '@/lib/scoutMatch'
import {
  MorphingPopover,
  MorphingPopoverContent,
  MorphingPopoverTrigger,
} from '@/components/core/morphing-popover'

type ProfilePanel = 'profile' | 'subscription' | 'scoutMatch' | 'templates' | 'sources' | 'calculator' | 'guides' | 'activity'

const PANEL_TITLES: Record<ProfilePanel, string> = {
  profile: 'Уведомления и опыт',
  subscription: 'Подписка',
  scoutMatch: 'Scout Match',
  templates: 'Мой шаблон',
  sources: 'Биржи-источники',
  calculator: 'Калькулятор цены',
  guides: 'Гайды',
  activity: 'Активность',
}

const DAYS = ['ПН', 'ВТ', 'СР', 'ЧТ', 'ПТ', 'СБ', 'ВС']
const MONTHS_RU = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря']
const dayKey = (d: Date) => {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
  return z.toISOString().slice(0, 10)
}

export default function ProfileScreen({ onUpgrade }: { onUpgrade: () => void }) {
  const [settingsTab, setSettingsTab] = useState<ProfilePanel>(() => {
    try {
      const requested = window.sessionStorage.getItem('sc-profile-panel')
      window.sessionStorage.removeItem('sc-profile-panel')
      return requested === 'scoutMatch' ? 'scoutMatch' : 'profile'
    } catch {
      return 'profile'
    }
  })
  const [panelOpen, setPanelOpen] = useState(settingsTab === 'scoutMatch')
  const [morphRect, setMorphRect] = useState({ top: 80, left: 24, width: 240, height: 56 })
  const selectSettingsTab = (next: ProfilePanel, source?: HTMLElement) => {
    if (source) {
      const rect = source.getBoundingClientRect()
      setMorphRect({ top: rect.top, left: rect.left, width: rect.width, height: rect.height })
    }
    setSettingsTab(next)
    setPanelOpen(true)
  }
  const profile = useStore((s) => s.profile)
  const [scoutDraft, setScoutDraft] = useState<ScoutMatchProfile>(() =>
    normalizeScoutMatchProfile(profile.scoutMatch, profile.years),
  )
  const streak = useStore((s) => s.streak)
  const completedOrders = useStore((s) => s.completedOrders)
  const launchLog = useStore((s) => s.launchLog)
  const banned = useStore((s) => s.banned)
  const banReason = useStore((s) => s.banReason)
  const myTemplate = useStore((s) => s.myTemplate)
  const setMyTemplate = useStore((s) => s.setMyTemplate)
  const resetAll = useStore((s) => s.resetAll)
  const disabledSources = useStore((s) => s.disabledSources)
  const toggleSource = useStore((s) => s.toggleSource)
  const updateProfile = useStore((s) => s.updateProfile)
  const setScreen = useStore((s) => s.setScreen)
  const lvl = levelFromScore(scoreFrom(completedOrders, streak))
  const status = experienceStatus(profile.years)
  const experienceText = profile.years <= 0
    ? 'нет опыта'
    : `${profile.years} ${profile.years === 1 ? 'год' : profile.years < 5 ? 'года' : 'лет'} опыта`
  const matchCompletion = scoutMatchCompletion(profile.scoutMatch)

  // ---- Подписка ----
  const [subscription, setSubscription] = useState<SubscriptionState | null>(null)
  useEffect(() => {
    fetchMe().then((res) => {
      if (res.ok && res.subscription) setSubscription(res.subscription)
    })
  }, [])

  const sub = useMemo(() => {
    const now = Date.now()
    const owner = !!subscription?.owner
    const active = !!subscription?.active
    const until = subscription?.until ?? 0
    const daysLeft = until > now ? Math.ceil((until - now) / 86400000) : 0
    const dateStr = until > now ? new Date(until).toLocaleDateString('ru-RU') : ''
    // Заполнение полосы: владелец — всегда полная; иначе доля от месяца (30 дней), но не меньше 6%.
    const fill = owner ? 1 : active ? Math.max(0.06, Math.min(1, daysLeft / 30)) : 0
    const isPro = owner || subscription?.tier === 'pro'
    return {
      owner,
      active,
      until,
      daysLeft,
      dateStr,
      fill,
      isPro,
      trial: subscription?.trial ?? false,
      proUrl: subscription?.proUrl ?? '',
      period: subscription?.period ?? '',
      subscribeUrl: subscription?.subscribeUrl ?? '',
      frozen: subscription?.frozen ?? false,
      freezeEndsAt: subscription?.freezeEndsAt ?? 0,
      canFreeze: subscription?.canFreeze ?? false,
      freezeCooldownUntil: subscription?.freezeCooldownUntil ?? 0,
    }
  }, [subscription])

  // ---- Запуски (календарь открытий за 6 недель, по неделям ПН..ВС) ----
  const [hovered, setHovered] = useState<{ text: string; left: number; top: number } | null>(null)
  const launch = useMemo(() => {
    const WEEKS = 6
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const dow = (today.getDay() + 6) % 7 // 0 = понедельник
    const thisMonday = new Date(today)
    thisMonday.setDate(today.getDate() - dow)
    const start = new Date(thisMonday)
    start.setDate(thisMonday.getDate() - (WEEKS - 1) * 7)

    const cells: { key: string; date: Date; count: number; future: boolean; isToday: boolean }[] = []
    for (let i = 0; i < WEEKS * 7; i++) {
      const d = new Date(start)
      d.setDate(start.getDate() + i)
      const key = dayKey(d)
      cells.push({
        key,
        date: d,
        count: launchLog[key] ?? 0,
        future: d.getTime() > today.getTime(),
        isToday: d.getTime() === today.getTime(),
      })
    }
    const weeks: (typeof cells)[] = []
    for (let w = 0; w < WEEKS; w++) weeks.push(cells.slice(w * 7, w * 7 + 7))

    const periodTotal = cells.reduce((a, c) => a + c.count, 0)
    const maxCount = Math.max(1, ...cells.map((c) => c.count))

    const todayCount = launchLog[dayKey(today)] ?? 0
    let last7 = 0
    for (let i = 0; i < 7; i++) {
      const d = new Date(today)
      d.setDate(today.getDate() - i)
      last7 += launchLog[dayKey(d)] ?? 0
    }
    const activeDays = Object.values(launchLog).filter((v) => v > 0).length
    return { weeks, periodTotal, maxCount, todayCount, last7, activeDays }
  }, [launchLog])

  // ---- Безопасность ----

  // ---- Реферальная программа ----
  const notify = useStore((s) => s.notify)
  const [referral, setReferral] = useState<{ link: string; invited: number; bonusDays: number } | null>(null)
  const [freezeMsg, setFreezeMsg] = useState('')
  const doFreeze = async () => {
    if (
      !window.confirm(
        'Заморозить подписку на 7 дней? Доступ встанет на паузу, а оплаченные дни перестанут списываться и сохранятся на время заморозки.\n\nВажно: автопродление в Tribute нужно отключить самостоятельно, иначе Tribute может списать следующий платёж.',
      )
    )
      return
    haptic('light')
    const r = await freezeSubscription()
    if (r.ok && r.subscription) {
      setSubscription(r.subscription)
      setFreezeMsg('Подписка заморожена — дни сохранены.')
    } else {
      setFreezeMsg(
        r.error === 'cooldown'
          ? 'Заморозка доступна раз в 30 дней.'
          : r.error === 'trial'
            ? 'Free-доступ нельзя заморозить.'
          : r.error === 'not_active'
            ? 'Нет активной подписки для заморозки.'
            : 'Не удалось заморозить.',
      )
    }
  }
  const doUnfreeze = async () => {
    haptic('light')
    const r = await unfreezeSubscription()
    if (r.ok && r.subscription) {
      setSubscription(r.subscription)
      setFreezeMsg('Подписка разморожена.')
    } else {
      setFreezeMsg('Не удалось разморозить.')
    }
  }
  useEffect(() => {
    if (settingsTab !== 'subscription' || referral) return
    fetchReferral().then(setReferral)
  }, [settingsTab, referral])
  const copyRef = async () => {
    if (!referral?.link) return
    haptic('light')
    try {
      await navigator.clipboard.writeText(referral.link)
      notify('Ссылка скопирована — отправь другу')
    } catch {
      notify('Не удалось скопировать')
    }
  }

  const shareRef = () => {
    if (!referral?.link) return
    haptic('light')
    const text = `Лови Scout — умную ленту фриланс-заказов по видеомонтажу. Заходи по моей ссылке, тебе сразу +${referral.bonusDays ?? 7} дней PRO.`
    shareToTelegram(referral.link, text)
  }

  const generateUniversalTemplate = () => {
    if (!sub.isPro) {
      notify('Универсальный шаблон доступен в PRO')
      return
    }
    haptic('light')
    setMyTemplate(
      'Здравствуйте! Увидел заказ «{title}» — задача понятная, готов обсудить монтаж и взять проект в работу. ' +
        'У меня {years} {yearsWord} опыта: аккуратно собираю ритм, звук, цвет, субтитры и правки под площадку, чтобы ролик выглядел цельно. ' +
        'Перед стартом уточню хронометраж, формат, дедлайн, референсы, исходники и количество правок. ' +
        'Ориентир по цене: {price} ₽; после короткого ТЗ подтвержу точную стоимость и срок. Могу сразу прислать релевантные примеры работ.',
    )
    notify('Универсальный шаблон создан')
  }

  // Чат поддержки внутри мини-аппа.
  const [supportOpen, setSupportOpen] = useState(false)
  const openSupport = () => {
    haptic('light')
    setSupportOpen(true)
  }

  const saveScoutProfile = async () => {
    const next = {
      ...scoutDraft,
      experienceYears: profile.years,
      completed: true,
      updatedAt: Date.now(),
    }
    updateProfile({ scoutMatch: next })
    const result = await saveScoutMatchProfile(next)
    if (result.ok && result.profile) {
      setScoutDraft(result.profile)
      updateProfile({ scoutMatch: result.profile })
      haptic('success')
      notify('Scout Match сохранён')
    } else {
      notify('Профиль сохранён на устройстве. Сервер ответит позже.', 'warn')
    }
  }

  return (
    <div className="screen profile-screen">
      <div className="prof-top">
        <div className="prof-main">
          <PageHeader
            eyebrow="Scout · профиль"
            title="Профиль"
            subtitle="Личные настройки, Scout Match и доступ к рабочим инструментам."
          />

          <section className="sc-user-card">
            <div className="sc-user-card__row">
              <div className="sc-user-card__ava">
                {profile.avatarUrl ? <img src={profile.avatarUrl} alt="" /> : (profile.name || 'K').charAt(0)}
              </div>
              <div className="sc-user-card__id">
                <b>{profile.name || 'Scout User'}</b>
                <span>@{profile.handle || 'user'}</span>
              </div>
              <div className="sc-user-card__badges">
                {sub.isPro && <span className="sc-user-card__badge is-pro">PRO</span>}
                <span className="sc-user-card__badge">{status.name}</span>
              </div>
            </div>

            <div className="sc-user-card__compact-meta">
              <span>LVL {lvl.level}</span>
              <span>{experienceText}</span>
              <span>{Math.max(0, lvl.current)}/{lvl.needed} очков</span>
            </div>
          </section>

          <section className={`sc-profile-match ${profile.scoutMatch.completed ? 'is-ready' : ''}`}>
            <div className="sc-profile-match__icon"><IconSparkle width={18} height={18} /></div>
            <div className="sc-profile-match__body">
              <div className="sc-profile-match__title">
                <b>Scout Match</b>
                {sub.isPro ? <span>{matchCompletion}% заполнено</span> : <span>PRO</span>}
              </div>
              <p>
                {profile.scoutMatch.completed
                  ? `${experienceText} · ${profile.scoutMatch.formats.slice(0, 2).join(', ') || 'форматы не выбраны'} · от ${profile.scoutMatch.minBudget.toLocaleString('ru')} ₽`
                  : 'Заполни профиль, чтобы получать персональные оценки заказов.'}
              </p>
            </div>
            <Button size="sm" variant="secondary" onClick={(event) => sub.isPro ? selectSettingsTab('scoutMatch', event.currentTarget) : onUpgrade()}>
              {sub.isPro ? 'Настроить' : 'Открыть PRO'}
            </Button>
          </section>
        </div>

      </div>

      {banned && (
        <div className="ban-banner">
          <IconShield width={18} height={18} />
          <div>
            <b>Аккаунт заблокирован</b>
            <span>{banReason}</span>
          </div>
        </div>
      )}

      <div className="prof-section">
        <p className="prof-section-title">· ПОДПИСКА</p>
        <div className="sc-sub__plan">
          <div className="sc-sub__plan-row">
            <span className="sc-sub__plan-icon">
              {sub.owner ? '∞' : sub.frozen ? '⏸' : sub.active ? sub.daysLeft : '0'}
            </span>
            <div className="sc-sub__plan-meta">
              <b>{sub.owner ? 'Безлимит' : sub.frozen ? 'Заморожена' : sub.active ? `${sub.daysLeft} дней` : 'Неактивна'}</b>
              <span>
                {sub.owner
                  ? 'владелец приложения'
                  : sub.frozen
                    ? `до ${sub.freezeEndsAt ? new Date(sub.freezeEndsAt).toLocaleDateString('ru-RU') : 'разморозки'}`
                    : sub.active
                      ? `доступ до ${sub.dateStr}`
                      : 'подписка не оформлена'}
              </span>
            </div>
            <Button variant="secondary" size="sm" onClick={(event) => selectSettingsTab('subscription', event.currentTarget)}>
              Управлять
            </Button>
          </div>
          <div className="sc-sub__track">
            <span style={{ width: `${Math.round(sub.fill * 100)}%` }} />
          </div>
        </div>
        {sub.active && !sub.owner && !sub.frozen && sub.canFreeze && (
          <p className="sc-sub__msg">
            Перед заморозкой отключи автопродление в Tribute вручную. Заморозка длится 7 дней, оплаченные дни на паузе не списываются.
          </p>
        )}
        {freezeMsg && <p className="sc-sub__msg">{freezeMsg}</p>}
      </div>

      <div className="prof-section prof-settings-section">
        <div className="sc-settings-groups">
          <section className="sc-settings-group">
            <h2>Работа</h2>
            <SettingsTile variant="row" icon={<IconSparkle width={18} height={18} />} title="Scout Match" subtitle="Персональная оценка заказов" active={settingsTab === 'scoutMatch'} onClick={(event) => sub.isPro ? selectSettingsTab('scoutMatch', event.currentTarget) : onUpgrade()} />
            <SettingsTile variant="row" icon={<IconSparkle width={18} height={18} />} title="Мой шаблон" subtitle="Свой текст отклика" active={settingsTab === 'templates'} onClick={(event) => selectSettingsTab('templates', event.currentTarget)} />
            <SettingsTile variant="row" icon={<IconCoins width={18} height={18} />} title="Калькулятор цены" subtitle="Оценка стоимости проекта" active={settingsTab === 'calculator'} onClick={(event) => selectSettingsTab('calculator', event.currentTarget)} />
            <SettingsTile variant="row" icon={<IconGear width={18} height={18} />} title="Биржи-источники" subtitle="Откуда брать заказы" active={settingsTab === 'sources'} onClick={(event) => selectSettingsTab('sources', event.currentTarget)} />
            <SettingsTile variant="row" icon={<IconUser width={18} height={18} />} title="Уведомления и опыт" subtitle="Профиль и фильтры пушей" active={settingsTab === 'profile'} onClick={(event) => selectSettingsTab('profile', event.currentTarget)} />
          </section>

          <section className="sc-settings-group">
            <h2>Развитие</h2>
            <SettingsTile variant="row" icon={<IconPulse width={18} height={18} />} title="Активность" subtitle="Запуски и рабочий ритм" active={settingsTab === 'activity'} onClick={(event) => selectSettingsTab('activity', event.currentTarget)} />
            <SettingsTile variant="row" icon={<IconFx width={18} height={18} />} title="Гайды" subtitle="Фриланс по уму" active={settingsTab === 'guides'} onClick={(event) => selectSettingsTab('guides', event.currentTarget)} />
            <SettingsTile variant="row" icon={<IconNews width={18} height={18} />} title="Новости" subtitle="Индустрия монтажа" onClick={() => setScreen('news')} />
          </section>

          <section className="sc-settings-group">
            <h2>Приложение</h2>
            <SettingsTile variant="row" icon={<IconStar width={18} height={18} />} title="Подписка" subtitle="Статус, продление и пауза" active={settingsTab === 'subscription'} onClick={(event) => selectSettingsTab('subscription', event.currentTarget)} />
            <SettingsTile variant="row" icon={<IconMessage width={18} height={18} />} title="Поддержка" subtitle="Чат с оператором" onClick={openSupport} />
            <SettingsTile variant="row" icon={<IconShield width={18} height={18} />} title="Правовая информация" subtitle="Условия и конфиденциальность" onClick={() => setScreen('legal')} />
            <button type="button" className="sc-settings-logout" onClick={resetAll}>Выйти из аккаунта</button>
          </section>
        </div>
      </div>

      <MorphingPopover
        open={panelOpen}
        onOpenChange={setPanelOpen}
        className={`sc-profile-morph-root ${panelOpen ? 'is-open' : ''}`}
      >
        <MorphingPopoverTrigger asChild>
          <button
            type="button"
            className="sc-profile-morph-trigger"
            style={morphRect}
            aria-label="Открыть настройки"
          />
        </MorphingPopoverTrigger>
        <MorphingPopoverContent className="sc-profile-morph-content">
          <div className="settings-panel">
            <div className="sc-profile-morph-head">
              <h3 className="sc-profile-morph-title">{PANEL_TITLES[settingsTab]}</h3>
              <button type="button" className="sc-profile-morph-close" onClick={() => setPanelOpen(false)} aria-label="Закрыть настройки">×</button>
            </div>
        {settingsTab === 'profile' && (
          <>
            <div className="settings-connected">
              <div className="prof-ava small" style={{ ['--tc' as string]: 'var(--sc-accent)' }}>
                {profile.avatarUrl ? <img src={profile.avatarUrl} alt="" /> : (profile.name || 'K').charAt(0)}
              </div>
              <div>
                <b>Telegram подключён</b>
                <span>@{profile.handle || profile.telegramId}</span>
              </div>
              <span className="settings-verified">
                <IconCheck width={13} height={13} /> подтверждён
              </span>
            </div>
            <div className="settings-controls">
              <div className="exp-setting">
                <span>Опыт работы монтажёром</span>
                <div className="exp-stepper">
                  <button
                    onClick={() => updateProfile({ years: Math.max(0, profile.years - 1) })}
                    disabled={profile.years <= 0}
                    aria-label="Меньше"
                  >
                    −
                  </button>
                  <b>
                    {profile.years <= 0 ? 'нет опыта' : `${profile.years} ${profile.years === 1 ? 'год' : profile.years < 5 ? 'года' : 'лет'}`}
                  </b>
                  <button
                    onClick={() => updateProfile({ years: Math.min(50, profile.years + 1) })}
                    disabled={profile.years >= 50}
                    aria-label="Больше"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>

            <NotifyNichesPicker proUrl={sub.proUrl} />
          </>
        )}

        {settingsTab === 'scoutMatch' && (
          <div className="sc-profile-match-editor">
            <div className="sc-profile-match-editor__head">
              <span className="sc-app-icon"><IconSparkle width={17} height={17} /></span>
              <div>
                <b>Профиль Scout Match</b>
                <span>Изменения повлияют на процент во всей ленте.</span>
              </div>
            </div>
            <ScoutMatchForm
              value={scoutDraft}
              onChange={setScoutDraft}
              onSubmit={() => void saveScoutProfile()}
              submitLabel="Сохранить настройки"
            />
          </div>
        )}

        {settingsTab === 'activity' && (
          <div className="sc-activity">
            <div className="sc-activity__head">
              <span className="sc-activity__eyebrow">Активность</span>
              <b className="sc-activity__title">Запуски</b>
              <span className="sc-activity__sub">{launch.periodTotal} открытий за период</span>
            </div>
            <div className="sc-activity__cal" onMouseLeave={() => setHovered(null)}>
              <div className="sc-activity__days">
                {DAYS.map((day) => <span key={day}>{day}</span>)}
              </div>
              <div className="sc-activity__grid">
                {launch.weeks.map((week, weekIndex) => (
                  <div className="sc-activity__row" key={weekIndex}>
                    {week.map((cell) => {
                      const intensity = cell.count > 0 ? 0.25 + (cell.count / launch.maxCount) * 0.75 : 0
                      return (
                        <span
                          key={cell.key}
                          className={`sc-activity__cell ${cell.count > 0 ? 'is-on' : ''} ${cell.isToday ? 'is-today' : ''} ${cell.future ? 'is-future' : ''}`}
                          style={cell.count > 0 ? { ['--i' as string]: intensity } : undefined}
                          onMouseEnter={(event) => {
                            if (cell.future) return
                            const wrap = event.currentTarget.closest('.sc-activity__cal') as HTMLElement | null
                            if (!wrap) return
                            const wrapRect = wrap.getBoundingClientRect()
                            const rect = event.currentTarget.getBoundingClientRect()
                            const label = `${cell.date.getDate()} ${MONTHS_RU[cell.date.getMonth()]}`
                            const word = cell.count === 1 ? 'открытие' : cell.count >= 2 && cell.count <= 4 ? 'открытия' : 'открытий'
                            const rawLeft = rect.left - wrapRect.left + rect.width / 2
                            setHovered({
                              text: `${label}: ${cell.count} ${word}`,
                              left: Math.min(Math.max(rawLeft, 72), wrapRect.width - 72),
                              top: rect.top - wrapRect.top,
                            })
                          }}
                        />
                      )
                    })}
                  </div>
                ))}
              </div>
              {hovered && <div className="sc-activity__tip" style={{ left: hovered.left, top: hovered.top }}>{hovered.text}</div>}
            </div>
            <div className="sc-activity__stats">
              <div className="sc-activity__stat"><b>{launch.todayCount}</b><span>сегодня</span></div>
              <div className="sc-activity__stat"><b>{launch.last7}</b><span>7 дней</span></div>
              <div className="sc-activity__stat"><b>{launch.activeDays}</b><span>активных</span></div>
            </div>
          </div>
        )}

        {settingsTab === 'subscription' && (
          <div className="sc-sub">
            {/* Текущий тариф */}
            <div className="sc-sub__plan">
              <div className="sc-sub__plan-row">
                <span className="sc-sub__plan-icon">
                  {sub.owner ? '∞' : sub.frozen ? '⏸' : sub.active ? sub.daysLeft : '0'}
                </span>
                <div className="sc-sub__plan-meta">
                  <b>{sub.owner ? 'Безлимит' : sub.frozen ? 'Заморожена' : sub.active ? `${sub.daysLeft} дней` : 'Неактивна'}</b>
                  <span>
                    {sub.owner
                      ? 'владелец приложения'
                      : sub.frozen
                        ? `до ${sub.freezeEndsAt ? new Date(sub.freezeEndsAt).toLocaleDateString('ru-RU') : 'разморозки'}`
                        : sub.active
                          ? `доступ до ${sub.dateStr}`
                          : 'подписка не оформлена'}
                  </span>
                </div>
                {sub.isPro && <span className="sc-sub__pro-badge">PRO</span>}
              </div>
              <div className="sc-sub__track">
                <span style={{ width: `${Math.round(sub.fill * 100)}%` }} />
              </div>
            </div>

            {/* Статус доступа */}
            {sub.owner ? (
              <div className="sc-sub__row">
                <span className="sc-sub__row-icon"><IconStar width={18} height={18} /></span>
                <div className="sc-sub__row-body">
                  <b>Владельческий доступ</b>
                  <span>Бесплатный полный доступ ко всем разделам Scout.</span>
                </div>
                <span className="sc-sub__badge sc-sub__badge--ok">
                  <IconCheck width={12} height={12} /> active
                </span>
              </div>
            ) : sub.frozen ? (
              <div className="sc-sub__row">
                <span className="sc-sub__row-icon"><IconSnowflake width={18} height={18} /></span>
                <div className="sc-sub__row-body">
                  <b>Подписка заморожена</b>
                  <span>
                    Доступ на паузе до {sub.freezeEndsAt ? new Date(sub.freezeEndsAt).toLocaleDateString('ru-RU') : 'разморозки'}.
                    Оплаченные дни сохраняются, разморозить можно здесь.
                  </span>
                </div>
                <span className="sc-sub__badge">pause</span>
              </div>
            ) : sub.active ? (
              <div className="sc-sub__row">
                <span className="sc-sub__row-icon"><IconCheck width={18} height={18} /></span>
                <div className="sc-sub__row-body">
                  <b>{sub.trial ? 'Подписка Free' : 'Подписка активна'}</b>
                  <span>
                    {sub.trial
                      ? `Free-доступ (всё из PRO, включая Нейро) ещё ${sub.daysLeft} дн. Оформи подписку, чтобы не потерять доступ.`
                      : `Доступ открыт до ${sub.dateStr}. Осталось ${sub.daysLeft} дн.`}
                  </span>
                </div>
                <span className="sc-sub__badge sc-sub__badge--ok">
                  <IconCheck width={12} height={12} /> {sub.trial ? 'free' : 'active'}
                </span>
              </div>
            ) : (
              <div className="sc-sub__row">
                <span className="sc-sub__row-icon"><IconShield width={18} height={18} /></span>
                <div className="sc-sub__row-body">
                  <b>Подписка Scout — от 166 ₽/мес</b>
                  <span>Лента заказов, отклики, Арена и Маркет. Оплата через Telegram (Tribute).</span>
                </div>
              </div>
            )}

            {/* Кнопка продления/оформления — показываем всегда, когда настроена ссылка Tribute.
                Для PRO-подписчика продление идёт по PRO-ссылке, а не по базовой. */}
            {(() => {
              const renewUrl = sub.isPro && !sub.owner ? sub.proUrl || sub.subscribeUrl : sub.subscribeUrl
              return renewUrl ? (
                <a className="sc-btn sc-btn--primary sc-btn--full" href={renewUrl} target="_blank" rel="noreferrer">
                  <IconBolt width={15} height={15} />
                  <span>
                    {sub.owner
                      ? 'Управление подпиской'
                      : sub.active
                        ? sub.isPro
                          ? 'Продлить PRO'
                          : 'Продлить подписку'
                        : 'Оформить подписку'}
                  </span>
                </a>
              ) : null
            })()}

            {/* Заморозка */}
            <div className="sc-sub__freeze">
              <b className="sc-sub__freeze-title">Заморозка подписки</b>
              <p className="sc-sub__freeze-note">
                Перед заморозкой отключи автопродление в Tribute вручную. Пауза длится 7 дней, оплаченные дни не списываются.
              </p>
              {sub.owner ? (
                <Button variant="secondary" size="sm" disabled>
                  Для владельца заморозка не требуется
                </Button>
              ) : sub.frozen ? (
                <Button variant="secondary" size="sm" onClick={doUnfreeze}>
                  Разморозить сейчас
                </Button>
              ) : sub.active && sub.canFreeze ? (
                <Button
                  variant="secondary"
                  size="sm"
                  iconLeft={<IconSnowflake width={15} height={15} />}
                  onClick={doFreeze}
                >
                  Заморозить подписку
                </Button>
              ) : sub.active && sub.freezeCooldownUntil > Date.now() ? (
                <Button variant="secondary" size="sm" disabled>
                  Доступно с {new Date(sub.freezeCooldownUntil).toLocaleDateString('ru-RU')}
                </Button>
              ) : sub.trial ? (
                <Button variant="secondary" size="sm" disabled>
                  Free-доступ нельзя заморозить
                </Button>
              ) : sub.active ? (
                <Button variant="secondary" size="sm" disabled>
                  Заморозка сейчас недоступна
                </Button>
              ) : (
                <Button variant="secondary" size="sm" disabled>
                  Нужна активная подписка
                </Button>
              )}
            </div>

            {freezeMsg && <p className="sc-sub__msg">{freezeMsg}</p>}

            {/* PRO-апселл */}
            {!sub.isPro && (
              <div className="sc-sub__row">
                <span className="sc-sub__row-icon"><IconStar width={18} height={18} /></span>
                <div className="sc-sub__row-body">
                  <b>Scout PRO — от 333 ₽/мес</b>
                  <span>Всё из базового + «Нейро»: тренажёр заказчика и умный чат. Месяц 490 · полгода 2490 · год 3990 ₽.</span>
                </div>
              </div>
            )}
            {!sub.isPro &&
              (sub.proUrl ? (
                <a className="sc-btn sc-btn--primary sc-btn--full" href={sub.proUrl} target="_blank" rel="noreferrer">
                  <IconStar width={15} height={15} />
                  <span>Перейти на PRO</span>
                </a>
              ) : (
                <p className="sc-sub__msg">PRO-тариф скоро появится.</p>
              ))}
            {sub.isPro && <p className="sc-sub__msg">У тебя тариф PRO — раздел «Нейро» доступен.</p>}

            {/* Реферальная программа */}
            <div className="sc-ref">
              <div className="sc-ref__head">
                <span className="sc-ref__icon"><IconStar width={16} height={16} /></span>
                <b>Приведи друга — получи дни</b>
              </div>
              <p className="sc-ref__sub">
                Друг приходит по твоей ссылке → <b>вам обоим +{referral?.bonusDays ?? 7} дней</b> (другу — PRO). Зови сколько хочешь.
              </p>
              {referral?.link ? (
                <>
                  <div className="sc-ref__link" onClick={copyRef} role="button" tabIndex={0}>
                    <span>{referral.link}</span>
                    <Button variant="secondary" size="sm">Копировать</Button>
                  </div>
                  <Button
                    variant="primary"
                    full
                    iconLeft={<IconShare width={16} height={16} />}
                    onClick={shareRef}
                  >
                    Поделиться в Telegram
                  </Button>
                  <div className="sc-ref__stat">
                    Приглашено друзей: <b>{referral.invited}</b> · начислено{' '}
                    <b>{referral.invited * (referral.bonusDays ?? 7)} дн</b>
                  </div>
                </>
              ) : (
                <p className="sc-sub__msg">Ссылка появится после подключения бота.</p>
              )}
            </div>
          </div>
        )}

        {settingsTab === 'templates' && (
          <div className="sc-template">
            <p className="sc-template__hint">
              Свой шаблон отклика — подставляется в поле отклика автоматически. Напиши его так, как тебе удобно.
            </p>
            <label className="sc-template__field">
              <span className="sc-template__label">Текст моего шаблона</span>
              <Textarea
                className="sc-template__textarea"
                value={myTemplate}
                placeholder="Здравствуйте! Готов взяться за монтаж — покажу примеры работ и сделаю в срок. Когда удобно обсудить детали?"
                onChange={(event) => setMyTemplate(event.target.value)}
                rows={8}
              />
            </label>
            {!sub.isPro && (
              <p className="sc-template__hint">Генерация универсального шаблона доступна только в PRO.</p>
            )}
            <div className="sc-template__actions">
              <Button
                variant="secondary"
                iconLeft={<IconSparkle width={15} height={15} />}
                onClick={generateUniversalTemplate}
                disabled={!sub.isPro}
              >
                {sub.isPro ? (
                  <span className="sc-template__generate-label">
                    <span className="sc-template__generate-label-full">Сгенерировать универсальный шаблон</span>
                    <span className="sc-template__generate-label-short">Сгенерировать шаблон</span>
                  </span>
                ) : 'Доступно только в PRO'}
              </Button>
              {myTemplate && (
                <Button variant="ghost" onClick={() => setMyTemplate('')}>
                  Очистить шаблон
                </Button>
              )}
            </div>
          </div>
        )}

        {settingsTab === 'sources' && (
          <div className="sc-sources">
            <p className="sc-sources__note">
              Выбери, откуда тянуть заказы. Выключенные источники не показываются в ленте.
            </p>
            {[{ id: 'telegram', name: 'Telegram-каналы', desc: 'Все Telegram-источники: каналы и чаты с заказами' }, ...EXCHANGES.filter((s) => s.type === 'marketplace').map((s) => ({ id: s.id, name: s.name, desc: s.url }))].map(
              (src) => {
                const on = !disabledSources.includes(src.id)
                return (
                  <div key={src.id} className="sc-source-row">
                    <div className="sc-source-row__info">
                      <b>{src.name}</b>
                      <span>{src.desc}</span>
                    </div>
                    <AppleSwitch on={on} onChange={() => toggleSource(src.id)} ariaLabel={src.name} />
                  </div>
                )
              },
            )}
          </div>
        )}

        {settingsTab === 'calculator' && <PriceCalculator />}

        {settingsTab === 'guides' && <GuidesPanel />}
          </div>
        </MorphingPopoverContent>
      </MorphingPopover>

      {supportOpen && <SupportChat onClose={() => setSupportOpen(false)} />}
    </div>
  )
}
