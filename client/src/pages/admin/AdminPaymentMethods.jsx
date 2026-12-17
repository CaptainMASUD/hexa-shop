import { useEffect, useMemo, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  CheckmarkCircle01Icon, Clock01Icon, Copy01Icon, Delete02Icon,
  Edit02Icon, PlusSignIcon, QrCode01Icon, RefreshIcon, Search01Icon,
  Coins01Icon, Layers01Icon, Store01Icon,
} from '@hugeicons/core-free-icons'
import { adminDelete, adminGet, adminPost, adminPut } from '../../api/admin.api'
import { apiErrorMessage } from '../../api/client'
import { useToast } from '../../contexts/ToastContext'
import AdminPageHeader from '../../components/AdminPageHeader'
import ImageUploader from '../../components/ImageUploader'
import Modal from '../../components/Modal'
import StatusBadge from '../../components/StatusBadge'
import AdminCursorPagination from '../../components/AdminCursorPagination'

const blank = () => ({
  name: '', slug: '', gatewayType: 'manual',
  logo: { url: '', publicId: '' }, qrCode: { url: '', publicId: '' },
  accountNumber: '', accountType: 'Personal', accountName: '', branchName: '',
  chargeNote: '', instructions: '', active: true, displayOrder: 0, publicConfig: {},
})
const accountTypePresets = [
  'Personal', 'Agent', 'Merchant', 'Send Money', 'Cash In', 'Payment',
  'Savings Account', 'Current Account', 'TRC-20', 'BEP-20',
]
const GATEWAYS = [
  { id: 'manual', name: 'Manual', description: 'Customer submits payment for review.', icon: Store01Icon },
  { id: 'external', name: 'External', description: 'External payment provider.', icon: Layers01Icon },
  { id: 'wallet', name: 'Wallet', description: 'Store credit or wallet balance.', icon: Coins01Icon },
]
const FILTERS = [
  { value: '', label: 'All methods' }, { value: 'true', label: 'Active' }, { value: 'false', label: 'Disabled' },
]
const COLUMNS = ['Payment method', 'Gateway', 'Account', 'QR code', 'Order', 'Status', 'Actions']
const panel = 'rounded-2xl border border-[var(--hexa-border)] bg-[var(--hexa-card)]'
const secondary = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-[var(--hexa-border)] bg-[var(--hexa-surface)] px-3.5 py-2 text-sm font-medium text-[var(--hexa-text)] transition hover:border-purple-500/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500/60 disabled:cursor-not-allowed disabled:opacity-50'
const primary = 'hexa-btn inline-flex min-h-10 items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-50'
const fieldClass = 'hexa-input w-full !text-sm !leading-5 focus-visible:ring-2 focus-visible:ring-purple-500/30'
const muted = 'text-[var(--hexa-muted)]'
const iconBtn = 'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-transparent transition hover:border-[var(--hexa-border)] hover:bg-[var(--hexa-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500/60 disabled:cursor-not-allowed disabled:opacity-50'
const gatewayName = (id) => GATEWAYS.find((g) => g.id === id)?.name || id || 'Manual'
const count = (n) => Number(n || 0).toLocaleString()

function MethodLogo({ method, size = 'h-11 w-11' }) {
  const src = method.logo?.url
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [src])
  const initials = (method.name || 'PM').trim().slice(0, 2).toUpperCase()
  return (
    <div className={`${size} relative flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[var(--hexa-border)] bg-[var(--hexa-surface)] text-sm font-semibold text-purple-400`}>
      {src && !failed ? <img src={src} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} className="h-full w-full object-contain p-1.5" /> : <span>{initials || 'PM'}</span>}
    </div>
  )
}

function Field({ label, optional, children, className = '', hint }) {
  return (
    <label className={`block min-w-0 space-y-1.5 ${className}`}>
      <span className="flex flex-wrap items-baseline gap-1.5 text-sm font-medium text-[var(--hexa-text)]">
        {label}{optional && <span className="text-xs font-normal text-[var(--hexa-muted)]">(optional)</span>}
      </span>
      {children}
      {hint && <span className={`block text-xs leading-relaxed ${muted}`}>{hint}</span>}
    </label>
  )
}

