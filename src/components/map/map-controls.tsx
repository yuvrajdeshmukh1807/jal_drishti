import type { Map as LeafletMap } from 'leaflet'
import { LoaderCircle, LocateFixed, Minus, Plus } from 'lucide-react'

import { Tip } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

const buttonClasses =
  'flex size-11 items-center justify-center bg-card text-foreground outline-none transition-colors hover:bg-muted focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50'

interface MapControlsProps {
  map: LeafletMap | null
  locating: boolean
  onLocate: () => void
  className?: string
}

/** Floating "find me" and zoom buttons. */
export function MapControls({ map, locating, onLocate, className }: MapControlsProps) {
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <Tip label="Find my current location" side="left">
        <button
          type="button"
          onClick={onLocate}
          disabled={locating}
          aria-label="Find my current location"
          className={cn(buttonClasses, 'rounded-lg border shadow-raised')}
        >
          {locating ? (
            <LoaderCircle className="size-5 animate-spin" aria-hidden="true" />
          ) : (
            <LocateFixed className="size-5" aria-hidden="true" />
          )}
        </button>
      </Tip>

      <div className="flex flex-col divide-y overflow-hidden rounded-lg border shadow-raised">
        <Tip label="Zoom in" side="left">
          <button type="button" onClick={() => map?.zoomIn()} aria-label="Zoom in" className={buttonClasses}>
            <Plus className="size-5" aria-hidden="true" />
          </button>
        </Tip>
        <Tip label="Zoom out" side="left">
          <button type="button" onClick={() => map?.zoomOut()} aria-label="Zoom out" className={buttonClasses}>
            <Minus className="size-5" aria-hidden="true" />
          </button>
        </Tip>
      </div>
    </div>
  )
}
