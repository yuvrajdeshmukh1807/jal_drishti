import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

import type { SeasonalYear } from '@/lib/monitoring/stats'

interface TooltipContentProps {
  active?: boolean
  label?: number | string
  payload?: ReadonlyArray<{ dataKey?: string | number; value?: number | string }>
}

function SeasonTooltip({ active, label, payload }: TooltipContentProps) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-md border bg-popover px-3 py-2 text-xs shadow-raised">
      <p className="font-medium text-foreground">{label}</p>
      {payload.map((entry) => (
        <p key={String(entry.dataKey)} className="numeric mt-1 text-muted-foreground">
          {entry.dataKey === 'preMonsoon' ? 'Before monsoon' : 'After monsoon'}:{' '}
          <span className="font-semibold text-foreground">{entry.value} m</span>
        </p>
      ))}
    </div>
  )
}

const axisTick = { fontSize: 12, fill: 'var(--color-muted-foreground)' }

/**
 * Deepest level before the monsoon and shallowest after it, year by year.
 * A taller bar means deeper water. The gap between a year's two bars is how
 * much the borewell recovered over that monsoon.
 */
export function SeasonalChart({ seasons, height = 240 }: { seasons: SeasonalYear[]; height?: number }) {
  const rows = seasons.slice(-6)
  const deepest = Math.max(...rows.flatMap((row) => [row.preMonsoon ?? 0, row.postMonsoon ?? 0]))
  const axisMax = Math.max(20, Math.ceil((deepest + 2) / 20) * 20)

  return (
    <div style={{ height }} className="w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barGap={2} barCategoryGap="22%">
          <CartesianGrid vertical={false} stroke="var(--color-sand-200)" />
          <XAxis dataKey="year" tickLine={false} axisLine={{ stroke: 'var(--color-sand-300)' }} tick={axisTick} tickMargin={8} />
          <YAxis
            domain={[0, axisMax]}
            ticks={Array.from({ length: axisMax / 20 + 1 }, (_, index) => index * 20)}
            width={44}
            tickLine={false}
            axisLine={false}
            tick={axisTick}
            tickFormatter={(value: number) => `${value} m`}
          />
          <Tooltip content={<SeasonTooltip />} cursor={{ fill: 'var(--color-sand-100)' }} />
          <Bar dataKey="preMonsoon" fill="var(--color-clay-400)" radius={[3, 3, 0, 0]} isAnimationActive={false} />
          <Bar dataKey="postMonsoon" fill="var(--color-water-400)" radius={[3, 3, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
