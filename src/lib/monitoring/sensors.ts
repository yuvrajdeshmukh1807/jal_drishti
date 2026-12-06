/**
 * Water-level sensors (IoT): the contract, ready for when devices exist.
 *
 * NO SENSOR IS CONNECTED. Nothing in this file talks to a device, and the
 * interface says so wherever monitoring methods are shown.
 *
 * What is in place:
 *
 * - `SensorReadingPayload`: the shape a device (or the service it reports to)
 *   will send. It mirrors the planned server endpoint
 *   `POST /api/sensors/readings` described in docs/MONITORING_ARCHITECTURE.md.
 * - `normalizeSensorReading`: validates a payload and turns it into the same
 *   `Reading` a manual entry produces, tagged `source: 'sensor'`. From there
 *   it flows through the same storage, charts and warning rules. A sensor is
 *   just another source of measured readings.
 * - `sensorGateway`: reports whether sensor support is available. Today it is
 *   not, and it gives the reason.
 */
import { fromTime, isValidDay } from '@/lib/monitoring/dates'
import type { Reading } from '@/lib/monitoring/types'

export interface SensorReadingPayload {
  /** Identifier of the physical device. */
  device_id: string
  /** The borewell the device is installed in. */
  borewell_id: string
  /** When the measurement was taken: ISO 8601 date-time, or a YYYY-MM-DD day. */
  recorded_at: string
  /** Depth to water below ground, in metres. */
  depth_m: number
  /** Device battery level, 0 to 100, if it reports one. */
  battery_percent?: number
}

export type SensorReadingResult = { ok: true; borewellId: string; reading: Reading } | { ok: false; error: string }

const MAX_PLAUSIBLE_DEPTH_M = 1000

/** Check a sensor payload and convert it to a reading. Rejects anything implausible rather than storing it. */
export function normalizeSensorReading(payload: SensorReadingPayload, maxDepth = MAX_PLAUSIBLE_DEPTH_M): SensorReadingResult {
  if (!payload.device_id?.trim()) return { ok: false, error: 'The device is not identified.' }
  if (!payload.borewell_id?.trim()) return { ok: false, error: 'The reading does not say which borewell it is for.' }

  const time = Date.parse(payload.recorded_at)
  if (Number.isNaN(time)) return { ok: false, error: 'The time of the reading could not be understood.' }
  const date = isValidDay(payload.recorded_at) ? payload.recorded_at : fromTime(time)

  if (!Number.isFinite(payload.depth_m) || payload.depth_m < 0 || payload.depth_m > maxDepth) {
    return { ok: false, error: `A depth of ${payload.depth_m} m is not plausible for this borewell.` }
  }

  return {
    ok: true,
    borewellId: payload.borewell_id,
    reading: { date, depth: Math.round(payload.depth_m * 10) / 10, source: 'sensor', kind: 'measured' },
  }
}

export interface SensorGatewayStatus {
  available: boolean
  message: string
}

/** Where the app asks whether sensors can be used. Replace this implementation when a sensor service exists. */
export const sensorGateway = {
  status(): SensorGatewayStatus {
    return {
      available: false,
      message:
        'No sensor is connected. Automatic water-level sensors are not supported yet; readings are entered by hand.',
    }
  },
}
