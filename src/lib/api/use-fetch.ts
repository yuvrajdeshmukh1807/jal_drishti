import { useCallback, useEffect, useState } from 'react'

import { errorMessage, get } from '@/lib/api/client'

export type FetchState<T> =
  | { status: 'loading'; data: T | null }
  | { status: 'ready'; data: T }
  | { status: 'error'; data: null; message: string }

/**
 * GET a path and keep the answer. Refetches when the path changes or
 * `reload()` is called; while refetching, the previous answer stays visible.
 * Pass `null` to wait.
 */
export function useFetch<T>(path: string | null) {
  const [settled, setSettled] = useState<{ path: string; data: T | null; message: string | null } | null>(null)
  const [version, setVersion] = useState(0)

  useEffect(() => {
    if (!path) return
    let current = true
    get<T>(path)
      .then((data) => current && setSettled({ path, data, message: null }))
      .catch((error) => current && setSettled({ path, data: null, message: errorMessage(error) }))
    return () => {
      current = false
    }
  }, [path, version])

  const reload = useCallback(() => setVersion((value) => value + 1), [])

  let state: FetchState<T>
  if (!path || !settled) state = { status: 'loading', data: null }
  else if (settled.path !== path) state = { status: 'loading', data: settled.data }
  else if (settled.data !== null) state = { status: 'ready', data: settled.data }
  else state = { status: 'error', data: null, message: settled.message ?? 'Something went wrong.' }

  return { state, reload }
}
