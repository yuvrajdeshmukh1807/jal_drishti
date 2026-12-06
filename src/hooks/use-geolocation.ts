import { useCallback, useState } from 'react'

import type { GeoPoint } from '@/types'

export interface DevicePosition extends GeoPoint {
  /** Radius of uncertainty, in metres. */
  accuracy: number
}

export type GeolocationState =
  | { status: 'idle' }
  | { status: 'locating' }
  | { status: 'found'; position: DevicePosition }
  | { status: 'error'; message: string }

const messages: Record<number, string> = {
  1: 'Location permission was not given. You can allow it in your browser settings, or choose a spot on the map instead.',
  2: 'Your device could not work out where it is. Try again outdoors, or choose a spot on the map.',
  3: 'Finding your location took too long. Try again, or choose a spot on the map.',
}

/**
 * Ask the device for its position. Nothing happens until `locate` is called,
 * so the browser's permission prompt only appears when the user asks for it.
 */
export function useGeolocation(onFound?: (position: DevicePosition) => void) {
  const [state, setState] = useState<GeolocationState>({ status: 'idle' })

  const locate = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setState({ status: 'error', message: 'This device or browser does not support location detection.' })
      return
    }

    setState({ status: 'locating' })
    navigator.geolocation.getCurrentPosition(
      (result) => {
        const position = {
          lat: result.coords.latitude,
          lng: result.coords.longitude,
          accuracy: result.coords.accuracy,
        }
        setState({ status: 'found', position })
        onFound?.(position)
      },
      (error) => setState({ status: 'error', message: messages[error.code] ?? messages[2] }),
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 60_000 },
    )
  }, [onFound])

  const dismiss = useCallback(() => setState((current) => (current.status === 'error' ? { status: 'idle' } : current)), [])

  return { state, locate, dismiss }
}
