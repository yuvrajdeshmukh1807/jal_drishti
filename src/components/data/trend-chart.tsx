import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

import { formatMonth, formatMonthYear } from '@/lib/format'

export interface TrendRow {
  /** Month, YYYY-MM. */
  date: string
  /** Depth to water in the selected borewell. */
  borewell?: number
  /** Average depth to water across the area. */
  regional?: number
}

interface TrendChartProps {
  rows: TrendRow[]
  borewellLabel?: string
  showBorewell: boolean
  showRegional: boolean
  height?: number
}

interface TooltipContentProps {
  active?: boolean
  label?: string | number
  payload?: ReadonlyArray<{ dataKey?: string | number; value?: number | string }>
  borewellLabel?: string
}

function TrendTooltip({ active, label, payload, borewellLabel }: TooltipContentProps) {
  if (!active || !payload?.length) return null

  return (
    <div className="rounded-md border bg-popover px-3 py-2 text-xs shadow-raised">
      <p className="font-medium text-foreground">{formatMonthYear(String(label))}</p>
      <ul className="mt-1.5 grid gap-1">
        {payload.map((entry) => (
          <li key={String(entry.dataKey)} className="flex items-center gap-2 text-muted-foreground">
            <span
              aria-hidden="true"
              className="size-2 rounded-full"
              style={{
                backgroundColor: entry.dataKey === 'borewell' ? 'var(--color-water-600)' : 'var(--color-forest-700)',
              }}
            />
            {entry.dataKey === 'borewell' ? (borewellLabel ?? 'Borewell') : 'Area average'}
            <span className="numeric ml-auto pl-3 font-semibold text-foreground">{entry.value} m</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

const axisTick = { fontSize: 12, fill: 'var(--color-muted-foreground)' }

/**
 * Depth to water over time for one borewell against the area average.
 * The Y axis is inverted: ground level is towards the top, so a line that
 * moves down the chart means the water is getting deeper.
 */
export function TrendChart({ rows, borewellLabel, showBorewell, showRegional, height = 300 }: TrendChartProps) {
  const values = rows.flatMap((row) => [
    ...(showBorewell && row.borewell != null ? [row.borewell] : []),
    ...(showRegional && row.regional != null ? [row.regional] : []),
  ])
  const domainMin = Math.max(0, Math.floor((Math.min(...values) - 4) / 5) * 5)
  const domainMax = Math.ceil((Math.max(...values) + 4) / 5) * 5
  const step = domainMax - domainMin > 30 ? 10 : 5
  const yTicks = Array.from(
    { length: Math.floor((domainMax - domainMin) / step) + 1 },
    (_, index) => domainMin + index * step,
  )

  // Up to two years: label months. Longer: label each January with its year.
  const shortRange = rows.length <= 24
  const ticks = shortRange
    ? rows.filter((_, index) => rows.length <= 12 || index % 2 === 0).map((row) => row.date)
    : rows.filter((row) => row.date.endsWith('-01')).map((row) => row.date)

  return (
    <div style={{ height }} className="w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--color-sand-200)" />
          <XAxis
            dataKey="date"
            ticks={ticks}
            tickFormatter={(date: string) => (shortRange ? formatMonth(date) : date.slice(0, 4))}
            tickLine={false}
            axisLine={{ stroke: 'var(--color-sand-300)' }}
            tick={axisTick}
            tickMargin={8}
            minTickGap={12}
          />
          <YAxis
            reversed
            domain={[domainMin, domainMax]}
            ticks={yTicks}
            width={44}
            tickLine={false}
            axisLine={false}
            tick={axisTick}
            tickFormatter={(value: number) => `${value} m`}
          />
          <Tooltip
            content={<TrendTooltip borewellLabel={borewellLabel} />}
            cursor={{ stroke: 'var(--color-sand-500)', strokeDasharray: '3 3' }}
          />
          {showBorewell ? (
            <Area
              type="monotone"
              dataKey="borewell"
              baseValue={domainMax}
              connectNulls
              stroke="var(--color-water-600)"
              strokeWidth={2}
              fill="var(--color-water-200)"
              fillOpacity={0.5}
              dot={rows.length <= 12 ? { r: 2.5, fill: 'var(--color-water-600)', strokeWidth: 0 } : false}
              activeDot={{ r: 4, fill: 'var(--color-water-600)', stroke: 'var(--color-card)', strokeWidth: 2 }}
              isAnimationActive={false}
            />
          ) : null}
          {showRegional ? (
            <Line
              type="monotone"
              dataKey="regional"
              connectNulls
              stroke="var(--color-forest-700)"
              strokeWidth={2}
              strokeDasharray="5 4"
              dot={false}
              activeDot={{ r: 4, fill: 'var(--color-forest-700)', stroke: 'var(--color-card)', strokeWidth: 2 }}
              isAnimationActive={false}
            />
          ) : null}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}
