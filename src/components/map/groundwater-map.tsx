import 'leaflet/dist/leaflet.css'

import type { Map as LeafletMap, Marker as LeafletMarker } from 'leaflet'
import { useEffect } from 'react'
import {
  Circle,
  CircleMarker,
  GeoJSON,
  MapContainer,
  Marker,
  Pane,
  TileLayer,
  Tooltip,
  useMap,
  useMapEvents,
} from 'react-leaflet'

import { farmIcon, selectionIcon } from '@/components/map/map-icons'
import { geologyColor, type MapOverlays } from '@/components/map/types'
import type { DevicePosition } from '@/hooks/use-geolocation'
import type { Borewell } from '@/lib/account/types'
import type { GeologyCollection } from '@/lib/api/geo'
import type { BaseLayer } from '@/lib/geo/base-layers'
import { cn } from '@/lib/utils'
import type { GeoPoint } from '@/types'

/** A tap or click anywhere on the map chooses that point. */
function ClickToSelect({ onSelect }: { onSelect: (point: GeoPoint) => void }) {
  useMapEvents({
    click: (event) => onSelect({ lat: event.latlng.lat, lng: event.latlng.lng }),
  })
  return null
}

/** Tells the parent whenever the visible area changes, so it can fetch data for it. */
function ViewWatcher({ onViewChange }: { onViewChange: (west: number, south: number, east: number, north: number) => void }) {
  const map = useMapEvents({
    moveend: () => report(),
  })
  const report = () => {
    const bounds = map.getBounds()
    onViewChange(bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth())
  }
  useEffect(() => {
    report()
    // Report once when the map first appears.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return null
}

/** Keeps tiles aligned when the map's box changes size (panel opens, screen rotates). */
function AutoResize() {
  const map = useMap()
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize())
    observer.observe(map.getContainer())
    return () => observer.disconnect()
  }, [map])
  return null
}

interface GroundwaterMapProps {
  center: GeoPoint
  zoom?: number
  baseLayer: BaseLayer
  overlays: MapOverlays
  /** Geological records for the visible area, from the server. */
  geology: GeologyCollection | null
  /** Unit names in legend order, so colours match the legend. */
  geologyNames: string[]
  /** The signed-in user's own borewells. */
  borewells: Borewell[]
  farm: GeoPoint | null
  selection: GeoPoint | null
  devicePosition: DevicePosition | null
  onSelect: (point: GeoPoint) => void
  onViewChange: (west: number, south: number, east: number, north: number) => void
  /** Receives the Leaflet map so controls outside it can zoom and pan. */
  onReady: (map: LeafletMap | null) => void
  className?: string
}

/**
 * The map itself: base tiles, geological records from the server, the user's
 * own borewells, the farm badge, the device position and the selection pin.
 * Geology does not capture clicks, so a tap always selects a point.
 */
export function GroundwaterMap({
  center,
  zoom = 12,
  baseLayer,
  overlays,
  geology,
  geologyNames,
  borewells,
  farm,
  selection,
  devicePosition,
  onSelect,
  onViewChange,
  onReady,
  className,
}: GroundwaterMapProps) {
  return (
    <div className={cn('isolate', className)}>
      <MapContainer
        ref={onReady}
        center={[center.lat, center.lng]}
        zoom={zoom}
        minZoom={5}
        maxZoom={19}
        zoomControl={false}
        className="size-full"
      >
        {baseLayer.url ? (
          <TileLayer
            key={baseLayer.id}
            url={baseLayer.url}
            attribution={baseLayer.attribution}
            maxNativeZoom={baseLayer.maxNativeZoom}
            maxZoom={19}
          />
        ) : null}

        <ClickToSelect onSelect={onSelect} />
        <ViewWatcher onViewChange={onViewChange} />
        <AutoResize />

        <Pane name="geology" style={{ zIndex: 410 }}>
          {overlays.geology && geology?.features.length ? (
            <GeoJSON
              // Leaflet draws GeoJSON once; a new key redraws it when the data changes.
              key={geology.features.map((feature) => feature.id).join(',')}
              data={geology as GeoJSON.FeatureCollection}
              interactive={false}
              style={(feature) => {
                const color = geologyColor(geologyNames, feature?.properties?.name ?? '')
                // Demonstration records are dashed, so they cannot be mistaken for verified ones.
                const demo = feature?.properties?.source_kind !== 'verified'
                return { color, weight: 1.5, dashArray: demo ? '6 5' : undefined, fillColor: color, fillOpacity: 0.3 }
              }}
            />
          ) : null}
        </Pane>

        <Pane name="borewells" style={{ zIndex: 430 }}>
          {overlays.borewells
            ? borewells.map((borewell) =>
                borewell.coords ? (
                  <CircleMarker
                    key={borewell.id}
                    center={[borewell.coords.lat, borewell.coords.lng]}
                    radius={7}
                    bubblingMouseEvents={false}
                    pathOptions={{ color: '#fffefb', weight: 2.5, fillColor: 'var(--color-forest-950)', fillOpacity: 1 }}
                  >
                    <Tooltip direction="top" offset={[0, -8]}>
                      {borewell.code} · {borewell.name}
                    </Tooltip>
                  </CircleMarker>
                ) : null,
              )
            : null}
        </Pane>

        {farm ? <Marker position={[farm.lat, farm.lng]} icon={farmIcon} interactive={false} keyboard={false} /> : null}

        {devicePosition ? (
          <>
            <Circle
              center={[devicePosition.lat, devicePosition.lng]}
              radius={devicePosition.accuracy}
              interactive={false}
              pathOptions={{ color: 'var(--color-water-500)', weight: 1, fillColor: 'var(--color-water-400)', fillOpacity: 0.15 }}
            />
            <CircleMarker
              center={[devicePosition.lat, devicePosition.lng]}
              radius={6}
              interactive={false}
              pathOptions={{ color: '#fffefb', weight: 2.5, fillColor: 'var(--color-water-600)', fillOpacity: 1 }}
            />
          </>
        ) : null}

        {selection ? (
          <Marker
            position={[selection.lat, selection.lng]}
            icon={selectionIcon}
            draggable
            zIndexOffset={1000}
            title="Selected location. Drag to move."
            eventHandlers={{
              dragend: (event) => {
                const { lat, lng } = (event.target as LeafletMarker).getLatLng()
                onSelect({ lat, lng })
              },
            }}
          />
        ) : null}
      </MapContainer>
    </div>
  )
}
