import { BellRing, CalendarCheck, Droplets, TriangleAlert, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router'

import { ROUTES } from '@/app/navigation'
import { DashboardSection } from '@/components/dashboard/dashboard-section'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useAccount, useT } from '@/lib/account/account-context'
import { formatDate } from '@/lib/format'
import { latestReading, measuredOnly } from '@/lib/monitoring/stats'

function Tile({ icon: Icon, label, value, note, to }: { icon: LucideIcon; label: string; value: string; note: string; to: string }) {
  return (
    <Link
      to={to}
      className="group rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    >
      <Card className="h-full p-4 transition-[border-color,box-shadow] duration-200 group-hover:border-forest-300 group-hover:shadow-raised sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <p className="text-sm text-muted-foreground">{label}</p>
          <Icon className="size-4 shrink-0 text-sand-600" aria-hidden="true" />
        </div>
        <p className="numeric mt-3 font-display text-[1.75rem] leading-none font-bold tracking-tight text-foreground">{value}</p>
        <p className="mt-2.5 text-[0.8125rem] leading-snug text-muted-foreground">{note}</p>
      </Card>
    </Link>
  )
}

/** Where the account stands, from the user's own records: borewells, their condition, readings and alerts. */
export function AccountSummary({ loading = false }: { loading?: boolean }) {
  const t = useT()
  const { borewells, alerts } = useAccount()

  if (loading) {
    return (
      <DashboardSection title={t('sec.groundwater')}>
        <div role="status" aria-label="Loading summary" className="grid gap-4 xs:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((item) => (
            <Card key={item} className="p-4 sm:p-5">
              <Skeleton className="h-3.5 w-28" />
              <Skeleton className="mt-4 h-8 w-16" />
              <Skeleton className="mt-3 h-3 w-36" />
            </Card>
          ))}
        </div>
      </DashboardSection>
    )
  }

  const needAttention = borewells.filter((borewell) => borewell.status === 'watch' || borewell.status === 'at-risk').length
  const needReading = borewells.filter((borewell) => borewell.status === 'needs-reading' || borewell.status === 'no-data').length
  const lastReadings = borewells
    .map((borewell) => latestReading(measuredOnly(borewell.readings))?.date)
    .filter((date): date is string => Boolean(date))
    .sort()
  const newest = lastReadings[lastReadings.length - 1]
  const serious = alerts.filter((alert) => alert.severity === 'danger').length

  return (
    <DashboardSection
      title={t('sec.groundwater')}
      help="A summary of your own borewells, from the readings you have recorded. Warnings come from fixed rules applied to measured readings."
    >
      <div className="grid gap-4 xs:grid-cols-2 xl:grid-cols-4">
        <Tile
          icon={Droplets}
          label="Borewells registered"
          value={String(borewells.length)}
          note={borewells.length ? 'Open the list to see each one.' : 'Register a borewell to begin.'}
          to={borewells.length ? ROUTES.borewells : ROUTES.borewellNew}
        />
        <Tile
          icon={TriangleAlert}
          label="Showing warning signs"
          value={String(needAttention)}
          note={needAttention ? 'A measured level is falling or near its critical level.' : 'No measured level is giving cause for concern.'}
          to={ROUTES.monitoring}
        />
        <Tile
          icon={CalendarCheck}
          label="Latest measurement"
          value={newest ? formatDate(newest).replace(/ \d{4}$/, '') : '—'}
          note={
            needReading
              ? `${needReading} ${needReading === 1 ? 'borewell needs' : 'borewells need'} a new reading.`
              : newest
                ? `Recorded on ${formatDate(newest)}.`
                : 'No measured readings yet.'
          }
          to={ROUTES.monitoring}
        />
        <Tile
          icon={BellRing}
          label="Open alerts"
          value={String(alerts.length)}
          note={serious ? `${serious} marked serious.` : alerts.length ? 'None marked serious.' : 'Nothing needs your attention.'}
          to={ROUTES.alerts}
        />
      </div>
    </DashboardSection>
  )
}
