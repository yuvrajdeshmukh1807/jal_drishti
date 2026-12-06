import { useEffect, useState } from 'react'

import { cachedPlace, reverseGeocode, reverseKey, type PlaceInfo } from '@/lib/geo/geocoder'
import type { GeoPoint } from '@/types'

export type PlaceNameState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; place: PlaceInfo }
  /** The lookup worked but nothing is mapped at this point. */
  | { status: 'unknown' }
  | { status: 'error' }

interface Settled {
  key: string
  place: PlaceInfo | null
  failed: boolean
}

/** Village and district for a point, looked up once the point stops changing. */
export function usePlaceName(point: GeoPoint | null, language: string): PlaceNameState {
  const [settled, setSettled] = useState<Settled | null>(null)
  const key = point ? reverseKey(point, language) : null
  const lat = point?.lat
  const lng = point?.lng

  useEffect(() => {
    if (lat == null || lng == null) return
    const target = { lat, lng }
    const targetKey = reverseKey(target, language)
    if (cachedPlace(target, language) !== undefined) return

    const controller = new AbortController()
    // Wait briefly so dragging a marker does not fire a lookup per pixel.
    const timer = window.setTimeout(() => {
      reverseGeocode(target, language, controller.signal)
        .then((place) => setSettled({ key: targetKey, place, failed: false }))
        .catch((error: unknown) => {
          if (error instanceof DOMException && error.name === 'AbortError') return
          setSettled({ key: targetKey, place: null, failed: true })
        })
    }, 350)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [lat, lng, language])

  if (!point || !key) return { status: 'idle' }

  const cached = cachedPlace(point, language)
  if (cached !== undefined) return cached ? { status: 'ready', place: cached } : { status: 'unknown' }

  if (settled?.key === key) {
    if (settled.failed) return { status: 'error' }
    return settled.place ? { status: 'ready', place: settled.place } : { status: 'unknown' }
  }
  return { status: 'loading' }
}
