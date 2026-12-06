import { Suspense, useState } from 'react'

import type { ZoneMapPoint } from '@/components/data/zone-map'
import { LazyZoneMap } from '@/components/data/zone-map.lazy'
import { Skeleton } from '@/components/ui/skeleton'
import { useMediaQuery } from '@/hooks/use-media-query'
import { useNearViewport } from '@/hooks/use-near-viewport'
import { demoMapCenter, demoZones, potentialMeta, type PotentialLevel } from '@/lib/demo-zones'
import { cn } from '@/lib/utils'
import type { GeoPoint } from '@/types'

const levels: PotentialLevel[] = ['high', 'moderate', 'low']

interface ZoneExplorerProps {
  center?: GeoPoint
  /** Points drawn above the zones, e.g. the farmer's borewells. */
  points?: ZoneMapPoint[]
  /** Label for the points in the legend. */
  pointsLabel?: string
  className?: string
}

/**
 * Groundwater potential map with a legend that shows or hides each level and
 * a panel describing the selected zone. Zones come from demonstration data.
 */
export function ZoneExplorer({ center = demoMapCenter, points, pointsLabel, className }: ZoneExplorerProps) {
  const [visible, setVisible] = useState<Record<PotentialLevel, boolean>>({
    high: true,
    moderate: true,
    low: true,
  })
  const [selectedId, setSelectedId] = useState<string | null>('a')
  // A phone-sized map needs to start one step further out to show every zone.
  const wideEnough = useMediaQuery('(min-width: 40rem)')
  const [mapBox, mapNear] = useNearViewport<HTMLDivElement>()

  const shownZones = demoZones.filter((zone) => visible[zone.level])
  const selected = shownZones.find((zone) => zone.id === selectedId) ?? null

  const toggle = (level: PotentialLevel) => setVisible((current) => ({ ...current, [level]: !current[level] }))

  return (
    <div
      className={cn(
        'grid overflow-hidden rounded-2xl border bg-card shadow-card lg:grid-cols-[minmax(0,1fr)_20rem]',
        className,
      )}
    >
      {/* Map */}
      <div ref={mapBox} className="relative h-[22rem] sm:h-[26rem] lg:h-auto lg:min-h-[32rem]">
        <Suspense fallback={<Skeleton className="absolute inset-0 rounded-none" />}>
          {/* The map library and its tiles are fetched only when this section is about to scroll into view. */}
          {mapNear ? (
            <LazyZoneMap
              className="absolute inset-0"
              center={center}
              zoom={wideEnough ? 12 : 11}
              zones={shownZones}
              selectedId={selected?.id}
              onSelect={setSelectedId}
              points={points}
            />
          ) : (
            <Skeleton className="absolute inset-0 rounded-none" />
          )}
        </Suspense>
        <p className="pointer-events-none absolute top-3 right-3 z-10 rounded-full bg-forest-950/80 px-3 py-1.5 text-xs font-medium text-sand-50">
          Demo zones · not a real assessment
        </p>
      </div>

      {/* Legend and detail */}
      <div className="flex flex-col border-t lg:border-t-0 lg:border-l">
        <div className="p-5">
          <p className="text-eyebrow text-muted-foreground uppercase">Legend</p>
          <ul className="mt-3 grid gap-1.5">
            {levels.map((level) => {
              const meta = potentialMeta[level]
              return (
                <li key={level}>
                  <button
                    type="button"
                    aria-pressed={visible[level]}
                    onClick={() => toggle(level)}
                    className={cn(
                      'flex min-h-11 w-full items-center gap-3 rounded-md px-2.5 text-left text-sm font-medium outline-none transition-colors',
                      'hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring',
                      visible[level] ? 'text-foreground' : 'text-muted-foreground line-through',
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn('size-3.5 shrink-0 rounded-sm', !visible[level] && 'opacity-30')}
                      style={{ backgroundColor: meta.color }}
                    />
                    {meta.label}
                    <span className="ml-auto text-xs font-normal text-muted-foreground">
                      {visible[level] ? 'Shown' : 'Hidden'}
                    </span>
                  </button>
                </li>
              )
            })}
            {points?.length && pointsLabel ? (
              <li className="flex min-h-11 items-center gap-3 px-2.5 text-sm font-medium text-foreground">
                <span
                  aria-hidden="true"
                  className="size-3.5 shrink-0 rounded-full border-2 border-card bg-forest-950 ring-1 ring-sand-400"
                />
                {pointsLabel}
              </li>
            ) : null}
          </ul>
        </div>

        <div className="border-t p-5">
          <p className="text-eyebrow text-muted-foreground uppercase">Zones</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {shownZones.map((zone) => (
              <li key={zone.id}>
                <button
                  type="button"
                  aria-pressed={zone.id === selected?.id}
                  onClick={() => setSelectedId(zone.id)}
                  className={cn(
                    'inline-flex min-h-9 items-center gap-2 rounded-full border px-3 text-sm font-medium outline-none transition-colors',
                    'focus-visible:ring-2 focus-visible:ring-ring',
                    zone.id === selected?.id
                      ? 'border-forest-800 bg-forest-800 text-sand-50'
                      : 'bg-card text-foreground hover:bg-muted',
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="size-2.5 rounded-full ring-1 ring-sand-50/60"
                    style={{ backgroundColor: potentialMeta[zone.level].color }}
                  />
                  {zone.name}
                </button>
              </li>
            ))}
            {shownZones.length === 0 ? (
              <li className="text-sm text-muted-foreground">All levels are hidden.</li>
            ) : null}
          </ul>
        </div>

        <div className="flex-1 border-t bg-sand-50 p-5" aria-live="polite">
          {selected ? (
            <>
              <p className="text-subheading text-foreground">{selected.name}</p>
              <p className="mt-1.5 flex items-center gap-2 text-sm font-medium text-foreground">
                <span
                  aria-hidden="true"
                  className="size-2.5 rounded-full"
                  style={{ backgroundColor: potentialMeta[selected.level].color }}
                />
                {potentialMeta[selected.level].label}
              </p>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {potentialMeta[selected.level].summary}
              </p>
              <dl className="mt-4 flex items-baseline justify-between border-t pt-3 text-sm">
                <dt className="text-muted-foreground">Illustrative depth</dt>
                <dd className="numeric font-medium text-foreground">{selected.depthRange}</dd>
              </dl>
            </>
          ) : (
            <p className="text-sm leading-relaxed text-muted-foreground">
              Select a zone on the map or from the list above to see its details.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
