import { useEffect, useMemo, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  Calendar01Icon, CheckmarkCircle01Icon, Clock01Icon, PackageIcon,
  RefreshIcon, Search01Icon, Shield01Icon, Tv01Icon, UserCircleIcon,
  Alert02Icon, Cancel01Icon,
} from '@hugeicons/core-free-icons'
import { adminGet, adminPatch } from '../../api/admin.api'
import { apiErrorMessage } from '../../api/client'
import { useToast } from '../../contexts/ToastContext'
import AdminPageHeader from '../../components/AdminPageHeader'
import AdminCursorPagination from '../../components/AdminCursorPagination'
import StatusBadge from '../../components/StatusBadge'
import Modal from '../../components/Modal'

const DAY = 86400000
const PAGE_SIZES = [15, 25, 50, 100]
const PRESETS = [7, 14, 30, 90]
const DEFAULT_FILTERS = { q: '', status: 'all', soon: false, limit: 25 }
const panel = 'rounded-2xl border border-[var(--hexa-border)] bg-[var(--hexa-card)]'
const inputClass = 'hexa-input !w-full !min-h-[44px] !rounded-xl !text-sm focus-visible:!outline-none focus-visible:!ring-2 focus-visible:!ring-violet-500/40 disabled:opacity-60'
const button = 'inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500/60 disabled:cursor-not-allowed disabled:opacity-50'
const secondary = `${button} border border-[var(--hexa-border)] bg-[var(--hexa-surface)] text-[var(--hexa-text)] hover:border-violet-500/50`
const primary = `${button} bg-violet-600 text-white hover:bg-violet-500 shadow-sm shadow-violet-600/15`
const danger = `${button} bg-rose-600 text-white hover:bg-rose-500`
const muted = 'text-[var(--hexa-muted)]'
const skeleton = 'rounded-md bg-[var(--hexa-muted)]/15 motion-safe:animate-pulse'
const tones = {
  violet: 'bg-violet-500/10 text-violet-400',
  green: 'bg-emerald-500/10 text-emerald-500',
  amber: 'bg-amber-500/10 text-amber-500',
  rose: 'bg-rose-500/10 text-rose-500',
  neutral: 'bg-[var(--hexa-surface)] text-[var(--hexa-muted)]',
}

