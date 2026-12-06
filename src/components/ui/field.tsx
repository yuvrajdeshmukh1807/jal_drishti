import { useId, type ReactNode } from 'react'

import { FieldContext } from '@/components/ui/field-context'
import { cn } from '@/lib/utils'

interface FieldProps {
  label: string
  /** Helper text shown under the control. */
  hint?: string
  /** Validation message. Replaces the hint and marks the control invalid. */
  error?: string
  required?: boolean
  /** Shown beside the label for non-required fields. */
  optionalLabel?: string
  className?: string
  children: ReactNode
}

/** Label + control + hint/error, wired together for accessibility. */
export function Field({ label, hint, error, required = false, optionalLabel, className, children }: FieldProps) {
  const id = useId()
  const messageId = `${id}-message`
  const message = error ?? hint

  return (
    <FieldContext.Provider
      value={{ id, describedBy: message ? messageId : undefined, invalid: Boolean(error), required }}
    >
      <div className={cn('grid gap-1.5', className)}>
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor={id} className="text-sm font-medium text-foreground">
            {label}
            {required ? (
              <span className="ml-0.5 text-destructive" aria-hidden="true">
                *
              </span>
            ) : null}
          </label>
          {optionalLabel && !required ? (
            <span className="text-xs text-muted-foreground">{optionalLabel}</span>
          ) : null}
        </div>
        {children}
        {message ? (
          <p
            id={messageId}
            role={error ? 'alert' : undefined}
            className={cn('text-[0.8125rem] leading-snug', error ? 'text-destructive' : 'text-muted-foreground')}
          >
            {message}
          </p>
        ) : null}
      </div>
    </FieldContext.Provider>
  )
}
