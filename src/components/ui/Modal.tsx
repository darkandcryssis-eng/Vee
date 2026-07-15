import { type ReactNode, useId } from 'react'
import Portal from '@/components/Portal'
import useDialogFocus from '@/hooks/useDialogFocus'

interface ModalProps {
  open: boolean
  onClose: () => void
  title?: ReactNode
  eyebrow?: ReactNode
  head?: ReactNode
  footer?: ReactNode
  children?: ReactNode
  maxWidth?: number
  closeOnBackdrop?: boolean
}

export default function Modal({
  open,
  onClose,
  title,
  eyebrow,
  head,
  footer,
  children,
  maxWidth,
  closeOnBackdrop = true,
}: ModalProps) {
  const titleId = useId()
  const dialogRef = useDialogFocus<HTMLDivElement>(open, onClose)

  if (!open) return null

  return (
    <Portal>
      <div className="sc-overlay" onClick={closeOnBackdrop ? onClose : undefined}>
        <div
          ref={dialogRef}
          className="sc-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby={title ? titleId : undefined}
          aria-label={title ? undefined : 'Диалог'}
          tabIndex={-1}
          onClick={(e) => e.stopPropagation()}
          style={maxWidth ? { maxWidth } : undefined}
        >
          <div className="sc-modal__head">
            {head ?? (
              <div>
                {eyebrow && <span className="sc-h-eyebrow">{eyebrow}</span>}
                {title && <h2 id={titleId} className="sc-h2" style={{ marginTop: 4 }}>{title}</h2>}
              </div>
            )}
            <button type="button" className="sc-modal__close" aria-label="Закрыть" onClick={onClose}>
              ×
            </button>
          </div>
          <div className="sc-modal__body">{children}</div>
          {footer && <div className="sc-modal__foot">{footer}</div>}
        </div>
      </div>
    </Portal>
  )
}