function parseDate(value) {
  if (!value) return null
  // Date-only values are displayed as calendar dates, without UTC day shifts.
  const date = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T00:00:00`) : new Date(value)
  return Number.isFinite(date.getTime()) ? date : null
}

function dateText(value, fallback = '—') {
  const date = parseDate(value)
  return date ? new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).format(date) : fallback
}

function localDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function earliestExtensionDate(item) {
  const current = parseDate(item?.expiresAt)
  const next = new Date(Math.max(Date.now(), current?.getTime() || 0))
  next.setDate(next.getDate() + 1)
  return localDate(next)
}

function expiryInfo(value, now) {
  if (!value) return { text: 'No expiry', tone: 'neutral', icon: Shield01Icon }
  const date = parseDate(value)
  if (!date) return { text: 'Invalid date', tone: 'neutral', icon: Alert02Icon }
  const diff = date.getTime() - now
  if (diff <= 0) {
    const days = Math.floor(Math.abs(diff) / DAY)
    return { text: days ? `Expired ${days}d ago` : 'Expired', tone: 'rose', icon: Alert02Icon }
  }
  const days = Math.ceil(diff / DAY)
  if (diff <= DAY) return { text: 'Less than 1 day', tone: 'amber', icon: Clock01Icon }
  return { text: `${days} days left`, tone: days <= 7 ? 'amber' : 'green', icon: Clock01Icon }
}

export default function AdminSubscriptions() {
  const { notify } = useToast()
  const reduced = useReducedMotion()
  const [items, setItems] = useState([])
  const [meta, setMeta] = useState({})
  const [filters, setFilters] = useState(DEFAULT_FILTERS)
  const [draftQ, setDraftQ] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [view, setView] = useState('table')
  const [now, setNow] = useState(Date.now)
  const [extendItem, setExtendItem] = useState(null)
  const [mode, setMode] = useState('days')
  const [extendDays, setExtendDays] = useState(30)
  const [customExpiryDate, setCustomExpiryDate] = useState('')
  const [extendNote, setExtendNote] = useState('')
  const [statusItem, setStatusItem] = useState(null)
  const [targetStatus, setTargetStatus] = useState('active')
  const [statusNote, setStatusNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const requestId = useRef(0)
  const mutationLock = useRef(false)
  const latestFilters = useRef(filters)
  const notifyRef = useRef(notify)
  notifyRef.current = notify
  const lastRequest = useRef({ cursor: null, direction: 'next' })

  const load = async (cursor = null, direction = 'next', options = latestFilters.current) => {
    const id = ++requestId.current
    lastRequest.current = { cursor, direction }
    setLoading(true)
    setError('')
    try {
      const params = { limit: options.limit }
      if (cursor) Object.assign(params, { cursor, direction })
      if (options.q.trim()) params.q = options.q.trim()
      if (options.status !== 'all') params.status = options.status
      if (options.soon) params.expiringSoon = 'true'
      const result = await adminGet('/features/subscriptions', params)
      if (id !== requestId.current) return
      setItems(result.data || [])
      setMeta(result.meta || {})
    } catch (err) {
      if (id !== requestId.current) return
      const message = apiErrorMessage(err, 'Failed to load subscriptions')
      setError(message)
      notifyRef.current(message, 'error')
    } finally {
      if (id === requestId.current) setLoading(false)
    }
  }

  useEffect(() => {
    load()
    const timer = setInterval(() => setNow(Date.now()), 60000)
    return () => { requestId.current += 1; clearInterval(timer) }
    // Initial load only; subsequent requests are explicitly initiated by controls.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const applyFilters = (patch) => {
    const next = { ...latestFilters.current, ...patch }
    latestFilters.current = next
    setFilters(next)
    load(null, 'next', next)
  }
  const resetFilters = () => {
    setDraftQ('')
    applyFilters({ q: '', status: 'all', soon: false })
  }
  const retry = () => load(lastRequest.current.cursor, lastRequest.current.direction)
  const filtered = Boolean(filters.q || filters.status !== 'all' || filters.soon)
  const stats = useMemo(() => ({
    total: items.length,
    active: items.filter((item) => item.status === 'active').length,
    soon: items.filter((item) => {
      const date = parseDate(item.expiresAt)
      const diff = date ? date.getTime() - now : NaN
      return item.status === 'active' && diff > 0 && diff <= 7 * DAY
    }).length,
    expired: items.filter((item) => item.status === 'expired').length,
  }), [items, now])

  function openExtendModal(item) {
    if (mutationLock.current) return
    setExtendItem(item)
    setMode('days')
    setExtendDays(30)
    setCustomExpiryDate('')
    setExtendNote('')
    setFormError('')
  }

  function openStatusModal(item, nextStatus) {
    if (mutationLock.current) return
    setStatusItem(item)
    setTargetStatus(nextStatus)
    setStatusNote('')
    setFormError('')
  }

  function closeExtend() { if (!mutationLock.current) setExtendItem(null) }
  function closeStatus() { if (!mutationLock.current) setStatusItem(null) }

  async function handleExtendSubmit(event) {
    event.preventDefault()
    if (!extendItem || mutationLock.current) return
    setFormError('')
    const payload = { note: extendNote.trim() }
    if (mode === 'date') {
      if (!customExpiryDate || customExpiryDate < earliestExtensionDate(extendItem) || !parseDate(customExpiryDate)) {
        setFormError('Choose a date after today and the current expiry date.')
        return
      }
      payload.newExpiryDate = customExpiryDate
    } else {
      const days = Number(extendDays)
      if (!Number.isSafeInteger(days) || days < 1) {
        setFormError('Enter a positive whole number of days.')
        return
      }
      payload.days = days
    }
    mutationLock.current = true
    setSaving(true)
    try {
      await adminPatch(`/features/subscriptions/${extendItem._id}/extend`, payload)
      notifyRef.current('Subscription extended successfully', 'success')
      setExtendItem(null)
      await load()
    } catch (err) {
      setFormError(apiErrorMessage(err, 'Failed to extend subscription'))
    } finally {
      mutationLock.current = false
      setSaving(false)
    }
  }

  async function handleStatusSubmit(event) {
    event.preventDefault()
    if (!statusItem || mutationLock.current) return
    mutationLock.current = true
    setSaving(true)
    setFormError('')
    try {
      await adminPatch(`/features/subscriptions/${statusItem._id}/status`, {
        status: targetStatus, note: statusNote.trim(),
      })
      notifyRef.current(`Subscription marked as ${targetStatus}`, 'success')
      setStatusItem(null)
      await load()
    } catch (err) {
      setFormError(apiErrorMessage(err, 'Failed to update subscription status'))
    } finally {
      mutationLock.current = false
      setSaving(false)
    }
  }

  const isCancelling = targetStatus === 'cancelled'
  const minimumDate = earliestExtensionDate(extendItem)
  const canExtend = mode === 'date'
    ? Boolean(customExpiryDate && customExpiryDate >= minimumDate && parseDate(customExpiryDate))
    : Number.isSafeInteger(Number(extendDays)) && Number(extendDays) > 0
  const rowProps = { now, onExtend: openExtendModal, onStatus: openStatusModal, disabled: saving }
  const showCards = view === 'cards'

  return (
    <>
      <AdminPageHeader
        title="Subscriptions & Memberships"
        description="Manage renewals, expiry dates and subscription status."
        action={<button type="button" onClick={() => load()} disabled={loading || saving} className={secondary}>
          <HugeiconsIcon icon={RefreshIcon} size={16} className={loading ? 'motion-safe:animate-spin' : ''} /> Refresh
        </button>}
      />

      <motion.div initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduced ? 0 : 0.24 }} className="space-y-5 text-[var(--hexa-text)]">
        <section aria-label="Current page subscription metrics" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          <Stat icon={Tv01Icon} label="Subscriptions" value={stats.total} tone="violet" loading={loading} error={error} />
          <Stat icon={CheckmarkCircle01Icon} label="Active" value={stats.active} tone="green" loading={loading} error={error} />
          <Stat icon={Clock01Icon} label="Expiring in 7 days" value={stats.soon} tone="amber" loading={loading} error={error} />
          <Stat icon={Alert02Icon} label="Expired status" value={stats.expired} tone="rose" loading={loading} error={error} />
        </section>

        <section className={`${panel} overflow-hidden`} aria-busy={loading}>
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-5 sm:px-6">
            <div>
              <h2 className="text-base font-semibold tracking-tight">All subscriptions</h2>
              <p className={`mt-1 text-xs ${muted}`} aria-live="polite">{loading ? 'Loading subscriptions' : error ? 'Unable to load subscriptions' : `${items.length} subscription${items.length === 1 ? '' : 's'} on this page`}</p>
            </div>
            <div className="hidden items-center gap-1 rounded-xl border border-[var(--hexa-border)] bg-[var(--hexa-surface)] p-1 xl:flex" role="group" aria-label="Display layout">
              {[['table', 'Table'], ['cards', 'Cards']].map(([id, label]) => (
                <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${view === id ? 'bg-violet-500/15 text-violet-400' : `${muted} hover:text-[var(--hexa-text)]`}`}>
                  <LayoutIcon cards={id === 'cards'} /> {label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3 border-y border-[var(--hexa-border)] px-4 py-4 sm:px-6">
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by subscription status">
              {[['all', 'All'], ['active', 'Active'], ['expired', 'Expired'], ['cancelled', 'Cancelled']].map(([id, label]) => (
                <button key={id} type="button" aria-pressed={filters.status === id} onClick={() => applyFilters({ status: id, q: draftQ.trim() })} className={`relative rounded-lg px-3 py-2 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${filters.status === id ? 'text-violet-400' : `${muted} hover:text-[var(--hexa-text)]`}`}>
                  {filters.status === id && <motion.span layoutId="hexa-subscription-status-filter" transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 440, damping: 36 }} className="absolute inset-0 rounded-lg bg-violet-500/10 ring-1 ring-inset ring-violet-500/20" />}
                  <span className="relative">{label}</span>
                </button>
              ))}
            </div>
            <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
              <form onSubmit={(event) => { event.preventDefault(); applyFilters({ q: draftQ.trim() }) }} className="flex min-w-0 flex-1 gap-2">
                <div className="relative min-w-0 flex-1 lg:max-w-sm">
                  <HugeiconsIcon icon={Search01Icon} size={16} className={`pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 ${muted}`} />
                  <input type="search" aria-label="Search by customer, email or product" className={`${inputClass} !pl-10`} value={draftQ} onChange={(e) => setDraftQ(e.target.value)} placeholder="Search subscriptions" />
                </div>
                <button type="submit" className={secondary}>Search</button>
              </form>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" aria-pressed={filters.soon} onClick={() => applyFilters({ soon: !filters.soon, q: draftQ.trim() })} className={`${button} border ${filters.soon ? 'border-amber-500/30 bg-amber-500/10 text-amber-500' : 'border-[var(--hexa-border)] bg-[var(--hexa-surface)] text-[var(--hexa-text)] hover:border-amber-500/40'}`}>
                  <HugeiconsIcon icon={Clock01Icon} size={16} /> Expiring in 7 days
                  {filters.soon && <HugeiconsIcon icon={CheckmarkCircle01Icon} size={14} />}
                </button>
                {(filtered || draftQ) && <button type="button" onClick={resetFilters} className={`${button} ${muted} hover:text-[var(--hexa-text)]`}>Reset filters</button>}
              </div>
            </div>
          </div>

          {loading ? <LoadingState cards={showCards} /> : error ? (
            <EmptyState icon={Alert02Icon} title="Could not load subscriptions" description={error} action="Try again" onAction={retry} />
          ) : !items.length ? (
            <EmptyState icon={filtered ? Search01Icon : PackageIcon} title={filtered ? 'No matching subscriptions' : 'No subscriptions yet'} description={filtered ? 'Try another search or clear your filters.' : 'Subscriptions will appear here when they are available.'} action={filtered ? 'Clear filters' : 'Refresh'} onAction={filtered ? resetFilters : () => load()} />
          ) : (
            <>
              {!showCards && <div className="hidden overflow-x-auto xl:block">
                <table className="w-full min-w-[1020px] text-left text-sm">
                  <thead className={`border-b border-[var(--hexa-border)] bg-[var(--hexa-surface)] text-xs font-medium ${muted}`}>
                    <tr>{['Customer', 'Product & plan', 'Order', 'Validity', 'Time remaining', 'Status', 'Actions'].map((label) => <th scope="col" key={label} className="px-4 py-3.5 font-medium first:pl-6 last:pr-6">{label}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--hexa-border)]">
                    {items.map((item) => <SubscriptionRow key={item._id} item={item} {...rowProps} />)}
                  </tbody>
                </table>
              </div>}
              <div className={`grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 sm:p-5 ${showCards ? '2xl:grid-cols-3' : 'xl:hidden'}`}>
                {items.map((item) => <SubscriptionCard key={item._id} item={item} {...rowProps} />)}
              </div>
            </>
          )}
          <div className="border-t border-[var(--hexa-border)]">
            <AdminCursorPagination meta={error ? {} : meta} onNext={(cursor) => load(cursor, 'next')} onPrev={(cursor) => load(cursor, 'prev')} limit={filters.limit} onLimitChange={(limit) => applyFilters({ limit })} loading={loading} pageSizeOptions={PAGE_SIZES} />
          </div>
        </section>
      </motion.div>

      <Modal open={Boolean(extendItem)} onClose={closeExtend} title="Extend subscription" maxWidth="max-w-lg">
        {extendItem && <form onSubmit={handleExtendSubmit} className="space-y-5 text-sm text-[var(--hexa-text)]">
          <SubscriptionSummary item={extendItem} now={now} />
          <fieldset disabled={saving} className="min-w-0 space-y-4 disabled:opacity-60">
            <legend className="mb-2 text-sm font-semibold">Extension method</legend>
            <div className="grid grid-cols-2 gap-1 rounded-xl border border-[var(--hexa-border)] bg-[var(--hexa-surface)] p-1" role="group" aria-label="Extension method">
              {[['days', 'Add days'], ['date', 'Set expiry date']].map(([id, label]) => <button key={id} type="button" aria-pressed={mode === id} onClick={() => { setMode(id); setFormError('') }} className={`rounded-lg px-3 py-2.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${mode === id ? 'bg-violet-500/15 text-violet-400' : muted}`}>{label}</button>)}
            </div>
            <motion.div key={mode} initial={reduced ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduced ? 0 : 0.16 }} className="space-y-4">
              {mode === 'days' ? <>
                <div className="grid grid-cols-4 gap-2" role="group" aria-label="Renewal duration presets">
                  {PRESETS.map((days) => <button key={days} type="button" aria-pressed={Number(extendDays) === days} onClick={() => setExtendDays(days)} className={`rounded-xl border px-1 py-3 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${Number(extendDays) === days ? 'border-violet-500/50 bg-violet-500/10 text-violet-400' : `border-[var(--hexa-border)] bg-[var(--hexa-surface)] ${muted} hover:border-violet-500/30`}`}><span className="block text-lg font-semibold tabular-nums">+{days}</span><span className="text-[11px]">days</span></button>)}
                </div>
                <Field label="Extension duration (days)"><input type="number" min="1" step="1" required className={inputClass} value={extendDays} onChange={(e) => setExtendDays(e.target.value)} /></Field>
              </> : <Field label="New expiry date"><input type="date" required min={minimumDate} className={inputClass} value={customExpiryDate} onChange={(e) => setCustomExpiryDate(e.target.value)} /></Field>}
            </motion.div>
            <Field label="Note (optional)" hint="Visible to the customer."><textarea rows={3} className={`${inputClass} resize-y`} value={extendNote} onChange={(e) => setExtendNote(e.target.value)} /></Field>
          </fieldset>
          <div className="flex items-start gap-3 rounded-xl border border-[var(--hexa-border)] bg-[var(--hexa-surface)] p-3.5">
            <span className="mt-0.5 text-violet-400"><HugeiconsIcon icon={Calendar01Icon} size={18} /></span>
            <div className="min-w-0"><p className="text-xs font-medium">Requested extension</p><p className="mt-1 text-sm font-semibold">{canExtend ? mode === 'date' ? dateText(customExpiryDate) : `+${Number(extendDays)} days` : 'Select a valid duration'}</p><p className={`mt-1 text-xs ${muted}`}>The server confirms the final expiry date.</p></div>
          </div>
          {formError && <FormError message={formError} />}
          <ModalActions onCancel={closeExtend} saving={saving} disabled={!canExtend} label="Apply extension" busyLabel="Extending…" />
        </form>}
      </Modal>

      <Modal open={Boolean(statusItem)} onClose={closeStatus} title={isCancelling ? 'Cancel subscription' : 'Reactivate subscription'} maxWidth="max-w-lg">
        {statusItem && <form onSubmit={handleStatusSubmit} className="space-y-5 text-sm text-[var(--hexa-text)]">
          <SubscriptionSummary item={statusItem} now={now} />
          <div className={`flex items-start gap-3 rounded-xl border p-4 ${isCancelling ? 'border-rose-500/25 bg-rose-500/[0.06]' : 'border-emerald-500/25 bg-emerald-500/[0.06]'}`}>
            <HugeiconsIcon icon={isCancelling ? Alert02Icon : CheckmarkCircle01Icon} size={20} className={`mt-0.5 shrink-0 ${isCancelling ? 'text-rose-500' : 'text-emerald-500'}`} />
            <div><p className="font-semibold">{isCancelling ? 'Confirm cancellation' : 'Confirm reactivation'}</p><p className={`mt-1 text-xs leading-relaxed ${muted}`}>{isCancelling ? 'This changes the subscription status to cancelled.' : 'This changes the subscription status to active. It does not extend the expiry date.'}</p></div>
          </div>
          <Field label="Reason (optional)"><textarea rows={3} className={`${inputClass} resize-y`} value={statusNote} onChange={(e) => setStatusNote(e.target.value)} disabled={saving} /></Field>
          {formError && <FormError message={formError} />}
          <ModalActions onCancel={closeStatus} saving={saving} destructive={isCancelling} label={isCancelling ? 'Confirm cancellation' : 'Reactivate subscription'} busyLabel="Updating…" />
        </form>}
      </Modal>
    </>
  )
}

