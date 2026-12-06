import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import { AccountContext, type AccountContextValue } from '@/lib/account/account-context'
import type { AccountState } from '@/lib/account/types'
import { del, errorMessage, get, onSessionEnded, patch, post, put, refreshSession, setAccessToken } from '@/lib/api/client'
import {
  fromFarm,
  fromNewBorewell,
  fromNewReading,
  fromPrefs,
  toAlert,
  toBorewell,
  toChannel,
  toFarm,
  toPrefs,
  toUser,
  type AccountDto,
  type AuthDto,
  type BorewellDto,
  type ChannelDto,
  type DashboardDto,
  type FarmDto,
} from '@/lib/api/mappers'
import type { Language } from '@/lib/i18n/dictionaries'

/** The language chosen before signing in, and remembered between visits. Not personal data. */
const LANGUAGE_KEY = 'jaldrishti.language'

function storedLanguage(): Language {
  try {
    const value = window.localStorage.getItem(LANGUAGE_KEY)
    if (value === 'en' || value === 'hi' || value === 'mr') return value
  } catch {
    // Storage unavailable: use the default.
  }
  return 'en'
}

const signedOut = (language: Language): AccountState => ({
  session: 'signed_out',
  user: null,
  language,
  farm: null,
  notificationPrefs: { email: { enabled: false, address: '' }, sms: { enabled: false, phone: '' } },
  channels: [],
  borewells: [],
  alerts: [],
  resolvedAlerts: [],
  data: 'idle',
  dataError: null,
})

/**
 * Holds the signed-in account and its records, all fetched from the API.
 * Nothing about the account is kept in browser storage: the access token is
 * in memory, and the session survives a reload through an HttpOnly cookie.
 */
