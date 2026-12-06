import { Droplets, LineChart, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

import { ROUTES } from '@/app/navigation'
import { AddReadingDialog } from '@/components/dashboard/add-reading-dialog'
import { TrendChart, type TrendRow } from '@/components/data/trend-chart'
import { EmptyState } from '@/components/feedback/states'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Select } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useAccount } from '@/lib/account/account-context'
import type { Borewell } from '@/lib/account/types'
import { formatMonthYear } from '@/lib/format'
import { monthlyAverages } from '@/lib/monitoring/stats'
import { cn } from '@/lib/utils'

const ranges = [
  { months: 12, label: '1 year' },
  { months: 36, label: '3 years' },
  { months: 60, label: '5 years' },
  { months: 120, label: '10 years' },
]

/** Measured readings only, averaged by month. */
function buildRows(borewell: Borewell, months: number): TrendRow[] {
  return monthlyAverages(borewell.readings)
    .filter((month) => !month.estimatedOnly)
    .map((month) => ({ date: month.month, borewell: month.depth }))
    .slice(-months)
}

interface GroundwaterTrendProps {
  /** Borewell to show first, e.g. from an alert link. */
  initialBorewellId?: string
  loading?: boolean
}

/** Interactive water-level history for one of the user's borewells: pick the borewell and the time range. */
export function GroundwaterTrend({ initialBorewellId, loading = false }: GroundwaterTrendProps) {
  const { borewells } = useAccount()
  const [choice, setChoice] = useState(initialBorewellId)
  const [months, setMonths] = useState(36)
  const [readingFor, setReadingFor] = useState<Borewell | null>(null)

  if (loading) {
    return (
      <Card className="p-4 sm:p-5" role="status" aria-label="Loading groundwater trend">
        <div className="flex flex-wrap gap-3">
          <Skeleton className="h-11 w-56" />
          <Skeleton className="h-11 w-64" />
        </div>
        <Skeleton className="mt-5 h-72 w-full" />
      </Card>
    )
  }

  const borewell = borewells.find((item) => item.id === choice) ?? borewells[0]
  if (!borewell) {
    return (
      <EmptyState
        icon={Droplets}
        title="No borewells to chart yet"
        description="Register a borewell and record its water level. Its history will be drawn here."
        action={
          <Button asChild>
            <Link to={ROUTES.borewellNew}>
              <Plus aria-hidden="true" />
              Register a borewell
            </Link>
          </Button>
        }
      />
    )
  }

  const rows = buildRows(borewell, months)
  const first = rows[0]
  const last = rows[rows.length - 1]
  const change = first && last ? Math.round(((last.borewell ?? 0) - (first.borewell ?? 0)) * 10) / 10 : null

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <label className="grid gap-1.5 md:w-72">
          <span className="text-sm font-medium text-foreground">Show water level for</span>
          <Select value={borewell.id} onChange={(event) => setChoice(event.target.value)}>
            {borewells.map((item) => (
              <option key={item.id} value={item.id}>
                {item.code} · {item.name}
              </option>
            ))}
          </Select>
        </label>

        <div role="group" aria-label="Time range" className="grid grid-cols-4 rounded-lg bg-sand-200/70 p-1 md:w-auto">
          {ranges.map((range) => (
            <button
              key={range.months}
              type="button"
              aria-pressed={months === range.months}
              onClick={() => setMonths(range.months)}
              className={cn(
                'min-h-9 rounded-md px-2 text-sm font-medium whitespace-nowrap outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring sm:px-3.5',
                months === range.months ? 'bg-card text-foreground shadow-card' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {range.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5">
        {rows.length === 0 ? (
          <EmptyState
            icon={LineChart}
            title={`No measured readings yet for ${borewell.code}`}
            description="Add a measured water-level reading and its trend will start to appear here."
            action={
              <Button onClick={() => setReadingFor(borewell)}>
                <Plus aria-hidden="true" />
                Add first reading
              </Button>
            }
          />
        ) : (
          <>
            <TrendChart rows={rows} borewellLabel={borewell.code} showBorewell showRegional={false} />
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
              <span className="inline-flex items-center gap-2 text-foreground">
                <span className="h-0.5 w-5 rounded-full bg-water-600" aria-hidden="true" />
                {borewell.code}, measured readings averaged by month
              </span>
              <span className="text-xs text-muted-foreground md:ml-auto">Lower on the chart means the water is deeper.</span>
            </div>
            {change !== null && first !== last ? (
              <p className="mt-4 rounded-lg bg-sand-100 px-4 py-3 text-sm leading-relaxed text-foreground">
                From {formatMonthYear(first.date)} to {formatMonthYear(last.date)}, the water in {borewell.code} went from{' '}
                <span className="numeric font-semibold">{first.borewell} m</span> to{' '}
                <span className="numeric font-semibold">{last.borewell} m</span> below ground
                {change === 0 ? '.' : ` — ${Math.abs(change)} m ${change > 0 ? 'deeper' : 'higher'}.`}
              </p>
            ) : null}
          </>
        )}
      </div>

      <AddReadingDialog borewell={readingFor} onClose={() => setReadingFor(null)} />
    </Card>
  )
}