function Stat({ icon, label, value, tone, loading, error }) {
  return <div className={`${panel} min-w-0 p-4 sm:p-5`}>
    <div className="flex items-start justify-between gap-2"><p className={`pt-1 text-xs font-medium sm:text-sm ${muted}`}>{label}</p><span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tones[tone]}`}><HugeiconsIcon icon={icon} size={18} /></span></div>
    {loading ? <div className={`${skeleton} mt-3 h-8 w-16`} aria-hidden="true" /> : <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums">{error ? '—' : value.toLocaleString()}</p>}
    <p className={`mt-2 text-[11px] ${muted}`}>Current page</p>
  </div>
}

function Avatar({ user }) {
  const url = user?.avatar?.url
  const [failedUrl, setFailedUrl] = useState(null)
  const initials = String(user?.name || '').trim().split(/\s+/).slice(0, 2).map((word) => word[0]?.toUpperCase()).join('')
  return <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-violet-500/10 bg-violet-500/10 text-xs font-semibold text-violet-400" aria-hidden="true">
    {url && failedUrl !== url ? <img src={url} alt="" loading="lazy" onError={() => setFailedUrl(url)} className="h-full w-full object-cover" /> : initials || <HugeiconsIcon icon={UserCircleIcon} size={20} />}
  </div>
}

function Customer({ item }) {
  return <div className="flex min-w-0 items-center gap-3"><Avatar user={item.user} /><div className="min-w-0"><p className="truncate text-sm font-semibold" title={item.user?.name}>{item.user?.name || 'Customer'}</p><p className={`mt-1 truncate text-xs ${muted}`} title={item.user?.email}>{item.user?.email || '—'}</p></div></div>
}

function Expiry({ item, now }) {
  const info = expiryInfo(item.expiresAt, now)
  return <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1.5 text-[11px] font-medium ${tones[info.tone]}`}><HugeiconsIcon icon={info.icon} size={13} />{info.text}</span>
}

