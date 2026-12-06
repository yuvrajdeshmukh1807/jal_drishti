import { ArrowLeft, MapPinOff, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'

import { ROUTES } from '@/app/navigation'
import { AddReadingDialog } from '@/components/dashboard/add-reading-dialog'
import { DashboardSection } from '@/components/dashboard/dashboard-section'
import { EmptyState, LoadingState } from '@/components/feedback/states'
import { PageHeader } from '@/components/layout/page-header'
import { FailureRiskPanel } from '@/components/monitoring/failure-risk-panel'
import { LevelHistoryChart, LevelHistoryLegend } from '@/components/monitoring/level-history-chart'
import {
  ChangeText,
  KindBadge,
  MonitoringMethods,
  MonthlyTable,
  ReadingsTable,
  StatTile,
  WarningPanel,
} from '@/components/monitoring/monitoring-panels'
import { SeasonalChart } from '@/components/monitoring/seasonal-chart'
import { Badge, StatusBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogClose, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { useToast } from '@/components/ui/toast-context'
import { useDocumentTitle } from '@/hooks/use-document-title'
import { useAccount, useAction, useBorewellAlerts, useDataReady } from '@/lib/account/account-context'
import { formatDate } from '@/lib/format'
import { monitoringConfig } from '@/lib/monitoring/config'
import { daysBetween, today } from '@/lib/monitoring/dates'
import { forecastAvailability } from '@/lib/monitoring/forecast'
import { borewellTypeLabels, pumpTypeLabels } from '@/lib/monitoring/labels'
import {
  changeOverYear,
  changeSincePrevious,
  latestReading,
  linearTrend,
  measuredOnly,
  monthlyAverages,
  seasonalByYear,
} from '@/lib/monitoring/stats'
import type { Borewell, Reading } from '@/lib/monitoring/types'
import { cn } from '@/lib/utils'

const ranges = [
  { days: 365, label: '1 year' },
  { days: 1096, label: '3 years' },
  { days: 0, label: 'All' },
]

const bigNumber = 'numeric font-display text-[1.75rem] leading-none font-bold tracking-tight text-foreground'

function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[9rem_minmax(0,1fr)] gap-3 py-2.5 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-foreground">{children}</dd>
    </div>
  )
}

const notGiven = <span className="text-muted-foreground">Not given</span>

