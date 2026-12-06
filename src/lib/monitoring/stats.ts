/**
 * Figures derived from a borewell's readings: changes, monthly averages,
 * seasonal highs and lows, and a trend.
 *
 * Anything used to judge the borewell (changes, seasons, trend) is computed
 * from MEASURED readings only. The trend is itself an estimate and is labelled
 * as one wherever it is shown.
 */
import { POST_MONSOON_MONTHS, PRE_MONSOON_MONTHS } from '@/lib/monitoring/config'
import { addDays, daysBetween, isValidDay, monthKey, monthOf, toTime, yearOf } from '@/lib/monitoring/dates'
import type { Reading } from '@/lib/monitoring/types'

const round1 = (value: number) => Math.round(value * 10) / 10
const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length

export function sortReadings(readings: Reading[]) {
  return [...readings].sort((a, b) => a.date.localeCompare(b.date) || a.source.localeCompare(b.source))
}

export const measuredOnly = (readings: Reading[]) => readings.filter((reading) => reading.kind === 'measured')

export function latestReading(readings: Reading[]): Reading | null {
  return readings.length ? readings[readings.length - 1] : null
}

/** The reading closest to `day`, if one lies within `toleranceDays` of it. */
export function readingNear(readings: Reading[], day: string, toleranceDays: number): Reading | null {
  let best: Reading | null = null
  let bestGap = Infinity
  for (const reading of readings) {
    const gap = Math.abs(daysBetween(reading.date, day))
    if (gap <= toleranceDays && gap < bestGap) {
      best = reading
      bestGap = gap
    }
  }
  return best
}

export interface LevelChange {
  from: Reading
  to: Reading
  /** Positive means the water is deeper now (worse). */
  change: number
  days: number
}

function changeBetween(from: Reading, to: Reading): LevelChange {
  return { from, to, change: round1(to.depth - from.depth), days: daysBetween(from.date, to.date) }
}

/** Change between the last two measured readings. */
export function changeSincePrevious(readings: Reading[]): LevelChange | null {
  const measured = measuredOnly(readings)
  if (measured.length < 2) return null
  return changeBetween(measured[measured.length - 2], measured[measured.length - 1])
}

/**
 * The measured level on a given day. Where there is a measured reading either
 * side of the day, the level is read off the straight line between them;
 * otherwise a single reading is accepted only if it is very close. Groundwater
 * swings by metres within a season, so the nearest reading alone can mislead.
 */
export function levelAt(measured: Reading[], day: string, bracketDays: number, nearestDays: number): number | null {
  const before = measured.filter((reading) => reading.date <= day)
  const after = measured.filter((reading) => reading.date > day)
  const earlier = before[before.length - 1]
  const later = after[0]
  if (earlier && later && daysBetween(earlier.date, later.date) <= bracketDays) {
    const share = daysBetween(earlier.date, day) / daysBetween(earlier.date, later.date)
    return round1(earlier.depth + (later.depth - earlier.depth) * share)
  }
  return readingNear(measured, day, nearestDays)?.depth ?? null
}

export interface YearChange {
  /** The measured level one year before the latest reading, read between readings where needed. */
  yearAgoDepth: number
  to: Reading
  /** Positive means the water is deeper now (worse). */
  change: number
}

/**
 * Change against the level exactly a year before the latest measured reading.
 * Comparing a full year apart removes the seasonal swing. Mirrors the server's rule.
 */
export function changeOverYear(readings: Reading[], bracketDays: number, nearestDays: number): YearChange | null {
  const measured = measuredOnly(readings)
  const latest = latestReading(measured)
  if (!latest) return null
  const yearAgo = `${yearOf(latest.date) - 1}${latest.date.slice(4)}`
  const target = isValidDay(yearAgo) ? yearAgo : addDays(latest.date, -365)
  const depth = levelAt(measured.slice(0, -1), target, bracketDays, nearestDays)
  return depth == null ? null : { yearAgoDepth: depth, to: latest, change: round1(latest.depth - depth) }
}
/* ------------------------------ Monthly ------------------------------ */