function Actions({ item, onExtend, onStatus, disabled }) {
  const active = item.status === 'active'
  return <div className="flex flex-wrap items-center gap-2">
    <button type="button" disabled={disabled} onClick={() => onExtend(item)} className={`${button} !min-h-[36px] !px-3 bg-violet-500/10 text-violet-400 hover:bg-violet-500/20`}><HugeiconsIcon icon={Calendar01Icon} size={15} /> Extend</button>
    <button type="button" disabled={disabled} onClick={() => onStatus(item, active ? 'cancelled' : 'active')} title={active ? 'Cancel subscription' : 'Reactivate subscription'} aria-label={`${active ? 'Cancel' : 'Reactivate'} ${item.productName || 'subscription'}`} className={`${button} !min-h-[36px] !px-3 border border-[var(--hexa-border)] ${active ? 'text-rose-500 hover:bg-rose-500/10' : 'text-emerald-500 hover:bg-emerald-500/10'}`}><HugeiconsIcon icon={active ? Cancel01Icon : CheckmarkCircle01Icon} size={15} /><span className="sr-only sm:not-sr-only xl:sr-only">{active ? 'Cancel' : 'Reactivate'}</span></button>
  </div>
}

function SubscriptionRow({ item, now, ...actions }) {
  return <tr className="transition-colors hover:bg-violet-500/[0.025]">
    <td className="max-w-[240px] px-4 py-4 pl-6"><Customer item={item} /></td>
    <td className="max-w-[210px] px-4 py-4"><p className="break-words font-medium" >{item.productName || 'Product'}</p><p className={`mt-1 text-xs ${muted}`}>{item.planName || 'Standard'}</p></td>
    <td className={`whitespace-nowrap px-4 py-4 text-xs tabular-nums ${muted}`}>{item.order?.orderNumber ? `#${item.order.orderNumber}` : '—'}</td>
    <td className="whitespace-nowrap px-4 py-4"><p className="text-xs font-medium">{dateText(item.expiresAt, item.expiresAt ? 'Invalid date' : 'No expiry')}</p><p className={`mt-1 text-[11px] ${muted}`}>From {dateText(item.startsAt)}</p></td>
    <td className="px-4 py-4"><Expiry item={item} now={now} /></td>
    <td className="px-4 py-4"><StatusBadge value={item.status} /></td>
    <td className="px-4 py-4 pr-6"><Actions item={item} {...actions} /></td>
  </tr>
}