export function AccountProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AccountState>(() => ({ ...signedOut(storedLanguage()), session: 'checking' }))
  const started = useRef(false)

  /** Fetch everything the dashboard needs for the signed-in user. */
  const loadRecords = useCallback(async () => {
    setState((current) => ({ ...current, data: current.data === 'ready' ? 'ready' : 'loading', dataError: null }))
    try {
      // One request: the server runs the warning rules once and returns everything together.
      const account = await get<DashboardDto>('/api/me/dashboard')
      setState((current) => ({
        ...current,
        session: 'signed_in',
        user: toUser(account.user),
        language: account.profile.preferred_language,
        farm: account.farm ? toFarm(account.farm) : null,
        notificationPrefs: toPrefs(account.profile.notifications),
        channels: account.channels.map(toChannel),
        borewells: account.borewells.map(toBorewell),
        alerts: account.alerts.active.map(toAlert),
        resolvedAlerts: account.alerts.resolved.map(toAlert),
        data: 'ready',
        dataError: null,
      }))
    } catch (error) {
      setState((current) =>
        current.session === 'signed_in' ? { ...current, data: 'error', dataError: errorMessage(error) } : current,
      )
    }
  }, [])

  const startSession = useCallback(
    async (auth: AuthDto) => {
      setAccessToken(auth.access_token)
      setState((current) => ({ ...current, session: 'signed_in', user: toUser(auth.user), data: 'loading' }))
      await loadRecords()
    },
    [loadRecords],
  )

  const endSession = useCallback(() => {
    setAccessToken(null)
    setState((current) => signedOut(current.language))
  }, [])

  // Tell the browser and screen readers which language the interface is in.
  useEffect(() => {
    document.documentElement.lang = state.language
  }, [state.language])

  // On opening the app: is there still a session? The refresh cookie answers.
  useEffect(() => {
    if (started.current) return
    started.current = true
    onSessionEnded(endSession)
    refreshSession<AuthDto>()
      .then((auth) => (auth ? startSession(auth) : endSession()))
      .catch(endSession)
  }, [endSession, startSession])

  const signIn = useCallback<AccountContextValue['signIn']>(
    async (email, password) => startSession(await post<AuthDto>('/api/auth/login', { email, password })),
    [startSession],
  )

  const register = useCallback<AccountContextValue['register']>(
    async (name, email, password) => {
      const auth = await post<AuthDto>('/api/auth/register', { full_name: name, email, password })
      setAccessToken(auth.access_token)
      // Carry over the language chosen before signing up.
      await patch('/api/me', { preferred_language: storedLanguage() }).catch(() => undefined)
      await startSession(auth)
    },
    [startSession],
  )

  const signOut = useCallback(async () => {
    await post('/api/auth/logout').catch(() => undefined)
    endSession()
  }, [endSession])

  const changePassword = useCallback<AccountContextValue['changePassword']>(
    (current, next) => post('/api/auth/change-password', { current_password: current, new_password: next }),
    [],
  )

  const saveName = useCallback<AccountContextValue['saveName']>(async (name) => {
    const account = await patch<AccountDto>('/api/me', { full_name: name })
    setState((current) => ({ ...current, user: toUser(account.user) }))
  }, [])

  const setLanguage = useCallback<AccountContextValue['setLanguage']>(
    async (language) => {
      try {
        window.localStorage.setItem(LANGUAGE_KEY, language)
      } catch {
        // Not remembered between visits; still applied now.
      }
      setState((current) => ({ ...current, language }))
      if (state.session === 'signed_in') await patch('/api/me', { preferred_language: language })
    },
    [state.session],
  )

  const setFarm = useCallback<AccountContextValue['setFarm']>(
    async (input) => {
      const body = fromFarm(input)
      const saved = state.farm
        ? await patch<FarmDto>(`/api/farms/${state.farm.id}`, body)
        : await post<FarmDto>('/api/farms', { ...body, is_primary: true })
      setState((current) => ({ ...current, farm: toFarm(saved) }))
    },
    [state.farm],
  )

  /** After any change to borewells or readings, the server re-runs its warning rules; fetch the result. */
  const afterChange = loadRecords

  const registerBorewell = useCallback<AccountContextValue['registerBorewell']>(
    async (input) => {
      const created = await post<BorewellDto>('/api/borewells', fromNewBorewell(input))
      await afterChange()
      return created.id
    },
    [afterChange],
  )

  const updateBorewell = useCallback<AccountContextValue['updateBorewell']>(
    async (id, changes) => {
      const body: Record<string, unknown> = {}
      if (changes.name !== undefined) body.name = changes.name
      if (changes.location !== undefined) body.location_description = changes.location
      if (changes.criticalDepth !== undefined) body.critical_depth_m = changes.criticalDepth
      await patch(`/api/borewells/${id}`, body)
      await afterChange()
    },
    [afterChange],
  )

  const removeBorewell = useCallback<AccountContextValue['removeBorewell']>(
    async (id) => {
      await del(`/api/borewells/${id}`)
      await afterChange()
    },
    [afterChange],
  )

  const addReading = useCallback<AccountContextValue['addReading']>(
    async (id, reading) => {
      await post(`/api/borewells/${id}/readings`, fromNewReading(reading))
      await afterChange()
    },
    [afterChange],
  )

  const removeReading = useCallback<AccountContextValue['removeReading']>(
    async (id, readingId) => {
      await del(`/api/borewells/${id}/readings/${readingId}`)
      await afterChange()
    },
    [afterChange],
  )

  const markAlertRead = useCallback<AccountContextValue['markAlertRead']>(async (id) => {
    setState((current) => ({
      ...current,
      alerts: current.alerts.map((alert) => (alert.id === id ? { ...alert, read: true } : alert)),
    }))
    await post(`/api/alerts/${id}/read`)
  }, [])

  const markAllAlertsRead = useCallback(async () => {
    setState((current) => ({ ...current, alerts: current.alerts.map((alert) => ({ ...alert, read: true })) }))
    await post('/api/alerts/read-all')
  }, [])

  const setNotificationPrefs = useCallback<AccountContextValue['setNotificationPrefs']>(async (prefs) => {
    const saved = await put<{ channels: ChannelDto[] } & Parameters<typeof toPrefs>[0]>('/api/me/notifications', fromPrefs(prefs))
    setState((current) => ({ ...current, notificationPrefs: toPrefs(saved), channels: saved.channels.map(toChannel) }))
  }, [])

  const value = useMemo<AccountContextValue>(
    () => ({
      ...state,
      signIn,
      register,
      signOut,
      changePassword,
      saveName,
      setLanguage,
      setFarm,
      registerBorewell,
      updateBorewell,
      removeBorewell,
      addReading,
      removeReading,
      markAlertRead,
      markAllAlertsRead,
      setNotificationPrefs,
      reload: loadRecords,
    }),
    [
      state,
      signIn,
      register,
      signOut,
      changePassword,
      saveName,
      setLanguage,
      setFarm,
      registerBorewell,
      updateBorewell,
      removeBorewell,
      addReading,
      removeReading,
      markAlertRead,
      markAllAlertsRead,
      setNotificationPrefs,
      loadRecords,
    ],
  )

  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>
}
