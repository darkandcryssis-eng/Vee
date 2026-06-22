import { useEffect, useMemo, useState } from 'react'
import { EXCHANGES, EXPERIENCE_STATUSES, experienceStatus } from '@/data/catalog'
import { useStore } from '@/store/useStore'
import { levelFromScore, scoreFrom } from '@/data/templates'
import { IconBolt, IconShield, IconUser, IconGear, IconCheck, IconBell, IconStar, IconSparkle } from '@/components/icons'
import { fetchMe, pinChange, setBiometric, setPush, neuroImproveProfile, type SecurityState, type SubscriptionState } from '@/lib/api'
import { biometricAvailable, enableBiometricWithPin, haptic } from '@/lib/telegram'

const DAYS = ['ПН', 'ВТ', 'СР', 'ЧТ', 'ПТ', 'СБ', 'ВС']
const MONTHS_RU = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря']
const dayKey = (d: Date) => {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
  return z.toISOString().slice(0, 10)
}

export default function ProfileScreen() {
  const [settingsTab, setSettingsTab] = useState<'profile' | 'subscription' | 'security' | 'templates' | 'sources'>('profile')
  const profile = useStore((s) => s.profile)
  const streak = useStore((s) => s.streak)
  const completedOrders = useStore((s) => s.completedOrders)
  const launchLog = useStore((s) => s.launchLog)
  const banned = useStore((s) => s.banned)
  const banReason = useStore((s) => s.banReason)
  const appOpacity = useStore((s) => s.appOpacity)
  const bgSpeed = useStore((s) => s.bgSpeed)
  const responseTemplates = useStore((s) => s.responseTemplates)
  const updateResponseTemplate = useStore((s) => s.updateResponseTemplate)
  const setAppOpacity = useStore((s) => s.setAppOpacity)
  const setBgSpeed = useStore((s) => s.setBgSpeed)
  const setPushEnabledStore = useStore((s) => s.setPushEnabled)
  const resetAll = useStore((s) => s.resetAll)
  const disabledSources = useStore((s) => s.disabledSources)
  const toggleSource = useStore((s) => s.toggleSource)
  const updateProfile = useStore((s) => s.updateProfile)
  const lvl = levelFromScore(scoreFrom(completedOrders, streak))
  const status = experienceStatus(profile.years)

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
      proUrl: subscription?.proUrl ?? '',
      period: subscription?.period ?? '',
      subscribeUrl: subscription?.subscribeUrl ?? '',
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

  // ---- AI-улучшение профиля (PRO) ----
  const [aiProfileBusy, setAiProfileBusy] = useState(false)
  const [aiProfileMsg, setAiProfileMsg] = useState('')
  const improveWithAI = async () => {
    if (aiProfileBusy) return
    setAiProfileBusy(true)
    setAiProfileMsg('')
    const res = await neuroImproveProfile({ bio: profile.bio || '', years: profile.years, niche: '' })
    setAiProfileBusy(false)
    if (res.ok) {
      updateProfile({ bio: res.bio || profile.bio, services: res.services || profile.services })
      haptic('success')
      setAiProfileMsg('Готово ✓')
    } else {
      setAiProfileMsg(res.error === 'pro_required' ? 'Доступно в KantHUB PRO' : 'Не удалось улучшить, попробуй ещё раз')
    }
  }

  // ---- Безопасность ----
  const [security, setSecurity] = useState<SecurityState | null>(null)
  const [newPin, setNewPin] = useState('')
  const [pinMessage, setPinMessage] = useState('')
  const canBiometric = biometricAvailable()

  useEffect(() => {
    if (settingsTab !== 'security' || security) return
    fetchMe().then((res) => {
      if (res.ok && res.security) {
        setSecurity(res.security)
        setPushEnabledStore(res.security.pushEnabled)
      }
    })
  }, [settingsTab, security, setPushEnabledStore])

  const togglePush = async () => {
    if (!security) return
    const result = await setPush(!security.pushEnabled)
    if (result.ok && result.security) {
      haptic('light')
      setSecurity(result.security)
      setPushEnabledStore(result.security.pushEnabled)
    }
  }

  const submitNewPin = async () => {
    if (!/^\d{4,6}$/.test(newPin)) {
      setPinMessage('PIN должен быть 4–6 цифр')
      return
    }
    const result = await pinChange(newPin)
    if (result.ok && result.security) {
      haptic('success')
      setSecurity(result.security)
      setPinMessage('PIN обновлён ✓')
      setNewPin('')
    } else {
      haptic('error')
      setPinMessage('Не удалось сменить PIN')
    }
  }

  const toggleBiometric = async () => {
    if (!security) return
    if (security.biometricEnabled) {
      const result = await setBiometric(false)
      if (result.ok && result.security) setSecurity(result.security)
      return
    }
    if (!/^\d{4,6}$/.test(newPin)) {
      setPinMessage('Чтобы включить биометрию, введи текущий PIN в поле выше')
      return
    }
    const stored = await enableBiometricWithPin(newPin)
    if (!stored) {
      setPinMessage('Биометрия недоступна на этом устройстве')
      return
    }
    const result = await setBiometric(true)
    if (result.ok && result.security) {
      setSecurity(result.security)
      setPinMessage('Биометрия включена ✓')
      setNewPin('')
    }
  }

  return (
    <div className="screen profile-screen">
      <div className="prof-top">
        <div className="prof-main glow-bg">
          <p className="kicker">KANT HUB · ПРОФИЛЬ</p>
          <h1 className="display-title">
            {status.name}
            <em>активен</em>
          </h1>

          <div className="prof-id">
            <div className="prof-ava" style={{ ['--tc' as string]: 'var(--accent)' }}>
              {profile.avatarUrl ? <img src={profile.avatarUrl} alt="" /> : (profile.name || 'K').charAt(0)}
            </div>
            <div className="prof-id-text">
              <b>{profile.name || 'KantHUB User'}</b>
              <span>@{profile.handle || 'user'}</span>
            </div>
          </div>

          <div className="prof-lvlbar">
            <div className="prof-lvlbar-track">
              <span style={{ width: `${lvl.progress * 100}%` }} />
            </div>
            <span className="prof-lvlbar-label">
              LVL {lvl.level} · {lvl.current}/{lvl.needed} очков
            </span>
          </div>

          <div className="prof-tier-info">
            <span className="prof-tier-badge" style={{ ['--tc' as string]: 'var(--accent)' }}>
              {status.name}
            </span>
            <span>{profile.years} {profile.years === 1 ? 'год' : profile.years < 5 ? 'года' : 'лет'} опыта</span>
            <span className="prof-tier-tag">
              {status.next ? `Следующий статус: ${status.next.name} (от ${status.next.minYears} лет)` : 'Высший статус достигнут'}
            </span>
          </div>
        </div>

        <div className="prof-activity">
          <p className="kicker">ACTIVITY</p>
          <h3 className="prof-act-title">Запуски</h3>
          <span className="prof-act-sub">{launch.periodTotal} открытий за период</span>
          <div className="launch-map" onMouseLeave={() => setHovered(null)}>
            <div className="heatmap-days">
              {DAYS.map((d) => (
                <span key={d}>{d}</span>
              ))}
            </div>
            <div className="launch-grid">
              {launch.weeks.map((week, wi) => (
                <div className="launch-row" key={wi}>
                  {week.map((cell) => {
                    const intensity = cell.count > 0 ? 0.25 + (cell.count / launch.maxCount) * 0.75 : 0
                    return (
                      <span
                        key={cell.key}
                        className={`lm-cell ${cell.count > 0 ? 'on' : ''} ${cell.isToday ? 'today' : ''} ${cell.future ? 'future' : ''}`}
                        style={cell.count > 0 ? { ['--i' as string]: intensity } : undefined}
                        onMouseEnter={(e) => {
                          if (cell.future) return
                          const el = e.currentTarget
                          const wrap = el.closest('.launch-map') as HTMLElement | null
                          if (!wrap) return
                          const wrapRect = wrap.getBoundingClientRect()
                          const r = el.getBoundingClientRect()
                          const label = `${cell.date.getDate()} ${MONTHS_RU[cell.date.getMonth()]}`
                          const word = cell.count === 1 ? 'открытие' : cell.count >= 2 && cell.count <= 4 ? 'открытия' : 'открытий'
                          setHovered({
                            text: `${label}: ${cell.count} ${word}`,
                            left: r.left - wrapRect.left + r.width / 2,
                            top: r.top - wrapRect.top,
                          })
                        }}
                      />
                    )
                  })}
                </div>
              ))}
            </div>
            {hovered && (
              <div className="launch-tip" style={{ left: hovered.left, top: hovered.top }}>
                {hovered.text}
              </div>
            )}
          </div>
          <div className="prof-act-stats">
            <div>
              <b className="gradient-text">{launch.todayCount}</b>
              <span>сегодня</span>
            </div>
            <div>
              <b className="gradient-text">{launch.last7}</b>
              <span>7 дней</span>
            </div>
            <div>
              <b className="gradient-text">{launch.activeDays}</b>
              <span>активных</span>
            </div>
          </div>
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
        <div className="sub-plate">
          <div className="sub-plate-track">
            <span className="sub-plate-fill" style={{ width: `${Math.round(sub.fill * 100)}%` }} />
          </div>
          <div className="sub-plate-meta">
            {sub.owner ? (
              <>
                <b className="gradient-text">∞</b>
                <span>безлимит / владелец</span>
              </>
            ) : sub.active ? (
              <>
                <b className="gradient-text">{sub.daysLeft}</b>
                <span>дней / {sub.dateStr}</span>
              </>
            ) : (
              <>
                <b className="gradient-text">0</b>
                <span>подписка неактивна</span>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="prof-section">
        <p className="prof-section-title">· МОЙ СТАТУС</p>
        <div className="tier-ladder">
          {EXPERIENCE_STATUSES.map((s, i) => (
            <div
              key={s.name}
              className={`ladder-step ${i === status.index ? 'cur' : ''} ${i < status.index ? 'passed' : ''}`}
              style={{ ['--tc' as string]: 'var(--accent)' }}
            >
              <span className="ladder-rank">{i + 1}/{EXPERIENCE_STATUSES.length}</span>
              <span className="ladder-name">{s.name}</span>
              <span className="ladder-budget">от {s.minYears} {s.minYears === 1 ? 'года' : 'лет'}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="prof-section">
        <p className="prof-section-title">· НАСТРОЙКИ</p>
        <div className="settings-grid">
          <button className={`set-card ${settingsTab === 'profile' ? 'on' : ''}`} onClick={() => setSettingsTab('profile')}>
            <IconUser width={18} height={18} />
            <b>Профиль</b>
            <span>Telegram, фон, опыт</span>
          </button>
          <button className={`set-card ${settingsTab === 'subscription' ? 'on' : ''}`} onClick={() => setSettingsTab('subscription')}>
            <IconStar width={18} height={18} />
            <b>Подписка</b>
            <span>Статус и продление</span>
          </button>
          <button className={`set-card ${settingsTab === 'security' ? 'on' : ''}`} onClick={() => setSettingsTab('security')}>
            <IconShield width={18} height={18} />
            <b>Безопасность</b>
            <span>PIN и биометрия</span>
          </button>
          <button className={`set-card ${settingsTab === 'templates' ? 'on' : ''}`} onClick={() => setSettingsTab('templates')}>
            <IconBolt width={18} height={18} />
            <b>Шаблоны откликов</b>
            <span>Свои заготовки</span>
          </button>
          <button className={`set-card ${settingsTab === 'sources' ? 'on' : ''}`} onClick={() => setSettingsTab('sources')}>
            <IconGear width={18} height={18} />
            <b>Биржи-источники</b>
            <span>Какие парсить</span>
          </button>
        </div>
      </div>

      <div className="settings-panel">
        {settingsTab === 'profile' && (
          <>
            <div className="settings-connected">
              <div className="prof-ava small" style={{ ['--tc' as string]: 'var(--accent)' }}>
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
              <label className="opacity-setting" style={{ ['--op' as string]: `${Math.round((bgSpeed / 1.5) * 100)}%` }}>
                <span>Скорость анимации фона</span>
                <input
                  className="opacity-range"
                  type="range"
                  min="0"
                  max="1.5"
                  step="0.05"
                  value={bgSpeed}
                  onChange={(event) => setBgSpeed(Number(event.target.value))}
                />
                <b>{bgSpeed === 0 ? 'стоп' : `${bgSpeed.toFixed(2)}×`}</b>
              </label>
              <label className="opacity-setting" style={{ ['--op' as string]: `${Math.round(appOpacity * 100)}%` }}>
                <span>Непрозрачность фона</span>
                <input
                  className="opacity-range"
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={appOpacity}
                  onChange={(event) => setAppOpacity(Number(event.target.value))}
                />
                <b>{Math.round(appOpacity * 100)}%</b>
              </label>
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
                    {profile.years} {profile.years === 1 ? 'год' : profile.years < 5 ? 'года' : 'лет'}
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

            <div className="ai-profile-card">
              <div className="ai-profile-head">
                <div>
                  <b>Профиль с AI</b>
                  <span>Продающее описание о себе и услугах</span>
                </div>
                {sub.isPro ? (
                  <button className="ai-btn" onClick={improveWithAI} disabled={aiProfileBusy}>
                    <IconSparkle width={15} height={15} />
                    {aiProfileBusy ? 'Улучшаю…' : 'Улучшить с AI'}
                  </button>
                ) : (
                  <span className="ai-pro-tag">PRO</span>
                )}
              </div>
              <label className="ai-profile-field">
                <span>О себе</span>
                <textarea
                  value={profile.bio}
                  onChange={(e) => updateProfile({ bio: e.target.value })}
                  rows={3}
                  placeholder="Коротко о себе как о монтажёре…"
                />
              </label>
              <label className="ai-profile-field">
                <span>Услуги</span>
                <textarea
                  value={profile.services}
                  onChange={(e) => updateProfile({ services: e.target.value })}
                  rows={3}
                  placeholder="Что делаешь: Reels, motion, цветокор…"
                />
              </label>
              {!sub.isPro && (
                <div className="settings-note">
                  AI-улучшение профиля доступно на тарифе PRO.{' '}
                  {sub.proUrl && (
                    <a href={sub.proUrl} target="_blank" rel="noreferrer">
                      Перейти на PRO
                    </a>
                  )}
                </div>
              )}
              {aiProfileMsg && <div className="settings-note">{aiProfileMsg}</div>}
            </div>
          </>
        )}

        {settingsTab === 'subscription' && (
          <div className="sub-panel">
            <div className="sub-plate big">
              <div className="sub-plate-track">
                <span className="sub-plate-fill" style={{ width: `${Math.round(sub.fill * 100)}%` }} />
              </div>
              <div className="sub-plate-meta">
                {sub.owner ? (
                  <>
                    <b className="gradient-text">∞</b>
                    <span>безлимит / владелец</span>
                  </>
                ) : sub.active ? (
                  <>
                    <b className="gradient-text">{sub.daysLeft}</b>
                    <span>дней / {sub.dateStr}</span>
                  </>
                ) : (
                  <>
                    <b className="gradient-text">0</b>
                    <span>подписка неактивна</span>
                  </>
                )}
              </div>
            </div>

            {sub.owner ? (
              <div className="security-status">
                <IconStar width={18} height={18} />
                <div>
                  <b>Владельческий доступ</b>
                  <span>Бесплатный полный доступ ко всем разделам KantHUB.</span>
                </div>
                <span className="settings-verified">
                  <IconCheck width={13} height={13} /> active
                </span>
              </div>
            ) : sub.active ? (
              <div className="security-status">
                <IconCheck width={18} height={18} />
                <div>
                  <b>Подписка активна</b>
                  <span>Доступ открыт до {sub.dateStr}. Осталось {sub.daysLeft} дн.</span>
                </div>
                <span className="settings-verified">
                  <IconCheck width={13} height={13} /> active
                </span>
              </div>
            ) : (
              <div className="security-status">
                <IconShield width={18} height={18} />
                <div>
                  <b>Подписка KantHUB — от 166 ₽/мес</b>
                  <span>Радар заказов, отклики, Арена и Маркет. Оплата через Telegram (Tribute).</span>
                </div>
              </div>
            )}

            {/* Кнопка продления/оформления — показываем всегда, когда настроена ссылка Tribute. */}
            {sub.subscribeUrl ? (
              <a className="btn-primary sub-cta" href={sub.subscribeUrl} target="_blank" rel="noreferrer">
                <IconBolt width={15} height={15} />
                {sub.owner ? 'Управление подпиской' : sub.active ? 'Продлить подписку' : 'Оформить подписку'}
              </a>
            ) : (
              <div className="settings-note">
                Кнопка оплаты появится после настройки Tribute: задай переменную <code>TRIBUTE_SUBSCRIBE_URL</code> в <code>.env.local</code> на сервере.
              </div>
            )}

            {/* Апгрейд на PRO (доступ к «Нейро») — если ещё не PRO и не владелец. */}
            {!sub.isPro && (
              <div className="security-status">
                <IconStar width={18} height={18} />
                <div>
                  <b>KantHUB PRO — от 333 ₽/мес</b>
                  <span>Всё из базового + «Нейро»: тренажёр заказчика и умный чат. Месяц 490 · полгода 2490 · год 3990 ₽.</span>
                </div>
              </div>
            )}
            {!sub.isPro &&
              (sub.proUrl ? (
                <a className="btn-primary sub-cta" href={sub.proUrl} target="_blank" rel="noreferrer">
                  <IconStar width={15} height={15} />
                  Перейти на PRO
                </a>
              ) : (
                <div className="settings-note">PRO-тариф скоро появится.</div>
              ))}
            {sub.isPro && (
              <div className="settings-note">У тебя тариф PRO — раздел «Нейро» доступен. ✨</div>
            )}
          </div>
        )}

        {settingsTab === 'security' && (
          <div className="security-panel">
            <div className="security-status">
              <IconShield width={18} height={18} />
              <div>
                <b>Двухфакторная защита включена</b>
                <span>
                  Вход = подпись Telegram + PIN{security?.biometricEnabled ? ' + биометрия' : ''}.
                </span>
              </div>
              <span className="settings-verified">
                <IconCheck width={13} height={13} /> active
              </span>
            </div>

            <div className="security-status">
              <IconBell width={18} height={18} />
              <div>
                <b>Пуш-уведомления</b>
                <span>Новые заказы приходят сообщением от бота</span>
              </div>
              <button className={`push-toggle ${security?.pushEnabled ? 'on' : ''}`} onClick={togglePush}>
                {security?.pushEnabled ? 'Вкл' : 'Выкл'}
              </button>
            </div>

            <label className="security-field">
              <span>Сменить PIN-код (4–6 цифр)</span>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={newPin}
                onChange={(event) => setNewPin(event.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="••••"
              />
            </label>
            <div className="security-actions">
              <button className="btn-primary" onClick={submitNewPin} disabled={newPin.length < 4}>
                <IconBolt width={15} height={15} />
                Сохранить PIN
              </button>
              {canBiometric && (
                <button className="btn-ghost" onClick={toggleBiometric}>
                  {security?.biometricEnabled ? 'Отключить биометрию' : 'Включить биометрию'}
                </button>
              )}
            </div>
            {pinMessage && <div className="settings-note">{pinMessage}</div>}
            {!canBiometric && (
              <div className="settings-note">Биометрия доступна только в мобильном Telegram на поддерживаемых устройствах.</div>
            )}
          </div>
        )}

        {settingsTab === 'templates' && (
          <div className="template-settings-grid">
            {responseTemplates.map((template) => (
              <div key={template.id} className="template-setting">
                <label>
                  <span>Название</span>
                  <input
                    value={template.name}
                    onChange={(event) => updateResponseTemplate(template.id, { name: event.target.value })}
                  />
                </label>
                <label>
                  <span>Текст шаблона</span>
                  <textarea
                    value={template.body}
                    onChange={(event) => updateResponseTemplate(template.id, { body: event.target.value })}
                    rows={7}
                  />
                </label>
              </div>
            ))}
          </div>
        )}

        {settingsTab === 'sources' && (
          <div className="sources-toggle-list">
            <p className="settings-note">Выбери, откуда тянуть заказы. Выключенные источники не показываются в ленте.</p>
            {[{ id: 'telegram', name: 'Telegram-каналы', desc: 'Все Telegram-источники: каналы и чаты с заказами' }, ...EXCHANGES.filter((s) => s.type === 'marketplace').map((s) => ({ id: s.id, name: s.name, desc: s.url }))].map(
              (src) => {
                const on = !disabledSources.includes(src.id)
                return (
                  <div key={src.id} className="source-toggle">
                    <div className="source-toggle-info">
                      <b>{src.name}</b>
                      <span>{src.desc}</span>
                    </div>
                    <button
                      className={`kant-switch ${on ? 'on' : ''}`}
                      onClick={() => toggleSource(src.id)}
                      role="switch"
                      aria-checked={on}
                      aria-label={src.name}
                    >
                      <span className="kant-switch-knob" />
                    </button>
                  </div>
                )
              },
            )}
          </div>
        )}
      </div>

      <div className="prof-section">
        <button className="btn-ghost danger" onClick={resetAll}>
          Выйти из аккаунта
        </button>
      </div>
    </div>
  )
}