/** Change the critical level for a borewell. */
function CriticalLevelDialog({ borewell, open, onOpenChange }: { borewell: Borewell; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { updateBorewell } = useAccount()
  const action = useAction()
  const toast = useToast()
  const suggested = Math.round(borewell.drillingDepth * monitoringConfig.defaultCriticalShare)
  const [value, setValue] = useState(String(borewell.criticalDepth ?? suggested))
  const [submitted, setSubmitted] = useState(false)

  const depth = Number(value)
  const error =
    value === '' || (depth > 0 && depth <= borewell.drillingDepth)
      ? undefined
      : `Enter a depth between 1 and ${borewell.drillingDepth} m, or leave it empty for no critical level.`

  const save = async (event: FormEvent) => {
    event.preventDefault()
    setSubmitted(true)
    if (error) return
    // null switches the warning off on the server.
    const done = await action.run(async () => {
      await updateBorewell(borewell.id, { criticalDepth: value === '' ? null : depth })
      return true
    })
    if (done) {
      toast(value === '' ? 'Critical level warning switched off' : 'Critical level saved', {
        detail: value === '' ? undefined : `You are warned when the water nears ${depth} m.`,
      })
      onOpenChange(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="Critical water level"
        description="You are warned when the measured water level comes close to this depth. Set it to the level at which this borewell stops giving enough water."
      >
        <form onSubmit={save} noValidate className="grid gap-4">
          <Field
            label="Warn me when the water reaches"
            hint={`Suggested: ${suggested} m (${monitoringConfig.defaultCriticalShare * 100}% of the drilled depth). Leave empty to switch this warning off.`}
            error={submitted ? error : (action.error ?? undefined)}
          >
            <Input
              type="number"
              inputMode="decimal"
              min={1}
              max={borewell.drillingDepth}
              value={value}
              onChange={(event) => setValue(event.target.value)}
              suffix="m"
            />
          </Field>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="ghost">Cancel</Button>
            </DialogClose>
            <Button type="submit" loading={action.pending}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** Monitoring dashboard for one borewell. */
export default function BorewellDetailPage() {
  const { borewellId } = useParams()
  const navigate = useNavigate()
  const { borewells, removeReading, removeBorewell } = useAccount()
  const borewell = borewells.find((item) => item.id === borewellId)
  const warnings = useBorewellAlerts(borewell?.id)
  const readingAction = useAction()
  const removeAction = useAction()
  const toast = useToast()
  const [readingToRemove, setReadingToRemove] = useState<Reading | null>(null)
  const ready = useDataReady()

  const [addingReading, setAddingReading] = useState(false)
  const [editingCritical, setEditingCritical] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [days, setDays] = useState(1096)

  useDocumentTitle(borewell ? undefined : ready ? 'Borewell not found' : 'Loading borewell')

  // While the records are still arriving, an unknown id is not yet "not found".
  if (!borewell && !ready) return <LoadingState variant="cards" label="Loading this borewell" />

  if (!borewell) {
    return (
      <EmptyState
        icon={MapPinOff}
        title="Borewell not found"
        description="This borewell is not in your account. It may have been removed."
        action={
          <Button asChild>
            <Link to={ROUTES.borewells}>See my borewells</Link>
          </Button>
        }
      />
    )
  }

  const readings = borewell.readings
  const measured = measuredOnly(readings)
  const latest = latestReading(readings)
  const latestMeasured = latestReading(measured)
  const sincePrevious = changeSincePrevious(readings)
  const overYear = changeOverYear(readings, monitoringConfig.yearBracketDays, monitoringConfig.yearNearestDays)
  const trend = linearTrend(readings)
  const months = monthlyAverages(readings)
  const seasons = seasonalByYear(readings).filter((season) => season.preMonsoon != null || season.postMonsoon != null)
  const forecast = forecastAvailability(readings)
  const hasEstimated = readings.some((reading) => reading.kind === 'estimated')
  const age = latestMeasured ? daysBetween(latestMeasured.date, today()) : null

  return (
    <div className="grid gap-8">
      <div>
        <Button asChild variant="link" className="mb-3 text-muted-foreground">
          <Link to={ROUTES.borewells}>
            <ArrowLeft aria-hidden="true" />
            My borewells
          </Link>
        </Button>
        <PageHeader
          eyebrow={borewell.code}
          title={borewell.name}
          description={borewell.location}
          actions={
            <Button onClick={() => setAddingReading(true)}>
              <Plus aria-hidden="true" />
              Add reading
            </Button>
          }
        />
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted-foreground">
          <StatusBadge status={borewell.status} />
          <span>
            {latestMeasured
              ? `Last measured ${formatDate(latestMeasured.date)} (${age === 0 ? 'today' : `${age} days ago`})`
              : 'Not measured yet'}
          </span>
        </div>
      </div>

      {!ready ? (
        <LoadingState variant="cards" label="Loading monitoring data" />
      ) : (
        <>
          <DashboardSection title="Warnings" help="Raised by fixed rules applied to your measured readings. Estimated values are never used.">
            <WarningPanel warnings={warnings} borewell={borewell} />
          </DashboardSection>

          {/* Headline figures */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatTile
              label="Latest water level"
              note={latest ? formatDate(latest.date) : 'Add a reading to begin.'}
            >
              {latest ? (
                <div className="flex flex-wrap items-center gap-2.5">
                  <p className={bigNumber}>
                    {latest.depth}
                    <span className="ml-1 font-sans text-sm font-normal text-muted-foreground">m</span>
                  </p>
                  <KindBadge kind={latest.kind} />
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No readings</p>
              )}
            </StatTile>

            <StatTile
              label="Since the previous reading"
              note={sincePrevious ? `Over ${sincePrevious.days} days, measured readings only.` : 'Needs two measured readings.'}
            >
              {sincePrevious ? <ChangeText change={sincePrevious.change} className="text-lg" /> : <p className="text-sm text-muted-foreground">Not available</p>}
            </StatTile>

            <StatTile
              label="Against this time last year"
              note={overYear ? `${overYear.yearAgoDepth} m a year before the latest measured reading.` : 'Needs a measured reading from about a year ago.'}
            >
              {overYear ? <ChangeText change={overYear.change} className="text-lg" /> : <p className="text-sm text-muted-foreground">Not available</p>}
            </StatTile>

            <StatTile
              label="Trend over three years"
              note={
                trend
                  ? `A straight line through ${trend.readings} measured readings. An estimate of direction, not a forecast.`
                  : 'Needs about 18 months of measured readings.'
              }
            >
              {trend ? (
                <div className="flex flex-wrap items-center gap-2.5">
                  <p className="numeric text-lg font-medium text-foreground">
                    {trend.perYear === 0
                      ? 'Steady'
                      : `${Math.abs(trend.perYear)} m ${trend.perYear > 0 ? 'deeper' : 'higher'} a year`}
                  </p>
                  <Badge variant="warning">Estimated</Badge>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Not available</p>
              )}
            </StatTile>
          </div>

          {/* History */}
          <DashboardSection
            title="Historical water levels"
            help="Each dot is one reading. Lower on the chart means the water is deeper. Hollow dots are estimates and are not joined to the line."
          >
            <Card className="p-4 sm:p-5">
              {readings.length === 0 ? (
                <EmptyState
                  title="No readings yet"
                  description="Add the first water level reading and the history will start to appear here."
                  action={
                    <Button onClick={() => setAddingReading(true)}>
                      <Plus aria-hidden="true" />
                      Add first reading
                    </Button>
                  }
                />
              ) : (
                <>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <LevelHistoryLegend
                      hasEstimated={hasEstimated}
                      hasCritical={borewell.criticalDepth != null}
                      hasTrend={trend != null}
                    />
                    <div role="group" aria-label="Period shown" className="grid shrink-0 grid-cols-3 rounded-lg bg-sand-200/70 p-1">
                      {ranges.map((range) => (
                        <button
                          key={range.label}
                          type="button"
                          aria-pressed={days === range.days}
                          onClick={() => setDays(range.days)}
                          className={cn(
                            'min-h-9 rounded-md px-3 text-sm font-medium whitespace-nowrap outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring',
                            days === range.days ? 'bg-card text-foreground shadow-card' : 'text-muted-foreground hover:text-foreground',
                          )}
                        >
                          {range.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="mt-4">
                    <LevelHistoryChart
                      readings={readings}
                      criticalDepth={borewell.criticalDepth}
                      trend={trend}
                      days={days || undefined}
                    />
                  </div>
                  <p className="mt-3 text-[0.8125rem] leading-relaxed text-muted-foreground">{forecast.reason}</p>
                </>
              )}
            </Card>
          </DashboardSection>

          {/* Monthly and seasonal */}
          {months.length > 0 ? (
            <div className="grid gap-8 xl:grid-cols-2">
              <DashboardSection title="Monthly trends" help="The average level in each month, and whether it was deeper or higher than the month before.">
                <Card className="p-4 sm:p-5">
                  <MonthlyTable months={months} />
                </Card>
              </DashboardSection>

              <DashboardSection
                title="Seasonal variations"
                help="The deepest level before each monsoon and the shallowest after it. The gap between the two bars is how much the borewell recovered that year."
              >
                <Card className="p-4 sm:p-5">
                  {seasons.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      Needs measured readings from before the monsoon (March to June) or after it (October to December).
                    </p>
                  ) : (
                    <>
                      <SeasonalChart seasons={seasons} />
                      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-[0.8125rem] text-foreground">
                        <li className="inline-flex items-center gap-2">
                          <span className="size-3 rounded-sm bg-clay-400" aria-hidden="true" />
                          Before monsoon (deepest)
                        </li>
                        <li className="inline-flex items-center gap-2">
                          <span className="size-3 rounded-sm bg-water-400" aria-hidden="true" />
                          After monsoon (shallowest)
                        </li>
                      </ul>
                      <p className="mt-2 text-[0.8125rem] text-muted-foreground">A taller bar means deeper water. Measured readings only.</p>
                    </>
                  )}
                </Card>
              </DashboardSection>
            </div>
          ) : null}

          <DashboardSection
            title="Failure risk estimate"
            help="An estimate from the prediction engine of how likely this borewell is to stop giving enough water. It is separate from the warnings above, which come from fixed rules."
          >
            {/* Keyed so the form and result belong to this borewell. */}
            <FailureRiskPanel key={borewell.id} borewell={borewell} />
          </DashboardSection>

          {/* Readings */}
          {readings.length > 0 ? (
            <DashboardSection title="All readings">
              <Card className="p-4 sm:p-5">
                <ReadingsTable
                  readings={readings}
                  onRemove={(reading: Reading) => {
                    readingAction.clearError()
                    setReadingToRemove(reading)
                  }}
                />
              </Card>
            </DashboardSection>
          ) : null}

          {/* About the borewell */}
          <div className="grid gap-8 xl:grid-cols-2">
            <DashboardSection title="Borewell details">
              <Card className="p-4 sm:p-5">
                <dl className="divide-y">
                  <DetailRow label="Type">{borewellTypeLabels[borewell.type]}</DetailRow>
                  <DetailRow label="Total drilling depth">
                    <span className="numeric">{borewell.drillingDepth} m</span>
                  </DetailRow>
                  <DetailRow label="Installed">{borewell.installedOn ? formatDate(borewell.installedOn) : notGiven}</DetailRow>
                  <DetailRow label="Latitude, longitude">
                    {borewell.coords ? (
                      <span className="numeric">
                        {borewell.coords.lat.toFixed(5)}, {borewell.coords.lng.toFixed(5)}
                      </span>
                    ) : (
                      notGiven
                    )}
                  </DetailRow>
                  <DetailRow label="Pump">
                    {borewell.pump.type || borewell.pump.powerHp != null
                      ? [borewell.pump.type ? pumpTypeLabels[borewell.pump.type] : null, borewell.pump.powerHp != null ? `${borewell.pump.powerHp} HP` : null]
                          .filter(Boolean)
                          .join(', ')
                      : notGiven}
                  </DetailRow>
                  <DetailRow label="Pumping">
                    {borewell.pump.hoursPerDay != null ? `About ${borewell.pump.hoursPerDay} hours a day` : notGiven}
                  </DetailRow>
                  <DetailRow label="Critical level">
                    <span className="flex flex-wrap items-center justify-between gap-2">
                      {borewell.criticalDepth != null ? <span className="numeric">{borewell.criticalDepth} m</span> : <span className="text-muted-foreground">Not set</span>}
                      <Button size="sm" variant="outline" onClick={() => setEditingCritical(true)}>
                        <Pencil aria-hidden="true" />
                        Change
                      </Button>
                    </span>
                  </DetailRow>
                  <DetailRow label="Registered">{formatDate(borewell.registeredOn)}</DetailRow>
                </dl>
              </Card>
            </DashboardSection>

            <DashboardSection title="How readings are collected">
              <MonitoringMethods className="sm:grid-cols-1 2xl:grid-cols-2" />
            </DashboardSection>
          </div>

          <div className="border-t pt-6">
            <Button variant="outline" className="text-destructive hover:text-destructive" onClick={() => setRemoving(true)}>
              <Trash2 aria-hidden="true" />
              Remove this borewell
            </Button>
          </div>
        </>
      )}

      <AddReadingDialog borewell={addingReading ? borewell : null} onClose={() => setAddingReading(false)} />
      {editingCritical ? <CriticalLevelDialog borewell={borewell} open onOpenChange={setEditingCritical} /> : null}

      <Dialog open={readingToRemove !== null} onOpenChange={(open) => (open ? undefined : setReadingToRemove(null))}>
        {readingToRemove ? (
          <DialogContent
            title="Remove this reading?"
            description={`${readingToRemove.depth} m on ${formatDate(readingToRemove.date)} (${readingToRemove.kind}). Warnings are worked out again without it. This cannot be undone.`}
          >
            {readingAction.error ? (
              <p role="alert" className="mb-4 text-sm text-destructive">
                {readingAction.error}
              </p>
            ) : null}
            <DialogFooter className="mt-0">
              <DialogClose asChild>
                <Button variant="ghost">Keep it</Button>
              </DialogClose>
              <Button
                variant="destructive"
                loading={readingAction.pending}
                onClick={async () => {
                  const readingId = readingToRemove.id
                  if (!readingId) return
                  const done = await readingAction.run(async () => {
                    await removeReading(borewell.id, readingId)
                    return true
                  })
                  if (done) {
                    toast('Reading removed')
                    setReadingToRemove(null)
                  }
                }}
              >
                Remove reading
              </Button>
            </DialogFooter>
          </DialogContent>
        ) : null}
      </Dialog>

      <Dialog open={removing} onOpenChange={setRemoving}>
        <DialogContent
          title={`Remove ${borewell.code}?`}
          description={`${borewell.name} and all its readings will be deleted from your account. This cannot be undone.`}
        >
          {removeAction.error ? (
            <p role="alert" className="mb-4 text-sm text-destructive">
              {removeAction.error}
            </p>
          ) : null}
          <DialogFooter className="mt-0">
            <DialogClose asChild>
              <Button variant="ghost">Keep it</Button>
            </DialogClose>
            <Button
              variant="destructive"
              loading={removeAction.pending}
              onClick={() =>
                void removeAction.run(async () => {
                  await removeBorewell(borewell.id)
                  toast('Borewell removed', { detail: `${borewell.code} and its readings were deleted.` })
                  navigate(ROUTES.borewells)
                })
              }
            >
              Remove borewell
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
