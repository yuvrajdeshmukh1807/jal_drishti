/**
 * The one place the app talks to the backend.
 *
 * - The access token lives in memory only (never in localStorage), so page
 *   scripts injected by an attacker cannot read it from storage.
 * - The refresh token is an HttpOnly cookie the browser sends by itself; this
 *   code never sees it.
 * - When a request comes back 401, the client refreshes the session once and
 *   retries. If that fails, the session has ended and the app is told.
 */

const BASE_URL: string = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')

export interface ApiErrorDetail {
  field: string
  message: string
}

export class ApiError extends Error {
  status: number
  code: string
  details: ApiErrorDetail[]

  constructor(status: number, code: string, message: string, details: ApiErrorDetail[] = []) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

/** A message fit to show a user, whatever was thrown. */
export function errorMessage(error: unknown, fallback = 'Something went wrong. Please try again.') {
  if (error instanceof ApiError) {
    return error.details.length ? error.details.map((detail) => detail.message).join(' ') : error.message
  }
  return fallback
}

export interface Paged<T> {
  items: T[]
  page: { page: number; page_size: number; total: number; pages: number }
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

let accessToken: string | null = null
let refreshInFlight: Promise<boolean> | null = null
let sessionEndedHandler: (() => void) | null = null

export function setAccessToken(token: string | null) {
  accessToken = token
}

/** Called when the session can no longer be refreshed, so the app can return to the login page. */
export function onSessionEnded(handler: (() => void) | null) {
  sessionEndedHandler = handler
}

async function send(method: Method, path: string, body: unknown): Promise<Response> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`

  try {
    return await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: BASE_URL ? 'include' : 'same-origin',
    })
  } catch {
    throw new ApiError(0, 'network', 'Cannot reach the server. Check your connection and try again.')
  }
}

async function toError(response: Response): Promise<ApiError> {
  try {
    const body = await response.json()
    if (body?.error) return new ApiError(response.status, body.error.code, body.error.message, body.error.details ?? [])
    if (typeof body?.detail === 'string') return new ApiError(response.status, 'error', body.detail)
  } catch {
    // Not JSON: fall through to a generic message.
  }
  return new ApiError(response.status, 'error', 'The server could not complete the request.')
}

/**
 * Ask for a new access token using the refresh cookie. Returns the response
 * body on success. Concurrent callers share one request.
 */
export async function refreshSession<T = unknown>(): Promise<T | null> {
  const response = await send('POST', '/api/auth/refresh', undefined)
  if (!response.ok) {
    accessToken = null
    return null
  }
  const payload = await response.json()
  accessToken = payload.access_token
  return payload as T
}

function refreshOnce(): Promise<boolean> {
  refreshInFlight ??= refreshSession()
    .then((payload) => payload !== null)
    .catch(() => false)
    .finally(() => {
      refreshInFlight = null
    })
  return refreshInFlight
}

const NO_RETRY = ['/api/auth/login', '/api/auth/register', '/api/auth/refresh', '/api/auth/logout']

export async function api<T>(method: Method, path: string, body?: unknown): Promise<T> {
  let response = await send(method, path, body)

  if (response.status === 401 && !NO_RETRY.some((prefix) => path.startsWith(prefix))) {
    if (await refreshOnce()) {
      response = await send(method, path, body)
    } else {
      sessionEndedHandler?.()
    }
  }

  if (!response.ok) throw await toError(response)
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

export const get = <T>(path: string) => api<T>('GET', path)
export const post = <T>(path: string, body?: unknown) => api<T>('POST', path, body)
export const put = <T>(path: string, body?: unknown) => api<T>('PUT', path, body)
export const patch = <T>(path: string, body?: unknown) => api<T>('PATCH', path, body)
export const del = <T>(path: string) => api<T>('DELETE', path)