export interface MonthlyAverage {
  /** YYYY-MM */
  month: string
  /** Mean depth of that month's readings. */
  depth: number
  readings: number
  /** True when the month has no measured reading, only estimates. */
  estimatedOnly: boolean
  /** Change from the previous month that has data. Positive means deeper. */
  change: number | null
}

/** One row per month that has readings, oldest first. Measured readings are used where a month has any. */
export function monthlyAverages(readings: Reading[]): MonthlyAverage[] {
  const byMonth = new Map<string, Reading[]>()
  for (const reading of readings) {
    const key = monthKey(reading.date)
    byMonth.set(key, [...(byMonth.get(key) ?? []), reading])
  }

  const rows: MonthlyAverage[] = []
  for (const month of [...byMonth.keys()].sort()) {
    const all = byMonth.get(month) ?? []
    const measured = measuredOnly(all)
    const used = measured.length ? measured : all
    const depth = round1(mean(used.map((reading) => reading.depth)))
    const previous = rows[rows.length - 1]
    rows.push({
      month,
      depth,
      readings: used.length,
      estimatedOnly: measured.length === 0,
      change: previous ? round1(depth - previous.depth) : null,
    })
  }
  return rows
}

/* ------------------------------ Seasonal ------------------------------ */

export interface SeasonalYear {
  year: number
  /** Deepest measured level before the monsoon (March to June). */
  preMonsoon: number | null
  /** Shallowest measured level after the monsoon (October to December). */
  postMonsoon: number | null
  /** How far the water rose over the monsoon: preMonsoon − postMonsoon. */
  recovery: number | null
}

/** Pre- and post-monsoon levels for each calendar year, oldest first. */
export function seasonalByYear(readings: Reading[]): SeasonalYear[] {
  const measured = measuredOnly(readings)
  const years = [...new Set(measured.map((reading) => yearOf(reading.date)))].sort()

  return years.map((year) => {
    const inYear = measured.filter((reading) => yearOf(reading.date) === year)
    const pre = inYear.filter((reading) => PRE_MONSOON_MONTHS.includes(monthOf(reading.date)))
    const post = inYear.filter((reading) => POST_MONSOON_MONTHS.includes(monthOf(reading.date)))
    const preMonsoon = pre.length ? Math.max(...pre.map((reading) => reading.depth)) : null
    const postMonsoon = post.length ? Math.min(...post.map((reading) => reading.depth)) : null
    return {
      year,
      preMonsoon,
      postMonsoon,
      recovery: preMonsoon != null && postMonsoon != null ? round1(preMonsoon - postMonsoon) : null,
    }
  })
}

/* -------------------------------- Trend -------------------------------- */

export interface Trend {
  /** Metres per year. Positive means the water is getting deeper. */
  perYear: number
  start: { date: string; depth: number }
  end: { date: string; depth: number }
  readings: number
}

const MIN_TREND_READINGS = 8
const MIN_TREND_DAYS = 540

/**
 * Straight-line trend through the measured readings of the last `years`
 * years. Returns null unless there is enough history for the seasonal swing
 * to average out (at least 8 readings spanning about 18 months).
 *
 * This is an estimate of direction, not a forecast.
 */
export function linearTrend(readings: Reading[], years = 3): Trend | null {
  const measured = measuredOnly(readings)
  const latest = latestReading(measured)
  if (!latest) return null

  const since = addDays(latest.date, -Math.round(years * 365.25))
  const used = measured.filter((reading) => reading.date >= since)
  if (used.length < MIN_TREND_READINGS || daysBetween(used[0].date, latest.date) < MIN_TREND_DAYS) return null

  const origin = toTime(used[0].date)
  const xs = used.map((reading) => (toTime(reading.date) - origin) / (365.25 * 86_400_000))
  const ys = used.map((reading) => reading.depth)
  const xMean = mean(xs)
  const yMean = mean(ys)
  const slope =
    xs.reduce((sum, x, index) => sum + (x - xMean) * (ys[index] - yMean), 0) /
    xs.reduce((sum, x) => sum + (x - xMean) ** 2, 0)
  const intercept = yMean - slope * xMean

  return {
    perYear: round1(slope),
    start: { date: used[0].date, depth: round1(intercept) },
    end: { date: latest.date, depth: round1(intercept + slope * xs[xs.length - 1]) },
    readings: used.length,
  }
}
