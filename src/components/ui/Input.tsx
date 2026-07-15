import { forwardRef, type InputHTMLAttributes, type TextareaHTMLAttributes } from 'react'

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  search?: boolean
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { search, className = '', ...rest },
  ref,
) {
  const cls = ['sc-input', search ? 'sc-input--search' : '', className]
    .filter(Boolean)
    .join(' ')
  return <input ref={ref} className={cls} {...rest} />
})

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { className = '', ...rest },
  ref,
) {
  return <textarea ref={ref} className={`sc-textarea ${className}`.trim()} {...rest} />
})
