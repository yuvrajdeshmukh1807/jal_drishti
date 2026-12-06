import { Inbox, LoaderCircle, RefreshCw, TriangleAlert, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

/* ------------------------------ Loading ------------------------------ */

export function Spinner({ className, label = 'Loading' }: { className?: string; label?: string }) {
  return (
    <span role="status" className="inline-flex items-center">
      <LoaderCircle className={cn('size-5 animate-spin text-forest-600', className)} aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </span>
  )
}

interface LoadingStateProps {
  /**
   * 'spinner' for short waits, 'cards' for stat/grid areas,
   * 'list' for tables and lists, 'page' for a full route.
   */
  variant?: 'spinner' | 'cards' | 'list' | 'page'
  label?: string
  className?: string
}

export function LoadingState({ variant = 'spinner', label = 'Loading…', className }: LoadingStateProps) {
  if (variant === 'cards') {
    return (
      <div role="status" aria-label={label} className={cn('grid gap-4 sm:grid-cols-2 lg:grid-cols-3', className)}>
        {[0, 1, 2].map((item) => (
          <div key={item} className="rounded-xl border bg-card p-4 sm:p-5">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="mt-4 h-8 w-28" />
            <Skeleton className="mt-3 h-3 w-36" />
          </div>
        ))}
      </div>
    )
  }

  if (variant === 'list') {
    return (
      <div role="status" aria-label={label} className={cn('divide-y rounded-xl border bg-card', className)}>
        {[0, 1, 2, 3].map((item) => (
          <div key={item} className="flex items-center gap-3 p-4">
            <Skeleton className="size-9 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1">
              <Skeleton className="h-3.5 w-2/5" />
              <Skeleton className="mt-2 h-3 w-3/5" />
            </div>
            <Skeleton className="hidden h-6 w-16 rounded-full xs:block" />
          </div>
        ))}
      </div>
    )
  }

  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-3 text-center',
        variant === 'page' ? 'min-h-[60dvh] px-4' : 'px-4 py-10',
        className,
      )}
    >
      <Spinner label={label} className={variant === 'page' ? 'size-6' : undefined} />
      <p className="text-sm text-muted-foreground" aria-hidden="true">
        {label}
      </p>
    </div>
  )
}

/* ------------------------------- Empty ------------------------------- */

interface EmptyStateProps {
  icon?: LucideIcon
  title: string
  description?: string
  /** Usually a single primary Button. */
  action?: ReactNode
  className?: string
}

export function EmptyState({ icon: Icon = Inbox, title, description, action, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center rounded-xl border border-dashed border-sand-400 bg-sand-100/60 px-5 py-10 text-center sm:py-14',
        className,
      )}
    >
      <span className="flex size-11 items-center justify-center rounded-full bg-sand-200 text-forest-700">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <h3 className="mt-4 text-subheading text-foreground">{title}</h3>
      {description ? (
        <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-muted-foreground">{description}</p>
      ) : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  )
}

/* ------------------------------- Error ------------------------------- */

interface ErrorStateProps {
  title?: string
  description?: string
  /** Renders a "Try again" button when provided. */
  onRetry?: () => void
  retrying?: boolean
  /** Extra action, e.g. a link back to safety. */
  action?: ReactNode
  className?: string
}

export function ErrorState({
  title = 'Something went wrong',
  description = 'We could not load this information. Check your connection and try again.',
  onRetry,
  retrying = false,
  action,
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center rounded-xl border border-destructive/25 bg-[#fbf1ee] px-5 py-10 text-center sm:py-14',
        className,
      )}
    >
      <span className="flex size-11 items-center justify-center rounded-full bg-[#f6e1dc] text-destructive">
        <TriangleAlert className="size-5" aria-hidden="true" />
      </span>
      <h3 className="mt-4 text-subheading text-foreground">{title}</h3>
      <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-muted-foreground">{description}</p>
      {onRetry || action ? (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          {onRetry ? (
            <Button variant="outline" onClick={onRetry} loading={retrying}>
              {retrying ? null : <RefreshCw aria-hidden="true" />}
              Try again
            </Button>
          ) : null}
          {action}
        </div>
      ) : null}
    </div>
  )
}
