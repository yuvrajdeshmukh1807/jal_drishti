import {
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { formatDate } from '@/lib/format'
import { addDays, fromTime, toTime } from '@/lib/monitoring/dates'
import type { Trend } from '@/lib/monitoring/stats'
import type { Reading } from '@/lib/monitoring/types'

interface LevelHistoryChartProps {
  readings: Reading[]
  /** The farmer's critical level, drawn as a line when set. */
  criticalDepth?: number
  /** Straight-line trend through measured readings. An estimate, drawn dashed. */
  trend?: Trend | null
  /** Show only the last this-many days. Omit for everything. */
  days?: number
  height?: number
}

interface Row {
  time: number
  measured?: number
  estimated?: number
}

interface TooltipContentProps {
  active?: boolean
  label?: number | string
  payload?: ReadonlyArray<{ dataKey?: string | number; value?: number | string }>
}

function HistoryTooltip({ active, label, payload }: TooltipContentProps) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-md border bg-popover px-3 py-2 text-xs shadow-raised">
      <p className="font-medium text-foreground">{formatDate(fromTime(Number(label)))}</p>
      {payload.map((entry) => (
        <p key={String(entry.dataKey)} className="numeric mt-1 text-muted-foreground">
          {entry.dataKey === 'measured' ? 'Measured' : 'Estimated'}:{' '}
          <span className="font-semibold text-foreground">{entry.value} m</span> below ground
        </p>
      ))}
    </div>
  )
}

const axisTick = { fontSize: 12, fill: 'var(--color-muted-foreground)' }
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** Tick positions on the first of a month: every month, quarter or year depending on the span. */
function timeTicks(start: number, end: number) {
  const spanMonths = (end - start) / (30.44 * 86_400_000)
  const step = spanMonths <= 14 ? 2 : spanMonths <= 48 ? 6 : 12
  const ticks: number[] = []
  const first = new Date(start)
  let year = first.getUTCFullYear()
  let month = first.getUTCMonth()
  for (;;) {
    const time = Date.UTC(year, month, 1)
    if (time > end) break
    if (time >= start && month % step === 0) ticks.push(time)
    month += 1
    if (month === 12) {
      month = 0
      year += 1
    }
  }
  return { ticks, yearly: step === 12 }
}

/**
 * A borewell's water levels over time.
 *
 * Measured readings are joined by a solid line with filled dots. Estimated
 * values are hollow dots that are never joined to the line, so a guess can
 * never be mistaken for a measurement. The Y axis is inverted: lower on the
 * chart means deeper water.
 */
export function LevelHistoryChart({ readings, criticalDepth, trend, days, height = 320 }: LevelHistoryChartProps) {
  const last = readings[readings.length - 1]
  const since = days && last ? addDays(last.date, -days) : null
  const shown = since ? readings.filter((reading) => reading.date >= since) : readings

  const rows: Row[] = shown.map((reading) => ({ time: toTime(reading.date), [reading.kind]: reading.depth }))
  const depths = shown.map((reading) => reading.depth)
  if (criticalDepth != null) depths.push(criticalDepth)

  const domainMin = Math.max(0, Math.floor((Math.min(...depths) - 3) / 5) * 5)
  const domainMax = Math.ceil((Math.max(...depths) + 3) / 5) * 5
  const step = domainMax - domainMin > 40 ? 10 : 5
  const yTicks = Array.from({ length: Math.floor((domainMax - domainMin) / step) + 1 }, (_, i) => domainMin + i * step)

  const start = rows[0].time
  const end = rows[rows.length - 1].time
  const padding = Math.max(86_400_000 * 5, (end - start) * 0.02)
  const { ticks, yearly } = timeTicks(start, end)

  // Clip the trend line to the visible period.
  let trendSegment: [{ x: number; y: number }, { x: number; y: number }] | null = null
  if (trend) {
    const t0 = toTime(trend.start.date)
    const t1 = toTime(trend.end.date)
    const depthAt = (time: number) => trend.start.depth + ((trend.end.depth - trend.start.depth) * (time - t0)) / (t1 - t0)
    const from = Math.max(t0, start)
    if (from < t1) trendSegment = [{ x: from, y: depthAt(from) }, { x: t1, y: trend.end.depth }]
  }

  const few = rows.length <= 40

  return (
    <div style={{ height }} className="w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={rows} margin={{ top: 12, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--color-sand-200)" />
          <XAxis
            dataKey="time"
            type="number"
            scale="time"
            domain={[start - padding, end + padding]}
            ticks={ticks}
            tickFormatter={(time: number) => {
              const date = new Date(time)
              return yearly ? String(date.getUTCFullYear()) : `${MONTHS[date.getUTCMonth()]} ${String(date.getUTCFullYear()).slice(2)}`
            }}
            tickLine={false}
            axisLine={{ stroke: 'var(--color-sand-300)' }}
            tick={axisTick}
            tickMargin={8}
            minTickGap={16}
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
          <Tooltip content={<HistoryTooltip />} cursor={{ stroke: 'var(--color-sand-500)', strokeDasharray: '3 3' }} />

          {criticalDepth != null ? (
            <ReferenceLine
              y={criticalDepth}
              stroke="var(--color-destructive)"
              strokeDasharray="6 4"
              strokeWidth={1.5}
              label={{
                value: `Critical level ${criticalDepth} m`,
                position: 'insideBottomRight',
                fontSize: 11,
                fill: 'var(--color-destructive)',
              }}
            />
          ) : null}

          {trendSegment ? (
            <ReferenceLine segment={trendSegment} stroke="var(--color-forest-700)" strokeDasharray="5 5" strokeWidth={1.5} />
          ) : null}

          <Line
            type="monotone"
            dataKey="measured"
            connectNulls
            stroke="var(--color-water-600)"
            strokeWidth={2}
            dot={few ? { r: 3, fill: 'var(--color-water-600)', strokeWidth: 0 } : false}
            activeDot={{ r: 5, fill: 'var(--color-water-600)', stroke: 'var(--color-card)', strokeWidth: 2 }}
            isAnimationActive={false}
          />
          <Line
            dataKey="estimated"
            stroke="none"
            dot={{ r: 4, fill: 'var(--color-card)', stroke: 'var(--color-clay-500)', strokeWidth: 2 }}
            activeDot={{ r: 5, fill: 'var(--color-card)', stroke: 'var(--color-clay-600)', strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}

/** Key for the history chart. Lists only what is actually drawn. */
export function LevelHistoryLegend({
  hasEstimated,
  hasCritical,
  hasTrend,
}: {
  hasEstimated: boolean
  hasCritical: boolean
  hasTrend: boolean
}) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-2 text-[0.8125rem] text-foreground">
      <li className="inline-flex items-center gap-2">
        <span className="relative h-0.5 w-5 rounded-full bg-water-600" aria-hidden="true">
          <span className="absolute top-1/2 left-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-water-600" />
        </span>
        Measured
      </li>
      {hasEstimated ? (
        <li className="inline-flex items-center gap-2">
          <span className="size-2.5 rounded-full border-2 border-clay-500 bg-card" aria-hidden="true" />
          Estimated (not measured)
        </li>
      ) : null}
      {hasTrend ? (
        <li className="inline-flex items-center gap-2">
          <span className="w-5 border-t-2 border-dashed border-forest-700" aria-hidden="true" />
          Estimated trend
        </li>
      ) : null}
      {hasCritical ? (
        <li className="inline-flex items-center gap-2">
          <span className="w-5 border-t-2 border-dashed border-destructive" aria-hidden="true" />
          Your critical level
        </li>
      ) : null}
    </ul>
  )
}