function Section({ title, description, children, className = '' }) {
  return (
    <section className={`${panel} space-y-4 p-4 sm:p-5 ${className}`}>
      <div><h3 className="text-sm font-semibold text-[var(--hexa-text)]">{title}</h3>
        {description && <p className={`mt-1 text-xs leading-relaxed ${muted}`}>{description}</p>}
      </div>
      {children}
    </section>
  )
}

function Stat({ label, value, icon, tone, loading }) {
  return (
    <div className={`${panel} min-w-0 p-4 sm:p-5`}>
      <div className="flex items-center justify-between gap-2">
        <span className={`text-xs font-medium sm:text-sm ${muted}`}>{label}</span>
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tone}`}><HugeiconsIcon icon={icon} size={18} /></span>
      </div>
      {loading ? <div className="mt-3 h-8 w-16 rounded-lg bg-[var(--hexa-border)] motion-safe:animate-pulse" /> : <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums text-[var(--hexa-text)]">{count(value)}</p>}
      <p className={`mt-1 text-xs ${muted}`}>Current page</p>
    </div>
  )
}

function Skeleton({ cards = false }) {
  const bar = 'h-3 rounded bg-[var(--hexa-border)] motion-safe:animate-pulse'
  if (cards) return <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3" aria-hidden="true">{Array.from({ length: 6 }, (_, i) => <div key={i} className={`${panel} space-y-4 p-5`}><div className="flex items-center gap-3"><div className="h-11 w-11 rounded-xl bg-[var(--hexa-border)] motion-safe:animate-pulse"/><div className="flex-1 space-y-2"><div className={`${bar} w-2/3`}/><div className={`${bar} w-1/3`}/></div></div><div className={`${bar} w-3/4`}/><div className={`${bar} w-full`}/><div className={`${bar} w-1/2`}/></div>)}</div>
  return Array.from({ length: 6 }, (_, i) => <tr key={i} aria-hidden="true" className="border-b border-[var(--hexa-border)]"><td className="px-4 py-5"><div className="flex items-center gap-3"><div className="h-11 w-11 shrink-0 rounded-xl bg-[var(--hexa-border)] motion-safe:animate-pulse"/><div className="w-24 space-y-2"><div className={bar}/><div className={`${bar} w-2/3`}/></div></div></td>{COLUMNS.slice(1).map((h) => <td key={h} className="px-4 py-5"><div className={`${bar} w-full max-w-[80px]`}/></td>)}</tr>)
}

function EmptyState({ error, filtered, onRetry, onReset, onCreate }) {
  return (
    <div className="flex min-h-64 flex-col items-center justify-center gap-3 px-5 py-10 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--hexa-border)] bg-[var(--hexa-surface)] text-purple-400"><HugeiconsIcon icon={error ? RefreshIcon : filtered ? Search01Icon : Coins01Icon} size={24}/></div>
      <h3 className="text-base font-semibold text-[var(--hexa-text)]">{error ? 'Unable to load payment methods' : filtered ? 'No matching methods' : 'No payment methods yet'}</h3>
      <p className={`max-w-sm text-sm ${muted}`}>{error || (filtered ? 'Try another search or clear your filters.' : 'Add a payment method to start configuring checkout.')}</p>
      <button type="button" className={secondary} onClick={error ? onRetry : filtered ? onReset : onCreate}>{error ? 'Try again' : filtered ? 'Clear filters' : 'Add method'}</button>
    </div>
  )
}

function QRImage({ src, name }) {
  const [state, setState] = useState('loading')
  if (!src || state === 'error') return <div className="flex aspect-square w-full max-w-[280px] items-center justify-center rounded-xl border border-[var(--hexa-border)] bg-[var(--hexa-surface)] p-4 text-center text-sm text-[var(--hexa-muted)]">{src ? 'QR image unavailable' : 'No QR code uploaded'}</div>
  return <div className="relative aspect-square w-full max-w-[280px] overflow-hidden rounded-xl bg-white p-4">
    {state === 'loading' && <div className="absolute inset-0 motion-safe:animate-pulse bg-gray-200" role="status" aria-label="Loading QR code"/>}
    <img src={src} alt={`${name || 'Payment method'} payment QR code`} onLoad={() => setState('ready')} onError={() => setState('error')} className={`h-full w-full object-contain ${state === 'ready' ? 'opacity-100' : 'opacity-0'}`} />
  </div>
}

export default function AdminPaymentMethods() {
  const { notify } = useToast()
  const [items, setItems] = useState([])
  const [meta, setMeta] = useState({})
  const [limit, setLimit] = useState(30)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [q, setQ] = useState('')
  const [searchQ, setSearchQ] = useState('')
  const [activeFilter, setActiveFilter] = useState('')
  const [view, setView] = useState('table')
  const [refresh, setRefresh] = useState(0)
  const [form, setForm] = useState(blank)
  const [editing, setEditing] = useState(null)
  const [open, setOpen] = useState(false)
  const [qrModal, setQrModal] = useState(null)
  const [disableItem, setDisableItem] = useState(null)
  const [saving, setSaving] = useState(false)
  const [disabling, setDisabling] = useState(false)
  const [formError, setFormError] = useState('')
  const requestId = useRef(0)
  const mutation = useRef(false)
  const reduced = useReducedMotion()

  const load = async (cursor = null, direction = 'next') => {
    const id = ++requestId.current
    setLoading(true)
    setLoadError('')
    try {
      const params = { limit }
      if (cursor) { params.cursor = cursor; params.direction = direction }
      if (searchQ.trim()) params.q = searchQ.trim()
      if (activeFilter !== '') params.active = activeFilter
      const response = await adminGet('/payment-methods', params)
      if (id !== requestId.current) return
      setItems(response.data || [])
      setMeta(response.meta || {})
    } catch (error) {
      if (id !== requestId.current) return
      setLoadError(apiErrorMessage(error, 'Failed to load payment methods'))
      setItems([])
      setMeta({})
    } finally {
      if (id === requestId.current) setLoading(false)
    }
  }

  useEffect(() => {
    load()
    return () => { requestId.current += 1 }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQ, activeFilter, limit, refresh])

  const reload = () => setRefresh((n) => n + 1)
  const search = (event) => {
    event.preventDefault()
    const term = q.trim()
    if (term === searchQ) reload()
    else setSearchQ(term)
  }
  const reset = () => { setQ(''); setSearchQ(''); setActiveFilter(''); reload() }
  const filtered = Boolean(searchQ || activeFilter)
  const stats = useMemo(() => ({
    total: items.length,
    active: items.filter((item) => item.active).length,
    disabled: items.filter((item) => !item.active).length,
    qr: items.filter((item) => item.qrCode?.url).length,
  }), [items])

  const update = (key, value) => { setForm((previous) => ({ ...previous, [key]: value })); setFormError('') }
  const create = () => {
    setEditing(null); setForm(blank()); setFormError(''); setOpen(true)
  }
  const edit = (item) => {
    const defaults = blank()
    setEditing(item._id)
    setForm({ ...defaults, ...item,
      name: item.name ?? '', slug: item.slug ?? '', gatewayType: item.gatewayType || 'manual',
      accountNumber: item.accountNumber ?? '', accountType: item.accountType ?? 'Personal',
      accountName: item.accountName ?? '', branchName: item.branchName ?? '', chargeNote: item.chargeNote ?? '',
      instructions: item.instructions ?? '', displayOrder: item.displayOrder ?? 0, active: Boolean(item.active),
      logo: item.logo || defaults.logo, qrCode: item.qrCode || defaults.qrCode, publicConfig: item.publicConfig || {},
    })
    setFormError(''); setOpen(true)
  }
  const closeEditor = () => { if (!mutation.current) setOpen(false) }
  const manual = form.gatewayType === 'manual'

  const save = async (event) => {
    event.preventDefault()
    if (mutation.current) return
    const payload = { ...form,
      name: form.name.trim(), slug: form.slug.trim(), accountNumber: form.accountNumber.trim(),
      accountType: form.accountType.trim(), accountName: form.accountName.trim(), branchName: form.branchName.trim(),
      chargeNote: form.chargeNote.trim(), instructions: form.instructions.trim(), displayOrder: Number(form.displayOrder),
    }
    if (!payload.name || (manual && (!payload.accountNumber || !payload.accountType || !payload.instructions))) {
      setFormError('Complete all required fields before saving.'); return
    }
    if (form.displayOrder === '' || !Number.isInteger(payload.displayOrder) || payload.displayOrder < 0) {
      setFormError('Display order must be a non-negative whole number.'); return
    }
    mutation.current = true; setSaving(true); setFormError('')
    try {
      if (editing) await adminPut(`/payment-methods/${editing}`, payload)
      else await adminPost('/payment-methods', payload)
      notify(editing ? 'Payment method updated' : 'Payment method created', 'success')
      setOpen(false); reload()
    } catch (error) {
      setFormError(apiErrorMessage(error, 'Unable to save payment method'))
    } finally { mutation.current = false; setSaving(false) }
  }

  const disable = async () => {
    if (!disableItem?._id || mutation.current) return
    mutation.current = true; setDisabling(true)
    try {
      await adminDelete(`/payment-methods/${disableItem._id}`)
      notify('Payment method disabled', 'success')
      setDisableItem(null); reload()
    } catch (error) { notify(apiErrorMessage(error, 'Unable to disable payment method'), 'error') }
    finally { mutation.current = false; setDisabling(false) }
  }

  const copyAccount = async (value) => {
    if (!value) return
    try { await navigator.clipboard.writeText(String(value)); notify('Account number copied', 'success') }
    catch { notify('Unable to copy. Select the account number manually.', 'error') }
  }

  const actions = (item) => <div className="flex items-center justify-end gap-1">
    <button type="button" className={`${iconBtn} text-purple-400`} onClick={() => edit(item)} title="Edit method" aria-label={`Edit ${item.name}`}><HugeiconsIcon icon={Edit02Icon} size={17}/></button>
    {item.active && <button type="button" className={`${iconBtn} text-rose-400`} onClick={() => setDisableItem(item)} title="Disable method" aria-label={`Disable ${item.name}`}><HugeiconsIcon icon={Delete02Icon} size={17}/></button>}
  </div>
  const account = (item) => <div className="min-w-0 space-y-1">
    <div className="flex items-center gap-1.5"><span className="break-all text-sm font-medium tabular-nums text-[var(--hexa-text)]">{item.accountNumber || '—'}</span>{item.accountNumber && <button type="button" onClick={() => copyAccount(item.accountNumber)} className={`${iconBtn} !h-7 !w-7 ${muted}`} title="Copy account number" aria-label={`Copy ${item.name} account number`}><HugeiconsIcon icon={Copy01Icon} size={14}/></button>}</div>
    <p className={`break-words text-xs ${muted}`}>{[item.accountType, item.accountName].filter(Boolean).join(' · ') || '—'}</p>
    {item.branchName && <p className={`break-words text-xs ${muted}`}>{item.branchName}</p>}
  </div>
  const qrButton = (item) => item.qrCode?.url ? <button type="button" onClick={() => setQrModal(item)} className={`${secondary} !min-h-8 !px-2.5 !py-1 !text-xs`}><HugeiconsIcon icon={QrCode01Icon} size={15}/> View QR</button> : <span className={`text-xs ${muted}`}>Not added</span>

  return (
    <>
      <AdminPageHeader title="Payment methods" description="Manage checkout options, payment accounts and QR codes." action={<div className="flex flex-wrap items-center gap-2"><button type="button" onClick={reload} disabled={loading} className={secondary}><HugeiconsIcon icon={RefreshIcon} size={16} className={loading ? 'motion-safe:animate-spin' : ''}/> Refresh</button><button type="button" onClick={create} className={primary}><HugeiconsIcon icon={PlusSignIcon} size={16}/> Add method</button></div>}/>
      <motion.div initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduced ? 0 : 0.24 }} className="space-y-5 text-[var(--hexa-text)]">
        <section aria-label="Payment method overview" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <Stat label="Payment methods" value={stats.total} icon={Coins01Icon} tone="bg-purple-500/10 text-purple-400" loading={loading}/>
          <Stat label="Active" value={stats.active} icon={CheckmarkCircle01Icon} tone="bg-emerald-500/10 text-emerald-400" loading={loading}/>
          <Stat label="Disabled" value={stats.disabled} icon={Clock01Icon} tone="bg-[var(--hexa-surface)] text-[var(--hexa-muted)]" loading={loading}/>
          <Stat label="With QR code" value={stats.qr} icon={QrCode01Icon} tone="bg-sky-500/10 text-sky-400" loading={loading}/>
        </section>

        <section className={`${panel} overflow-hidden`} aria-busy={loading}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--hexa-border)] px-4 py-4 sm:px-5">
            <div><h2 className="text-base font-semibold tracking-tight">Checkout methods</h2><p className={`mt-1 text-xs ${muted}`} aria-live="polite">{loading ? 'Loading methods…' : loadError ? 'Unable to load' : `${count(items.length)} methods on this page`}</p></div>
            <div className="hidden items-center gap-1 rounded-xl border border-[var(--hexa-border)] bg-[var(--hexa-surface)] p-1 lg:flex" role="group" aria-label="Layout">
              {['table', 'cards'].map((layout) => <button key={layout} type="button" aria-pressed={view === layout} onClick={() => setView(layout)} className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition ${view === layout ? 'bg-purple-500/15 text-purple-400' : muted}`}>{layout}</button>)}
            </div>
          </div>
          <div className="space-y-3 border-b border-[var(--hexa-border)] px-4 py-4 sm:px-5">
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter payment methods">
              {FILTERS.map((filter) => <button type="button" key={filter.value} aria-pressed={activeFilter === filter.value} onClick={() => setActiveFilter(filter.value)} className={`relative rounded-lg px-3 py-2 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 ${activeFilter === filter.value ? 'text-purple-400' : muted}`}>
                {activeFilter === filter.value && <motion.span layoutId="payment-method-filter" transition={{ duration: reduced ? 0 : 0.2 }} className="absolute inset-0 rounded-lg border border-purple-500/20 bg-purple-500/10"/>}<span className="relative">{filter.label}</span>
              </button>)}
            </div>
            <form onSubmit={search} className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-0 flex-1 sm:max-w-md"><HugeiconsIcon icon={Search01Icon} size={17} className={`pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 ${muted}`}/><input aria-label="Search payment methods" className={`${fieldClass} !pl-10`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search methods"/></div>
              <button type="submit" className={secondary}>Search</button>
              {(filtered || q) && <button type="button" onClick={reset} className={`${secondary} !border-transparent !bg-transparent`}>Reset</button>}
            </form>
          </div>

          {!loading && (loadError || !items.length) ? <EmptyState error={loadError} filtered={filtered} onRetry={reload} onReset={reset} onCreate={create}/> : <>
            <div className={`${view === 'table' ? 'hidden lg:block' : 'hidden'} overflow-x-auto`}>
              <table className="w-full min-w-[920px] text-left text-sm">
                <thead className="border-b border-[var(--hexa-border)] bg-[var(--hexa-surface)]"><tr>{COLUMNS.map((heading) => <th key={heading} scope="col" className={`px-4 py-3.5 text-xs font-medium ${muted} ${heading === 'Actions' ? 'text-right' : ''}`}>{heading}</th>)}</tr></thead>
                <tbody className="divide-y divide-[var(--hexa-border)]">
                  {loading ? <Skeleton/> : items.map((item) => <tr key={item._id} className="transition hover:bg-[var(--hexa-surface)]/60">
                    <td className="px-4 py-4"><div className="flex min-w-[160px] items-center gap-3"><MethodLogo method={item}/><div className="min-w-0"><p className="break-words font-semibold">{item.name}</p>{item.chargeNote && <p className={`mt-0.5 max-w-48 break-words text-xs ${muted}`}>{item.chargeNote}</p>}</div></div></td>
                    <td className="px-4 py-4"><span className={`text-sm ${muted}`}>{gatewayName(item.gatewayType)}</span></td>
                    <td className="max-w-[220px] px-4 py-4">{account(item)}</td>
                    <td className="whitespace-nowrap px-4 py-4">{qrButton(item)}</td>
                    <td className={`px-4 py-4 tabular-nums ${muted}`}>{item.displayOrder ?? 0}</td>
                    <td className="px-4 py-4"><StatusBadge value={item.active ? 'active' : 'inactive'}/></td>
                    <td className="px-4 py-4">{actions(item)}</td>
                  </tr>)}
                </tbody>
              </table>
            </div>
            <div className={view === 'table' ? 'lg:hidden' : ''}>
              {loading ? <Skeleton cards/> : <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
                {items.map((item) => <article key={item._id} className={`${panel} min-w-0 space-y-4 p-4 transition hover:border-purple-500/30`}>
                  <div className="flex items-start gap-3"><MethodLogo method={item}/><div className="min-w-0 flex-1"><h3 className="break-words text-sm font-semibold">{item.name}</h3><p className={`mt-1 text-xs ${muted}`}>{gatewayName(item.gatewayType)} · Order {item.displayOrder ?? 0}</p></div><StatusBadge value={item.active ? 'active' : 'inactive'}/></div>
                  <div className="rounded-xl border border-[var(--hexa-border)] bg-[var(--hexa-surface)] p-3"><p className={`mb-1 text-xs ${muted}`}>Payment account</p>{account(item)}{item.chargeNote && <p className={`mt-2 break-words text-xs ${muted}`}>{item.chargeNote}</p>}</div>
                  <div className="flex items-center justify-between gap-2 border-t border-[var(--hexa-border)] pt-3">{qrButton(item)}{actions(item)}</div>
                </article>)}
              </div>}
            </div>
          </>}
          {!loadError && <AdminCursorPagination meta={meta} onNext={(cursor) => load(cursor, 'next')} onPrev={(cursor) => load(cursor, 'prev')} limit={limit} onLimitChange={setLimit} loading={loading} pageSizeOptions={[15, 30, 50, 100]}/>}
        </section>
      </motion.div>

      <Modal open={open} onClose={closeEditor} title={editing ? 'Edit payment method' : 'Add payment method'} maxWidth="max-w-5xl">
        {open && <form onSubmit={save} className="space-y-5 text-[var(--hexa-text)]">
          <fieldset disabled={saving} className="min-w-0 space-y-5 disabled:opacity-70">
            <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
              <div className="min-w-0 space-y-4">
                <Section title="General settings">
                  <Field label="Method name *"><input required className={fieldClass} value={form.name} onChange={(e) => update('name', e.target.value)}/></Field>
                  <div className="space-y-2"><p className="text-sm font-medium">Gateway type</p><div className="grid gap-2 sm:grid-cols-3" role="group" aria-label="Gateway type">
                    {GATEWAYS.map((gateway) => <button type="button" key={gateway.id} aria-pressed={form.gatewayType === gateway.id} onClick={() => update('gatewayType', gateway.id)} className={`flex flex-col items-start gap-2 rounded-xl border p-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 ${form.gatewayType === gateway.id ? 'border-purple-500/50 bg-purple-500/10' : 'border-[var(--hexa-border)] bg-[var(--hexa-surface)] hover:border-purple-500/30'}`}><HugeiconsIcon icon={gateway.icon} size={19} className={form.gatewayType === gateway.id ? 'text-purple-400' : muted}/><span className="text-sm font-medium">{gateway.name}</span><span className={`text-xs leading-relaxed ${muted}`}>{gateway.description}</span></button>)}
                  </div></div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="URL slug" optional><input className={fieldClass} value={form.slug} onChange={(e) => update('slug', e.target.value)}/></Field>
                    <Field label="Display order"><input required type="number" min="0" step="1" className={fieldClass} value={form.displayOrder} onChange={(e) => update('displayOrder', e.target.value)}/></Field>
                  </div>
                </Section>
                {manual && <motion.div initial={reduced ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduced ? 0 : 0.18 }}>
                  <Section title="Account details">
                    <Field label="Account number / address *"><input required autoComplete="off" className={fieldClass} value={form.accountNumber} onChange={(e) => update('accountNumber', e.target.value)}/></Field>
                    <Field label="Account type *"><input required className={fieldClass} list="hexa-payment-account-types" value={form.accountType} onChange={(e) => update('accountType', e.target.value)}/><datalist id="hexa-payment-account-types">{accountTypePresets.map((type) => <option key={type} value={type}/>)}</datalist></Field>
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Common account types">{accountTypePresets.slice(0, 5).map((type) => <button key={type} type="button" aria-pressed={form.accountType === type} onClick={() => update('accountType', type)} className={`rounded-lg border px-2.5 py-1.5 text-xs transition ${form.accountType === type ? 'border-purple-500/40 bg-purple-500/10 text-purple-400' : 'border-[var(--hexa-border)] text-[var(--hexa-muted)] hover:border-purple-500/30'}`}>{type}</button>)}</div>
                    <div className="grid gap-3 sm:grid-cols-2"><Field label="Account holder" optional><input className={fieldClass} value={form.accountName} onChange={(e) => update('accountName', e.target.value)}/></Field><Field label="Branch / network" optional><input className={fieldClass} value={form.branchName} onChange={(e) => update('branchName', e.target.value)}/></Field></div>
                    <Field label="Charge note" optional><input className={fieldClass} value={form.chargeNote} onChange={(e) => update('chargeNote', e.target.value)}/></Field>
                  </Section>
                </motion.div>}
                <Section title="Customer instructions"><Field label={manual ? 'Payment instructions *' : 'Payment instructions'} optional={!manual} hint="Displayed to customers at checkout."><textarea required={manual} rows={5} className={`${fieldClass} resize-y`} value={form.instructions} onChange={(e) => update('instructions', e.target.value)}/></Field></Section>
              </div>
              <div className="min-w-0 space-y-4">
                <Section title="Checkout visibility"><label className="flex cursor-pointer items-center justify-between gap-4"><span><span className="block text-sm font-medium">Active payment method</span><span className={`mt-1 block text-xs ${muted}`}>Visible at checkout</span></span><span className="relative inline-flex shrink-0"><input type="checkbox" role="switch" checked={form.active} onChange={(e) => update('active', e.target.checked)} className="peer sr-only"/><span className="h-6 w-11 rounded-full bg-[var(--hexa-border)] transition peer-checked:bg-purple-600 peer-focus-visible:ring-2 peer-focus-visible:ring-purple-400 peer-focus-visible:ring-offset-2"/><span className="pointer-events-none absolute left-1 top-1 h-4 w-4 rounded-full bg-white transition-transform peer-checked:translate-x-5"/></span></label></Section>
                <Section title="Brand assets"><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1"><ImageUploader folder="payment-methods" label="Method logo" value={form.logo} onChange={(logo) => update('logo', logo)}/><ImageUploader folder="payment-methods" label="QR code (optional)" value={form.qrCode} onChange={(qrCode) => update('qrCode', qrCode)}/></div></Section>
                <Section title="Checkout preview" description="Illustrative preview of your configuration.">
                  <div className="rounded-xl border border-[var(--hexa-border)] bg-[var(--hexa-surface)] p-3">
                    <div className="flex items-center gap-3"><MethodLogo method={form}/><div className="min-w-0 flex-1"><p className="break-words text-sm font-semibold">{form.name.trim() || 'Payment method'}</p><p className={`mt-1 text-xs ${muted}`}>{gatewayName(form.gatewayType)}</p></div><StatusBadge value={form.active ? 'active' : 'inactive'}/></div>
                    {manual && form.accountNumber && <p className="mt-3 break-all text-sm font-medium tabular-nums">{form.accountNumber}</p>}
                    {manual && (form.accountType || form.accountName) && <p className={`mt-1 break-words text-xs ${muted}`}>{[form.accountType, form.accountName].filter(Boolean).join(' · ')}</p>}
                    {manual && form.chargeNote && <p className={`mt-2 break-words text-xs ${muted}`}>{form.chargeNote}</p>}
                    {form.qrCode?.url && <div className="mt-3 flex justify-center"><QRImage key={form.qrCode.url} src={form.qrCode.url} name={form.name}/></div>}
                    {form.instructions && <p className={`mt-3 max-h-40 overflow-auto whitespace-pre-wrap break-words border-t border-[var(--hexa-border)] pt-3 text-xs leading-relaxed ${muted}`}>{form.instructions}</p>}
                  </div>
                </Section>
              </div>
            </div>
          </fieldset>
          {formError && <div role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-400">{formError}</div>}
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--hexa-border)] pt-4"><button type="button" disabled={saving} className={secondary} onClick={closeEditor}>Cancel</button><button type="submit" disabled={saving} className={primary}>{saving && <HugeiconsIcon icon={RefreshIcon} size={16} className="motion-safe:animate-spin"/>}{saving ? 'Saving…' : editing ? 'Save changes' : 'Create method'}</button></div>
        </form>}
      </Modal>

      <Modal open={Boolean(disableItem)} onClose={() => { if (!mutation.current) setDisableItem(null) }} title="Disable payment method" maxWidth="max-w-md">
        {disableItem && <div className="space-y-4 text-[var(--hexa-text)]"><div className="flex items-center gap-3 rounded-xl border border-[var(--hexa-border)] p-3"><MethodLogo method={disableItem}/><div className="min-w-0 flex-1"><p className="break-words text-sm font-semibold">{disableItem.name}</p><p className={`mt-1 text-xs ${muted}`}>{gatewayName(disableItem.gatewayType)}</p></div></div><p className={`text-sm leading-relaxed ${muted}`}>This method will no longer be available to customers at checkout.</p><div className="flex flex-wrap justify-end gap-2 border-t border-[var(--hexa-border)] pt-4"><button type="button" disabled={disabling} onClick={() => setDisableItem(null)} className={secondary}>Cancel</button><button type="button" disabled={disabling} onClick={disable} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-700 focus-visible:ring-2 focus-visible:ring-rose-400 disabled:opacity-50">{disabling ? 'Disabling…' : 'Disable method'}</button></div></div>}
      </Modal>

      <Modal open={Boolean(qrModal)} onClose={() => setQrModal(null)} title="Payment QR code" maxWidth="max-w-md">
        {qrModal && <div className="space-y-4 text-[var(--hexa-text)]"><div className="flex items-center gap-3"><MethodLogo method={qrModal}/><div className="min-w-0 flex-1"><p className="break-words font-semibold">{qrModal.name}</p><p className={`mt-1 text-xs ${muted}`}>{qrModal.accountType || gatewayName(qrModal.gatewayType)}</p></div><StatusBadge value={qrModal.active ? 'active' : 'inactive'}/></div><div className="flex justify-center rounded-2xl border border-[var(--hexa-border)] bg-[var(--hexa-surface)] p-5"><QRImage key={qrModal.qrCode?.url} src={qrModal.qrCode?.url} name={qrModal.name}/></div>{qrModal.accountNumber && <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--hexa-border)] p-3"><div className="min-w-0"><p className={`text-xs ${muted}`}>Account number</p><p className="mt-1 break-all text-sm font-semibold tabular-nums">{qrModal.accountNumber}</p></div><button type="button" onClick={() => copyAccount(qrModal.accountNumber)} className={secondary}><HugeiconsIcon icon={Copy01Icon} size={15}/> Copy</button></div>}<button type="button" onClick={() => setQrModal(null)} className={`${secondary} w-full`}>Close</button></div>}
      </Modal>
    </>
  )
}