function SubscriptionCard({ item, now, ...actions }) {
  return <article className="min-w-0 rounded-xl border border-[var(--hexa-border)] bg-[var(--hexa-surface)] p-4">
    <div className="flex items-start justify-between gap-3"><Customer item={item} /><div className="shrink-0"><StatusBadge value={item.status} /></div></div>
    <div className="mt-4 border-y border-[var(--hexa-border)] py-3"><p className="break-words text-sm font-semibold">{item.productName || 'Product'}</p><p className={`mt-1 text-xs ${muted}`}>{item.planName || 'Standard'}{item.order?.orderNumber ? ` · #${item.order.orderNumber}` : ''}</p></div>
    <dl className="grid grid-cols-2 gap-3 py-3 text-xs"><div><dt className={muted}>Start date</dt><dd className="mt-1.5 font-medium">{dateText(item.startsAt)}</dd></div><div><dt className={muted}>Expiry date</dt><dd className="mt-1.5 font-medium">{dateText(item.expiresAt, item.expiresAt ? 'Invalid date' : 'No expiry')}</dd></div></dl>
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--hexa-border)] pt-3"><Expiry item={item} now={now} /><Actions item={item} {...actions} /></div>
  </article>
}

function SubscriptionSummary({ item, now }) {
  return <div className="rounded-xl border border-[var(--hexa-border)] bg-[var(--hexa-surface)] p-4">
    <div className="flex items-start justify-between gap-3"><Customer item={item} /><StatusBadge value={item.status} /></div>
    <div className="mt-4 flex flex-wrap justify-between gap-3 border-t border-[var(--hexa-border)] pt-3"><div><p className={`text-xs ${muted}`}>Product & plan</p><p className="mt-1 font-medium">{item.productName || 'Product'}</p><p className={`mt-1 text-xs ${muted}`}>{item.planName || 'Standard'}</p></div><div><p className={`text-xs ${muted}`}>Current expiry</p><p className="mb-1 mt-1 font-medium">{dateText(item.expiresAt, item.expiresAt ? 'Invalid date' : 'No expiry')}</p><Expiry item={item} now={now} /></div></div>
  </div>
}

