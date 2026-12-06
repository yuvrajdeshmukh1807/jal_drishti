import { cn } from '@/lib/utils'

interface MeterProps {
  label: string
  /** 0–100 */
  value: number
  /** Text shown beside the label; defaults to the percentage. */
  valueLabel?: string
  tone?: 'forest' | 'water' | 'clay'
  className?: string
}

const toneClasses = {
  forest: 'bg-forest-600',
  water: 'bg-water-500',
  clay: 'bg-clay-500',
}

/** Labelled horizontal measure — confidence, yield probability, tank level. */
export function Meter({ label, value, valueLabel, tone = 'forest', className }: MeterProps) {
  const clamped = Math.min(100, Math.max(0, value))

  return (
    <div className={cn('grid gap-2', className)}>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="text-muted-foreground">{label}</span>
        <span className="numeric font-medium text-foreground">{valueLabel ?? `${Math.round(clamped)}%`}</span>
      </div>
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={clamped}
        aria-valuetext={valueLabel}
        className="h-2 overflow-hidden rounded-full bg-sand-200"
      >
        <div className={cn('h-full rounded-full', toneClasses[tone])} style={{ width: `${clamped}%` }} />
      </div>
    </div>
  )
}
