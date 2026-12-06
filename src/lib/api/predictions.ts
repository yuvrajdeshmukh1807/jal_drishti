/** The prediction engine, reached through the platform API. Every request is stored on the server. */
import { post } from '@/lib/api/client'
import type { GeoPoint } from '@/types'

export type PotentialClass = 'low' | 'moderate' | 'high'
export type ConfidenceLevel = 'low' | 'medium' | 'high'

export const confidenceWords: Record<ConfidenceLevel, string> = {
  low: 'Low confidence',
  medium: 'Medium confidence',
  high: 'High confidence',
}

/** What the user knows about a spot. Anything left out is sent as unknown, never guessed. */
export interface SiteDetails {
  lithology?: string
  geological_formation?: string
  soil_type?: string
  annual_rainfall_mm?: number
  monsoon_rainfall_mm?: number
  pre_monsoon_depth_m?: number
  post_monsoon_depth_m?: number
  observations_as_of?: string
  nearby_borewell_count?: number
  nearby_success_rate?: number
  nearby_median_depth_m?: number
}

export interface Factor {
  feature: string
  label: string
  effect: string
  explanation: string
}

export interface InputGroup {
  group: string
  label: string
  provided: boolean
  typical_source: string
}

interface Envelope<P, C> {
  status: 'ok' | 'insufficient_data'
  message: string
  summary: string
  prediction: P | null
  confidence: C | null
  contributing_factors: Factor[]
  reasons: string[]
  what_would_help: string[]
  demonstration_only: boolean
  label: string | null
  notice: string | null
  data_sources: { inputs: InputGroup[]; share_of_inputs_provided: number; geology_filled_from?: string[] }
  model: { name: string; version: string; trained_at: string; validated: boolean }
  limitations: string[]
  prediction_id: string
}

export type PotentialResult = Envelope<
  { class: PotentialClass; class_probabilities: Record<PotentialClass, number> },
  { level: ConfidenceLevel; probability: number; explanation: string }
>

export type DepthResult = Envelope<
  { estimated_depth_m: number; range_m: { lower: number; upper: number } },
  { level: ConfidenceLevel; interval_level: number; range_width_m: number; explanation: string }
>

const body = (point: GeoPoint, details: SiteDetails) => ({ latitude: point.lat, longitude: point.lng, ...details })

export const predictPotential = (point: GeoPoint, details: SiteDetails) =>
  post<PotentialResult>('/api/predict/groundwater', body(point, details))

export const predictDepth = (point: GeoPoint, details: SiteDetails) =>
  post<DepthResult>('/api/predict/depth', body(point, details))

/** The values the engine accepts for each choice, with the words shown to the user. */
export const LITHOLOGY_OPTIONS = [
  ['weathered_basalt', 'Weathered basalt'],
  ['vesicular_basalt', 'Vesicular basalt'],
  ['massive_basalt', 'Massive (hard) basalt'],
  ['sand_gravel', 'Sand and gravel'],
  ['granite', 'Granite'],
  ['sandstone', 'Sandstone'],
] as const

export const FORMATION_OPTIONS = [
  ['deccan_trap', 'Deccan Trap'],
  ['alluvium', 'Alluvium'],
  ['granite_gneiss', 'Granite and gneiss'],
  ['sedimentary', 'Sedimentary'],
] as const

export const SOIL_OPTIONS = [
  ['black_cotton', 'Black cotton soil'],
  ['red_loam', 'Red loam'],
  ['alluvial', 'Alluvial'],
  ['laterite', 'Laterite'],
  ['sandy_loam', 'Sandy loam'],
] as const

/* ------------------------------ Failure risk ------------------------------ */

/** What the farmer can add that the borewell's record does not hold. */
export interface RiskDetails {
  lithology?: string
  annual_rainfall_mm?: number
  monsoon_rainfall_mm?: number
  recent_yield_change_percent?: number
}

export type RiskResult = Envelope<
  { class: PotentialClass; class_probabilities: Record<PotentialClass, number> },
  { level: ConfidenceLevel; probability: number; explanation: string }
> & {
  borewell_id: string
  /** What the server took from the borewell's own record. Water levels are measured readings only. */
  from_records: {
    position_from: 'borewell' | 'farm'
    measured_readings: number
    pre_monsoon_depth_m: number | null
    post_monsoon_depth_m: number | null
    change_over_year_m: number | null
    /** Average change per year over up to three years; positive means deeper. */
    trend_m_per_year: number | null
    trend_over_years: number | null
    last_measured_on: string | null
    borewell_age_years: number | null
    pump_hours_per_day: number | null
  }
}

/** Failure risk for one of the user's borewells. The server builds the request from the borewell's record. */
export const predictBorewellRisk = (borewellId: string, details: RiskDetails) =>
  post<RiskResult>(`/api/borewells/${borewellId}/failure-risk`, details)
