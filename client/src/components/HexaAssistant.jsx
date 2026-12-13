import { useState, useEffect, useRef } from 'react'
import { useLocation, Link } from 'react-router-dom'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  Cancel01Icon,
  RefreshIcon,
  SentIcon,
  ShieldCheckIcon,
  SparklesIcon,
  ArrowRight01Icon,
  ShoppingBag01Icon,
} from '@hugeicons/core-free-icons'
import { sendChatMessage, fetchBehaviorNudge } from '../api/chatbot.api'
import { useAuth } from '../contexts/AuthContext'
import { useCart } from '../contexts/CartContext'
import RichMessage from './RichMessage'
import hexaAgentIcon from '../assets/hexa-agent-icon.png'

const INITIAL_GREETING = {
  id: 'init-greeting',
  role: 'model',
  content:
    "Hey! Welcome to **HEXA Shop** — I'm your personal shopping & support agent. Looking for a subscription, game top-up, or need a hand with an order?",
  timestamp: new Date(),
}

const QUICK_PROMPTS = [
  'I want to purchase a Netflix subscription',
  'What do you recommend for me?',
  'What are the popular digital products?',
  'What payment options are supported?',
  'How do I buy wallet credits?',
  'Where can I find my active subscriptions?',
]

function getOfflineFallbackNudge(pathname) {
  if (pathname.startsWith('/checkout')) {
    return {
      badge: 'Checkout Help',
      message: 'Need a quick hand with payment options or TrxID verification? Ask me right here.',
      suggestedPrompt: 'What payment methods are currently available?',
    }
  }
  if (pathname.startsWith('/account')) {
    return {
      badge: 'Account Help',
      message: 'Need help with orders, subscriptions, or support? Ask your HEXA Agent anytime.',
      suggestedPrompt: 'Check my orders or subscriptions',
    }
  }
  return {
    badge: 'HEXA Concierge',
    message: 'Need help picking a plan or comparing options? Ask your HEXA Agent right here.',
    suggestedPrompt: 'What subscriptions and plans do you recommend?',
  }
}

