/**
 * Borewell monitoring domain types, as the interface uses them. Records are
 * stored and warnings are computed on the server; see `lib/api`.
 *
 * Two distinctions run through everything here and must never be blurred:
 *
 * - `source`: who recorded a reading — a person ('manual') or a device ('sensor').
 * - `kind`: whether it was actually measured ('measured') or is someone's
 *   approximation ('estimated', e.g. a level remembered from years ago).
 *
 * Warnings are computed from measured readings only. Estimated values are
 * shown, clearly marked, but never treated as evidence.
 */
import type { GeoPoint, HealthStatus } from '@/types'

export type ReadingSource = 'manual' | 'sensor'
export type ReadingKind = 'measured' | 'estimated'

export interface Reading {
  /** Server id. Absent only for readings not yet saved (the registration form). */
  id?: string
  /** Day of the reading, YYYY-MM-DD. */
  date: string
  /** Depth to water below ground, in metres. */
  depth: number
  source: ReadingSource
  kind: ReadingKind
}

export type BorewellType = 'borewell' | 'tubewell' | 'dug_well' | 'dug_cum_borewell'
export type PumpType = 'submersible' | 'jet' | 'centrifugal' | 'other'

export interface PumpInfo {
  type?: PumpType
  /** Motor power in horsepower. */
  powerHp?: number
  /** Typical hours of pumping per day in the irrigation season. */
  hoursPerDay?: number
}

/** How readings reach the record. 'sensor' is reserved for when devices can be connected. */
export type MonitoringMethod = 'manual' | 'sensor'

export interface Borewell {
  /** Server id, used in addresses and requests. */
  id: string
  /** The short label the farmer knows it by, e.g. "BW-003". */
  code: string
  name: string
  /** Plain description of where it is on the farm. */
  location: string
  coords?: GeoPoint
  /** Total drilled depth, in metres. */
  drillingDepth: number
  type: BorewellType
  /** When it was drilled or installed, YYYY-MM-DD, if known. */
  installedOn?: string
  pump: PumpInfo
  /**
   * The farmer's own warning level: depth (m below ground) at which the water
   * is considered critically low. Drives the "approaching threshold" warning.
   */
  criticalDepth?: number
  monitoringMethod: MonitoringMethod
  /** YYYY-MM-DD */
  registeredOn: string
  /** Its condition, as the server's warning rules see it. */
  status: HealthStatus
  /** Sorted oldest first. */
  readings: Reading[]
}

/* ------------------------------- Alerts ------------------------------- */

export type RuleId =
  | 'rapid_decline'
  | 'critical_threshold'
  | 'unusual_seasonal'
  | 'data_outdated'
  | 'no_readings'
  | 'needs_measurements'

export type Severity = 'danger' | 'warning' | 'info'

export interface Recommendation {
  id: string
  title: string
  detail: string
}

/** What the alert's button should do. Mapped to a link by the interface. */
export type WarningAction = 'add_reading' | 'view_borewell' | 'view_map'

export type ChannelId = 'in_app' | 'email' | 'sms'

/** A record of trying to tell the user about an alert through one channel. */
export interface Delivery {
  channel: ChannelId
  status: 'delivered' | 'not_sent'
  /** Why it was not sent, when it was not. */
  reason?: string
}

/** A warning raised by the server's rules, with its history. */
export interface AlertRecord {
  id: string
  rule: RuleId
  severity: Severity
  title: string
  /** What was observed, in plain words, with the numbers. */
  body: string
  borewellId?: string
  borewellCode?: string
  recommendations: Recommendation[]
  action: WarningAction
  /** Day the warning first appeared, YYYY-MM-DD. */
  date: string
  read: boolean
  /** Day the condition stopped being true, if it has. */
  resolvedOn?: string
  deliveries: Delivery[]
}

export interface NotificationPrefs {
  email: { enabled: boolean; address: string }
  sms: { enabled: boolean; phone: string }
}

/** A notification channel and whether it is really connected. */
export interface ChannelStatus {
  id: ChannelId
  label: string
  description: string
  connected: boolean
  /** Why it is not connected, when it is not. */
  reason?: string
  /** Whether this user has asked to be notified on it. */
  wanted: boolean
}
