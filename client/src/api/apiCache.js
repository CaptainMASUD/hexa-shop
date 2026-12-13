import { api, getAccessToken } from './client'

const cache = new Map()
const inflight = new Map()

const serializeParams = (params) => {
  if (!params || typeof params !== 'object') return ''
  const entries = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .sort(([a], [b]) => a.localeCompare(b))
  return JSON.stringify(entries)
}

/**
 * Perform a cached GET request with automatic in-flight deduplication.
 * @param {string} url - API endpoint path
 * @param {object} [config={}] - Axios request config (params, headers, etc.)
 * @param {number} [ttlMs=60000] - Cache time-to-live in milliseconds (default: 60s)
 * @param {boolean} [authScoped=false] - Scope cache key by current session presence
 * @returns {Promise<any>} The response body (response.data)
 */
export async function cachedGet(url, config = {}, ttlMs = 60000, authScoped = false) {
  const serializedParams = serializeParams(config.params)
  const token = authScoped ? getAccessToken() : ''
  const authKey = authScoped ? (token ? `:u:${token.slice(-12)}` : ':guest') : ''
  const key = `${url}?${serializedParams}${authKey}`
  const now = Date.now()

  // 1. Check valid memory cache
  const cached = cache.get(key)
  if (cached && now < cached.expiresAt) {
    return cached.data
  }

  // 2. In-flight request deduplication
  if (inflight.has(key)) {
    return inflight.get(key)
  }

  // 3. Initiate request
  const requestPromise = api
    .get(url, config)
    .then((response) => {
      const data = response.data
      cache.set(key, { data, expiresAt: Date.now() + ttlMs })
      return data
    })
    .finally(() => {
      inflight.delete(key)
    })

  inflight.set(key, requestPromise)
  return requestPromise
}

/**
 * Invalidate client-side cache entries.
 * @param {string} [urlPattern] - If provided, only keys containing this string are purged; otherwise clears all.
 */
export function invalidateClientCache(urlPattern) {
  if (!urlPattern) {
    cache.clear()
    return
  }
  for (const key of cache.keys()) {
    if (key.includes(urlPattern)) {
      cache.delete(key)
    }
  }
}
