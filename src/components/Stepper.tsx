import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Children, isValidElement, useEffect, useRef, type ReactElement, type ReactNode } from 'react'
import './Stepper.css'

type StepProps = {
  children: ReactNode
}

type StepperProps = {
  children: ReactNode
  currentStep: number
  onStepChange?: (step: number) => void
  stepLabels?: string[]
  className?: string
  renderFooter?: (ctx: {
    currentStep: number
    totalSteps: number
    isFirst: boolean
    isLast: boolean
    goBack: () => void
    goNext: () => void
  }) => ReactNode
  onFinalStepCompleted?: () => void
}

export function Step({ children }: StepProps) {
  return <>{children}</>
}

export default function Stepper({
  children,
  currentStep,
  onStepChange,
  stepLabels = [],
  className = '',
  renderFooter,
  onFinalStepCompleted,
}: StepperProps) {
  const shouldReduceMotion = useReducedMotion()
  const steps = Children.toArray(children).filter(isValidElement) as ReactElement<StepProps>[]
  const totalSteps = steps.length
  const activeIndex = Math.min(Math.max(currentStep - 1, 0), Math.max(totalSteps - 1, 0))
  const isFirst = activeIndex === 0
  const isLast = activeIndex === totalSteps - 1
  const activeStepRef = useRef<HTMLButtonElement>(null)
  const rowRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const activeStep = activeStepRef.current
    const row = rowRef.current
    if (!activeStep || !row || !window.matchMedia('(max-width: 720px)').matches) return
    const left = activeStep.offsetLeft - (row.clientWidth - activeStep.offsetWidth) / 2
    row.scrollTo({ left, behavior: shouldReduceMotion ? 'auto' : 'smooth' })
  }, [activeIndex, shouldReduceMotion])

  const goBack = () => {
    if (isFirst) return
    onStepChange?.(activeIndex)
  }

  const goNext = () => {
    if (isLast) {
      onFinalStepCompleted?.()
      return
    }
    onStepChange?.(activeIndex + 2)
  }

  return (
    <div className={`sc-stepper ${className}`.trim()}>
      <div className="sc-stepper-top">
        <div ref={rowRef} className="sc-stepper-row" role="tablist" aria-label="Шаги">
          {steps.map((_, index) => {
            const stepNumber = index + 1
            const isDone = index < activeIndex
            const isActive = index === activeIndex

            return (
              <div key={stepNumber} className="sc-stepper-item">
                <button
                  ref={isActive ? activeStepRef : undefined}
                  type="button"
                  className={`sc-step-indicator ${isActive ? 'is-active' : ''} ${isDone ? 'is-done' : ''}`}
                  onClick={() => onStepChange?.(stepNumber)}
                  aria-current={isActive ? 'step' : undefined}
                  aria-label={`${isDone ? 'Завершено: ' : ''}${stepLabels[index] || `Шаг ${stepNumber}`}`}
                >
                  <span className="sc-step-indicator-inner">
                    {isDone ? <span className="sc-step-check" /> : <span className="sc-step-number">{stepNumber}</span>}
                  </span>
                  <span className="sc-step-label">{stepLabels[index] || `Шаг ${stepNumber}`}</span>
                </button>
                {index < totalSteps - 1 && (
                  <div className="sc-step-connector" aria-hidden="true">
                    <motion.div
                      className="sc-step-connector-inner"
                      animate={{ scaleX: index < activeIndex ? 1 : 0 }}
                      transition={{ duration: shouldReduceMotion ? 0 : 0.32, ease: [0.22, 1, 0.36, 1] }}
                    />
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>

      <div className="sc-stepper-content">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeIndex}
            className="sc-step-panel sc-motion-tab-panel"
            initial={shouldReduceMotion ? false : { opacity: 0, y: 10, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={shouldReduceMotion ? undefined : { opacity: 0, y: -6, scale: 0.99 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.3, ease: [0.22, 1, 0.36, 1] }}
          >
            {steps[activeIndex]}
          </motion.div>
        </AnimatePresence>
      </div>

      {renderFooter ? (
        <div className="sc-stepper-footer">
          {renderFooter({ currentStep: activeIndex + 1, totalSteps, isFirst, isLast, goBack, goNext })}
        </div>
      ) : null}
    </div>
  )
}
