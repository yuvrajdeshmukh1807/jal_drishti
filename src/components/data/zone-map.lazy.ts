import { lazy } from 'react'

/** Loads Leaflet only when a zone map is actually rendered. */
export const LazyZoneMap = lazy(() => import('@/components/data/zone-map'))
