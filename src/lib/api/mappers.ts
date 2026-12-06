/** Shapes the server sends, and their translation into the types the interface uses. */
import type { AccountUser, FarmInput, FarmLocation, NewBorewellInput, NewReadingInput } from '@/lib/account/types'
import type { Language } from '@/lib/i18n/dictionaries'
import type { AlertRecord, Borewell, ChannelStatus, NotificationPrefs, Reading } from '@/lib/monitoring/types'
import type { HealthStatus } from '@/types'

export interface UserDto {
  id: string
  email: string
  full_name: string
  role: 'farmer' | 'admin'
  is_active: boolean
  created_at: string
  last_login_at: string | null
}

export interface AuthDto {
  user: UserDto
  access_token: string
  expires_in: number
}

export interface FarmDto {
  id: string
  name: string
  village: string | null
  district: string | null
  state: string | null
  latitude: number
  longitude: number
  is_primary: boolean
}

export interface NotificationsDto {
  email_enabled: boolean
  email: string | null
  sms_enabled: boolean
  phone: string | null
}

export interface AccountDto {
  user: UserDto
  profile: { preferred_language: Language; phone: string | null; notifications: NotificationsDto }
  farm: FarmDto | null
}

/** Everything the dashboard shows, from one request. */
export interface DashboardDto extends AccountDto {
  borewells: BorewellDto[]
  alerts: { active: AlertDto[]; resolved: AlertDto[] }
  channels: ChannelDto[]
}

export interface ReadingDto {
  id: string
  recorded_on: string
  depth_m: number
  source: Reading['source']
  kind: Reading['kind']
}

export interface BorewellDto {
  id: string
  code: string
  name: string
  location_description: string
  latitude: number | null
  longitude: number | null
  drilling_depth_m: number
  borewell_type: Borewell['type']
  installed_on: string | null
  pump: { type: Borewell['pump']['type'] | null; power_hp: number | null; hours_per_day: number | null }
  critical_depth_m: number | null
  monitoring_method: Borewell['monitoringMethod']
  registered_on: string
  status: HealthStatus
  reading_count: number
  latest_measured: ReadingDto | null
  readings?: ReadingDto[]
}

export interface AlertDto {
  id: string
  rule: AlertRecord['rule']
  severity: AlertRecord['severity']
  title: string
  body: string
  borewell_id: string | null
  borewell_code: string | null
  recommendations: AlertRecord['recommendations']
  action: AlertRecord['action']
  raised_on: string
  read: boolean
  resolved_on: string | null
  deliveries: AlertRecord['deliveries']
}

export type ChannelDto = Omit<ChannelStatus, 'reason'> & { reason: string | null }

/* ------------------------------ From the server ------------------------------ */

export const toUser = (dto: UserDto): AccountUser => ({ id: dto.id, email: dto.email, name: dto.full_name, role: dto.role })

export const toFarm = (dto: FarmDto): FarmLocation => ({
  id: dto.id,
  farm: dto.name,
  village: dto.village,
  district: dto.district,
  state: dto.state,
  coords: { lat: dto.latitude, lng: dto.longitude },
})

export const toPrefs = (dto: NotificationsDto): NotificationPrefs => ({
  email: { enabled: dto.email_enabled, address: dto.email ?? '' },
  sms: { enabled: dto.sms_enabled, phone: dto.phone ?? '' },
})

export const toReading = (dto: ReadingDto): Reading => ({
  id: dto.id,
  date: dto.recorded_on,
  depth: dto.depth_m,
  source: dto.source,
  kind: dto.kind,
})

export const toBorewell = (dto: BorewellDto): Borewell => ({
  id: dto.id,
  code: dto.code,
  name: dto.name,
  location: dto.location_description,
  coords: dto.latitude != null && dto.longitude != null ? { lat: dto.latitude, lng: dto.longitude } : undefined,
  drillingDepth: dto.drilling_depth_m,
  type: dto.borewell_type,
  installedOn: dto.installed_on ?? undefined,
  pump: {
    type: dto.pump.type ?? undefined,
    powerHp: dto.pump.power_hp ?? undefined,
    hoursPerDay: dto.pump.hours_per_day ?? undefined,
  },
  criticalDepth: dto.critical_depth_m ?? undefined,
  monitoringMethod: dto.monitoring_method,
  registeredOn: dto.registered_on,
  status: dto.status,
  readings: (dto.readings ?? []).map(toReading),
})

export const toAlert = (dto: AlertDto): AlertRecord => ({
  id: dto.id,
  rule: dto.rule,
  severity: dto.severity,
  title: dto.title,
  body: dto.body,
  borewellId: dto.borewell_id ?? undefined,
  borewellCode: dto.borewell_code ?? undefined,
  recommendations: dto.recommendations,
  action: dto.action,
  date: dto.raised_on,
  read: dto.read,
  resolvedOn: dto.resolved_on ?? undefined,
  deliveries: dto.deliveries,
})

export const toChannel = (dto: ChannelDto): ChannelStatus => ({ ...dto, reason: dto.reason ?? undefined })

/* -------------------------------- To the server -------------------------------- */

const readingBody = (reading: NewReadingInput) => ({
  recorded_on: reading.date,
  depth_m: reading.depth,
  kind: reading.kind,
})

export const fromNewReading = readingBody

export const fromNewBorewell = (input: NewBorewellInput) => ({
  name: input.name,
  location_description: input.location,
  latitude: input.coords?.lat ?? null,
  longitude: input.coords?.lng ?? null,
  drilling_depth_m: input.drillingDepth,
  borewell_type: input.type,
  installed_on: input.installedOn ?? null,
  pump: {
    type: input.pump.type ?? null,
    power_hp: input.pump.powerHp ?? null,
    hours_per_day: input.pump.hoursPerDay ?? null,
  },
  critical_depth_m: input.criticalDepth ?? null,
  history: input.history.map(readingBody),
})

export const fromFarm = (input: FarmInput) => ({
  name: input.farm,
  village: input.village || null,
  district: input.district || null,
  state: input.state || null,
  latitude: input.coords.lat,
  longitude: input.coords.lng,
})

export const fromPrefs = (prefs: NotificationPrefs) => ({
  email_enabled: prefs.email.enabled,
  email: prefs.email.address.trim() || null,
  sms_enabled: prefs.sms.enabled,
  phone: prefs.sms.phone.trim() || null,
})
