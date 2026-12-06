/**
 * DEMONSTRATION DATA: groundwater potential zones.
 *
 * These zones are hand-drawn shapes, not the output of any model or survey.
 * They exist only to show how results will be presented. Never use them to
 * make a drilling decision, and replace them with model predictions from the
 * API when it exists.
 */
import type { GeoPoint } from '@/types'

export type PotentialLevel = 'high' | 'moderate' | 'low'

export interface DemoZone {
  id: string
  name: string
  level: PotentialLevel
  /** Illustrative depth range to the water-bearing zone, as text. */
  depthRange: string
  /** The same range in metres, for charts. */
  depth: { min: number; max: number }
  /** Outline as [lat, lng] pairs. */
  ring: [number, number][]
}

interface PotentialMeta {
  label: string
  short: string
  /** Green / yellow / red, from the --color-potential-* tokens. */
  color: string
  /** Outline dash pattern, so levels differ by more than colour alone. */
  dash?: string
  /** Position on a 0–100 scale, for the low / moderate / high meter. */
  score: number
  summary: string
}

export const potentialMeta: Record<PotentialLevel, PotentialMeta> = {
  high: {
    label: 'High potential',
    short: 'High',
    color: 'var(--color-potential-high)',
    score: 84,
    summary: 'Conditions favour a productive borewell.',
  },
  moderate: {
    label: 'Moderate potential',
    short: 'Moderate',
    color: 'var(--color-potential-moderate)',
    dash: '9 6',
    score: 50,
    summary: 'Water is likely, but yield may vary by season.',
  },
  low: {
    label: 'Low potential',
    short: 'Low',
    color: 'var(--color-potential-low)',
    dash: '2 6',
    score: 16,
    summary: 'Drilling here carries a higher risk of a poor yield.',
  },
}

/** Centre of the area the demonstration datasets cover. */
export const demoMapCenter: GeoPoint = { lat: 19.8347, lng: 75.8816 }

const KM_PER_DEGREE_LAT = 111
const kmPerDegreeLng = KM_PER_DEGREE_LAT * Math.cos((demoMapCenter.lat * Math.PI) / 180)

/** A point offset from the demo centre by a distance east and north, in km. */
export function offsetPoint(eastKm: number, northKm: number): GeoPoint {
  return {
    lat: demoMapCenter.lat + northKm / KM_PER_DEGREE_LAT,
    lng: demoMapCenter.lng + eastKm / kmPerDegreeLng,
  }
}

const OUTLINE_POINTS = 72

/**
 * Build a smooth, irregular outline from a centre offset (km) and a list of
 * control radii (km) spaced evenly around the compass. Radii between controls
 * are cosine-interpolated so the shape reads as a natural boundary.
 */
export function outline(eastKm: number, northKm: number, radiiKm: number[]): [number, number][] {
  const origin = offsetPoint(eastKm, northKm)

  return Array.from({ length: OUTLINE_POINTS }, (_, step) => {
    const position = (step / OUTLINE_POINTS) * radiiKm.length
    const from = Math.floor(position)
    const blend = (1 - Math.cos((position - from) * Math.PI)) / 2
    const radius = radiiKm[from] * (1 - blend) + radiiKm[(from + 1) % radiiKm.length] * blend
    const angle = (step / OUTLINE_POINTS) * Math.PI * 2

    return [
      origin.lat + (radius * Math.cos(angle)) / KM_PER_DEGREE_LAT,
      origin.lng + (radius * Math.sin(angle)) / kmPerDegreeLng,
    ] as [number, number]
  })
}

export const demoZones: DemoZone[] = [
  {
    id: 'a',
    name: 'Zone A',
    level: 'high',
    depthRange: '45–70 m',
    depth: { min: 45, max: 70 },
    ring: outline(-1, 0.5, [2.6, 2.9, 2.2, 2.7, 3.0, 2.4, 2.1, 2.8, 2.5, 2.2]),
  },
  {
    id: 'b',
    name: 'Zone B',
    level: 'moderate',
    depthRange: '70–110 m',
    depth: { min: 70, max: 110 },
    ring: outline(4.8, 3.4, [2.2, 2.6, 3.0, 2.4, 1.9, 2.3, 2.8, 2.5, 2.0, 2.4]),
  },
  {
    id: 'c',
    name: 'Zone C',
    level: 'low',
    depthRange: 'Beyond 110 m',
    depth: { min: 110, max: 150 },
    ring: outline(-6, 3.6, [2.4, 2.0, 2.7, 3.1, 2.5, 2.1, 2.6, 2.9, 2.3, 2.0]),
  },
  {
    id: 'd',
    name: 'Zone D',
    level: 'high',
    depthRange: '50–80 m',
    depth: { min: 50, max: 80 },
    ring: outline(4, -4.4, [2.1, 2.5, 2.9, 2.3, 2.0, 2.6, 2.2, 1.9, 2.4, 2.7]),
  },
  {
    id: 'e',
    name: 'Zone E',
    level: 'moderate',
    depthRange: '75–115 m',
    depth: { min: 75, max: 115 },
    ring: outline(-4.6, -4.8, [2.7, 2.3, 2.0, 2.5, 2.9, 2.6, 2.2, 2.4, 3.0, 2.5]),
  },
  {
    id: 'f',
    name: 'Zone F',
    level: 'low',
    depthRange: 'Beyond 120 m',
    depth: { min: 120, max: 150 },
    ring: outline(9.4, -0.6, [2.0, 2.4, 2.2, 2.7, 2.3, 1.9, 2.5, 2.8, 2.2, 2.1]),
  },
]
