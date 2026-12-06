/** Calendar-day helpers. Days are YYYY-MM-DD strings and are compared in UTC, so time zones never shift a date. */

const DAY_MS = 86_400_000

export function toTime(day: string) {
  const [year, month, date] = day.split('-').map(Number)
  return Date.UTC(year, month - 1, date || 1)
}

export function fromTime(time: number) {
  return new Date(time).toISOString().slice(0, 10)
}

/** Whole days from `earlier` to `later`. */
export function daysBetween(earlier: string, later: string) {
  return Math.round((toTime(later) - toTime(earlier)) / DAY_MS)
}

export function addDays(day: string, days: number) {
  return fromTime(toTime(day) + days * DAY_MS)
}

export const yearOf = (day: string) => Number(day.slice(0, 4))
export const monthOf = (day: string) => Number(day.slice(5, 7))
/** "2026-11-15" → "2026-11" */
export const monthKey = (day: string) => day.slice(0, 7)

/** Today in the device's own time zone. */
export function today() {
  const now = new Date()
  return fromTime(now.getTime() - now.getTimezoneOffset() * 60_000)
}

/** The month `count` months before the one containing `day`, as YYYY-MM. */
export function monthsBefore(day: string, count: number) {
  const absolute = yearOf(day) * 12 + (monthOf(day) - 1) - count
  return `${Math.floor(absolute / 12)}-${String((absolute % 12) + 1).padStart(2, '0')}`
}

export function isValidDay(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && fromTime(toTime(value)) === value
}
