/**
 * Forecasting: the place a machine learning model will plug in later.
 *
 * There is no forecasting model today. Warnings come from the rules in
 * rules.ts. A forecast needs a long, regular, measured history for the
 * borewell and a model trained and checked on real data, and neither exists
 * yet. Until then `forecastAvailability` explains why there is no forecast,
 * rather than drawing a line into the future that nobody can stand behind.
 *
 * When a model exists, implement `WaterLevelForecaster` (most likely as a
 * call to the prediction service) and return it from `getForecaster`.
 */
import { daysBetween } from '@/lib/monitoring/dates'
import { measuredOnly } from '@/lib/monitoring/stats'
import type { Reading } from '@/lib/monitoring/types'

export interface ForecastPoint {
  /** YYYY-MM */
  month: string
  /** Most likely depth, with a range. A forecast is never a single number. */
  depth: number
  lower: number
  upper: number
}

export interface WaterLevelForecaster {
  forecast(readings: Reading[], monthsAhead: number): Promise<ForecastPoint[]>
}

/** Measured history a forecast would need at the very least. */
export const FORECAST_MIN_READINGS = 24
export const FORECAST_MIN_DAYS = 3 * 365

export function getForecaster(): WaterLevelForecaster | null {
  return null
}

export interface ForecastAvailability {
  available: boolean
  /** Whether this borewell's own record is long enough, independent of whether a model exists. */
  enoughHistory: boolean
  reason: string
}

export function forecastAvailability(readings: Reading[]): ForecastAvailability {
  const measured = measuredOnly(readings)
  const span = measured.length ? daysBetween(measured[0].date, measured[measured.length - 1].date) : 0
  const enoughHistory = measured.length >= FORECAST_MIN_READINGS && span >= FORECAST_MIN_DAYS

  if (getForecaster()) {
    return enoughHistory
      ? { available: true, enoughHistory, reason: '' }
      : {
          available: false,
          enoughHistory,
          reason: 'A forecast needs at least three years of regular measured readings for this borewell.',
        }
  }
  return {
    available: false,
    enoughHistory,
    reason:
      'Forecasting is not available yet. Warnings are based on rules applied to your measured readings, not on a prediction of future levels.',
  }
}
