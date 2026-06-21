import { useEffect, useState } from 'react'
import { EXCHANGES, EXPERIENCE_STATUSES, experienceStatus } from '@/data/catalog'
import { useStore } from '@/store/useStore'
import { levelFromScore, scoreFrom } from '@/data/templates'
import { IconBolt, IconShield, IconUser, IconGear, IconCheck, IconBell } from '@/components/icons'
import { fetchMe, pinChange, setBiometric, setPush, type SecurityState } from '@/lib/api'
import { biometricAvailable, enableBiometricWithPin, haptic } from '@/lib/telegram'

const DAYS = ['ПН', 'ВТ', 'СР', 'ЧТ', 'ПТ', 'СБ', 'ВС']

export default function ProfileScreen() {
  const [settingsTab, setSettingsTab] = useState<'profile' | 'security' | 'templates' | 'sources'>('profile')
  const profile = useStore((s) => s.profile)
  const streak = useStore((s) => s.streak)
  const completedOrders = useStore((s) => s.completedOrders)
  const activity = useStore((s) => s.activityLog)
  const sent = useStore((s) => s.sentResponses)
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

  const total = activity.reduce((a, b) => a + b, 0)
  const maxAct = Math.max(...activity, 1)
  const rows = 5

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
          <p className="kicker">АКТИВНОСТЬ</p>
          <h3 className="prof-act-title">Твоя неделя</h3>
          <span className="prof-act-sub">{total} действий за период</span>
          <div className="heatmap">
            <div className="heatmap-days">
              {DAYS.map((d) => (
                <span key={d}>{d}</span>
              ))}
            </div>
            <div className="heatmap-grid">
              {Array.from({ length: rows }).map((_, r) => (
                <div className="heatmap-row" key={r}>
                  {activity.map((val, c) => {
                    const intensity = val / maxAct
                    const threshold = (rows - r) / rows
                    const filled = intensity >= threshold
                    return (
                      <span
                        key={c}
                        className={`hm-cell ${filled ? 'on' : ''}`}
                        style={filled ? { opacity: 0.4 + intensity * 0.6 } : undefined}
                      />
                    )
                  })}
                </div>
              ))}
            </div>
          </div>
          <div className="prof-act-stats">
            <div>
              <b className="gradient-text">{activity[activity.length - 1]}</b>
              <span>сегодня</span>
            </div>
            <div>
              <b className="gradient-text">{streak}</b>
              <span>стрик</span>
            </div>
            <div>
              <b className="gradient-text">{sent.length}</b>
              <span>откликов</span>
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
            <span>Telegram, цвет, окно</span>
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
          </>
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
