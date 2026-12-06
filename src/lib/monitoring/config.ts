/**
 * Settings the interface needs for showing monitoring figures. The warning
 * rules and their thresholds live on the server
 * (backend/jaldrishti_api/monitoring/config.py); the two year-comparison
 * values below mirror the server's so charts and alerts agree.
 */
export const monitoringConfig = {
  /** Suggested critical level for a new borewell, as a share of its drilled depth. */
  defaultCriticalShare: 0.8,
  /** The level a year ago is read between two measured readings no further apart than this (days)... */
  yearBracketDays: 62,
  /** ...or, failing that, from a single reading within this many days of exactly a year ago. */
  yearNearestDays: 16,
} as const

export type MonitoringConfig = typeof monitoringConfig

/** Months (1–12) treated as before and after the monsoon when comparing seasons. */
export const PRE_MONSOON_MONTHS = [3, 4, 5, 6]
export const POST_MONSOON_MONTHS = [10, 11, 12]