export default function HexaAssistant() {
  const { user, isAuthenticated } = useAuth()
  const cart = useCart()
  const location = useLocation()

  const [isOpen, setIsOpen] = useState(false)
  const [messages, setMessages] = useState(() => {
    try {
      const saved = sessionStorage.getItem('hexa_chat_history')
      if (saved) {
        const parsed = JSON.parse(saved)
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((m) => ({
            ...m,
            timestamp: m.timestamp ? new Date(m.timestamp) : new Date(),
          }))
        }
      }
    } catch {
      // ignore
    }
    return [INITIAL_GREETING]
  })

  const [input, setInput] = useState('')
  const [floatingInput, setFloatingInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [showFloatingBubble, setShowFloatingBubble] = useState(true)
  const [floatingMode, setFloatingMode] = useState('hint') // 'hint' | 'reply'
  const [behaviorNudge, setBehaviorNudge] = useState(null)
  const messagesEndRef = useRef(null)
  const textareaRef = useRef(null)
  const routeKey = `${location.pathname}${location.search}`
  const prevRouteRef = useRef(null)

  const getNavigationSignals = (currentRoute) => {
    let trail = []
    let counts = {}
    try {
      trail = JSON.parse(sessionStorage.getItem('hexa_nav_trail') || '[]')
      counts = JSON.parse(sessionStorage.getItem('hexa_nav_counts') || '{}')
    } catch {
      trail = []
      counts = {}
    }
    if (!Array.isArray(trail)) trail = []
    if (typeof counts !== 'object' || counts === null) counts = {}

    if (trail[trail.length - 1] !== currentRoute) {
      trail = [...trail, currentRoute].slice(-12)
      counts[currentRoute] = (Number(counts[currentRoute]) || 0) + 1
      try {
        sessionStorage.setItem('hexa_nav_trail', JSON.stringify(trail))
        sessionStorage.setItem('hexa_nav_counts', JSON.stringify(counts))
      } catch {
        // ignore sessionStorage quota errors
      }
    }

    return {
      recentPages: trail,
      visitCount: Math.max(1, Number(counts[currentRoute]) || 1),
    }
  }

  // Ask Python HEXA AI behavior engine to interpret navigation, cart, and revisit behavior
  useEffect(() => {
    const navChanged = prevRouteRef.current !== null && prevRouteRef.current !== routeKey
    prevRouteRef.current = routeKey

    const { recentPages, visitCount } = getNavigationSignals(routeKey)
    if (navChanged && !isOpen) {
      setFloatingMode('hint')
      setShowFloatingBubble(true)
    }

    if (isOpen) return undefined

    const controller = new AbortController()
    const cartProductIds = (cart?.items || []).map((item) => item.productId).filter(Boolean)
    let guestViewProductIds = []
    try {
      guestViewProductIds = JSON.parse(sessionStorage.getItem('hexa_guest_views') || '[]')
    } catch {
      guestViewProductIds = []
    }

    const requestBehaviorFromPython = (dwellSeconds) =>
      fetchBehaviorNudge(
        {
          page: routeKey,
          recentPages,
          visitCount,
          dwellSeconds,
          cartItemCount: cart?.items?.length || 0,
          cartProductIds,
          guestViewProductIds,
          userName: isAuthenticated ? user?.name || '' : '',
        },
        controller.signal
      ).then((res) => {
        if (!controller.signal.aborted && res?.success && res?.message) {
          setBehaviorNudge(res)
          if (res.action === 'silent') {
            setShowFloatingBubble(false)
          }
        }
      })

    const initialTimer = setTimeout(() => {
      requestBehaviorFromPython(0)
    }, 350)

    // Re-evaluate dwell hesitation if user lingers on checkout or a product page
    const isHighIntentPage =
      location.pathname.startsWith('/checkout') || location.pathname.startsWith('/product/')
    const dwellTimer = isHighIntentPage
      ? setTimeout(() => {
          requestBehaviorFromPython(12)
        }, 12000)
      : null

    return () => {
      controller.abort()
      clearTimeout(initialTimer)
      if (dwellTimer) clearTimeout(dwellTimer)
    }
  }, [routeKey, isOpen, cart?.items, isAuthenticated, user?.name, location.pathname])

  // Save conversation to sessionStorage
  useEffect(() => {
    try {
      sessionStorage.setItem('hexa_chat_history', JSON.stringify(messages))
    } catch {
      // ignore
    }
  }, [messages])

  // Scroll to bottom when messages change or panel opens
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messages, loading, isOpen])

  // Auto-resize textarea
  const handleInputChange = (e) => {
    setInput(e.target.value)
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 120)}px`
    }
  }

  const handleClearChat = () => {
    const freshGreeting = {
      ...INITIAL_GREETING,
      id: `greeting-${Date.now()}`,
      content: isAuthenticated
        ? `Hey **${user?.name?.split(' ')[0] || 'there'}**! Good to see you — what can I help you track down or sort out today?`
        : INITIAL_GREETING.content,
      timestamp: new Date(),
    }
    setMessages([freshGreeting])
    setFloatingMode('hint')
    try {
      sessionStorage.removeItem('hexa_chat_history')
    } catch {
      // ignore sessionStorage errors
    }
  }

  const handleSendMessage = async (textToSend = null, options = {}) => {
    const { keepFloating = false } = options
    const query = String(textToSend || input).trim()
    if (!query || loading) return

    if (keepFloating) {
      setFloatingMode('reply')
      setShowFloatingBubble(true)
    } else if (!isOpen) {
      setFloatingMode('reply')
      setShowFloatingBubble(true)
    } else {
      setShowFloatingBubble(false)
    }
    const userMsg = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: query,
      timestamp: new Date(),
    }

    // Build recent history payload (exclude initial/error messages, max 10)
    const historyPayload = messages
      .filter((m) => !m.isError && m.id !== 'init-greeting')
      .slice(-10)
      .map((m) => ({
        role: m.role === 'model' ? 'assistant' : m.role,
        content: m.content,
      }))

    // Extract cart product IDs
    const cartProductIds = (cart?.items || [])
      .map((item) => item.productId)
      .filter(Boolean)

    // Extract guest viewed product IDs from sessionStorage
    let guestViewProductIds = []
    try {
      guestViewProductIds = JSON.parse(sessionStorage.getItem('hexa_guest_views') || '[]')
    } catch {
      // ignore invalid sessionStorage JSON
    }

    setMessages((prev) => [...prev, userMsg])
    if (keepFloating) {
      setFloatingInput('')
    } else {
      setInput('')
      if (textareaRef.current) textareaRef.current.style.height = 'auto'
    }
    setLoading(true)

    let recentPages = []
    try {
      recentPages = JSON.parse(sessionStorage.getItem('hexa_nav_trail') || '[]')
    } catch {
      recentPages = []
    }

    try {
      const response = await sendChatMessage({
        message: query,
        history: historyPayload,
        page: routeKey,
        recentPages: Array.isArray(recentPages) ? recentPages : [],
        cartProductIds,
        guestViewProductIds,
      })

      const botReply = {
        id: `bot-${Date.now()}`,
        role: 'model',
        content:
          response?.message ||
          "I'm right here — tell me what you're looking for at HEXA Shop and I'll sort you out!",
        products: Array.isArray(response?.products) ? response.products : [],
        timestamp: new Date(),
      }

      setMessages((prev) => [...prev, botReply])
      if (keepFloating || !isOpen) {
        setFloatingMode('reply')
        setShowFloatingBubble(true)
      }
    } catch (err) {
      let errorMessage = 'Sorry, I stepped away for a moment — our support agent service is temporarily unreachable. Please try again shortly.'
      const detail = err?.response?.data?.detail
      if (typeof detail === 'string') {
        errorMessage = detail
      } else if (Array.isArray(detail) && detail.length > 0) {
        errorMessage = detail.map((d) => (typeof d === 'string' ? d : d?.msg || 'Validation error')).join(', ')
      } else if (err?.code === 'ECONNABORTED' || String(err?.message || '').toLowerCase().includes('timeout')) {
        errorMessage = 'That took a bit longer than usual — tap Retry and I will pick it right back up.'
      } else if (typeof err?.response?.data?.message === 'string') {
        errorMessage = err.response.data.message
      } else if (err?.message) {
        errorMessage = err.message
      }

      const errorReply = {
        id: `bot-err-${Date.now()}`,
        role: 'model',
        content: errorMessage,
        timestamp: new Date(),
        isError: true,
      }

      setMessages((prev) => [...prev, errorReply])
      if (keepFloating || !isOpen) {
        setFloatingMode('reply')
        setShowFloatingBubble(true)
      }
    } finally {
      setLoading(false)
    }
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSendMessage()
    }
  }

  const hasAskedQuestion = messages.some((m) => m.role === 'user')
  const latestUserMessage = [...messages].reverse().find((m) => m.role === 'user')
  const latestAgentMessage = [...messages]
    .reverse()
    .find(
      (m) =>
        m.role === 'model' &&
        m.id !== 'init-greeting' &&
        !String(m.id || '').startsWith('greeting-')
    )

  const handleMinimizeChat = () => {
    setIsOpen(false)
    if (loading || hasAskedQuestion) {
      setFloatingMode('reply')
      setShowFloatingBubble(true)
    } else {
      setFloatingMode('hint')
      setShowFloatingBubble(false)
    }
  }

  const handleToggleDrawer = () => {
    if (isOpen) {
      handleMinimizeChat()
    } else {
      setIsOpen(true)
      setShowFloatingBubble(false)
    }
  }

  const fallbackNudge = getOfflineFallbackNudge(location.pathname)
  const activeBadge = behaviorNudge?.badge || fallbackNudge.badge
  const activeHint = behaviorNudge?.message || fallbackNudge.message
  const activeSuggestedPrompt = behaviorNudge?.suggestedPrompt || fallbackNudge.suggestedPrompt
  const nudgeProduct =
    Array.isArray(behaviorNudge?.products) && behaviorNudge.products.length > 0
      ? behaviorNudge.products[0]
      : null
  const showReplyCard =
    hasAskedQuestion && (loading || (floatingMode === 'reply' && Boolean(latestAgentMessage)))

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-50 flex flex-col items-end">
      {/* Expanded Chat Widget with 100% Solid Non-Transparent Background */}
      {isOpen && (
        <div className="mb-3.5 flex flex-col w-[calc(100vw-2rem)] sm:w-[430px] h-[610px] max-h-[calc(100vh-6.5rem)] rounded-2xl border border-purple-500/30 bg-white dark:bg-[#0c0c12] text-[#17151d] dark:text-[#f7f4ff] shadow-2xl shadow-purple-950/30 overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-200">
          
          {/* Header */}
          <div className="flex items-center justify-between border-b border-gray-200 dark:border-white/10 bg-gradient-to-r from-purple-500/10 via-purple-500/5 to-indigo-500/10 dark:from-purple-950/40 dark:via-[#11101a] dark:to-indigo-950/30 px-4 py-3.5">
            <div className="flex items-center gap-2.5">
              <div className="relative flex h-10 w-10 shrink-0 items-center justify-center">
                <img
                  src={hexaAgentIcon}
                  alt="HEXA Agent"
                  className="h-10 w-10 object-contain drop-shadow-[0_2px_8px_rgba(124,58,237,0.35)] select-none"
                />
                <span
                  aria-hidden="true"
                  className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white dark:border-[#11101a] bg-emerald-500"
                />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <h3 className="font-bold text-sm text-gray-900 dark:text-white">HEXA Concierge</h3>
                  <span className="rounded-md bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider">
                    Agent
                  </span>
                </div>
                <p className="text-[11px] text-gray-500 dark:text-gray-400">
                  Live shopping & support specialist
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleClearChat}
                title="Reset conversation"
                className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-white transition"
              >
                <HugeiconsIcon icon={RefreshIcon} size={16} />
              </button>
              <button
                type="button"
                onClick={handleMinimizeChat}
                title="Minimize chat"
                className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-white transition"
              >
                <HugeiconsIcon icon={Cancel01Icon} size={17} />
              </button>
            </div>
          </div>

          {/* Security & Context Banner */}
          <div className="flex items-center justify-between border-b border-gray-100 dark:border-white/5 bg-gray-50 dark:bg-[#12111d] px-3.5 py-1.5 text-[11px]">
            <span className="flex items-center gap-1.5 text-gray-600 dark:text-gray-300">
              <HugeiconsIcon icon={ShieldCheckIcon} size={13} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Direct HEXA Specialist — Verified catalog & secure account</span>
            </span>
            {isAuthenticated ? (
              <span className="font-semibold text-purple-700 dark:text-purple-300 truncate max-w-[120px]">
                {user?.name?.split(' ')[0] || 'Member'}
              </span>
            ) : (
              <span className="text-[10px] text-gray-500 dark:text-gray-400 font-medium">Guest mode</span>
            )}
          </div>

          {/* Messages Stream with Solid Opaque Background */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3.5 text-xs bg-[#f8f9fc] dark:bg-[#0e0d16]">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex gap-2.5 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                {msg.role === 'model' && (
                  <img
                    src={hexaAgentIcon}
                    alt="HEXA Agent"
                    className="h-7 w-7 shrink-0 object-contain mt-0.5 drop-shadow-xs select-none"
                  />
                )}

                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 leading-relaxed shadow-sm ${
                    msg.role === 'user'
                      ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-br-xs'
                      : msg.isError
                      ? 'bg-rose-50 border border-rose-200 text-rose-800 dark:bg-rose-950/30 dark:border-rose-800/40 dark:text-rose-300 rounded-bl-xs'
                      : 'bg-white text-gray-900 border border-gray-200/80 dark:bg-[#181724] dark:text-[#f7f4ff] dark:border-white/10 rounded-bl-xs'
                  }`}
                >
                  <RichMessage content={msg.content} />

                  {/* Render Structured Product Cards with Available Plans */}
                  {Array.isArray(msg.products) && msg.products.length > 0 && (
                    <div className="mt-3 pt-2.5 border-t border-purple-500/15 dark:border-white/10 flex flex-col gap-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-purple-700 dark:text-purple-400">
                          Available Store Plans ({msg.products.length})
                        </span>
                        <Link
                          to="/products"
                          className="text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-0.5"
                        >
                          See all <HugeiconsIcon icon={ArrowRight01Icon} size={10} />
                        </Link>
                      </div>

                      <div className="flex flex-col gap-2">
                        {msg.products.map((prod) => (
                          <div
                            key={prod.id || prod.slug}
                            className="rounded-xl border border-purple-200/80 dark:border-purple-500/20 bg-purple-50/50 dark:bg-purple-950/20 p-2.5 text-left transition shadow-2xs"
                          >
                            <div className="flex items-center gap-2.5">
                              {prod.image ? (
                                <img
                                  src={prod.image}
                                  alt={prod.name}
                                  className="h-11 w-11 shrink-0 rounded-lg object-cover border border-purple-200 dark:border-purple-500/30 bg-gray-100 dark:bg-gray-800"
                                />
                              ) : (
                                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-purple-200/60 dark:bg-purple-900/60 text-purple-700 dark:text-purple-300 font-bold text-[10px]">
                                  HEXA
                                </div>
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-1">
                                  <Link
                                    to={prod.url || `/product/${prod.slug}`}
                                    className="truncate text-xs font-bold text-gray-900 dark:text-white hover:text-purple-600 dark:hover:text-purple-300"
                                  >
                                    {prod.name}
                                  </Link>
                                  <span className="shrink-0 text-xs font-extrabold text-purple-700 dark:text-purple-400">
                                    ৳{prod.price}
                                  </span>
                                </div>
                                <div className="mt-0.5 flex items-center justify-between gap-1">
                                  <span className="truncate text-[10px] text-gray-600 dark:text-gray-400 font-medium">
                                    {prod.category}
                                  </span>
                                  <Link
                                    to={prod.url || `/product/${prod.slug}`}
                                    className="shrink-0 text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 flex items-center gap-0.5 hover:underline"
                                  >
                                    Select Plan <HugeiconsIcon icon={ArrowRight01Icon} size={10} />
                                  </Link>
                                </div>
                              </div>
                            </div>

                            {/* Available Plans Tiers */}
                            {Array.isArray(prod.availablePlans) && prod.availablePlans.length > 0 && (
                              <div className="mt-2 pt-1.5 border-t border-purple-200/50 dark:border-white/5 flex flex-wrap gap-1">
                                {prod.availablePlans.slice(0, 4).map((plan, planIdx) => (
                                  <Link
                                    key={plan.id || planIdx}
                                    to={prod.url || `/product/${prod.slug}`}
                                    className="rounded-md bg-white dark:bg-[#161522] border border-purple-200/80 dark:border-white/10 px-1.5 py-0.5 text-[9px] font-medium text-gray-800 dark:text-gray-200 hover:border-purple-500 transition shadow-2xs"
                                  >
                                    <span className="font-semibold text-purple-700 dark:text-purple-300">
                                      {plan.duration || plan.name}:
                                    </span>{' '}
                                    ৳{plan.price}
                                  </Link>
                                ))}
                              </div>
                            )}

                            {prod.reason && (
                              <span className="mt-1.5 inline-flex items-center gap-1 rounded-md bg-purple-100 dark:bg-purple-900/60 px-1.5 py-0.5 text-[9px] font-medium text-purple-800 dark:text-purple-200 max-w-full">
                                <HugeiconsIcon icon={SparklesIcon} size={11} className="shrink-0 text-purple-600 dark:text-purple-300" />
                                <span className="truncate">
                                  {String(prod.reason).replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]|\uFE0F/gu, '').trim()}
                                </span>
                              </span>
                            )}
                          </div>
                        ))}
                      </div>

                      {/* Navigation Link Option */}
                      <Link
                        to="/products"
                        className="mt-1 flex items-center justify-center gap-1.5 rounded-xl border border-purple-500/30 bg-purple-500/10 hover:bg-purple-500/20 text-purple-700 dark:text-purple-300 py-1.5 px-3 text-[11px] font-bold transition"
                      >
                        <HugeiconsIcon icon={ShoppingBag01Icon} size={13} />
                        <span>Explore full store catalog</span>
                        <HugeiconsIcon icon={ArrowRight01Icon} size={11} />
                      </Link>
                    </div>
                  )}

                  {msg.isError && (
                    <button
                      type="button"
                      onClick={() => {
                        const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user');
                        if (lastUserMsg) handleSendMessage(lastUserMsg.content);
                      }}
                      className="mt-2 flex items-center gap-1 text-[11px] font-bold text-rose-700 dark:text-rose-300 hover:underline cursor-pointer"
                    >
                      <HugeiconsIcon icon={RefreshIcon} size={12} />
                      <span>Retry response</span>
                    </button>
                  )}
                  <span
                    className={`block mt-1 text-[10px] ${
                      msg.role === 'user'
                        ? 'text-purple-100 text-right'
                        : 'text-gray-400 dark:text-gray-400 text-left'
                    }`}
                  >
                    {new Date(msg.timestamp).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex items-center gap-2.5 justify-start">
                <img
                  src={hexaAgentIcon}
                  alt="HEXA Agent"
                  className="h-7 w-7 shrink-0 object-contain drop-shadow-xs select-none"
                />
                <div className="rounded-2xl rounded-bl-xs border border-gray-200 bg-white dark:border-white/10 dark:bg-[#181724] px-4 py-3 text-purple-600 dark:text-purple-400">
                  <div className="flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-purple-600 dark:bg-purple-400" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-purple-600 dark:bg-purple-400 [animation-delay:0.2s]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-purple-600 dark:bg-purple-400 [animation-delay:0.4s]" />
                  </div>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Quick Suggestions (High contrast in Light & Dark Mode) */}
          {messages.length <= 1 && (
            <div className="border-t border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-[#13121f] px-3.5 py-2.5">
              <p className="text-[11px] font-bold text-gray-700 dark:text-gray-300 mb-1.5">
                Suggested topics:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => handleSendMessage(prompt)}
                    className="rounded-lg border border-purple-200 bg-purple-50 text-purple-800 hover:bg-purple-100 hover:border-purple-300 dark:border-purple-500/30 dark:bg-purple-950/40 dark:text-purple-200 dark:hover:bg-purple-900/60 dark:hover:text-white px-2.5 py-1 text-[11px] font-medium transition shadow-2xs cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Composer Input Area with Solid Background */}
          <div className="border-t border-gray-200 dark:border-white/10 bg-white dark:bg-[#0c0c12] p-3">
            <div className="relative flex items-end gap-2 rounded-xl border border-gray-200 bg-gray-50 dark:border-white/10 dark:bg-[#161522] p-1.5 focus-within:border-purple-500 dark:focus-within:border-purple-400 focus-within:bg-white dark:focus-within:bg-[#1a1928] focus-within:ring-2 focus-within:ring-purple-500/10 transition">
              <textarea
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={handleInputChange}
                onKeyDown={handleKeyDown}
                placeholder="Ask for Netflix, Canva, ChatGPT, orders, wallet..."
                className="w-full resize-none bg-transparent px-2.5 py-1.5 text-xs text-gray-900 dark:text-[#f7f4ff] placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:outline-none max-h-28 font-medium"
              />
              <button
                type="button"
                onClick={() => handleSendMessage()}
                disabled={!input.trim() || loading}
                title="Send message"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-purple-600 text-white shadow-md shadow-purple-600/30 hover:bg-purple-500 disabled:opacity-40 transition cursor-pointer"
              >
                <HugeiconsIcon icon={SentIcon} size={15} />
              </button>
            </div>
            <div className="mt-1.5 flex items-center justify-between px-1 text-[10px] text-gray-500 dark:text-gray-400">
              <span>Press <strong>Enter</strong> to send, <strong>Shift + Enter</strong> for line break</span>
              <span className="font-mono">{input.length}/4000</span>
            </div>
          </div>
        </div>
      )}

      {/* Floating Trigger Button & Context/Live-Reply Speech Bubble */}
      <div className="flex items-end gap-2.5">
        {!isOpen && showFloatingBubble && (
          <div className="w-[calc(100vw-6.5rem)] sm:w-[310px] rounded-2xl rounded-br-sm border border-purple-200/90 dark:border-purple-500/30 bg-white/95 dark:bg-[#0d0c15]/95 backdrop-blur-xl text-gray-800 dark:text-gray-100 p-3 text-xs shadow-[0_12px_32px_rgba(15,10,35,0.18)] dark:shadow-[0_14px_36px_rgba(0,0,0,0.55)] animate-in fade-in slide-in-from-bottom-2 duration-200">
            {/* Bubble Header */}
            <div className="flex items-center justify-between gap-2 pb-1.5 mb-1.5 border-b border-gray-100 dark:border-white/10">
              <div className="flex items-center gap-1.5 min-w-0">
                <img src={hexaAgentIcon} alt="" className="h-5 w-5 object-contain shrink-0 select-none" />
                <span className="font-bold text-[11px] text-gray-900 dark:text-white truncate">
                  HEXA Agent
                </span>
                <span className="rounded-md bg-purple-100 text-purple-700 dark:bg-purple-500/20 dark:text-purple-300 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider shrink-0">
                  {loading ? 'Replying' : showReplyCard ? 'Live' : activeBadge}
                </span>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(true)
                    setShowFloatingBubble(false)
                  }}
                  className="rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-purple-700 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-500/20 transition cursor-pointer"
                  title="Expand full chat"
                >
                  Open chat
                </button>
                <button
                  type="button"
                  onClick={() => setShowFloatingBubble(false)}
                  aria-label="Close message bubble"
                  className="flex h-5 w-5 items-center justify-center rounded-full text-gray-400 hover:bg-gray-200/70 hover:text-gray-700 dark:text-gray-500 dark:hover:bg-white/10 dark:hover:text-gray-200 transition cursor-pointer"
                >
                  <HugeiconsIcon icon={Cancel01Icon} size={12} />
                </button>
              </div>
            </div>

            {/* Bubble Content: Live Reply / Typing / Page-Aware Guide */}
            {showReplyCard ? (
              <div className="space-y-1.5">
                {latestUserMessage && (
                  <p className="truncate text-[10px] font-medium text-gray-500 dark:text-gray-400">
                    You: {latestUserMessage.content}
                  </p>
                )}

                {loading ? (
                  <div className="flex items-center gap-2 py-1 text-purple-600 dark:text-purple-300 font-medium text-[11px]">
                    <span className="flex items-center gap-1">
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-purple-600 dark:bg-purple-400" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-purple-600 dark:bg-purple-400 [animation-delay:0.2s]" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-purple-600 dark:bg-purple-400 [animation-delay:0.4s]" />
                    </span>
                    <span>Checking that for you...</span>
                  </div>
                ) : (
                  <div className="max-h-[155px] overflow-y-auto pr-1 text-[11.5px] leading-relaxed text-gray-800 dark:text-gray-100">
                    <RichMessage
                      content={latestAgentMessage?.content}
                      onLinkClick={() => setShowFloatingBubble(false)}
                    />
                  </div>
                )}

                {!loading && Array.isArray(latestAgentMessage?.products) && latestAgentMessage.products.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsOpen(true)
                      setShowFloatingBubble(false)
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-purple-50 dark:bg-purple-500/15 border border-purple-200/80 dark:border-purple-500/30 px-2 py-1 text-[10px] font-semibold text-purple-700 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-500/25 transition cursor-pointer"
                  >
                    <HugeiconsIcon icon={ShoppingBag01Icon} size={11} />
                    <span>View {latestAgentMessage.products.length} recommended plans</span>
                    <HugeiconsIcon icon={ArrowRight01Icon} size={10} />
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <p
                  onClick={() => {
                    setIsOpen(true)
                    setShowFloatingBubble(false)
                  }}
                  className="text-[11.5px] leading-relaxed text-gray-700 dark:text-gray-200 cursor-pointer hover:text-purple-700 dark:hover:text-purple-200 transition"
                >
                  {activeHint}
                </p>

                {nudgeProduct && (
                  <Link
                    to={nudgeProduct.url || `/product/${nudgeProduct.slug}`}
                    onClick={() => setShowFloatingBubble(false)}
                    className="flex items-center justify-between gap-2 rounded-xl border border-purple-200/80 dark:border-purple-500/25 bg-purple-50/70 dark:bg-purple-950/30 px-2.5 py-1.5 hover:border-purple-500/50 transition"
                  >
                    <span className="truncate text-[11px] font-semibold text-gray-900 dark:text-white">
                      {nudgeProduct.name}
                    </span>
                    <span className="shrink-0 text-[11px] font-extrabold text-purple-700 dark:text-purple-300">
                      ৳{nudgeProduct.price}
                    </span>
                  </Link>
                )}

                {activeSuggestedPrompt && (
                  <button
                    type="button"
                    onClick={() => handleSendMessage(activeSuggestedPrompt, { keepFloating: true })}
                    className="w-full flex items-center justify-between gap-1.5 rounded-xl border border-purple-300/70 dark:border-purple-500/30 bg-purple-50/80 dark:bg-purple-500/10 hover:bg-purple-100 dark:hover:bg-purple-500/20 px-2.5 py-1.5 text-left text-[10.5px] font-semibold text-purple-800 dark:text-purple-200 transition cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <HugeiconsIcon icon={SparklesIcon} size={11} className="shrink-0 text-purple-600 dark:text-purple-300" />
                      <span className="truncate">{activeSuggestedPrompt}</span>
                    </span>
                    <HugeiconsIcon icon={ArrowRight01Icon} size={11} className="shrink-0" />
                  </button>
                )}
              </div>
            )}

            {/* Inline Quick-Ask Bar in Minimized Floating Stage */}
            <form
              onSubmit={(e) => {
                e.preventDefault()
                handleSendMessage(floatingInput, { keepFloating: true })
              }}
              className="mt-2 flex items-center gap-1.5 rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-[#161522] px-2 py-1 focus-within:border-purple-500 dark:focus-within:border-purple-400 transition"
            >
              <input
                type="text"
                value={floatingInput}
                onChange={(e) => setFloatingInput(e.target.value)}
                placeholder="Ask a question..."
                className="w-full bg-transparent text-[11px] text-gray-900 dark:text-[#f7f4ff] placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!floatingInput.trim() || loading}
                aria-label="Send quick question"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-purple-600 text-white hover:bg-purple-500 disabled:opacity-40 transition cursor-pointer"
              >
                <HugeiconsIcon icon={SentIcon} size={12} />
              </button>
            </form>
          </div>
        )}

        <button
          type="button"
          onClick={handleToggleDrawer}
          aria-label={isOpen ? 'Close HEXA Agent Chat' : 'Open HEXA Agent Chat'}
          className={
            isOpen
              ? 'group relative flex h-14 w-14 items-center justify-center rounded-full border border-purple-400/40 bg-gradient-to-tr from-purple-700 via-purple-600 to-indigo-600 text-white shadow-xl shadow-purple-900/40 hover:scale-105 active:scale-95 transition-all duration-200 cursor-pointer'
              : 'group relative flex h-16 w-16 items-center justify-center rounded-2xl bg-transparent hover:scale-110 active:scale-95 transition-all duration-200 cursor-pointer focus:outline-none'
          }
        >
          {/* Ambient Glow Pulse */}
          <span
            aria-hidden="true"
            className={
              isOpen
                ? 'absolute -inset-1 rounded-full bg-purple-500/30 blur-sm group-hover:bg-purple-500/50 transition'
                : 'absolute inset-1 rounded-full bg-gradient-to-tr from-cyan-500/35 via-purple-500/35 to-indigo-500/35 blur-md opacity-80 group-hover:opacity-100 transition'
            }
          />

          <div className="relative flex items-center justify-center">
            {isOpen ? (
              <HugeiconsIcon icon={Cancel01Icon} size={22} className="transition-transform duration-200 rotate-90 group-hover:rotate-180" />
            ) : (
              <>
                <img
                  src={hexaAgentIcon}
                  alt="HEXA Agent"
                  className="h-[60px] w-[60px] object-contain drop-shadow-[0_8px_18px_rgba(91,33,182,0.45)] transition-transform duration-200 group-hover:-translate-y-0.5 select-none"
                />
                <span
                  aria-hidden="true"
                  className="absolute bottom-0.5 right-0.5 h-3 w-3 rounded-full border-2 border-white dark:border-[#0c0c12] bg-emerald-500 shadow-sm"
                />
              </>
            )}
          </div>
        </button>
      </div>
    </div>
  )
}
