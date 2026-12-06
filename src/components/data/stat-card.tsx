import { TrendingDown, TrendingUp, type LucideIcon } from 'lucide-react'

import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'

interface StatCardProps {
  label: string
  value: string
  unit?: string
  icon?: LucideIcon
  /** Change versus the previous period, already formatted (e.g. "1.8 m"). */
  delta?: {
    value: string
    direction: 'up' | 'down'
    /** Whether this movement is good or bad for the farmer — drives colour, not direction. */
    sentiment: 'positive' | 'negative' | 'neutral'
  }
  hint?: string
  className?: string
}

/** A single headline measurement with optional trend. */
export function StatCard({ label, value, unit, icon: Icon, delta, hint, className }: StatCardProps) {
  const TrendIcon = delta?.direction === 'up' ? TrendingUp : TrendingDown

  return (
    <Card className={cn('p-4 sm:p-5', className)}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-muted-foreground">{label}</p>
        {Icon ? <Icon className="size-4 shrink-0 text-sand-600" aria-hidden="true" /> : null}
      </div>
      <p className="mt-3 flex items-baseline gap-1.5">
        <span className="numeric font-display text-[1.75rem] leading-none font-bold tracking-tight text-foreground">
          {value}
        </span>
        {unit ? <span className="text-sm text-muted-foreground">{unit}</span> : null}
      </p>
      {delta || hint ? (
        <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.8125rem] text-muted-foreground">
          {delta ? (
            <span
              className={cn(
                'numeric inline-flex items-center gap-1 font-medium',
                delta.sentiment === 'positive' && 'text-forest-600',
                delta.sentiment === 'negative' && 'text-destructive',
                delta.sentiment === 'neutral' && 'text-foreground',
              )}
            >
              <TrendIcon className="size-3.5" aria-hidden="true" />
              {delta.value}
            </span>
          ) : null}
          {hint ? <span>{hint}</span> : null}
        </p>
      ) : null}
    </Card>
  )
}
