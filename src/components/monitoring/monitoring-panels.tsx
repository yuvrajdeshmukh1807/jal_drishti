import { ArrowDown, ArrowUp, CircleCheck, Hand, Minus, Radio, Trash2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Tip } from '@/components/ui/tooltip'
import { formatDate, formatMonthYear } from '@/lib/format'
import { readingSourceLabels } from '@/lib/monitoring/labels'
import { sensorGateway } from '@/lib/monitoring/sensors'
import type { MonthlyAverage } from '@/lib/monitoring/stats'
import type { AlertRecord, Borewell, Reading, Severity } from '@/lib/monitoring/types'
import { cn } from '@/lib/utils'

/* ----------------------------- Small pieces ----------------------------- */

/** Says whether a value was measured or estimated. Used beside every water level. */
export function KindBadge({ kind }: { kind: Reading['kind'] }) {
  return kind === 'measured' ? <Badge variant="success">Measured</Badge> : <Badge variant="warning">Estimated</Badge>
}

/** A change in depth, worded so the direction cannot be misread. */
export function ChangeText({ change, className }: { change: number; className?: string }) {
  if (change === 0) {
    return (
      <span className={cn('inline-flex items-center gap-1 text-muted-foreground', className)}>
        <Minus className="size-3.5" aria-hidden="true" />
        No change
      </span>
    )
  }
  const deeper = change > 0
  const Icon = deeper ? ArrowDown : ArrowUp
  return (
    <span className={cn('numeric inline-flex items-center gap-1 font-medium', deeper ? 'text-destructive' : 'text-forest-600', className)}>
      <Icon className="size-3.5" aria-hidden="true" />
      {Math.abs(change)} m {deeper ? 'deeper' : 'higher'}
    </span>
  )
}

export function StatTile({ label, children, note }: { label: string; children: ReactNode; note?: ReactNode }) {
  return (
    <Card className="p-4 sm:p-5">
      <p className="text-sm text-muted-foreground">{label}</p>
      <div className="mt-2.5">{children}</div>
      {note ? <div className="mt-2 text-[0.8125rem] leading-snug text-muted-foreground">{note}</div> : null}
    </Card>
  )
}

/* ------------------------------- Warnings ------------------------------- */

const severityStyles: Record<Severity, string> = {
  danger: 'border-destructive/30 bg-[#fbf1ee]',
  warning: 'border-clay-300 bg-clay-100/60',
  info: 'border-water-200 bg-water-50',
}

/** Current warnings for one borewell, followed by what the farmer can do about them. */
export function WarningPanel({ warnings, borewell }: { warnings: AlertRecord[]; borewell: Borewell }) {
  if (warnings.length === 0) {
    return (
      <Card className="flex items-start gap-3 border-forest-200 bg-forest-50 p-4 sm:p-5">
        <CircleCheck className="mt-0.5 size-5 shrink-0 text-forest-600" aria-hidden="true" />
        <div>
          <p className="text-subheading text-foreground">No warning signs</p>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            The recent measured readings for {borewell.code} show nothing unusual. Keep recording a reading every month.
          </p>
        </div>
      </Card>
    )
  }

  // Each alert carries the server's advice; the same step is listed once.
  const advice = warnings
    .flatMap((warning) => warning.recommendations)
    .filter((item, index, all) => all.findIndex((other) => other.id === item.id) === index)

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <ul className="grid content-start gap-3">
        {warnings.map((warning) => (
          <li key={warning.id} className={cn('rounded-xl border p-4', severityStyles[warning.severity])}>
            <p className="text-[0.9375rem] font-semibold text-foreground">{warning.title}</p>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{warning.body}</p>
            <p className="numeric mt-2 text-xs text-muted-foreground">Since {formatDate(warning.date)}</p>
          </li>
        ))}
      </ul>

      {advice.length ? (
        <Card className="p-4 sm:p-5">
          <h3 className="text-subheading text-foreground">What you can do</h3>
          <ol className="mt-3 grid gap-3.5">
            {advice.map((item, index) => (
              <li key={item.id} className="flex gap-3">
                <span className="numeric flex size-6 shrink-0 items-center justify-center rounded-full bg-forest-800 text-xs font-bold text-sand-50">
                  {index + 1}
                </span>
                <div>
                  <p className="text-sm font-medium text-foreground">{item.title}</p>
                  <p className="mt-0.5 text-[0.8125rem] leading-snug text-muted-foreground">{item.detail}</p>
                </div>
              </li>
            ))}
          </ol>
        </Card>
      ) : null}
    </div>
  )
}

/* ---------------------------- Monthly trends ---------------------------- */

