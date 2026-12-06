import type { ReactNode } from 'react'

import { geologyColor, type MapOverlays } from '@/components/map/types'
import type { GeologyCollection } from '@/lib/api/geo'
import { cn } from '@/lib/utils'

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <p className="text-eyebrow text-muted-foreground uppercase">{title}</p>
      <ul className="mt-2 grid gap-1.5">{children}</ul>
    </div>
  )
}

function Item({ swatch, children }: { swatch: ReactNode; children: ReactNode }) {
  return (
    <li className="flex items-center gap-2.5 text-[0.8125rem] text-foreground">
      <span className="flex w-5 shrink-0 items-center justify-center" aria-hidden="true">
        {swatch}
      </span>
      <span className="min-w-0">{children}</span>
    </li>
  )
}

interface MapLegendProps {
  overlays: MapOverlays
  geology: GeologyCollection | null
  geologyNames: string[]
  className?: string
}

/** Explains every symbol currently on the map. Only lists layers that are switched on and have data. */
export function MapLegend({ overlays, geology, geologyNames, className }: MapLegendProps) {
  const kindOf = (name: string) => geology?.features.find((feature) => feature.properties.name === name)?.properties.source_kind

  return (
    <div className={cn('grid gap-4', className)}>
      {overlays.geology ? (
        <Group title="Geology">
          {geologyNames.length === 0 ? (
            <li className="text-[0.8125rem] leading-snug text-muted-foreground">No geological data for this area.</li>
          ) : (
            geologyNames.slice(0, 6).map((name) => {
              const color = geologyColor(geologyNames, name)
              const demo = kindOf(name) !== 'verified'
              return (
                <Item
                  key={name}
                  swatch={
                    <span
                      className="h-3.5 w-5 rounded-sm border"
                      style={{
                        borderColor: color,
                        borderStyle: demo ? 'dashed' : 'solid',
                        backgroundColor: `color-mix(in srgb, ${color} 40%, transparent)`,
                      }}
                    />
                  }
                >
                  {name}
                  {demo ? <span className="text-muted-foreground"> · demo</span> : null}
                </Item>
              )
            })
          )}
        </Group>
      ) : null}

      <Group title="Points">
        <Item
          swatch={
            <svg viewBox="0 0 36 46" className="h-5 w-4">
              <path d="M18 44.5C9 32.5 3 25.6 3 17a15 15 0 0 1 30 0c0 8.6-6 15.5-15 27.5Z" fill="#14291d" />
              <circle cx="18" cy="17" r="6" fill="#fffefb" />
            </svg>
          }
        >
          Selected location
        </Item>
        <Item swatch={<span className="size-4 rounded-full border-2 border-forest-700 bg-card" />}>Your farm</Item>
        {overlays.borewells ? (
          <Item swatch={<span className="size-3.5 rounded-full border-2 border-card bg-forest-950 ring-1 ring-sand-400" />}>
            Your borewells
          </Item>
        ) : null}
      </Group>
    </div>
  )
}
