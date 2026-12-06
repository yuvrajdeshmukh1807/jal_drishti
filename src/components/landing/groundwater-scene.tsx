import { useId } from 'react'

import { cn } from '@/lib/utils'

const W = 1440
const H = 600
const WELL_X = 1180

/** Points of a gently undulating horizon, deterministic so the scene never shifts. */
function ridge(base: number, amplitude: number, frequency: number, phase: number) {
  const points: string[] = []
  for (let x = 0; x <= W; x += 40) {
    const y =
      base +
      Math.sin(x * frequency + phase) * amplitude +
      Math.sin(x * frequency * 2.3 + phase * 1.7) * amplitude * 0.4
    points.push(`${x},${y.toFixed(1)}`)
  }
  return points
}

/** Closed shape filling everything below a ridge. */
function below(base: number, amplitude: number, frequency: number, phase: number) {
  return `M0,${H} L${ridge(base, amplitude, frequency, phase).join(' L')} L${W},${H} Z`
}

const FIELD_TOP = [186, 5, 0.004, 0.6] as const
const SURFACE = [216, 4, 0.004, 0.9] as const
const WATER_TABLE_Y = 372

const fieldColors = [
  'var(--color-forest-500)',
  'var(--color-forest-400)',
  'var(--color-sand-400)',
  'var(--color-forest-600)',
  'var(--color-forest-300)',
]

function Tree({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <rect x="-2" y="-16" width="4" height="16" rx="1" fill="var(--color-clay-700)" />
      <circle cx="0" cy="-26" r="14" fill="var(--color-forest-700)" />
      <circle cx="-9" cy="-19" r="9" fill="var(--color-forest-600)" />
      <circle cx="9" cy="-20" r="8" fill="var(--color-forest-600)" />
    </g>
  )
}

function StrataLabel({ y, children, light = false }: { y: number; children: string; light?: boolean }) {
  return (
    <text
      x={WELL_X + 30}
      y={y}
      fontSize="16"
      fontWeight="600"
      fontFamily="var(--font-sans)"
      fill={light ? 'var(--color-sand-50)' : 'var(--color-forest-950)'}
    >
      {children}
    </text>
  )
}

/**
 * Hero illustration: farmland above, the ground cut away below to show soil,
 * weathered rock, a water-bearing layer and bedrock, with a borewell reaching
 * the water. Drawn entirely from design tokens; not to scale.
 */
