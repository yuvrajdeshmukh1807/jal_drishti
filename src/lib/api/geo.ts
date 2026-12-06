/** Map data from the server's spatial queries. */
import { useEffect, useState } from 'react'

import { get } from '@/lib/api/client'
import type { GeoPoint } from '@/types'

/** Where a dataset comes from. Only 'verified' may be presented as fact. */
export type SourceKind = 'verified' | 'demo'
export type AvailabilityStatus = SourceKind | 'none'

export interface GeologyRecord {
  name: string
  description: string | null
  record_type: string
  source: string
  source_kind: SourceKind
}

export interface AvailabilityItem {
  key: string
  label: string
  status: AvailabilityStatus
  detail: string
}

export interface PointInfo {
  latitude: number
  longitude: number
  geology: GeologyRecord[]
  own_borewells_nearby: number
  availability: AvailabilityItem[]
}

export interface GeologyFeature {
  type: 'Feature'
  id: string
  geometry: GeoJSON.Geometry
  properties: GeologyRecord
}

export interface GeologyCollection {
  type: 'FeatureCollection'
  features: GeologyFeature[]
}

export const fetchPointInfo = (point: GeoPoint) => get<PointInfo>(`/api/geo/point?lat=${point.lat}&lng=${point.lng}`)

export const fetchGeology = (west: number, south: number, east: number, north: number) =>
  get<GeologyCollection>(`/api/geo/geology?bbox=${west},${south},${east},${north}`)

export type PointInfoState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; info: PointInfo }
  | { status: 'error' }

/** What the server's datasets say about a point. Refetched when the point changes. */
export function usePointInfo(point: GeoPoint | null): PointInfoState {
  const [settled, setSettled] = useState<{ key: string; info: PointInfo | null } | null>(null)
  const lat = point?.lat
  const lng = point?.lng
  const key = lat != null && lng != null ? `${lat},${lng}` : null

  useEffect(() => {
    if (lat == null || lng == null) return
    let current = true
    const target = `${lat},${lng}`
    fetchPointInfo({ lat, lng })
      .then((info) => current && setSettled({ key: target, info }))
      .catch(() => current && setSettled({ key: target, info: null }))
    return () => {
      current = false
    }
  }, [lat, lng])

  if (!key) return { status: 'idle' }
  if (settled?.key !== key) return { status: 'loading' }
  return settled.info ? { status: 'ready', info: settled.info } : { status: 'error' }
}
