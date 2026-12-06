import { createContext, useCallback, useContext, useMemo, useState } from 'react'

import type {
  AccountState,
  BorewellEdit,
  FarmInput,
  NewBorewellInput,
  NewReadingInput,
  NotificationPrefs,
} from '@/lib/account/types'
import { errorMessage } from '@/lib/api/client'
import { dictionaries, type Language, type TranslationKey } from '@/lib/i18n/dictionaries'

/**
 * The signed-in account and everything it owns, backed by the API.
 * Every action returns a promise and rejects with an `ApiError` on failure.
 */
export interface AccountContextValue extends AccountState {
  signIn: (email: string, password: string) => Promise<void>
  register: (name: string, email: string, password: string) => Promise<void>
  signOut: () => Promise<void>
  changePassword: (current: string, next: string) => Promise<void>
  saveName: (name: string) => Promise<void>
  setLanguage: (language: Language) => Promise<void>
  /** Make a location chosen on the map the farm the dashboard is about. */
  setFarm: (farm: FarmInput) => Promise<void>
  /** Resolves to the new borewell's id. */
  registerBorewell: (input: NewBorewellInput) => Promise<string>
  updateBorewell: (id: string, changes: BorewellEdit) => Promise<void>
  removeBorewell: (id: string) => Promise<void>
  /** Record a reading entered by hand. A second reading on the same day replaces the first. */
  addReading: (id: string, reading: NewReadingInput) => Promise<void>
  removeReading: (id: string, readingId: string) => Promise<void>
  markAlertRead: (id: string) => Promise<void>
  markAllAlertsRead: () => Promise<void>
  setNotificationPrefs: (prefs: NotificationPrefs) => Promise<void>
  /** Fetch the account's records again. */
  reload: () => Promise<void>
}

export const AccountContext = createContext<AccountContextValue | null>(null)

export function useAccount() {
  const value = useContext(AccountContext)
  if (!value) throw new Error('useAccount must be used inside <AccountProvider>')
  return value
}

/** Translate an interface key into the selected language. */
export function useT() {
  const { language } = useAccount()
  return useCallback((key: TranslationKey) => dictionaries[language][key], [language])
}

/** True once the signed-in user's records have arrived. Until then, pages show their loading state. */
export function useDataReady() {
  return useAccount().data === 'ready'
}

/** Current alerts for one borewell, most serious first. */
export function useBorewellAlerts(borewellId: string | undefined) {
  const { alerts } = useAccount()
  return useMemo(() => alerts.filter((alert) => alert.borewellId === borewellId), [alerts, borewellId])
}

export const unreadCount = (alerts: { read: boolean }[]) => alerts.filter((alert) => !alert.read).length

/**
 * Run an async action from a form or button: tracks "in progress" and turns a
 * failure into a message that can be shown beside the control.
 */
export function useAction() {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const run = useCallback(async <T>(action: () => Promise<T>): Promise<T | undefined> => {
    setPending(true)
    setError(null)
    try {
      return await action()
    } catch (caught) {
      setError(errorMessage(caught))
      return undefined
    } finally {
      setPending(false)
    }
  }, [])

  return { run, pending, error, clearError: useCallback(() => setError(null), []) }
}
