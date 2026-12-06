/**
 * Illustrative sample data for the design system page and the home page preview.
 * These are NOT real measurements. Replace with API data when the backend lands.
 */
import type { MapMarker } from '@/components/data/map-view'
import type { StrataLayer } from '@/components/data/depth-profile'
import type { GeoPoint, SeriesPoint } from '@/types'

export const sampleWaterLevels: SeriesPoint[] = [
  { label: 'Jan', value: 31 },
  { label: 'Feb', value: 34 },
  { label: 'Mar', value: 38 },
  { label: 'Apr', value: 43 },
  { label: 'May', value: 47 },
  { label: 'Jun', value: 44 },
  { label: 'Jul', value: 36 },
  { label: 'Aug', value: 29 },
  { label: 'Sep', value: 24 },
  { label: 'Oct', value: 23 },
  { label: 'Nov', value: 26 },
  { label: 'Dec', value: 29 },
]

export const sampleStrata: StrataLayer[] = [
  { label: 'Topsoil', toDepth: 6, tone: 'topsoil' },
  { label: 'Clay', toDepth: 22, tone: 'clay' },
  { label: 'Weathered rock', toDepth: 48, tone: 'weathered' },
  { label: 'Fractured rock · water-bearing', toDepth: 92, tone: 'aquifer' },
  { label: 'Hard bedrock', toDepth: 120, tone: 'bedrock' },
]

export const sampleWaterTable = 38
export const sampleRecommendedDepth = 85

export const sampleMapCenter: GeoPoint = { lat: 19.8347, lng: 75.8816 }

export const sampleMarkers: MapMarker[] = [
  { id: 'a', label: 'Sample site A', lat: 19.8347, lng: 75.8816, status: 'healthy' },
  { id: 'b', label: 'Sample site B', lat: 19.861, lng: 75.842, status: 'watch' },
  { id: 'c', label: 'Sample site C', lat: 19.802, lng: 75.923, status: 'at-risk' },
]