export function GroundwaterScene({ className }: { className?: string }) {
  const clipId = useId()

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMaxYMin slice"
      role="img"
      aria-label="Illustration of farmland with a borewell passing through topsoil, clay and weathered rock to reach a water-bearing rock layer above bedrock."
      className={cn('block w-full', className)}
    >
      {/* Sun and distant hills */}
      <circle cx="1310" cy="78" r="34" fill="var(--color-clay-200)" />
      <path d={below(150, 22, 0.0035, 2.1)} fill="var(--color-forest-100)" />
      <path d={below(172, 14, 0.006, 0.4)} fill="var(--color-forest-200)" />

      {/* Fields: a strip of farmland seen at an angle */}
      <clipPath id={clipId}>
        <path d={below(...FIELD_TOP)} />
      </clipPath>
      <g clipPath={`url(#${clipId})`}>
        <rect x="0" y="160" width={W} height="80" fill="var(--color-forest-500)" />
        {Array.from({ length: 10 }, (_, index) => {
          const x = index * 170 - 90
          return (
            <g key={x}>
              <polygon
                points={`${x},236 ${x + 170},236 ${x + 226},168 ${x + 56},168`}
                fill={fieldColors[index % fieldColors.length]}
              />
              {Array.from({ length: 7 }, (_, row) => {
                const rowX = x + 22 + row * 22
                return (
                  <line
                    key={rowX}
                    x1={rowX}
                    y1="236"
                    x2={rowX + 56}
                    y2="168"
                    stroke="var(--color-forest-950)"
                    strokeOpacity="0.14"
                    strokeWidth="2"
                  />
                )
              })}
            </g>
          )
        })}
      </g>

      {/* Underground layers, painted top to bottom */}
      <path d={below(...SURFACE)} fill="var(--color-clay-600)" />
      <path d={below(248, 5, 0.005, 2.4)} fill="var(--color-clay-400)" />
      <path d={below(312, 7, 0.0045, 4.1)} fill="var(--color-sand-400)" />
      {Array.from({ length: 78 }, (_, index) => (
        <ellipse
          key={index}
          cx={(index * 197.3) % W}
          cy={326 + ((index * 61.7) % 60)}
          rx={3 + (index % 4)}
          ry={2 + (index % 3)}
          fill="var(--color-sand-600)"
          fillOpacity="0.35"
        />
      ))}

      {/* Saturated zone between the water table and the aquifer */}
      <rect x="0" y={WATER_TABLE_Y} width={W} height="40" fill="var(--color-water-300)" fillOpacity="0.4" />

      <path d={below(396, 8, 0.0038, 1.2)} fill="var(--color-water-300)" />
      {Array.from({ length: 18 }, (_, index) => {
        const x = index * 84 + 14
        const y = 414 + ((index * 37) % 78)
        return (
          <polyline
            key={x}
            points={`${x},${y} ${x + 30},${y + 13} ${x + 52},${y + 7} ${x + 92},${y + 24}`}
            fill="none"
            stroke="var(--color-water-500)"
            strokeOpacity="0.75"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        )
      })}

      <path d={below(512, 9, 0.0042, 3.3)} fill="var(--color-sand-700)" />
      {Array.from({ length: 10 }, (_, index) => {
        const x = index * 150 + 46
        return (
          <path
            key={x}
            d={`M${x},534 l22,20 l-9,22`}
            fill="none"
            stroke="var(--color-sand-900)"
            strokeOpacity="0.45"
            strokeWidth="1.5"
          />
        )
      })}

      {/* Water table */}
      <line
        x1="0"
        y1={WATER_TABLE_Y}
        x2={W}
        y2={WATER_TABLE_Y}
        stroke="var(--color-water-700)"
        strokeWidth="2"
        strokeDasharray="10 8"
        className="water-drift"
      />
      <text
        x={WELL_X - 26}
        y={WATER_TABLE_Y - 10}
        textAnchor="end"
        fontSize="15"
        fontWeight="600"
        fontFamily="var(--font-sans)"
        fill="var(--color-water-800)"
      >
        Water table
      </text>

      {/* Trees and a farmhouse */}
      <Tree x={236} y={204} scale={0.9} />
      <Tree x={278} y={206} scale={0.7} />
      <Tree x={640} y={205} scale={0.8} />
      <Tree x={1016} y={206} />
      <Tree x={1056} y={207} scale={0.72} />
      <g transform="translate(1298 208)">
        <rect x="0" y="-22" width="40" height="22" fill="var(--color-sand-100)" />
        <polygon points="-5,-22 20,-40 45,-22" fill="var(--color-clay-500)" />
        <rect x="16" y="-13" width="8" height="13" fill="var(--color-clay-700)" />
      </g>
      <Tree x={1362} y={207} scale={0.8} />

      {/* Borewell: head and outlet above ground */}
      <rect x={WELL_X - 5} y="176" width="10" height="38" rx="1.5" fill="var(--color-forest-900)" />
      <rect x={WELL_X - 8} y="172" width="16" height="6" rx="2" fill="var(--color-forest-950)" />
      <path
        d={`M${WELL_X + 5},186 h26 v9`}
        fill="none"
        stroke="var(--color-forest-900)"
        strokeWidth="5"
        strokeLinejoin="round"
      />
      <line
        x1={WELL_X + 31}
        y1="197"
        x2={WELL_X + 31}
        y2="207"
        stroke="var(--color-water-400)"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <rect x={WELL_X + 19} y="206" width="26" height="6" rx="2" fill="var(--color-water-300)" />

      {/* Borewell: shaft with standing water */}
      <rect x={WELL_X - 6} y="212" width="12" height="276" rx="2" fill="var(--color-forest-950)" />
      <rect
        x={WELL_X - 3}
        y={WATER_TABLE_Y}
        width="6"
        height={486 - WATER_TABLE_Y}
        rx="1.5"
        fill="var(--color-water-300)"
      />

      {/* Water moving through fractures towards the well */}
      <g fill="none" stroke="var(--color-water-800)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d={`M${WELL_X - 62},462 h38 m-7,-5 l7,5 l-7,5`} />
        <path d={`M${WELL_X - 56},482 h32 m-7,-5 l7,5 l-7,5`} />
        <path d={`M${WELL_X + 62},474 h-38 m7,-5 l-7,5 l7,5`} />
      </g>

      {/* Layer names */}
      <StrataLabel y={238} light>
        Topsoil
      </StrataLabel>
      <StrataLabel y={286}>Clay</StrataLabel>
      <StrataLabel y={348}>Weathered rock</StrataLabel>
      <StrataLabel y={436}>Water-bearing rock</StrataLabel>
      <StrataLabel y={548} light>
        Bedrock
      </StrataLabel>
    </svg>
  )
}
