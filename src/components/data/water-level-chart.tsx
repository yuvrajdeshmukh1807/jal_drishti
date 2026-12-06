import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

import type { SeriesPoint } from '@/types'

interface WaterLevelChartProps {
  /** Depth to water below ground level, in metres. */
  data: SeriesPoint[]
  height?: number
  unit?: string
  /**
   * Start the axis near the shallowest value instead of at ground level, so a
   * slow change across years is visible. The axis labels show the cut-off.
   */
  zoom?: boolean
}

interface TooltipContentProps {
  active?: boolean
  label?: string | number
  payload?: ReadonlyArray<{ value?: number | string }>
  unit?: string
}

function ChartTooltip({ active, label, payload, unit }: TooltipContentProps) {
  if (!active || !payload?.length) return null

  return (
    <div className="rounded-md border bg-popover px-3 py-2 text-xs shadow-raised">
      <p className="text-muted-foreground">{label}</p>
      <p className="numeric mt-0.5 text-sm font-semibold text-foreground">
        {payload[0].value} {unit} below ground
      </p>
    </div>
  )
}

const axisTick = { fontSize: 12, fill: 'var(--color-muted-foreground)' }

/**
 * Depth-to-water over time. The Y axis is inverted so the chart reads like
 * the ground itself: surface at the top, water filling from the line down.
 */
export function WaterLevelChart({ data, height = 260, unit = 'm', zoom = false }: WaterLevelChartProps) {
  const values = data.map((point) => point.value)
  const deepest = Math.max(...values, 0)
  const domainMax = zoom
    ? Math.ceil((deepest + 2) / 5) * 5
    : Math.max(10, Math.ceil((deepest * 1.2) / 10) * 10)
  const domainMin = zoom ? Math.max(0, Math.floor((Math.min(...values) - 2) / 5) * 5) : 0
  const ticks = zoom
    ? Array.from({ length: (domainMax - domainMin) / 5 + 1 }, (_, index) => domainMin + index * 5)
    : undefined

  return (
    <div style={{ height }} className="w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--color-sand-200)" />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={{ stroke: 'var(--color-sand-300)' }}
            tick={axisTick}
            tickMargin={8}
            minTickGap={16}
          />
          <YAxis
            reversed
            domain={[domainMin, domainMax]}
            ticks={ticks}
            width={44}
            tickLine={false}
            axisLine={false}
            tick={axisTick}
            tickFormatter={(value: number) => `${value} ${unit}`}
          />
          <Tooltip
            content={<ChartTooltip unit={unit} />}
            cursor={{ stroke: 'var(--color-sand-500)', strokeDasharray: '3 3' }}
          />
          <Area
            type="monotone"
            dataKey="value"
            baseValue={domainMax}
            stroke="var(--color-water-600)"
            strokeWidth={2}
            fill="var(--color-water-200)"
            fillOpacity={0.55}
            activeDot={{ r: 4, fill: 'var(--color-water-600)', stroke: 'var(--color-card)', strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
