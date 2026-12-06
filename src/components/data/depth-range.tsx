import { cn } from '@/lib/utils'

interface DepthRangeProps {
  min: number
  max: number
  /** Deepest value on the scale. */
  scaleMax: number
  unit?: string
  className?: string
}

/** A depth scale from ground level with the likely range highlighted. */
export function DepthRange({ min, max, scaleMax, unit = 'm', className }: DepthRangeProps) {
  const left = (min / scaleMax) * 100
  const width = ((max - min) / scaleMax) * 100
  const ticks = [0, scaleMax / 3, (scaleMax / 3) * 2, scaleMax].map(Math.round)

  return (
    <div
      role="img"
      aria-label={`Estimated depth to water: ${min} to ${max} ${unit}`}
      className={cn('pt-3', className)}
    >
      <div className="relative h-2.5 rounded-full bg-sand-200">
        <span
          className="absolute inset-y-0 rounded-full bg-water-500"
          style={{ left: `${left}%`, width: `${width}%` }}
        />
      </div>
      <div className="numeric mt-2.5 flex justify-between text-xs text-muted-foreground" aria-hidden="true">
        {ticks.map((tick, index) => (
          <span key={tick}>{index === 0 ? 'Ground' : `${tick} ${unit}`}</span>
        ))}
      </div>
    </div>
  )
}
