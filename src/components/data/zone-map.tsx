import 'leaflet/dist/leaflet.css'

import { CircleMarker, MapContainer, Polygon, TileLayer, Tooltip } from 'react-leaflet'

import { potentialMeta, type DemoZone } from '@/lib/demo-zones'
import { cn } from '@/lib/utils'
import type { GeoPoint } from '@/types'

export interface ZoneMapPoint extends GeoPoint {
  id: string
  label: string
}

export interface ZoneMapProps {
  center: GeoPoint
  zoom?: number
  zones: DemoZone[]
  selectedId?: string | null
  onSelect?: (id: string) => void
  /** Optional points drawn above the zones, e.g. the farmer's borewells. */
  points?: ZoneMapPoint[]
  className?: string
}

/** Groundwater potential zones drawn over an OpenStreetMap base map. */
export default function ZoneMap({
  center,
  zoom = 11,
  zones,
  selectedId,
  onSelect,
  points = [],
  className,
}: ZoneMapProps) {
  return (
    <div className={cn('isolate overflow-hidden', className)}>
      <MapContainer
        center={[center.lat, center.lng]}
        zoom={zoom}
        minZoom={9}
        scrollWheelZoom={false}
        className="size-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {zones.map((zone) => {
          const meta = potentialMeta[zone.level]
          const selected = zone.id === selectedId
          return (
            <Polygon
              key={zone.id}
              positions={zone.ring}
              pathOptions={{
                color: selected ? 'var(--color-forest-950)' : meta.color,
                weight: selected ? 3 : 1.5,
                fillColor: meta.color,
                fillOpacity: selected ? 0.72 : 0.5,
              }}
              eventHandlers={{ click: () => onSelect?.(zone.id) }}
            >
              <Tooltip sticky>
                {zone.name} · {meta.label}
              </Tooltip>
            </Polygon>
          )
        })}
        {points.map((point) => (
          <CircleMarker
            key={point.id}
            center={[point.lat, point.lng]}
            radius={7}
            pathOptions={{ color: '#fffefb', weight: 2.5, fillColor: 'var(--color-forest-950)', fillOpacity: 1 }}
          >
            <Tooltip direction="top" offset={[0, -8]}>
              {point.label}
            </Tooltip>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  )
}
