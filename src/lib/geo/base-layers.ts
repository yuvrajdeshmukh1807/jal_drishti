/**
 * Base maps available to the groundwater map.
 *
 * - Standard: OpenStreetMap. Always available.
 * - Terrain: OpenTopoMap by default; override with VITE_TERRAIN_TILE_URL.
 * - Satellite: only when a licensed imagery provider is configured through
 *   VITE_SATELLITE_TILE_URL and VITE_SATELLITE_ATTRIBUTION. No provider is
 *   bundled, because satellite imagery always comes with its own terms.
 *
 * See .env.example.
 */

export type BaseLayerId = 'standard' | 'satellite' | 'terrain'

export interface BaseLayer {
  id: BaseLayerId
  label: string
  /** Tile URL template, or null when no provider is configured. */
  url: string | null
  attribution: string
  /** Deepest zoom the provider serves; the map upscales beyond it. */
  maxNativeZoom: number
  /** Shown beside the option when it cannot be used. */
  unavailableReason?: string
}

const env = import.meta.env

const satelliteUrl: string | undefined = env.VITE_SATELLITE_TILE_URL || undefined
const satelliteAttribution: string | undefined = env.VITE_SATELLITE_ATTRIBUTION || undefined
const satelliteReady = Boolean(satelliteUrl && satelliteAttribution)

const terrainUrl: string = env.VITE_TERRAIN_TILE_URL || 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png'
const terrainAttribution: string =
  env.VITE_TERRAIN_ATTRIBUTION ||
  'Map data &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, SRTM | Map style &copy; <a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA)'

export const baseLayers: BaseLayer[] = [
  {
    id: 'standard',
    label: 'Standard',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxNativeZoom: 19,
  },
  {
    id: 'satellite',
    label: 'Satellite',
    url: satelliteReady ? (satelliteUrl ?? null) : null,
    attribution: satelliteAttribution ?? '',
    maxNativeZoom: Number(env.VITE_SATELLITE_MAX_ZOOM) || 18,
    unavailableReason: satelliteReady ? undefined : 'No imagery provider set up',
  },
  {
    id: 'terrain',
    label: 'Terrain',
    url: terrainUrl,
    attribution: terrainAttribution,
    maxNativeZoom: 17,
  },
]

export function getBaseLayer(id: BaseLayerId) {
  return baseLayers.find((layer) => layer.id === id) ?? baseLayers[0]
}
