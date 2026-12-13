import axios from 'axios'
import { getAccessToken } from './client'

const rawChatbotUrl = (import.meta.env.VITE_CHATBOT_API_URL || '').trim().replace(/\/+$/, '')
const CHATBOT_BASE_URL = rawChatbotUrl || (import.meta.env.DEV ? 'http://localhost:8000' : '')

const chatbotClient = axios.create({
  baseURL: CHATBOT_BASE_URL || undefined,
  timeout: 45000,
  headers: {
    'Content-Type': 'application/json',
  },
})

/**
 * Send a chat message to the HEXA AI Python FastAPI backend (Google Gemini).
 * Automatically attaches user Bearer accessToken (if authenticated) and the current route.
 */
export const sendChatMessage = async ({
  message,
  history = [],
  page = '',
  recentPages = [],
  cartProductIds = [],
  guestViewProductIds = [],
}) => {
  if (!CHATBOT_BASE_URL) {
    throw new Error('HEXA Assistant is not configured yet (set VITE_CHATBOT_API_URL in your environment).')
  }

  const token = getAccessToken()
  const headers = {}
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  const response = await chatbotClient.post(
    '/api/chat',
    {
      message: String(message).trim(),
      history: Array.isArray(history) ? history : [],
      page: page || (typeof window !== 'undefined' ? window.location.pathname : '/'),
      recentPages: Array.isArray(recentPages) ? recentPages.slice(-20) : [],
      cartProductIds: Array.isArray(cartProductIds) ? cartProductIds : [],
      guestViewProductIds: Array.isArray(guestViewProductIds) ? guestViewProductIds : [],
    },
    { headers }
  )

  return response.data
}

/**
 * Send live user navigation & behavior signals to the Python HEXA AI behavior engine
 * so the agent understands user intent (comparison shopping, checkout hesitation, support friction, etc.)
 * and acts proactively.
 */
export const fetchBehaviorNudge = async (
  {
    page = '/',
    recentPages = [],
    visitCount = 1,
    dwellSeconds = 0,
    cartItemCount = 0,
    cartProductIds = [],
    guestViewProductIds = [],
    shownIntents = [],
    lastNudgeSecondsAgo = null,
    userName = '',
  },
  signal
) => {
  if (!CHATBOT_BASE_URL) {
    return null
  }

  const token = getAccessToken()
  const headers = {}
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  try {
    const response = await chatbotClient.post(
      '/api/behavior',
      {
        page: page || '/',
        recentPages: Array.isArray(recentPages) ? recentPages.slice(-20) : [],
        visitCount: Math.max(1, Number(visitCount) || 1),
        dwellSeconds: Math.max(0, Number(dwellSeconds) || 0),
        cartItemCount: Math.max(0, Number(cartItemCount) || 0),
        cartProductIds: Array.isArray(cartProductIds) ? cartProductIds : [],
        guestViewProductIds: Array.isArray(guestViewProductIds) ? guestViewProductIds : [],
        shownIntents: Array.isArray(shownIntents) ? shownIntents.slice(-20) : [],
        lastNudgeSecondsAgo:
          typeof lastNudgeSecondsAgo === 'number' && Number.isFinite(lastNudgeSecondsAgo)
            ? Math.max(0, Math.round(lastNudgeSecondsAgo))
            : null,
        userName: userName ? String(userName).slice(0, 80) : null,
      },
      { headers, timeout: 8000, signal }
    )
    return response.data
  } catch {
    return null
  }
}

/**
 * Check if the Python chatbot microservice is online and reachable.
 */
export const checkChatbotHealth = async () => {
  if (!CHATBOT_BASE_URL) {
    return { ok: false, error: 'VITE_CHATBOT_API_URL is not configured' }
  }
  try {
    const response = await chatbotClient.get('/health', { timeout: 3000 })
    return response.data
  } catch (err) {
    return { ok: false, error: err?.message }
  }
}
