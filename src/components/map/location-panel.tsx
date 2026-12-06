import { ArrowRight, Check, CircleCheck, CircleDashed, Copy, Crosshair, FlaskConical, Home, LocateFixed, MapPin, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import type { PlaceNameState } from '@/hooks/use-place-name'
import type { AvailabilityItem, AvailabilityStatus, PointInfoState } from '@/lib/api/geo'
import { formatCoordinate } from '@/lib/geo/geometry'
import { cn } from '@/lib/utils'
import type { GeoPoint } from '@/types'

/* ------------------------------ Pieces ------------------------------- */

/** Village and district line, covering loading and failure. */
export function PlaceHeading({ place, className }: { place: PlaceNameState; className?: string }) {
  if (place.status === 'loading') return <Skeleton className={cn('h-5 w-44', className)} />

  const text =
    place.status === 'ready'
      ? [place.place.village, place.place.district].filter(Boolean).join(', ') || place.place.displayName
      : place.status === 'error'
        ? 'Place name unavailable'
        : 'Unnamed location'

  return <p className={cn('truncate text-subheading text-foreground', className)}>{text}</p>
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-baseline gap-3 py-2.5">
      <dt className="text-[0.8125rem] text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-sm text-foreground">{children}</dd>
    </div>
  )
}

function CopyCoordinates({ point }: { point: GeoPoint }) {
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${point.lat.toFixed(5)}, ${point.lng.toFixed(5)}`)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // Clipboard blocked: the coordinates stay visible to copy by hand.
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      className="inline-flex min-h-8 items-center gap-1.5 rounded-md px-1.5 text-xs font-medium text-forest-700 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
    >
      {copied ? <Check className="size-3.5" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
      <span aria-live="polite">{copied ? 'Copied' : 'Copy'}</span>
    </button>
  )
}

/* ------------------------- Data availability ------------------------- */

const statusMeta: Record<AvailabilityStatus, { label: string; icon: typeof CircleCheck; className: string }> = {
  verified: { label: 'Available', icon: CircleCheck, className: 'text-forest-600' },
  demo: { label: 'Demo data', icon: FlaskConical, className: 'text-clay-600' },
  none: { label: 'Not available', icon: CircleDashed, className: 'text-sand-600' },
}

/** One-line verdict on how much real evidence exists for a point. */
export function AvailabilitySummary({ items }: { items: AvailabilityItem[] }) {
  const verified = items.filter((item) => item.status === 'verified').length
  const demo = items.filter((item) => item.status === 'demo').length

  if (verified === items.length) return <Badge variant="success">All sources available</Badge>
  if (verified > 0) return <Badge variant="info">{verified} of {items.length} sources available</Badge>
  if (demo > 0) return <Badge variant="warning">Demo data only</Badge>
  return <Badge variant="neutral">No data for this spot</Badge>
}

/** Per-dataset breakdown: available, demonstration, or not available. */
export function AvailabilityList({ items, className }: { items: AvailabilityItem[]; className?: string }) {
  return (
    <ul className={cn('grid gap-2.5', className)}>
      {items.map((item) => {
        const meta = statusMeta[item.status]
        return (
          <li key={item.key} className="flex items-start gap-2.5 text-[0.8125rem] leading-snug">
            <meta.icon className={cn('mt-px size-4 shrink-0', meta.className)} aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="font-medium text-foreground">{item.label}</span>
              <span className="block text-muted-foreground">{item.detail}</span>
            </span>
            <span className={cn('shrink-0 text-xs font-medium', meta.className)}>{meta.label}</span>
          </li>
        )
      })}
    </ul>
  )
}

/* --------------------------- Empty guidance -------------------------- */

interface ChooseLocationProps {
  onLocate: () => void
  /** Omitted when the user has not set a farm yet. */
  onUseFarm?: () => void
  onUseCentre: () => void
  locating: boolean
  /** Hide the explanation; used in the phone sheet's short summary. */
  compact?: boolean
}

/** Shown before any location is chosen: says how, and offers the quick ways. */
export function ChooseLocation({ onLocate, onUseFarm, onUseCentre, locating, compact = false }: ChooseLocationProps) {
  return (
    <div>
      <p className="text-subheading text-foreground">Choose a location</p>
      {compact ? (
        <p className="mt-0.5 text-[0.8125rem] text-muted-foreground">Tap the map, search, or use a shortcut.</p>
      ) : (
        <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
          Tap anywhere on the map to drop a marker, or search for your village, district or pincode. You can drag the
          marker to adjust it.
        </p>
      )}
      <div className={cn('grid gap-2', compact ? 'mt-3 grid-cols-2' : 'mt-4')}>
        <Button variant="outline" onClick={onLocate} loading={locating} className="justify-start">
          {locating ? null : <LocateFixed aria-hidden="true" />}
          {compact ? 'My location' : 'Use my current location'}
        </Button>
        {onUseFarm ? (
          <Button variant="outline" onClick={onUseFarm} className="justify-start">
            <Home aria-hidden="true" />
            {compact ? 'My farm' : 'Use my farm location'}
          </Button>
        ) : null}
        {compact && onUseFarm ? null : (
          <Button variant="outline" onClick={onUseCentre} className="justify-start">
            <Crosshair aria-hidden="true" />
            {compact ? 'Map centre' : 'Place marker at centre of map'}
          </Button>
        )}
      </div>
    </div>
  )
}

/* ------------------------------ Details ------------------------------ */

interface LocationDetailsProps {
  selection: GeoPoint
  place: PlaceNameState
  point: PointInfoState
  /** Shows the "Selected location" heading with a clear button. Omit when a parent already shows the place. */
  onClear?: () => void
}

/** Everything known about the selected location: coordinates, place, and what each stored dataset says. */
export function LocationDetails({ selection, place, point, onClear }: LocationDetailsProps) {
  const info = place.status === 'ready' ? place.place : null
  const pending = place.status === 'loading'
  const data = point.status === 'ready' ? point.info : null
  const geology = data?.geology[0]

  return (
    <div>
      {onClear ? (
        <div className="mb-4 flex items-start gap-2">
          <MapPin className="mt-0.5 size-5 shrink-0 text-forest-600" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="text-eyebrow text-muted-foreground uppercase">Selected location</p>
            <PlaceHeading place={place} className="mt-1.5" />
          </div>
          <button
            type="button"
            onClick={onClear}
            aria-label="Clear selected location"
            className="-mt-1 -mr-1 flex size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <dl className="divide-y border-y">
        <Row label="Latitude">
          <span className="numeric font-medium">{formatCoordinate(selection.lat, 'lat')}</span>
        </Row>
        <Row label="Longitude">
          <span className="flex items-center justify-between gap-2">
            <span className="numeric font-medium">{formatCoordinate(selection.lng, 'lng')}</span>
            <CopyCoordinates point={selection} />
          </span>
        </Row>
        <Row label="Village or town">
          {pending ? <Skeleton className="h-4 w-28" /> : (info?.village ?? <span className="text-muted-foreground">Not known</span>)}
        </Row>
        <Row label="District">
          {pending ? (
            <Skeleton className="h-4 w-24" />
          ) : info?.district ? (
            [info.district, info.state].filter(Boolean).join(', ')
          ) : (
            <span className="text-muted-foreground">Not known</span>
          )}
        </Row>
        <Row label="Groundwater potential">
          <span className="text-muted-foreground">
            No potential map is published for this area. Press Analyze This Location for an estimate.
          </span>
        </Row>
        <Row label="Geology">
          {point.status === 'loading' ? (
            <Skeleton className="h-4 w-40" />
          ) : geology ? (
            <>
              <span className="flex flex-wrap items-center gap-2 font-medium">
                {geology.name}
                {geology.source_kind === 'demo' ? <Badge variant="warning">Demo</Badge> : null}
              </span>
              {geology.description ? (
                <span className="mt-1 block text-[0.8125rem] leading-snug text-muted-foreground">{geology.description}</span>
              ) : null}
              <span className="mt-1 block text-xs text-muted-foreground">Source: {geology.source}</span>
            </>
          ) : (
            <span className="text-muted-foreground">
              {point.status === 'error' ? 'Could not be loaded.' : 'No geological dataset covers this spot.'}
            </span>
          )}
        </Row>
        <Row label="Rainfall history">
          <span className="text-muted-foreground">No rainfall dataset is connected yet.</span>
        </Row>
      </dl>

      {data ? (
        <div className="mt-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-medium text-foreground">Data availability</p>
            <AvailabilitySummary items={data.availability} />
          </div>
          <AvailabilityList className="mt-3" items={data.availability} />
        </div>
      ) : null}
    </div>
  )
}

/* ------------------------------ Actions ------------------------------ */

interface LocationActionsProps {
  /** True once this selection has been saved as the farm. */
  isFarm: boolean
  /** The place name is still being looked up, or the farm is being saved. */
  pending: boolean
  /** A message if saving the farm failed. */
  error?: string | null
  onSaveFarm: () => void
  /** Omit to leave out the main button, where a parent already shows it. */
  onAnalyze?: () => void
}

/** The two things to do with a selected location. Kept in view while the details scroll. */
export function LocationActions({ isFarm, pending, error, onSaveFarm, onAnalyze }: LocationActionsProps) {
  return (
    <div className="grid gap-2.5">
      {onAnalyze ? (
        <Button size="lg" block onClick={onAnalyze}>
          Analyze This Location
          <ArrowRight aria-hidden="true" />
        </Button>
      ) : null}
      <Button variant="outline" block onClick={onSaveFarm} disabled={isFarm || pending}>
        {isFarm ? <Check aria-hidden="true" /> : <Home aria-hidden="true" />}
        {isFarm ? 'This is your farm location' : 'Set as my farm location'}
      </Button>
      {error ? (
        <p role="alert" className="text-center text-xs text-destructive">
          {error}
        </p>
      ) : (
        <p role="status" className={cn('text-center text-xs text-muted-foreground', !isFarm && 'sr-only')}>
          {isFarm ? 'Saved. Your dashboard uses this location.' : ''}
        </p>
      )}
    </div>
  )
}
