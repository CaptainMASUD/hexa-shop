import axios from 'axios'

const rawApiUrl = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '')
const API_URL = rawApiUrl || (import.meta.env.DEV ? 'http://localhost:4000/api/v1' : '/api/v1')

const ACCESS_KEY = 'hexa_access_token'
const REFRESH_KEY = 'hexa_refresh_token'
const USER_KEY = 'hexa_auth_user'

const readStorage = (key) => {
  try {
    return typeof window !== 'undefined' ? window.localStorage.getItem(key) || '' : ''
  } catch {
    return ''
  }
}

const writeStorage = (key, value) => {
  try {
    if (typeof window === 'undefined') return
    if (value) window.localStorage.setItem(key, value)
    else window.localStorage.removeItem(key)
  } catch {
    // Ignore storage quota or private-mode failures
  }
}

let accessToken = readStorage(ACCESS_KEY)
let refreshToken = readStorage(REFRESH_KEY)
let refreshPromise = null

export const setAccessToken = (token = '') => {
  accessToken = token || ''
  writeStorage(ACCESS_KEY, accessToken)
}

export const getAccessToken = () => accessToken

export const getRefreshToken = () => refreshToken || readStorage(REFRESH_KEY)

export const getStoredUser = () => {
  try {
    const raw = readStorage(USER_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

export const setStoredUser = (user) => {
  if (user && typeof user === 'object') {
    writeStorage(USER_KEY, JSON.stringify(user))
  } else {
    writeStorage(USER_KEY, '')
  }
}

export const persistSession = (session) => {
  if (!session) {
    accessToken = ''
    refreshToken = ''
    writeStorage(ACCESS_KEY, '')
    writeStorage(REFRESH_KEY, '')
    writeStorage(USER_KEY, '')
    return
  }
  if (session.accessToken) {
    setAccessToken(session.accessToken)
  }
  if (session.refreshToken) {
    refreshToken = session.refreshToken
    writeStorage(REFRESH_KEY, refreshToken)
  }
  if (session.user) {
    setStoredUser(session.user)
  }
}

export const api = axios.create({
  baseURL: API_URL,
  withCredentials: true,
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
})

const refreshClient = axios.create({ baseURL: API_URL, withCredentials: true, timeout: 15000 })

export const refreshSessionApi = async () => {
  if (refreshPromise) return refreshPromise
  const storedRefresh = getRefreshToken()
  refreshPromise = refreshClient
    .post('/auth/refresh', storedRefresh ? { refreshToken: storedRefresh } : {})
    .then((response) => {
      const data = response.data?.data
      if (data?.accessToken) {
        persistSession(data)
        window.dispatchEvent(new CustomEvent('hexa:session-refreshed', { detail: data }))
        return data
      }
      persistSession(null)
      return null
    })
    .catch((err) => {
      const status = err?.response?.status
      // Only wipe stored session if server explicitly rejected it (401/403); survive transient network/5xx errors
      if (status === 401 || status === 403 || !accessToken) {
        persistSession(null)
        return null
      }
      const fallbackUser = getStoredUser()
      return fallbackUser ? { accessToken, user: fallbackUser, transient: true } : null
    })
    .finally(() => {
      refreshPromise = null
    })
  return refreshPromise
}

api.interceptors.request.use((config) => {
  const token = accessToken || readStorage(ACCESS_KEY)
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config
    const status = error.response?.status
    const isRefresh = original?.url?.includes('/auth/refresh')
    const isLogin = original?.url?.includes('/auth/login') || original?.url?.includes('/auth/admin/login')
    if (status === 401 && original && !original._retry && !isRefresh && !isLogin) {
      original._retry = true
      try {
        const session = await refreshSessionApi()
        if (session?.accessToken) {
          original.headers.Authorization = `Bearer ${session.accessToken}`
          return api(original)
        }
        persistSession(null)
        window.dispatchEvent(new Event('hexa:session-expired'))
      } catch (refreshErr) {
        persistSession(null)
        window.dispatchEvent(new Event('hexa:session-expired'))
        return Promise.reject(refreshErr)
      }
    }
    return Promise.reject(error)
  },
)

export const apiErrorMessage = (error, fallback = 'Something went wrong') => {
  const data = error?.response?.data
  if (data?.details && Array.isArray(data.details) && data.details.length) {
    return data.details.map((d) => d.message || d.path).join(', ')
  }
  return data?.message || error?.message || fallback
}
