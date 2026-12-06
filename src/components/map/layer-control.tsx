import type { MapOverlays } from '@/components/map/types'
import { baseLayers, type BaseLayerId } from '@/lib/geo/base-layers'
import { cn } from '@/lib/utils'

const overlayOptions: { key: keyof MapOverlays; label: string }[] = [
  { key: 'geology', label: 'Geology' },
  { key: 'borewells', label: 'Your borewells' },
]

const rowClasses =
  'flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2 text-sm text-foreground has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring hover:bg-muted'

interface LayerControlProps {
  baseLayerId: BaseLayerId
  onBaseLayerChange: (id: BaseLayerId) => void
  overlays: MapOverlays
  onOverlaysChange: (overlays: MapOverlays) => void
  className?: string
}

/** Choose the base map and which data layers are drawn over it. */
export function LayerControl({ baseLayerId, onBaseLayerChange, overlays, onOverlaysChange, className }: LayerControlProps) {
  return (
    <div className={cn('grid gap-4', className)}>
      <fieldset>
        <legend className="px-2 text-eyebrow text-muted-foreground uppercase">Base map</legend>
        <div className="mt-2 grid gap-0.5">
          {baseLayers.map((layer) => {
            const available = layer.url !== null
            return (
              <label key={layer.id} className={cn(rowClasses, !available && 'cursor-not-allowed opacity-60 hover:bg-transparent')}>
                <input
                  type="radio"
                  name="base-map"
                  value={layer.id}
                  checked={baseLayerId === layer.id}
                  disabled={!available}
                  onChange={() => onBaseLayerChange(layer.id)}
                  className="size-4 accent-forest-700 outline-none"
                />
                <span className="flex-1">{layer.label}</span>
                {!available ? <span className="text-xs text-muted-foreground">{layer.unavailableReason}</span> : null}
              </label>
            )
          })}
        </div>
      </fieldset>

      <fieldset>
        <legend className="px-2 text-eyebrow text-muted-foreground uppercase">Data layers</legend>
        <div className="mt-2 grid gap-0.5">
          {overlayOptions.map((option) => (
            <label key={option.key} className={rowClasses}>
              <input
                type="checkbox"
                checked={overlays[option.key]}
                onChange={(event) => onOverlaysChange({ ...overlays, [option.key]: event.target.checked })}
                className="size-4 accent-forest-700 outline-none"
              />
              <span className="flex-1">{option.label}</span>
            </label>
          ))}
          <label className={cn(rowClasses, 'cursor-not-allowed opacity-60 hover:bg-transparent')}>
            <input type="checkbox" checked={false} disabled readOnly className="size-4" />
            <span className="flex-1">Groundwater potential</span>
            <span className="text-xs text-muted-foreground">No map published yet</span>
          </label>
        </div>
      </fieldset>
    </div>
  )
}
