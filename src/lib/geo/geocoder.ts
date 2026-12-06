/**
 * Place search and place-name lookup, backed by a Nominatim-compatible
 * service (OpenStreetMap's by default; set VITE_GEOCODER_URL to change it).
 *
 * The public service's usage policy is respected here: requests are spaced at
 * least a second apart, searches run only when the user submits (never per
 * keystroke), and lookups are cached. Each request sends only the search text
 * or the chosen coordinates.
 */
import type { GeoPoint } from '@/types'

const BASE_URL: string = (import.meta.env.VITE_GEOCODER_URL || 'https://nominatim.openstreetmap.org').replace(/\/$/, '')
const MIN_INTERVAL_MS = 1100

export interface PlaceInfo {
  village?: string
  district?: string
  state?: string
  postcode?: string
  /** Full, comma-separated description from the geocoder. */
  displayName: string
}

export interface PlaceResult extends GeoPoint {
  id: string
  title: string
  subtitle: string
  place: PlaceInfo
}

interface NominatimAddress {
  village?: string
  hamlet?: string
  town?: string
  city?: string
  suburb?: string
  municipality?: string
  county?: string
  state_district?: string
  district?: string
  state?: string
  postcode?: string
}

interface NominatimItem {
  place_id: number
  lat: string
  lon: string
  name?: string
  display_name: string
  address?: NominatimAddress
  error?: string
}

function toPlace(item: NominatimItem): PlaceInfo {
  const address = item.address ?? {}
  return {
    village:
      address.village ?? address.hamlet ?? address.town ?? address.city ?? address.suburb ?? address.municipality,
    district: address.state_district ?? address.district ?? address.county,
    state: address.state,
    postcode: address.postcode,
    displayName: item.display_name,
  }
}

let nextSlot = 0

/** Fetch JSON, never sooner than MIN_INTERVAL_MS after the previous request. */
async function politeFetch<T>(url: string, signal?: AbortSignal): Promise<T> {
  const startAt = Math.max(Date.now(), nextSlot)
  nextSlot = startAt + MIN_INTERVAL_MS
  const wait = startAt - Date.now()

  if (wait > 0) {
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(resolve, wait)
      signal?.addEventListener('abort', () => {
        window.clearTimeout(timer)
        reject(new DOMException('Aborted', 'AbortError'))
      })
    })
  }

  const response = await fetch(url, { signal, headers: { Accept: 'application/json' } })
  if (!response.ok) throw new Error(`Place service responded with ${response.status}`)
  return (await response.json()) as T
}

/** Search for a village, town, district or pincode in India. */
export async function searchPlaces(query: string, language: string, signal?: AbortSignal): Promise<PlaceResult[]> {
  const params = new URLSearchParams({
    q: query,
    format: 'jsonv2',
    addressdetails: '1',
    limit: '6',
    countrycodes: 'in',
    'accept-language': language,
  })
  const items = await politeFetch<NominatimItem[]>(`${BASE_URL}/search?${params}`, signal)

  return items.map((item) => {
    const place = toPlace(item)
    const title = item.name || place.village || item.display_name.split(',')[0]
    const subtitle = [place.district, place.state, place.postcode].filter(Boolean).join(', ')
    return {
      id: String(item.place_id),
      lat: Number(item.lat),
      lng: Number(item.lon),
      title,
      subtitle: subtitle || item.display_name,
      place,
    }
  })
}

const reverseCache = new Map<string, PlaceInfo | null>()

export const reverseKey = (point: GeoPoint, language: string) =>
  `${point.lat.toFixed(4)},${point.lng.toFixed(4)},${language}`

/** A previous lookup for this point, if there was one (undefined = not looked up yet). */
export function cachedPlace(point: GeoPoint, language: string) {
  return reverseCache.get(reverseKey(point, language))
}

/** Find the village and district at a point. Resolves to null where nothing is mapped. */
export async function reverseGeocode(point: GeoPoint, language: string, signal?: AbortSignal) {
  const key = reverseKey(point, language)
  const cached = reverseCache.get(key)
  if (cached !== undefined) return cached

  const params = new URLSearchParams({
    lat: String(point.lat),
    lon: String(point.lng),
    format: 'jsonv2',
    addressdetails: '1',
    // Street-level lookup. Coarser levels snap to the nearest village node,
    // which mislabels points inside a town.
    zoom: '16',
    'accept-language': language,
  })
  const item = await politeFetch<NominatimItem>(`${BASE_URL}/reverse?${params}`, signal)
  const place = item.error ? null : toPlace(item)
  reverseCache.set(key, place)
  return place
}
