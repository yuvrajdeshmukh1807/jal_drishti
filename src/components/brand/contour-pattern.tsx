import { cn } from '@/lib/utils'

/**
 * Decorative topographic contour lines — a quiet nod to land surveys.
 * Colour comes from `currentColor`; set text colour and opacity on the wrapper.
 */
export function ContourPattern({ className }: { className?: string }) {
  const rings = [
    { rx: 70, ry: 44 },
    { rx: 120, ry: 78 },
    { rx: 172, ry: 114 },
    { rx: 226, ry: 152 },
    { rx: 282, ry: 192 },
    { rx: 340, ry: 234 },
    { rx: 400, ry: 278 },
  ]

  return (
    <svg
      viewBox="0 0 800 520"
      fill="none"
      aria-hidden="true"
      preserveAspectRatio="xMidYMid slice"
      className={cn('pointer-events-none', className)}
    >
      <g stroke="currentColor" strokeWidth="1.25">
        {rings.map((ring, index) => (
          <ellipse
            key={ring.rx}
            cx={560 - index * 6}
            cy={210 + index * 9}
            rx={ring.rx}
            ry={ring.ry}
            transform={`rotate(${-18 + index * 2.5} 560 210)`}
          />
        ))}
        {rings.slice(0, 4).map((ring, index) => (
          <ellipse
            key={`b-${ring.rx}`}
            cx={110 + index * 5}
            cy={460 - index * 6}
            rx={ring.rx * 0.9}
            ry={ring.ry * 0.8}
            transform={`rotate(${14 - index * 3} 110 460)`}
          />
        ))}
      </g>
    </svg>
  )
}
