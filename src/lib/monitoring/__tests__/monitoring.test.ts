import { describe, expect, it } from 'vitest'

import { monitoringConfig } from '@/lib/monitoring/config'
import { addDays, daysBetween, monthsBefore } from '@/lib/monitoring/dates'
import { forecastAvailability } from '@/lib/monitoring/forecast'
import { normalizeSensorReading } from '@/lib/monitoring/sensors'
import { changeOverYear, changeSincePrevious, levelAt, linearTrend, monthlyAverages, seasonalByYear } from '@/lib/monitoring/stats'
import type { Reading } from '@/lib/monitoring/types'

const LAST_MONTH = '2026-11'

/**
 * Monthly readings on the 15th, ending in `end`. Deepest in May, shallowest in
 * November, deepening by `perYear` metres a year. `shape` can adjust a month.
 */
function series(
  months: number,
  options: { base?: number; amplitude?: number; perYear?: number; end?: string; kind?: Reading['kind'] } = {},
  shape: (monthsFromEnd: number, depth: number) => number = (_, depth) => depth,
): Reading[] {
  const { base = 30, amplitude = 5, perYear = 0, end = LAST_MONTH, kind = 'measured' } = options
  const readings: Reading[] = []
  for (let back = months - 1; back >= 0; back--) {
    const month = monthsBefore(`${end}-15`, back)
    const monthNumber = Number(month.slice(5))
    const seasonal = amplitude * Math.cos(((monthNumber - 5) / 12) * Math.PI * 2)
    const depth = shape(back, base + seasonal + perYear * ((months - 1 - back) / 12))
    readings.push({ date: `${month}-15`, depth: Math.round(depth * 10) / 10, source: 'manual', kind })
  }
  return readings
}

describe('dates', () => {
  it('counts days and months without time zone drift', () => {
    expect(daysBetween('2026-01-01', '2026-12-31')).toBe(364)
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(monthsBefore('2026-01-15', 1)).toBe('2025-12')
    expect(monthsBefore('2026-11-15', 12)).toBe('2025-11')
  })
})

describe('statistics', () => {
  it('measures change against the previous reading and against a year ago', () => {
    const readings = series(36, { perYear: 3 })
    expect(changeOverYear(readings, monitoringConfig.yearBracketDays, monitoringConfig.yearNearestDays)?.change).toBeCloseTo(3, 0)
    expect(changeSincePrevious(readings)?.days).toBe(31)
  })

  it('ignores estimated readings when judging change', () => {
    const estimated = series(36, { perYear: 3, kind: 'estimated' })
    expect(changeOverYear(estimated, monitoringConfig.yearBracketDays, monitoringConfig.yearNearestDays)).toBeNull()
    expect(linearTrend(estimated)).toBeNull()
  })

  it('reads the level a year ago off the line between the readings either side of that day', () => {
    const readings: Reading[] = [
      { date: '2025-10-01', depth: 20, source: 'manual', kind: 'measured' },
      { date: '2025-10-31', depth: 26, source: 'manual', kind: 'measured' },
      { date: '2026-10-16', depth: 24, source: 'manual', kind: 'measured' },
    ]
    // Half-way between the two 2025 readings: 23 m, so the level is 1 m deeper, not 4 m or 2 m shallower.
    expect(levelAt(readings.slice(0, 2), '2025-10-16', 62, 16)).toBe(23)
    expect(changeOverYear(readings, 62, 16)).toMatchObject({ yearAgoDepth: 23, change: 1 })
  })

  it('does not compare with a year ago when no reading is close to that day', () => {
    const readings: Reading[] = [
      { date: '2025-05-01', depth: 35, source: 'manual', kind: 'measured' },
      { date: '2026-11-15', depth: 24, source: 'manual', kind: 'measured' },
    ]
    expect(changeOverYear(readings, 62, 16)).toBeNull()
  })

  it('averages by month and flags months that only have estimates', () => {
    const readings: Reading[] = [
      { date: '2026-10-05', depth: 20, source: 'manual', kind: 'estimated' },
      { date: '2026-11-03', depth: 22, source: 'manual', kind: 'measured' },
      { date: '2026-11-20', depth: 24, source: 'manual', kind: 'measured' },
      { date: '2026-11-25', depth: 40, source: 'manual', kind: 'estimated' },
    ]
    const months = monthlyAverages(readings)
    expect(months).toHaveLength(2)
    expect(months[0]).toMatchObject({ month: '2026-10', estimatedOnly: true, change: null })
    // The estimate in November is left out because measured readings exist.
    expect(months[1]).toMatchObject({ month: '2026-11', depth: 23, readings: 2, estimatedOnly: false, change: 3 })
  })

  it('finds pre- and post-monsoon levels for each year', () => {
    const seasons = seasonalByYear(series(36, { base: 30, amplitude: 5 }))
    const year = seasons.find((season) => season.year === 2025)
    expect(year?.preMonsoon).toBeCloseTo(35, 0)
    expect(year?.postMonsoon).toBeCloseTo(25, 0)
    expect(year?.recovery).toBeCloseTo(10, 0)
  })

  it('estimates a trend only when there is enough history', () => {
    expect(linearTrend(series(6, { perYear: 2 }))).toBeNull()
    const trend = linearTrend(series(36, { perYear: 2 }))
    expect(trend?.perYear).toBeCloseTo(2, 0)
  })
})

describe('sensor readings', () => {
  it('turns a valid payload into a measured reading tagged as coming from a sensor', () => {
    const result = normalizeSensorReading({
      device_id: 'dev-1',
      borewell_id: 'BW-001',
      recorded_at: '2026-12-01T06:30:00Z',
      depth_m: 31.26,
    })
    expect(result).toEqual({
      ok: true,
      borewellId: 'BW-001',
      reading: { date: '2026-12-01', depth: 31.3, source: 'sensor', kind: 'measured' },
    })
  })

  it('rejects payloads that are incomplete or implausible', () => {
    const base = { device_id: 'dev-1', borewell_id: 'BW-001', recorded_at: '2026-12-01', depth_m: 30 }
    expect(normalizeSensorReading({ ...base, device_id: '' }).ok).toBe(false)
    expect(normalizeSensorReading({ ...base, recorded_at: 'yesterday' }).ok).toBe(false)
    expect(normalizeSensorReading({ ...base, depth_m: -4 }).ok).toBe(false)
    expect(normalizeSensorReading({ ...base, depth_m: 500 }, 120).ok).toBe(false)
  })
})

describe('forecasting', () => {
  it('says plainly that no forecast is available', () => {
    const availability = forecastAvailability(series(60))
    expect(availability.available).toBe(false)
    expect(availability.enoughHistory).toBe(true)
    expect(availability.reason).toMatch(/not available yet/)
    expect(forecastAvailability(series(6)).enoughHistory).toBe(false)
  })
})