function Field({ label, hint, children }) {
  return <label className="block min-w-0 space-y-2"><span className="block text-xs font-semibold text-[var(--hexa-text)]">{label}</span>{children}{hint && <span className={`block text-xs ${muted}`}>{hint}</span>}</label>
}

function FormError({ message }) {
  return <p role="alert" className="rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-xs text-rose-500">{message}</p>
}

function ModalActions({ onCancel, saving, disabled, destructive, label, busyLabel }) {
  return <div className="flex flex-wrap justify-end gap-2 border-t border-[var(--hexa-border)] pt-4">
    <button type="button" disabled={saving} onClick={onCancel} className={secondary}>Back</button>
    <button type="submit" disabled={saving || disabled} className={destructive ? danger : primary}>{saving ? <><span className="h-3.5 w-3.5 rounded-full border-2 border-white/30 border-t-white motion-safe:animate-spin" />{busyLabel}</> : label}</button>
  </div>
}

function EmptyState({ icon, title, description, action, onAction }) {
  return <div className="flex min-h-[250px] flex-col items-center justify-center gap-3 px-5 py-10 text-center" role="status"><span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--hexa-border)] bg-[var(--hexa-surface)] text-violet-400"><HugeiconsIcon icon={icon} size={23} /></span><div><h3 className="text-sm font-semibold">{title}</h3><p className={`mt-1.5 max-w-sm text-xs leading-relaxed ${muted}`}>{description}</p></div><button type="button" onClick={onAction} className={secondary}>{action}</button></div>
}