/** Month-by-month averages, newest first, with the change from the month before. */
export function MonthlyTable({ months }: { months: MonthlyAverage[] }) {
  const rows = [...months].slice(-12).reverse()

  return (
    <table className="w-full text-left text-sm">
      <thead className="text-[0.8125rem] text-muted-foreground">
        <tr className="border-b">
          <th scope="col" className="py-2 pr-3 font-medium">
            Month
          </th>
          <th scope="col" className="px-3 py-2 font-medium">
            Average level
          </th>
          <th scope="col" className="py-2 pl-3 font-medium">
            Against the month before
          </th>
        </tr>
      </thead>
      <tbody className="divide-y">
        {rows.map((row) => (
          <tr key={row.month}>
            <th scope="row" className="py-2.5 pr-3 font-normal whitespace-nowrap text-foreground">
              {formatMonthYear(row.month)}
            </th>
            <td className="px-3 py-2.5">
              <span className="numeric font-medium text-foreground">{row.depth} m</span>
              {row.estimatedOnly ? <Badge variant="warning" className="ml-2">Estimated</Badge> : null}
            </td>
            <td className="py-2.5 pl-3">
              {row.change == null ? <span className="text-muted-foreground">—</span> : <ChangeText change={row.change} />}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/* ------------------------------- Readings ------------------------------- */

interface ReadingsTableProps {
  readings: Reading[]
  onRemove: (reading: Reading) => void
}

/** Every reading on record, newest first, each marked measured or estimated and by source. */
export function ReadingsTable({ readings, onRemove }: ReadingsTableProps) {
  const [showAll, setShowAll] = useState(false)
  const newestFirst = [...readings].reverse()
  const rows = showAll ? newestFirst : newestFirst.slice(0, 8)

  return (
    <div>
      {/* `relative` keeps the table's visually hidden labels inside this scroll area, so they cannot widen the page. */}
      <div className="relative overflow-x-auto">
        <table className="w-full min-w-[26rem] text-left text-sm">
          <thead className="text-[0.8125rem] text-muted-foreground">
            <tr className="border-b">
              <th scope="col" className="py-2 pr-3 font-medium">
                Date
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                Depth to water
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                Kind
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                Source
              </th>
              <th scope="col" className="py-2 pl-3">
                <span className="sr-only">Remove</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((reading) => (
              <tr key={reading.id ?? `${reading.date}:${reading.source}`}>
                <th scope="row" className="numeric py-2.5 pr-3 font-normal whitespace-nowrap text-foreground">
                  {formatDate(reading.date)}
                </th>
                <td className="numeric px-3 py-2.5 font-medium text-foreground">{reading.depth} m</td>
                <td className="px-3 py-2.5">
                  <KindBadge kind={reading.kind} />
                </td>
                <td className="px-3 py-2.5 whitespace-nowrap text-muted-foreground">{readingSourceLabels[reading.source]}</td>
                <td className="py-1 pl-3 text-right">
                  <Tip label="Remove this reading" side="left">
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-9 text-muted-foreground hover:text-destructive"
                      aria-label={`Remove the reading of ${formatDate(reading.date)}`}
                      onClick={() => onRemove(reading)}
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                  </Tip>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {newestFirst.length > 8 ? (
        <Button variant="link" className="mt-3" onClick={() => setShowAll((current) => !current)}>
          {showAll ? 'Show fewer' : `Show all ${newestFirst.length} readings`}
        </Button>
      ) : null}
    </div>
  )
}

/* -------------------------- Monitoring methods -------------------------- */

/** The two ways readings can arrive. Manual is in use; sensors are stated plainly as not connected. */
export function MonitoringMethods({ className }: { className?: string }) {
  const sensor = sensorGateway.status()

  return (
    <div className={cn('grid gap-3 sm:grid-cols-2', className)}>
      <div className="rounded-xl border border-forest-200 bg-forest-50 p-4">
        <div className="flex items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Hand className="size-4 text-forest-600" aria-hidden="true" />
            Manual readings
          </p>
          <Badge variant="success">In use</Badge>
        </div>
        <p className="mt-2 text-[0.8125rem] leading-snug text-muted-foreground">
          You measure the water level and enter it. One reading a month is enough to follow the trend.
        </p>
      </div>
      <div className="rounded-xl border border-dashed border-sand-400 bg-sand-100/60 p-4">
        <div className="flex items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Radio className="size-4 text-sand-600" aria-hidden="true" />
            Automatic sensor
          </p>
          <Badge variant="neutral">{sensor.available ? 'Available' : 'Not connected'}</Badge>
        </div>
        <p className="mt-2 text-[0.8125rem] leading-snug text-muted-foreground">{sensor.message}</p>
      </div>
    </div>
  )
}
