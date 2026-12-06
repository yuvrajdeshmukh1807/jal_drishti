import { Meter } from '@/components/data/meter'
import { Badge } from '@/components/ui/badge'

/** Step 1 — a field parcel marked on a contour map. */
export function LocateIllustration() {
  return (
    <svg viewBox="0 0 240 150" aria-hidden="true" className="size-full">
      <rect width="240" height="150" fill="var(--color-sand-100)" />
      <g fill="none" stroke="var(--color-forest-300)" strokeWidth="1.25">
        <ellipse cx="96" cy="88" rx="34" ry="20" transform="rotate(-14 96 88)" />
        <ellipse cx="96" cy="88" rx="62" ry="38" transform="rotate(-14 96 88)" />
        <ellipse cx="96" cy="88" rx="92" ry="58" transform="rotate(-14 96 88)" />
        <ellipse cx="96" cy="88" rx="124" ry="80" transform="rotate(-14 96 88)" />
        <ellipse cx="96" cy="88" rx="158" ry="104" transform="rotate(-14 96 88)" />
      </g>
      <path d="M-10 124 C50 108 120 132 250 96" fill="none" stroke="var(--color-water-300)" strokeWidth="5" />
      <polygon
        points="104,42 170,34 182,82 118,94"
        fill="var(--color-forest-300)"
        fillOpacity="0.45"
        stroke="var(--color-forest-700)"
        strokeWidth="1.75"
        strokeDasharray="5 4"
      />
      <g transform="translate(142 66)">
        <path
          d="M0 0 C-9 -12 -13 -17 -13 -24 a13 13 0 0 1 26 0 C13 -17 9 -12 0 0 Z"
          fill="var(--color-forest-800)"
        />
        <circle cx="0" cy="-24" r="4.5" fill="var(--color-sand-50)" />
      </g>
    </svg>
  )
}

/** Step 2 — a survey line sweeping through the ground's layers. */
export function AnalyzeIllustration() {
  const layers = [
    { y: 22, height: 14, fill: 'var(--color-clay-600)' },
    { y: 36, height: 22, fill: 'var(--color-clay-400)' },
    { y: 58, height: 26, fill: 'var(--color-sand-400)' },
    { y: 84, height: 30, fill: 'var(--color-water-300)' },
    { y: 114, height: 18, fill: 'var(--color-sand-700)' },
  ]

  return (
    <svg viewBox="0 0 240 150" aria-hidden="true" className="size-full">
      <rect width="240" height="150" fill="var(--color-sand-100)" />
      <clipPath id="analyze-core">
        <rect x="36" y="22" width="168" height="110" rx="8" />
      </clipPath>
      <g clipPath="url(#analyze-core)">
        {layers.map((layer) => (
          <rect key={layer.y} x="36" y={layer.y} width="168" height={layer.height} fill={layer.fill} />
        ))}
        <g className="scan-sweep">
          <rect x="36" y="24" width="168" height="10" fill="var(--color-sand-50)" fillOpacity="0.35" />
          <rect x="36" y="33" width="168" height="2" fill="var(--color-forest-950)" />
        </g>
      </g>
      <g stroke="var(--color-sand-600)" strokeWidth="1.25">
        {[22, 49, 77, 104, 132].map((y) => (
          <line key={y} x1="24" y1={y} x2="31" y2={y} />
        ))}
      </g>
    </svg>
  )
}

/** Step 3 — how a result is presented. Values are a sample, not a prediction. */
export function ResultIllustration() {
  return (
    <div className="flex size-full flex-col justify-center gap-3 bg-sand-100 p-4 sm:p-5">
      <div className="rounded-lg border bg-card p-3.5 shadow-card">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-medium text-muted-foreground">Groundwater potential</p>
          <Badge variant="info">High</Badge>
        </div>
        <Meter className="mt-3" label="Confidence" value={78} tone="water" />
        <div className="mt-3 flex items-baseline justify-between border-t pt-3">
          <p className="text-xs font-medium text-muted-foreground">Suggested depth</p>
          <p className="numeric font-display text-base font-bold text-foreground">85 m</p>
        </div>
      </div>
      <p className="text-center text-[0.6875rem] text-muted-foreground">Sample result for illustration</p>
    </div>
  )
}
