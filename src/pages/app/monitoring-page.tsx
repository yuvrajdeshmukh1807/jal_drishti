import { ChevronRight, Droplets, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'

import { borewellPath, ROUTES } from '@/app/navigation'
import { AddReadingDialog } from '@/components/dashboard/add-reading-dialog'
import { DashboardSection } from '@/components/dashboard/dashboard-section'
import { GroundwaterTrend } from '@/components/dashboard/groundwater-trend'
import { EmptyState, LoadingState } from '@/components/feedback/states'
import { PageHeader } from '@/components/layout/page-header'
import { ChangeText, KindBadge, MonitoringMethods } from '@/components/monitoring/monitoring-panels'
import { StatusBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useAccount, useDataReady, useT } from '@/lib/account/account-context'
import { formatDate } from '@/lib/format'
import { monitoringConfig } from '@/lib/monitoring/config'
import { changeOverYear, latestReading } from '@/lib/monitoring/stats'
import type { Borewell } from '@/lib/monitoring/types'

/** Monitoring overview: where every borewell stands, with a way into each one. */
export default function MonitoringPage() {
  const t = useT()
  const ready = useDataReady()
  const { borewells, alerts } = useAccount()
  const [params] = useSearchParams()
  const [readingFor, setReadingFor] = useState<Borewell | null>(null)
  const borewellId = params.get('borewell') ?? undefined

  return (
    <div className="grid gap-8">
      <PageHeader
        title={t('nav.monitoring')}
        description="The latest water level in each borewell, how it has changed, and anything that needs your attention."
      />

      {!ready ? (
        <LoadingState variant="cards" label="Loading monitoring data" />
      ) : borewells.length === 0 ? (
        <EmptyState
          icon={Droplets}
          title="Nothing to monitor yet"
          description="Register a borewell you already own, then add water level readings to follow it over time."
          action={
            <Button asChild>
              <Link to={ROUTES.borewellNew}>
                <Plus aria-hidden="true" />
                Register a borewell
              </Link>
            </Button>
          }
        />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {borewells.map((borewell) => {
            const warnings = alerts.filter((alert) => alert.borewellId === borewell.id)
            const latest = latestReading(borewell.readings)
            const overYear = changeOverYear(borewell.readings, monitoringConfig.yearBracketDays, monitoringConfig.yearNearestDays)

            return (
              <li key={borewell.id}>
                <Card className="flex h-full flex-col p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="numeric font-semibold text-foreground">{borewell.code}</p>
                      <p className="truncate text-sm text-muted-foreground">{borewell.name}</p>
                    </div>
                    <StatusBadge status={borewell.status} />
                  </div>

                  <div className="mt-5">
                    {latest ? (
                      <>
                        <div className="flex flex-wrap items-center gap-2.5">
                          <p className="numeric font-display text-[1.75rem] leading-none font-bold tracking-tight text-foreground">
                            {latest.depth}
                            <span className="ml-1 font-sans text-sm font-normal text-muted-foreground">m below ground</span>
                          </p>
                          <KindBadge kind={latest.kind} />
                        </div>
                        <p className="numeric mt-2 text-[0.8125rem] text-muted-foreground">
                          Last reading: {formatDate(latest.date)}
                        </p>
                      </>
                    ) : (
                      <p className="text-sm text-muted-foreground">No readings yet.</p>
                    )}
                  </div>

                  <dl className="mt-4 grid gap-2 border-t pt-4 text-sm">
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-muted-foreground">Against last year</dt>
                      <dd>{overYear ? <ChangeText change={overYear.change} /> : <span className="text-muted-foreground">Not available</span>}</dd>
                    </div>
                    <div className="flex items-start justify-between gap-3">
                      <dt className="shrink-0 text-muted-foreground">Warnings</dt>
                      <dd className="text-right text-foreground">
                        {warnings.length ? warnings.map((warning) => warning.title).join(' · ') : 'None'}
                      </dd>
                    </div>
                  </dl>

                  <div className="mt-auto flex flex-wrap gap-2 pt-5">
                    <Button size="sm" variant="outline" onClick={() => setReadingFor(borewell)}>
                      <Plus aria-hidden="true" />
                      Add reading
                    </Button>
                    <Button asChild size="sm" variant="ghost">
                      <Link to={borewellPath(borewell.id)}>
                        Open
                        <ChevronRight aria-hidden="true" />
                      </Link>
                    </Button>
                  </div>
                </Card>
              </li>
            )
          })}
        </ul>
      )}

      {ready && borewells.length > 0 ? (
        <DashboardSection
          title="Water level over time"
          help="A borewell's measured monthly levels. Lower on the chart means the water is deeper."
        >
          {/* Keyed so following a link for another borewell switches the chart. */}
          <GroundwaterTrend key={borewellId ?? 'default'} initialBorewellId={borewellId} />
        </DashboardSection>
      ) : null}

      <DashboardSection title="How readings are collected">
        <MonitoringMethods />
      </DashboardSection>

      <AddReadingDialog borewell={readingFor} onClose={() => setReadingFor(null)} />
    </div>
  )
}
