/** Shared domain types. Extended as product phases land. */

/**
 * One-word condition of a borewell.
 * - healthy: measured recently, no warning signs
 * - watch / at-risk: a warning rule has fired (at-risk is the more serious)
 * - needs-reading: no recent measurement, so its condition is unknown
 * - no-data: no measured readings at all
 * - offline: reserved for a connected sensor that has stopped reporting
 */
export type HealthStatus = 'healthy' | 'watch' | 'at-risk' | 'needs-reading' | 'offline' | 'no-data'

export interface GeoPoint {
  lat: number
  lng: number
}

/** A single point in a simple chart series. */
export interface SeriesPoint {
  label: string
  value: number
}