function LoadingState({ cards }) {
  return <div aria-label="Loading subscriptions" role="status">
    {!cards && <div className="hidden xl:block" aria-hidden="true">{Array.from({ length: 6 }, (_, index) => <div key={index} className="grid grid-cols-7 items-center gap-4 border-b border-[var(--hexa-border)] px-6 py-5 last:border-0"><div className="flex items-center gap-2"><div className={`${skeleton} h-9 w-9 shrink-0 rounded-xl`} /><div className="flex-1 space-y-2"><div className={`${skeleton} h-3 w-4/5`} /><div className={`${skeleton} h-2.5 w-full`} /></div></div>{Array.from({ length: 6 }, (_, col) => <div key={col} className={`${skeleton} h-3 w-4/5`} />)}</div>)}</div>}
    <div aria-hidden="true" className={`grid gap-3 p-4 sm:grid-cols-2 ${cards ? '2xl:grid-cols-3' : 'xl:hidden'}`}>{Array.from({ length: 4 }, (_, index) => <div key={index} className="space-y-4 rounded-xl border border-[var(--hexa-border)] p-4"><div className="flex items-center gap-3"><div className={`${skeleton} h-10 w-10 rounded-xl`} /><div className="flex-1 space-y-2"><div className={`${skeleton} h-3 w-1/2`} /><div className={`${skeleton} h-3 w-3/4`} /></div></div><div className={`${skeleton} h-3 w-2/3`} /><div className={`${skeleton} h-3 w-full`} /><div className={`${skeleton} h-8 w-1/2`} /></div>)}</div>
  </div>
}

function LayoutIcon({ cards }) {
  return <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{cards ? <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></> : <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9h18M3 14h18M9 4v16" /></>}</svg>
}
