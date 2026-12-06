import { potentialMeta, type PotentialLevel } from '@/lib/demo-zones'
import { cn } from '@/lib/utils'

const order: PotentialLevel[] = ['low', 'moderate', 'high']
const shortLabel: Record<PotentialLevel, string> = { low: 'Low', moderate: 'Moderate', high: 'High' }

interface PotentialScaleProps {
  level: PotentialLevel
  /** Position along the scale, 0 (lowest) to 100 (highest). */
  score: number
  className?: string
}

/** Three-step low / moderate / high scale with a marker at the estimated position. */
export function PotentialScale({ level, score, className }: PotentialScaleProps) {
  const position = Math.min(98, Math.max(2, score))

  return (
    <div
      role="img"
      aria-label={`Groundwater potential: ${shortLabel[level]}`}
      className={cn('pt-3', className)}
    >
      <div className="relative">
        <div className="flex gap-1">
          {order.map((step) => (
            <span
              key={step}
              className={cn('h-2.5 flex-1 rounded-full', step !== level && 'opacity-30')}
              style={{ backgroundColor: potentialMeta[step].color }}
            />
          ))}
        </div>
        <span
          aria-hidden="true"
          className="absolute -top-1.5 size-5.5 -translate-x-1/2 rounded-full border-[3px] border-card bg-forest-900 shadow-card"
          style={{ left: `${position}%` }}
        />
      </div>
      <div className="mt-2.5 flex text-xs text-muted-foreground" aria-hidden="true">
        {order.map((step) => (
          <span
            key={step}
            className={cn('flex-1 text-center', step === level && 'font-semibold text-foreground')}
          >
            {shortLabel[step]}
          </span>
        ))}
      </div>
    </div>
  )
}
