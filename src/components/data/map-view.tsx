import 'leaflet/dist/leaflet.css'

import { CircleMarker, MapContainer, TileLayer, Tooltip } from 'react-leaflet'

import { cn } from '@/lib/utils'
import type { GeoPoint, HealthStatus } from '@/types'

export interface MapMarker extends GeoPoint {
  id: string
  label: string
  status?: HealthStatus
}

interface MapViewProps {
  center: GeoPoint
  zoom?: number
  markers?: MapMarker[]
  /** Disable to stop the map hijacking page scroll (recommended on content pages). */
  scrollWheelZoom?: boolean
  className?: string
}

const statusColor: Record<HealthStatus, string> = {
  healthy: 'var(--color-forest-600)',
  watch: 'var(--color-clay-500)',
  'at-risk': 'var(--color-destructive)',
  'needs-reading': 'var(--color-water-500)',
  offline: 'var(--color-sand-600)',
  'no-data': 'var(--color-sand-600)',
}

/** OpenStreetMap base map with status-coloured site markers. */
export function MapView({ center, zoom = 11, markers = [], scrollWheelZoom = false, className }: MapViewProps) {
  return (
    <div className={cn('isolate h-72 overflow-hidden rounded-lg border', className)}>
      <MapContainer
        center={[center.lat, center.lng]}
        zoom={zoom}
        scrollWheelZoom={scrollWheelZoom}
        className="size-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {markers.map((marker) => (
          <CircleMarker
            key={marker.id}
            center={[marker.lat, marker.lng]}
            radius={8}
            pathOptions={{
              color: '#fffefb',
              weight: 2,
              fillColor: statusColor[marker.status ?? 'healthy'],
              fillOpacity: 1,
            }}
          >
            <Tooltip direction="top" offset={[0, -8]}>
              {marker.label}
            </Tooltip>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  )
}
