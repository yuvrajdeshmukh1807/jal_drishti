import type { Map as LeafletMap } from 'leaflet'
import { ArrowRight, ChevronDown, Layers, X } from 'lucide-react'
import { useCallback, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'

import { ROUTES } from '@/app/navigation'
import { BottomSheet } from '@/components/map/bottom-sheet'
import { GroundwaterMap } from '@/components/map/groundwater-map'
import { LayerControl } from '@/components/map/layer-control'
import { ChooseLocation, LocationActions, LocationDetails, PlaceHeading } from '@/components/map/location-panel'
import { MapControls } from '@/components/map/map-controls'
import { MapLegend } from '@/components/map/map-legend'
import { MapSearch } from '@/components/map/map-search'
import { COUNTRY_VIEW, defaultOverlays, type MapOverlays } from '@/components/map/types'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { useToast } from '@/components/ui/toast-context'
import { useDocumentTitle } from '@/hooks/use-document-title'
import { useGeolocation, type DevicePosition } from '@/hooks/use-geolocation'
import { useMediaQuery } from '@/hooks/use-media-query'
import { usePlaceName } from '@/hooks/use-place-name'
import { useAccount, useAction } from '@/lib/account/account-context'
import { fetchGeology, usePointInfo, type GeologyCollection } from '@/lib/api/geo'
import { getBaseLayer, type BaseLayerId } from '@/lib/geo/base-layers'
import { distanceKm, formatCoordinate, pointFromParams } from '@/lib/geo/geometry'
import { cn } from '@/lib/utils'
import type { GeoPoint } from '@/types'

const floatingCard = 'rounded-xl border bg-card shadow-raised'


const round = (value: number) => Math.round(value * 1e5) / 1e5

/**
 * The groundwater map screen: map, search, layer switcher, legend, zoom and
 * locate controls, and the location panel. Everything drawn over the base map
 * comes from the server: geological records that have been loaded, and the
 * signed-in user's own borewells and farm. Desktop floats the panels over the
 * map; phones use a top search bar and a bottom sheet.
 */
export function MapWorkspace() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const { farm, borewells, language, setFarm } = useAccount()
  const { run: runFarm, pending: farmPending, error: farmError, clearError: clearFarmError } = useAction()
  const toast = useToast()
  useDocumentTitle('Groundwater map')
  const isDesktop = useMediaQuery('(min-width: 64rem)')

  const [map, setMap] = useState<LeafletMap | null>(null)
  const [baseLayerId, setBaseLayerId] = useState<BaseLayerId>('standard')
  const [overlays, setOverlays] = useState<MapOverlays>(defaultOverlays)
  const [layersOpen, setLayersOpen] = useState(true)
  const [layersDialog, setLayersDialog] = useState(false)
  const [sheetExpanded, setSheetExpanded] = useState(false)
  const [devicePosition, setDevicePosition] = useState<DevicePosition | null>(null)
  const [geology, setGeology] = useState<GeologyCollection | null>(null)
  const latestView = useRef('')

  // The selection lives in the address bar, so it survives a refresh and can be linked to.
  const selection = useMemo(() => pointFromParams(params), [params])
  const place = usePlaceName(selection, language)
  const point = usePointInfo(selection)
  const farmPoint = farm?.coords ?? null
  const isFarm = selection !== null && farmPoint !== null && distanceKm(selection, farmPoint) < 0.005

  const geologyNames = useMemo(
    () => [...new Set((geology?.features ?? []).map((feature) => feature.properties.name))],
    [geology],
  )

  /** Fetch the geological records for the area on screen. Only the latest answer is kept. */
  const loadGeology = useCallback((west: number, south: number, east: number, north: number) => {
    const key = [west, south, east, north].map((value) => value.toFixed(3)).join(',')
    if (key === latestView.current) return
    latestView.current = key
    fetchGeology(Math.max(-180, west), Math.max(-90, south), Math.min(180, east), Math.min(90, north))
      .then((collection) => {
        if (latestView.current === key) setGeology(collection)
      })
      .catch(() => {
        // The base map still works; the legend says there is no geological data.
        if (latestView.current === key) setGeology(null)
      })
  }, [])

  const select = useCallback(
    (target: GeoPoint, moveMap = false) => {
      const next = { lat: round(target.lat), lng: round(target.lng) }
      clearFarmError()
      setParams({ lat: String(next.lat), lng: String(next.lng) }, { replace: true })
      if (moveMap && map) map.flyTo([next.lat, next.lng], Math.max(map.getZoom(), 14), { duration: 0.8 })
    },
    [clearFarmError, map, setParams],
  )

  const clear = useCallback(() => {
    setParams({}, { replace: true })
    setSheetExpanded(false)
  }, [setParams])

  const handleFound = useCallback(
    (position: DevicePosition) => {
      setDevicePosition(position)
      select(position, true)
    },
    [select],
  )
  const geolocation = useGeolocation(handleFound)
  const locating = geolocation.state.status === 'locating'

  const analyze = () => {
    if (selection) navigate(`${ROUTES.analyze}?lat=${selection.lat}&lng=${selection.lng}`)
  }

  const saveFarm = () => {
    if (!selection) return
    const info = place.status === 'ready' ? place.place : null
    void runFarm(async () => {
      await setFarm({
        farm: farm?.farm ?? 'My farm',
        village: info?.village ?? undefined,
        district: info?.district ?? undefined,
        state: info?.state ?? undefined,
        coords: selection,
      })
      toast('Farm location saved', { detail: 'Your dashboard now uses this location.' })
    })
  }

  const chooseProps = {
    locating,
    onLocate: geolocation.locate,
    onUseFarm: farmPoint ? () => select(farmPoint, true) : undefined,
    onUseCentre: () => {
      if (!map) return
      const centre = map.getCenter()
      select({ lat: centre.lat, lng: centre.lng })
    },
  }

  const actionProps = {
    isFarm,
    pending: place.status === 'loading' || farmPending,
    error: farmError,
    onSaveFarm: saveFarm,
  }

  const notice =
    geolocation.state.status === 'error' ? (
      <div role="alert" className="flex items-start gap-2 rounded-lg bg-clay-100 p-3 text-[0.8125rem] leading-snug text-clay-700">
        <p className="flex-1">{geolocation.state.message}</p>
        <button
          type="button"
          onClick={geolocation.dismiss}
          aria-label="Dismiss message"
          className="-m-1 flex size-7 shrink-0 items-center justify-center rounded-md outline-none hover:bg-clay-200 focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
    ) : null

  const start = selection ?? farmPoint
  const mapElement = (
    <GroundwaterMap
      className="absolute inset-0"
      center={start ?? COUNTRY_VIEW.center}
      zoom={start ? 13 : COUNTRY_VIEW.zoom}
      baseLayer={getBaseLayer(baseLayerId)}
      overlays={overlays}
      geology={geology}
      geologyNames={geologyNames}
      borewells={borewells}
      farm={farmPoint}
      selection={selection}
      devicePosition={devicePosition}
      onSelect={select}
      onViewChange={loadGeology}
      onReady={setMap}
    />
  )

  const layerControl = (
    <LayerControl
      baseLayerId={baseLayerId}
      onBaseLayerChange={setBaseLayerId}
      overlays={overlays}
      onOverlaysChange={setOverlays}
    />
  )
  const legend = <MapLegend overlays={overlays} geology={geology} geologyNames={geologyNames} />

  /* ------------------------------ Desktop ------------------------------ */
  if (isDesktop) {
    return (
      <div className="absolute inset-0">
        {mapElement}

        {/* Left: search and the location panel */}
        <div className="pointer-events-none absolute inset-y-0 left-0 z-10 flex w-[24rem] flex-col gap-3 p-4">
          <MapSearch className="pointer-events-auto" language={language} onPick={(target) => select(target, true)} />
          <div className={cn(floatingCard, 'pointer-events-auto flex min-h-0 flex-col')}>
            <div className="min-h-0 overflow-y-auto overscroll-contain p-5">
              {notice ? <div className="mb-4">{notice}</div> : null}
              {selection ? (
                <LocationDetails selection={selection} place={place} point={point} onClear={clear} />
              ) : (
                <ChooseLocation {...chooseProps} />
              )}
            </div>
            {selection ? (
              <div className="border-t p-4">
                <LocationActions {...actionProps} onAnalyze={analyze} />
              </div>
            ) : null}
          </div>
        </div>

        {/* Right: layers, legend, zoom */}
        <div className="pointer-events-none absolute inset-y-0 right-0 z-10 flex w-72 flex-col items-end gap-3 p-4 pb-9">
          <div className={cn(floatingCard, 'pointer-events-auto w-full')}>
            <button
              type="button"
              aria-expanded={layersOpen}
              onClick={() => setLayersOpen((open) => !open)}
              className="flex h-12 w-full items-center gap-2.5 rounded-xl px-4 text-sm font-semibold text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Layers className="size-[1.125rem] text-forest-600" aria-hidden="true" />
              Map layers
              <ChevronDown
                className={cn('ml-auto size-4 text-muted-foreground transition-transform', layersOpen && 'rotate-180')}
                aria-hidden="true"
              />
            </button>
            {layersOpen ? <div className="border-t p-2.5 pb-3">{layerControl}</div> : null}
          </div>

          <div className="mt-auto flex w-full items-end justify-end gap-3">
            <div className={cn(floatingCard, 'pointer-events-auto min-w-0 flex-1 p-4')}>{legend}</div>
            <MapControls className="pointer-events-auto" map={map} locating={locating} onLocate={geolocation.locate} />
          </div>
        </div>
      </div>
    )
  }

  /* ---------------------------- Phone / tablet ---------------------------- */
  return (
    <div className="absolute inset-0 bottom-14 flex flex-col">
      <div className="relative min-h-0 flex-1">
        {mapElement}

        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-col gap-2 p-3">
          <div className="flex items-start gap-2">
            <MapSearch className="pointer-events-auto min-w-0 flex-1" language={language} onPick={(target) => select(target, true)} />
            <button
              type="button"
              onClick={() => setLayersDialog(true)}
              aria-label="Map layers and legend"
              className="pointer-events-auto flex size-12 shrink-0 items-center justify-center rounded-xl border bg-card text-foreground shadow-raised outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Layers className="size-5" aria-hidden="true" />
            </button>
          </div>
          <div className="flex justify-end">
            <MapControls className="pointer-events-auto" map={map} locating={locating} onLocate={geolocation.locate} />
          </div>
        </div>
      </div>

      <BottomSheet
        expanded={sheetExpanded}
        onExpandedChange={setSheetExpanded}
        summary={
          <div className="grid gap-3">
            {notice}
            {selection ? (
              <>
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <PlaceHeading place={place} />
                    <p className="numeric mt-0.5 truncate text-[0.8125rem] text-muted-foreground">
                      {formatCoordinate(selection.lat, 'lat')}, {formatCoordinate(selection.lng, 'lng')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={clear}
                    aria-label="Clear selected location"
                    className="-mt-1 -mr-1.5 flex size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                </div>
                <Button size="lg" block onClick={analyze}>
                  Analyze This Location
                  <ArrowRight aria-hidden="true" />
                </Button>
              </>
            ) : (
              <ChooseLocation {...chooseProps} compact />
            )}
          </div>
        }
      >
        {selection ? (
          <div className="grid gap-4">
            <LocationDetails selection={selection} place={place} point={point} />
            <LocationActions {...actionProps} />
          </div>
        ) : null}
      </BottomSheet>

      <Dialog open={layersDialog} onOpenChange={setLayersDialog}>
        <DialogContent title="Map layers" description="Choose what the map shows.">
          {layerControl}
          <div className="mt-5 border-t pt-5">{legend}</div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
