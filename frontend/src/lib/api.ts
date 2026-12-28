import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios'

export interface User {
  id: string
  email: string
  name: string
  bio: string
  timezone: string
  daily_target_minutes: number
  avatar_version: number
}
export interface AuthReply {
  access_token: string
  user: User
}

export const api = axios.create({ baseURL: '/api/v1', withCredentials: true, timeout: 70_000 })

// The access token lives in memory only; the refresh token is an httpOnly cookie.
let accessToken: string | null = null
let onSignedOut = () => {}
export const setAccessToken = (token: string | null) => { accessToken = token }
export const setSignedOutHandler = (handler: () => void) => { onSignedOut = handler }

let refreshing: Promise<AuthReply> | null = null

/** One refresh at a time, across tabs too: the server treats a reused token as theft. */
export function refreshSession(): Promise<AuthReply> {
  refreshing ??= (async () => {
    const run = async () => (await api.post<AuthReply>('/auth/refresh')).data
    const reply = navigator.locks ? await navigator.locks.request('st-refresh', run) : await run()
    accessToken = reply.access_token
    return reply
  })().finally(() => { refreshing = null })
  return refreshing
}

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`
  return config
})

type Retryable = InternalAxiosRequestConfig & { retried?: boolean }

api.interceptors.response.use(undefined, async (error: AxiosError) => {
  const config = error.config as Retryable | undefined
  const isAuthCall = config?.url?.startsWith('/auth/') && config.url !== '/auth/logout-others'
  if (error.response?.status === 401 && config && !config.retried && !isAuthCall) {
    config.retried = true
    try {
      await refreshSession()
    } catch {
      accessToken = null
      onSignedOut()
      throw error
    }
    return api(config)
  }
  throw error
})

export function errorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const detail = error.response?.data?.detail
    if (typeof detail === 'string') return detail
    if (Array.isArray(detail)) return detail.map((d: { msg: string }) => d.msg).join('. ')
    if (!error.response) return 'Cannot reach the server. It may be waking up; try again shortly.'
  }
  return 'Something went wrong. Please try again.'
}
