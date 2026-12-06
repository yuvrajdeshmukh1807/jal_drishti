import { cn } from '@/lib/utils'

export type StrataTone = 'topsoil' | 'clay' | 'weathered' | 'aquifer' | 'bedrock'

export interface StrataLayer {
  label: string
  /** Depth at which this layer ends, in metres below ground. */
  toDepth: number
  tone: StrataTone
}

interface DepthProfileProps {
  layers: StrataLayer[]
  /** Depth of the water table, in metres. */
  waterTable?: number
  /** Suggested drilling depth, in metres. */
  recommendedDepth?: number
  unit?: string
  height?: number
  className?: string
}

const toneClasses: Record<StrataTone, string> = {
  topsoil: 'bg-clay-600 text-clay-100',
  clay: 'bg-clay-400 text-clay-700',
  weathered: 'bg-sand-400 text-sand-900',
  aquifer: 'bg-water-300 text-water-800',
  bedrock: 'bg-sand-700 text-sand-100',
}

/**
 * Cross-section of the ground under a site: soil strata, the water table and
 * the borewell shaft drawn to the recommended depth.
 */
export function DepthProfile({
  layers,
  waterTable,
  recommendedDepth,
  unit = 'm',
  height = 300,
  className,
}: DepthProfileProps) {
  const total = layers.at(-1)?.toDepth ?? 0
  if (total <= 0) return null

  const toPercent = (depth: number) => `${Math.min(100, (depth / total) * 100)}%`

  // Axis ticks: drop any boundary too close to the previous tick to label cleanly.
  const minTickGap = total * 0.08
  const ticks = layers.reduce<number[]>(
    (shown, layer) => (layer.toDepth - shown[shown.length - 1] >= minTickGap ? [...shown, layer.toDepth] : shown),
    [0],
  )

  const summary = [
    waterTable != null ? `water table at ${waterTable} ${unit}` : null,
    recommendedDepth != null ? `recommended drilling depth ${recommendedDepth} ${unit}` : null,
  ]
    .filter(Boolean)
    .join(', ')

  return (
    <figure className={cn('min-w-0', className)}>
      <div className="grid grid-cols-[2.75rem_minmax(0,1fr)] gap-2" style={{ height }}>
        {/* Depth axis */}
        <div className="numeric relative text-right text-[0.6875rem] text-muted-foreground" aria-hidden="true">
          {ticks.map((depth) => (
            <span
              key={depth}
              className={cn(
                'absolute right-0 whitespace-nowrap',
                depth === 0 ? 'top-0' : depth === total ? '-translate-y-full' : '-translate-y-1/2',
              )}
              style={depth === 0 ? undefined : { top: toPercent(depth) }}
            >
              {depth} {unit}
            </span>
          ))}
        </div>

        {/* Strata column */}
        <div
          role="img"
          aria-label={`Ground cross-section to ${total} ${unit}${summary ? `: ${summary}` : ''}`}
          className="relative overflow-hidden rounded-lg"
        >
          {layers.map((layer, index) => {
            const from = index === 0 ? 0 : layers[index - 1].toDepth
            const share = (layer.toDepth - from) / total
            const thin = share < 0.1
            // Too shallow to hold a line of text at this size; the axis and aria-label still cover it.
            const showLabel = share * height >= 14
            return (
              <div
                key={layer.toDepth}
                className={cn(
                  'absolute inset-x-0 flex px-3',
                  thin ? 'items-center' : 'items-start pt-2',
                  toneClasses[layer.tone],
                )}
                style={{ top: toPercent(from), height: toPercent(layer.toDepth - from) }}
              >
                {showLabel ? (
                  <span className="truncate pr-[26%] text-xs leading-none font-medium">{layer.label}</span>
                ) : null}
              </div>
            )
          })}

          {/* Borewell shaft */}
          {recommendedDepth != null ? (
            <div
              className="absolute top-0 right-[22%] w-2.5 rounded-b-sm bg-forest-950/85 ring-1 ring-sand-50/50"
              style={{ height: toPercent(recommendedDepth) }}
            />
          ) : null}

          {/* Water table */}
          {waterTable != null ? (
            <div
              className="absolute inset-x-0 border-t-2 border-dashed border-water-700"
              style={{ top: toPercent(waterTable) }}
            />
          ) : null}
        </div>
      </div>

      <figcaption className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 pl-[3.25rem] text-xs text-muted-foreground">
        {waterTable != null ? (
          <span className="inline-flex items-center gap-2">
            <span className="w-4 border-t-2 border-dashed border-water-700" aria-hidden="true" />
            Water table
            <span className="numeric font-medium text-foreground">
              {waterTable} {unit}
            </span>
          </span>
        ) : null}
        {recommendedDepth != null ? (
          <span className="inline-flex items-center gap-2">
            <span className="h-3 w-1.5 rounded-sm bg-forest-950" aria-hidden="true" />
            Drill to
            <span className="numeric font-medium text-foreground">
              {recommendedDepth} {unit}
            </span>
          </span>
        ) : null}
      </figcaption>
    </figure>
  )
}
