import { ChevronDown } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'

import { useFieldControl } from '@/components/ui/field-context'
import { cn } from '@/lib/utils'

/** Shared look for every text-like control. 16px text on mobile avoids iOS zoom. */
const controlClasses = [
  'w-full min-w-0 rounded-md border border-input bg-card text-base text-foreground sm:text-sm',
  'placeholder:text-muted-foreground/80',
  'transition-[border-color,box-shadow] outline-none',
  'hover:border-sand-500',
  'focus-visible:border-forest-500 focus-visible:ring-3 focus-visible:ring-forest-500/20',
  'aria-invalid:border-destructive aria-invalid:focus-visible:ring-destructive/20',
  'disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-60',
]

export interface InputProps extends ComponentProps<'input'> {
  /** Icon rendered inside the control, before the text. */
  startIcon?: ReactNode
  /** Short unit or suffix rendered inside the control, e.g. "m" or "ft". */
  suffix?: ReactNode
}

export function Input({ className, startIcon, suffix, type = 'text', ...props }: InputProps) {
  const field = useFieldControl()

  const input = (
    <input
      type={type}
      className={cn(controlClasses, 'h-11 px-3', startIcon && 'pl-10', suffix && 'pr-12', className)}
      {...field}
      {...props}
    />
  )

  if (!startIcon && !suffix) return input

  return (
    <div className="relative">
      {startIcon ? (
        <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted-foreground [&_svg]:size-4">
          {startIcon}
        </span>
      ) : null}
      {input}
      {suffix ? (
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">
          {suffix}
        </span>
      ) : null}
    </div>
  )
}

export function Textarea({ className, rows = 4, ...props }: ComponentProps<'textarea'>) {
  const field = useFieldControl()

  return (
    <textarea
      rows={rows}
      className={cn(controlClasses, 'min-h-24 resize-y px-3 py-2.5 leading-relaxed', className)}
      {...field}
      {...props}
    />
  )
}

/** Native select — best behaviour on phones, styled to match Input. */
export function Select({ className, children, ...props }: ComponentProps<'select'>) {
  const field = useFieldControl()

  // min-w-0: a long option must not push the control wider than its column.
  return (
    <div className="relative min-w-0">
      <select
        className={cn(controlClasses, 'h-11 cursor-pointer appearance-none pr-10 pl-3', className)}
        {...field}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
      />
    </div>
  )
}
