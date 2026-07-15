import { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { IconShield, IconBolt, IconCheck, IconBackspace } from '@/components/icons'
import { pinSetup, pinVerify, setBiometric, type SecurityState } from '@/lib/api'
import { authenticateBiometric, biometricAvailable, enableBiometricWithPin, haptic } from '@/lib/telegram'

type LockMode = 'setup' | 'verify'

interface LockProps {
  mode: LockMode
  security: SecurityState
  onUnlocked: (security: SecurityState) => void
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del']

function useCountdown(target: number) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (target <= Date.now()) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [target])
  return Math.max(0, Math.ceil((target - now) / 1000))
}

export default function Lock({ mode, security, onUnlocked }: LockProps) {
  const [pin, setPin] = useState('')
  const [confirmPin, setConfirmPin] = useState('')
  const [phase, setPhase] = useState<'enter' | 'confirm'>('enter')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [askBiometric, setAskBiometric] = useState(false)
  const [lockedUntil, setLockedUntil] = useState(security.locked ? security.lockedUntil : 0)
  const [attemptsLeft, setAttemptsLeft] = useState(security.attemptsLeft)
  const canUseBiometric = useMemo(() => biometricAvailable() && security.biometricEnabled, [security.biometricEnabled])
  const lockSeconds = useCountdown(lockedUntil)

  const target = phase === 'confirm' ? confirmPin : pin
  // В verify знаем длину сохранённого PIN — показываем ровно столько точек и авто-подтверждаем.
  const knownLen =
    mode === 'verify' && security.pinLength && security.pinLength >= 4 && security.pinLength <= 6
      ? security.pinLength
      : 0
  const maxLen = knownLen || 6
  const isLocked = lockedUntil > Date.now()

  const title =
    mode === 'setup'
      ? phase === 'enter'
        ? 'Придумай PIN-код'
        : 'Повтори PIN-код'
      : 'Введи PIN-код'
  const subtitle =
    mode === 'setup'
      ? 'Двухфакторная аутентификация. Придумай PIN из 4–6 цифр — он будет защищать твои данные при каждом входе.'
      : 'Двухфакторная аутентификация. Введи PIN, чтобы защитить свои данные.'

  const reset = () => {
    setPin('')
    setConfirmPin('')
    setPhase('enter')
  }

  const submitSetup = async (finalPin: string) => {
    setBusy(true)
    setError('')
    const result = await pinSetup(finalPin)
    setBusy(false)
    if (result.ok && result.security) {
      haptic('success')
      if (biometricAvailable()) {
        setAskBiometric(true)
        // запомним PIN для возможного включения биометрии
        ;(window as unknown as { __kantPin?: string }).__kantPin = finalPin
        return
      }
      onUnlocked(result.security)
    } else {
      haptic('error')
      setError(result.error === 'invalid_pin_format' ? 'PIN должен быть 4–6 цифр' : 'Не удалось сохранить PIN. Попробуй ещё раз.')
      reset()
    }
  }

  const submitVerify = async (finalPin: string) => {
    setBusy(true)
    setError('')
    const result = await pinVerify(finalPin)
    setBusy(false)
    if (result.ok && result.security) {
      haptic('success')
      onUnlocked(result.security)
      return
    }
    haptic('error')
    if (result.security) {
      setAttemptsLeft(result.security.attemptsLeft)
      if (result.security.locked) setLockedUntil(result.security.lockedUntil)
    }
    if (result.error === 'locked') {
      setLockedUntil(result.lockedUntil ?? result.security?.lockedUntil ?? Date.now() + 5 * 60 * 1000)
      setError('Слишком много попыток. Вход временно заблокирован.')
    } else {
      setError('Неверный PIN.')
    }
    setPin('')
  }

  useEffect(() => {
    if (busy || askBiometric || isLocked) return
    if (mode === 'setup') {
      if (phase === 'enter' && pin.length >= 4 && pin.length <= 6) return
      if (phase === 'confirm' && confirmPin.length === pin.length) {
        if (confirmPin === pin) void submitSetup(pin)
        else {
          haptic('error')
          setError('PIN не совпал. Начни заново.')
          reset()
        }
      }
    } else if (mode === 'verify' && knownLen && pin.length === knownLen) {
      // Длина PIN известна — подтверждаем автоматически, без кнопки «Войти».
      void submitVerify(pin)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pin, confirmPin, phase])

  const press = (key: string) => {
    if (isLocked || busy) return
    haptic('light')
    setError('')
    if (key === 'del') {
      if (phase === 'confirm') setConfirmPin((v) => v.slice(0, -1))
      else setPin((v) => v.slice(0, -1))
      return
    }
    if (phase === 'confirm') {
      setConfirmPin((v) => (v.length < maxLen ? v + key : v))
    } else {
      setPin((v) => (v.length < maxLen ? v + key : v))
    }
  }

  const continueSetup = () => {
    if (pin.length < 4) {
      setError('Минимум 4 цифры')
      return
    }
    setPhase('confirm')
  }

  const tryBiometricLogin = async () => {
    setBusy(true)
    setError('')
    const token = await authenticateBiometric()
    if (!token) {
      setBusy(false)
      setError('Биометрия недоступна, введи PIN.')
      return
    }
    await submitVerify(token)
    setBusy(false)
  }

  const finishBiometricChoice = async (enable: boolean) => {
    const storedPin = (window as unknown as { __kantPin?: string }).__kantPin
    if (enable && storedPin) {
      const ok = await enableBiometricWithPin(storedPin)
      if (ok) await setBiometric(true)
    }
    delete (window as unknown as { __kantPin?: string }).__kantPin
    // после setup сессия уже уровня 2 — забираем актуальную security
    onUnlocked({ ...security, pinSet: true, biometricEnabled: enable })
  }

  useEffect(() => {
    if (mode === 'verify' && canUseBiometric && !isLocked) {
      void tryBiometricLogin()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="lock-screen">
      <div className="onb-bg" />
      <motion.div
        className="lock-card"
        initial={{ opacity: 0, y: 24, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="lock-logo">
          <IconShield width={26} height={26} />
        </div>
        <p className="kicker">SCOUT · ЗАЩИТА</p>

        {askBiometric ? (
          <>
            <h1 className="lock-title">Включить биометрию?</h1>
            <p className="lock-sub">Входи по отпечатку или Face ID вместо ввода PIN. PIN останется запасным способом.</p>
            <div className="lock-bio-actions">
              <button className="btn-primary" onClick={() => void finishBiometricChoice(true)}>
                <IconCheck width={16} height={16} />
                Включить биометрию
              </button>
              <button className="btn-ghost" onClick={() => void finishBiometricChoice(false)}>
                Позже, только PIN
              </button>
            </div>
          </>
        ) : (
          <>
            <h1 className="lock-title">{title}</h1>
            <p className="lock-sub">{subtitle}</p>

            <div className="pin-dots">
              {Array.from({ length: maxLen }).map((_, i) => (
                <span key={i} className={`pin-dot ${i < target.length ? 'on' : ''}`} />
              ))}
            </div>

            {error && <div className="lock-error">{error}</div>}
            {isLocked ? (
              <div className="lock-locked">
                <IconShield width={15} height={15} />
                Разблокировка через {lockSeconds} с
              </div>
            ) : (
              mode === 'verify' &&
              attemptsLeft < 5 && <div className="lock-attempts">Осталось попыток: {attemptsLeft}</div>
            )}

            <div className={`pin-pad ${isLocked ? 'disabled' : ''}`}>
              {KEYS.map((key, index) =>
                key === '' ? (
                  <span key={index} className="pin-key-empty" aria-hidden="true" />
                ) : (
                  <button
                    key={index}
                    className={`pin-key ${key === 'del' ? 'del' : ''}`}
                    onClick={() => press(key)}
                    disabled={isLocked || busy}
                    aria-label={key === 'del' ? 'Удалить цифру' : key}
                  >
                    {key === 'del' ? <IconBackspace width={22} height={22} /> : key}
                  </button>
                ),
              )}
            </div>

            {mode === 'setup' && phase === 'enter' && (
              <button className="btn-primary lock-continue" onClick={continueSetup} disabled={pin.length < 4 || busy}>
                <IconBolt width={16} height={16} />
                Далее
              </button>
            )}
            {mode === 'verify' && (
              <button
                className="btn-primary lock-continue"
                onClick={() => void submitVerify(pin)}
                disabled={pin.length < 4 || busy || isLocked}
              >
                <IconBolt width={16} height={16} />
                Войти
              </button>
            )}
            {mode === 'verify' && canUseBiometric && !isLocked && (
              <button className="btn-ghost lock-bio" onClick={() => void tryBiometricLogin()} disabled={busy}>
                Войти по биометрии
              </button>
            )}
          </>
        )}
      </motion.div>
    </div>
  )
}
