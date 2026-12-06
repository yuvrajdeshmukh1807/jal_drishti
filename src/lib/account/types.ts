import type { Language } from '@/lib/i18n/dictionaries'
import type {
  AlertRecord,
  Borewell,
  BorewellType,
  ChannelStatus,
  NotificationPrefs,
  PumpInfo,
  Reading,
  ReadingKind,
} from '@/lib/monitoring/types'
import type { GeoPoint } from '@/types'

export type { AlertRecord, Borewell, ChannelStatus, NotificationPrefs, Reading }

export type Role = 'farmer' | 'admin'

export interface AccountUser {
  id: string
  email: string
  name: string
  role: Role
}

/** The farm the dashboard is about. Chosen on the groundwater map. */
export interface FarmLocation {
  id: string
  /** Name or short description of the plot. */
  farm: string
  village: string | null
  district: string | null
  state: string | null
  coords: GeoPoint
}

export interface FarmInput {
  farm: string
  village?: string
  district?: string
  state?: string
  coords: GeoPoint
}

/**
 * - checking: the app has just opened and is finding out whether a session exists
 * - signed_out / signed_in: known
 */
export type SessionState = 'checking' | 'signed_out' | 'signed_in'

/** Whether the signed-in user's records have been fetched. */
export type DataState = 'idle' | 'loading' | 'ready' | 'error'

export interface AccountState {
  session: SessionState
  user: AccountUser | null
  language: Language
  farm: FarmLocation | null
  notificationPrefs: NotificationPrefs
  channels: ChannelStatus[]
  borewells: Borewell[]
  /** Current alerts, most serious first. */
  alerts: AlertRecord[]
  /** Alerts whose condition has cleared, newest first. */
  resolvedAlerts: AlertRecord[]
  data: DataState
  dataError: string | null
}

/** What the registration form collects. */
export interface NewBorewellInput {
  name: string
  location: string
  coords?: GeoPoint
  drillingDepth: number
  type: BorewellType
  installedOn?: string
  pump: PumpInfo
  criticalDepth?: number
  /** Past water levels the farmer knows or remembers. */
  history: Reading[]
}

export interface NewReadingInput {
  /** YYYY-MM-DD */
  date: string
  depth: number
  kind: ReadingKind
}

/** Details that can be changed after registration. `criticalDepth: null` switches that warning off. */
export interface BorewellEdit {
  name?: string
  location?: string
  criticalDepth?: number | null
}
