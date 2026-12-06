import { Building2, Home, Landmark, MapPin, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router'

import { ROUTES } from '@/app/navigation'
import { DashboardSection } from '@/components/dashboard/dashboard-section'
import { MapView } from '@/components/data/map-view'
import { EmptyState } from '@/components/feedback/states'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useAccount, useT } from '@/lib/account/account-context'
import { cn } from '@/lib/utils'

interface DetailProps {
  icon: LucideIcon
  label: string
  value: string | null
  note?: string
  className?: string
}

function Detail({ icon: Icon, label, value, note, className }: DetailProps) {
  return (
    <div className={cn('flex gap-3', className)}>
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-forest-100 text-forest-700">
        <Icon className="size-[1.125rem]" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <dt className="text-[0.8125rem] text-muted-foreground">{label}</dt>
        <dd className={cn('text-[0.9375rem]', value ? 'font-semibold text-foreground' : 'text-muted-foreground')}>
          {value ?? 'Not known'}
        </dd>
        {note ? <dd className="numeric text-xs text-muted-foreground">{note}</dd> : null}
      </div>
    </div>
  )
}

/** Where the farm is: village, district, state and the farm itself, with a small map. */
export function LocationOverview({ loading = false }: { loading?: boolean }) {
  const t = useT()
  const { farm } = useAccount()

  if (!loading && !farm) {
    return (
      <DashboardSection title={t('sec.location')}>
        <EmptyState
          icon={MapPin}
          title="Your farm location is not set"
          description="Choose your farm on the groundwater map. It is used to centre the map and describe where your borewells are."
          action={
            <Button asChild>
              <Link to={ROUTES.map}>Choose on the map</Link>
            </Button>
          }
        />
      </DashboardSection>
    )
  }

  return (
    <DashboardSection
      title={t('sec.location')}
      action={
        farm ? (
          <Button asChild variant="link">
            <Link to={`${ROUTES.map}?lat=${farm.coords.lat}&lng=${farm.coords.lng}`}>Change</Link>
          </Button>
        ) : undefined
      }
    >
      <Card className="grid overflow-hidden md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {loading || !farm ? (
          <div role="status" aria-label="Loading location" className="grid gap-5 p-5 xs:grid-cols-2">
            {[0, 1, 2, 3].map((item) => (
              <div key={item} className="flex gap-3">
                <Skeleton className="size-10 rounded-full" />
                <div className="flex-1">
                  <Skeleton className="h-3 w-16" />
                  <Skeleton className="mt-2 h-4 w-28" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <dl className="grid content-center gap-5 p-5 xs:grid-cols-2">
            <Detail icon={Home} label={t('loc.village')} value={farm.village} />
            <Detail icon={Building2} label={t('loc.district')} value={farm.district} />
            <Detail icon={Landmark} label={t('loc.state')} value={farm.state} />
            <Detail
              className="xs:max-sm:col-span-2"
              icon={MapPin}
              label={t('loc.farm')}
              value={farm.farm}
              note={`${farm.coords.lat.toFixed(3)}° N, ${farm.coords.lng.toFixed(3)}° E`}
            />
          </dl>
        )}
        <div className="border-t md:border-t-0 md:border-l">
          {loading || !farm ? (
            <Skeleton className="h-48 rounded-none md:h-full md:min-h-48" />
          ) : (
            <MapView
              key={`${farm.coords.lat},${farm.coords.lng}`}
              center={farm.coords}
              zoom={13}
              markers={[{ id: 'farm', label: farm.farm, ...farm.coords, status: 'healthy' }]}
              className="h-48 rounded-none border-0 md:h-full md:min-h-48"
            />
          )}
        </div>
      </Card>
    </DashboardSection>
  )
}
