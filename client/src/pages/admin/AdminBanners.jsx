import { useEffect, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  Delete02Icon, Edit02Icon, PlusSignIcon, Search01Icon, RefreshIcon,
  Image01Icon, Calendar01Icon, CheckmarkCircle01Icon, Clock01Icon, ViewIcon,
} from '@hugeicons/core-free-icons'
import { adminDelete, adminGet, adminPost, adminPut } from '../../api/admin.api'
import { apiErrorMessage } from '../../api/client'
import { useToast } from '../../contexts/ToastContext'
import AdminPageHeader from '../../components/AdminPageHeader'
import Modal from '../../components/Modal'
import ImageUploader from '../../components/ImageUploader'
import StatusBadge from '../../components/StatusBadge'
import AdminCursorPagination from '../../components/AdminCursorPagination'

const blank = () => ({
  title: '', subtitle: '', image: { url: '', publicId: '' },
  buttonText: 'Shop now', buttonLink: '/products', badge: '', placement: 'hero',
  targetType: 'none', targetId: null, displayOrder: 0, active: true,
  startDate: '', endDate: '',
})
const PLACEMENTS = [
  { value: 'hero', label: 'Homepage hero' }, { value: 'offer', label: 'Offers page' },
  { value: 'category', label: 'Category page' }, { value: 'product', label: 'Product page' },
  { value: 'bundle', label: 'Bundle page' }, { value: 'midpage', label: 'Midpage callout' },
]
const FILTERS = [{ value: '', label: 'All banners' }, { value: 'true', label: 'Active' }, { value: 'false', label: 'Disabled' }]
const panel = 'rounded-2xl border border-[var(--hexa-border)] bg-[var(--hexa-card)]'
const muted = 'text-[var(--hexa-muted)]'
const primary = 'hexa-btn inline-flex min-h-10 items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-50'
const secondary = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-[var(--hexa-border)] bg-[var(--hexa-surface)] px-3.5 py-2 text-sm font-medium transition hover:border-purple-500/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500/60 disabled:cursor-not-allowed disabled:opacity-50'
const danger = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 disabled:cursor-not-allowed disabled:opacity-50'
const field = 'hexa-input w-full !text-sm !leading-5 focus-visible:ring-2 focus-visible:ring-purple-500/30'
const iconButton = 'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-transparent transition hover:border-[var(--hexa-border)] hover:bg-[var(--hexa-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500/60 disabled:opacity-40 disabled:cursor-not-allowed'
const pulse = 'rounded-lg bg-[var(--hexa-border)] motion-safe:animate-pulse'
const placementName = (value) => PLACEMENTS.find((p) => p.value === value)?.label || ({ home: 'Homepage hero', offers: 'Offers page' }[value]) || value || 'Homepage hero'
const formatDate = (value) => {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? date.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : 'Invalid date'
}
// datetime-local expects local wall-clock time, not UTC.
const localDate = (value) => {
  if (!value) return ''
  const d = new Date(value)
  if (!Number.isFinite(d.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
function campaignState(item, now) {
  if (!item.active) return { text: 'Disabled', tone: 'text-[var(--hexa-muted)]', dot: 'bg-gray-400' }
  if (item.endDate && new Date(item.endDate).getTime() <= now) return { text: 'Ended', tone: 'text-[var(--hexa-muted)]', dot: 'bg-gray-400' }
  if (item.startDate && new Date(item.startDate).getTime() > now) return { text: 'Scheduled', tone: 'text-amber-500', dot: 'bg-amber-400' }
  return { text: 'Live by schedule', tone: 'text-emerald-500', dot: 'bg-emerald-400' }
}
function Field({ label, optional, children, className = '', hint }) {
  return <label className={`block min-w-0 space-y-1.5 ${className}`}><span className="block text-sm font-medium">{label}{optional && <span className={`ml-1 text-xs font-normal ${muted}`}>(optional)</span>}</span>{children}{hint && <span className={`block text-xs ${muted}`}>{hint}</span>}</label>
}
function Section({ title, children }) {
  return <section className={`${panel} space-y-4 p-4 sm:p-5`}><h3 className="text-sm font-semibold">{title}</h3>{children}</section>
}
function BannerImage({ src, alt = '', fit = 'cover', eager = false }) {
  // A keyed child resets loading state whenever the uploaded image changes.
  return <BannerImageContent key={src || 'empty'} src={src} alt={alt} fit={fit} eager={eager}/>
}
function BannerImageContent({ src, alt, fit, eager }) {
  const [state, setState] = useState(src ? 'loading' : 'empty')
  const reduced = useReducedMotion()
  return <div className="relative h-full w-full overflow-hidden bg-[var(--hexa-surface)]">
    {src && state !== 'error' && <motion.img src={src} alt={alt} loading={eager ? 'eager' : 'lazy'} decoding="async"
      onLoad={() => setState('ready')} onError={() => setState('error')}
      initial={false} animate={{ opacity: state === 'ready' ? 1 : 0 }} transition={{ duration: reduced ? 0 : 0.28 }}
      className={`absolute inset-0 h-full w-full ${fit === 'contain' ? 'object-contain' : 'object-cover'}`}/>}
    {state === 'loading' && <div className="absolute inset-0 bg-[var(--hexa-border)] motion-safe:animate-pulse" role="status" aria-label="Loading banner image"/>}
    {(state === 'empty' || state === 'error') && <div className={`absolute inset-0 flex flex-col items-center justify-center gap-2 text-xs ${muted}`}><HugeiconsIcon icon={Image01Icon} size={24}/><span>{state === 'error' ? 'Image unavailable' : 'No image uploaded'}</span></div>}
  </div>
}
function Stat({ label, value, icon, tone, loading }) {
  return <div className={`${panel} min-w-0 p-4 sm:p-5`}><div className="flex items-center justify-between gap-2"><span className={`text-xs font-medium sm:text-sm ${muted}`}>{label}</span><span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tone}`}><HugeiconsIcon icon={icon} size={18}/></span></div>{loading ? <div className={`mt-3 h-8 w-16 ${pulse}`}/> : <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums">{value.toLocaleString()}</p>}<p className={`mt-1 text-xs ${muted}`}>Current page</p></div>
}
function SkeletonGrid() {
  return <div className="grid gap-4 p-4 sm:grid-cols-2 xl:grid-cols-3 sm:p-5" aria-label="Loading banners" role="status">{Array.from({ length: 6 }, (_, i) => <div key={i} className={`${panel} overflow-hidden`}><div className="aspect-[16/9] bg-[var(--hexa-border)] motion-safe:animate-pulse"/><div className="space-y-3 p-4"><div className={`h-4 w-2/3 ${pulse}`}/><div className={`h-3 w-full ${pulse}`}/><div className={`h-3 w-1/2 ${pulse}`}/><div className="flex justify-between border-t border-[var(--hexa-border)] pt-3"><div className={`h-7 w-20 ${pulse}`}/><div className={`h-7 w-24 ${pulse}`}/></div></div></div>)}</div>
}
function BannerCard({ item, now, onEdit, onDisable, onPreview, reduced }) {
  const state = campaignState(item, now)
  return <motion.article initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduced ? 0 : 0.2 }} className={`${panel} group flex min-w-0 flex-col overflow-hidden transition-colors hover:border-purple-500/35`}>
    <button type="button" onClick={() => onPreview(item)} className="relative block aspect-[16/9] w-full overflow-hidden text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-purple-500" aria-label={`Preview ${item.title || 'banner'}`}>
      <BannerImage src={item.image?.url} alt={item.title || 'Banner'}/>
      <span className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-lg bg-black/65 px-2.5 py-1.5 text-xs font-medium text-white backdrop-blur-sm"><HugeiconsIcon icon={ViewIcon} size={15}/> Preview</span>
    </button>
    <div className="flex flex-1 flex-col p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><span className="rounded-md bg-purple-500/10 px-2 py-1 text-xs font-medium text-purple-400">{placementName(item.placement)}</span><StatusBadge value={item.active ? 'active' : 'inactive'}/></div>
      <h3 className="line-clamp-2 break-words text-base font-semibold tracking-tight" title={item.title}>{item.title || 'Untitled banner'}</h3>
      {item.subtitle && <p className={`mt-1 line-clamp-2 break-words text-sm leading-relaxed ${muted}`}>{item.subtitle}</p>}
      <div className="mt-4 space-y-2 text-xs"><div className="flex flex-wrap items-center justify-between gap-2"><span className={`inline-flex items-center gap-1.5 font-medium ${state.tone}`}><span className={`h-2 w-2 rounded-full ${state.dot}`}/>{state.text}</span><span className={muted}>Order {item.displayOrder ?? 0}</span></div>
      {(item.startDate || item.endDate) && <div className={`flex items-start gap-2 ${muted}`}><HugeiconsIcon icon={Calendar01Icon} size={15} className="mt-0.5 shrink-0"/><span className="min-w-0">{item.startDate ? formatDate(item.startDate) : 'Immediate'} — {item.endDate ? formatDate(item.endDate) : 'No end date'}</span></div>}
      {item.badge && <p className={`truncate ${muted}`}>Badge: {item.badge}</p>}</div>
      <div className="mt-auto pt-4"><div className="flex items-center justify-between gap-2 border-t border-[var(--hexa-border)] pt-3"><div className="min-w-0"><p className="truncate text-xs font-medium">{item.buttonText || 'No CTA'}</p>{item.buttonLink && <p title={item.buttonLink} className={`truncate text-xs ${muted}`}>{item.buttonLink}</p>}</div><div className="flex shrink-0 items-center gap-1"><button type="button" onClick={() => onEdit(item)} className={`${iconButton} text-purple-400`} title="Edit banner" aria-label={`Edit ${item.title}`}><HugeiconsIcon icon={Edit02Icon} size={17}/></button><button type="button" disabled={!item.active} onClick={() => onDisable(item)} className={`${iconButton} text-rose-400`} title="Disable banner" aria-label={`Disable ${item.title}`}><HugeiconsIcon icon={Delete02Icon} size={17}/></button></div></div></div>
    </div>
  </motion.article>
}
function LivePreview({ banner, now, full = false }) {
  const state = campaignState(banner, now)
  return <div className="space-y-3"><div className="overflow-hidden rounded-xl border border-[var(--hexa-border)]"><div className={`relative ${full ? 'aspect-[16/7]' : 'aspect-[16/9]'}`}><BannerImage src={banner.image?.url} alt={banner.title || 'Banner preview'} fit={full ? 'contain' : 'cover'} eager/>{banner.image?.url && <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-4 pt-12 text-white sm:p-5 sm:pt-14">{banner.badge && <span className="mb-2 inline-block rounded bg-white/15 px-2 py-1 text-[10px] font-medium">{banner.badge}</span>}<p className="line-clamp-2 break-words text-lg font-semibold leading-tight sm:text-xl">{banner.title || 'Banner title'}</p>{banner.subtitle && <p className="mt-1 line-clamp-2 break-words text-xs text-white/80">{banner.subtitle}</p>}{banner.buttonText && <span className="mt-3 inline-block rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-gray-900">{banner.buttonText}</span>}</div>}</div></div><div className="flex flex-wrap items-center justify-between gap-2 text-xs"><span className={muted}>{placementName(banner.placement)}</span><span className={`inline-flex items-center gap-1.5 ${state.tone}`}><span className={`h-2 w-2 rounded-full ${state.dot}`}/>{state.text}</span></div><p className={`text-xs ${muted}`}>Layout preview only. Storefront sizing may vary.</p></div>
}

export default function AdminBanners() {
  const { notify } = useToast()
  const reduced = useReducedMotion()
  const [items, setItems] = useState([])
  const [meta, setMeta] = useState({})
  const [limit, setLimit] = useState(30)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [q, setQ] = useState('')
  const [activeFilter, setActiveFilter] = useState('')
  const [placementFilter, setPlacementFilter] = useState('')
  const [form, setForm] = useState(blank)
  const [editing, setEditing] = useState(null)
  const [open, setOpen] = useState(false)
  const [review, setReview] = useState(null)
  const [disableItem, setDisableItem] = useState(null)
  const [preview, setPreview] = useState(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [actionError, setActionError] = useState('')
  const [now, setNow] = useState(Date.now)
  const requestId = useRef(0)
  const mutation = useRef(false)

  const load = async (cursor = null, direction = 'next', currentLimit = limit, searchQ = q, active = activeFilter, placement = placementFilter) => {
    const id = ++requestId.current
    setLoading(true); setLoadError('')
    try {
      const params = { limit: currentLimit }
      if (cursor) { params.cursor = cursor; params.direction = direction }
      if (searchQ.trim()) params.q = searchQ.trim()
      if (active !== '') params.active = active
      if (placement) params.placement = placement
      const r = await adminGet('/banners', params)
      if (id !== requestId.current) return
      setItems(r.data || []); setMeta(r.meta || {})
    } catch (error) {
      if (id === requestId.current) setLoadError(apiErrorMessage(error, 'Failed to load banners'))
    } finally {
      if (id === requestId.current) setLoading(false)
    }
  }
  useEffect(() => {
    load(null, 'next', limit, q, activeFilter, placementFilter)
    return () => { requestId.current += 1 }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 60000); return () => clearInterval(timer) }, [])
  const refresh = () => load(null, 'next', limit, q, activeFilter, placementFilter)
  const filterStatus = (value) => { setActiveFilter(value); load(null, 'next', limit, q, value, placementFilter) }
  const filterPlacement = (value) => { setPlacementFilter(value); load(null, 'next', limit, q, activeFilter, value) }
  const resetFilters = () => { setQ(''); setActiveFilter(''); setPlacementFilter(''); load(null, 'next', limit, '', '', '') }
  const create = () => { setEditing(null); setForm(blank()); setFormError(''); setReview(null); setOpen(true) }
  const edit = (item) => {
    setEditing(item._id)
    setForm({ ...blank(), ...item, title: item.title ?? '', subtitle: item.subtitle ?? '', badge: item.badge ?? '', buttonText: item.buttonText ?? '', buttonLink: item.buttonLink ?? '', displayOrder: item.displayOrder ?? 0, placement: item.placement || 'hero', image: item.image || blank().image, startDate: localDate(item.startDate), endDate: localDate(item.endDate) })
    setFormError(''); setReview(null); setOpen(true)
  }
  const update = (key, value) => { setForm((prev) => ({ ...prev, [key]: value })); setFormError('') }
  const closeEditor = () => { if (!mutation.current) { setOpen(false); setReview(null); setFormError(''); setActionError('') } }
  const prepareSave = (e) => {
    e.preventDefault()
    if (mutation.current) return
    const order = Number(form.displayOrder)
    const start = form.startDate ? new Date(form.startDate) : null
    const end = form.endDate ? new Date(form.endDate) : null
    if (!form.title.trim()) return setFormError('Enter a banner title.')
    if (!form.image?.url) return setFormError('Upload a banner image.')
    if (form.displayOrder === '' || !Number.isInteger(order) || order < 0) return setFormError('Display order must be a non-negative whole number.')
    if ((start && !Number.isFinite(start.getTime())) || (end && !Number.isFinite(end.getTime()))) return setFormError('Enter valid schedule dates.')
    if (start && end && end <= start) return setFormError('End date must be after the start date.')
    const payload = { ...form, title: form.title.trim(), subtitle: form.subtitle.trim(), badge: form.badge.trim(), buttonText: form.buttonText.trim(), buttonLink: form.buttonLink.trim(), displayOrder: order, startDate: start ? start.toISOString() : null, endDate: end ? end.toISOString() : null }
    setFormError(''); setActionError(''); setReview({ id: editing, payload })
  }
  const commitSave = async () => {
    if (!review || mutation.current) return
    mutation.current = true; setSaving(true); setActionError('')
    try {
      if (review.id) await adminPut(`/banners/${review.id}`, review.payload)
      else await adminPost('/banners', review.payload)
      notify(review.id ? 'Banner updated successfully' : 'Banner created successfully', 'success')
      setReview(null); setOpen(false); refresh()
    } catch (error) { setActionError(apiErrorMessage(error, 'Unable to save banner')) }
    finally { mutation.current = false; setSaving(false) }
  }
  const askDisable = (item) => { setActionError(''); setDisableItem(item) }
  const closeDisable = () => { if (!mutation.current) { setDisableItem(null); setActionError('') } }
  const commitDisable = async () => {
    if (!disableItem?._id || mutation.current) return
    mutation.current = true; setSaving(true); setActionError('')
    try {
      await adminDelete(`/banners/${disableItem._id}`)
      notify('Banner disabled', 'success'); setDisableItem(null); refresh()
    } catch (error) { setActionError(apiErrorMessage(error, 'Unable to disable banner')) }
    finally { mutation.current = false; setSaving(false) }
  }
  const activeCount = items.filter((item) => item.active).length
  const scheduledCount = items.filter((item) => campaignState(item, now).text === 'Scheduled').length
  const liveCount = items.filter((item) => campaignState(item, now).text === 'Live by schedule').length
  const filtered = Boolean(q || activeFilter || placementFilter)
  const busyLabel = (label) => <>{saving && <HugeiconsIcon icon={RefreshIcon} size={15} className="motion-safe:animate-spin"/>}{label}</>

  return <>
    <AdminPageHeader title="Store & campaign banners" description="Manage storefront creative, campaign placements and publishing schedules." action={<div className="flex flex-wrap items-center gap-2"><button type="button" onClick={refresh} disabled={loading} className={secondary}><HugeiconsIcon icon={RefreshIcon} size={16} className={loading ? 'motion-safe:animate-spin' : ''}/> Refresh</button><button type="button" onClick={create} className={primary}><HugeiconsIcon icon={PlusSignIcon} size={17}/> Add banner</button></div>}/>
    <motion.div initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduced ? 0 : 0.25 }} className="space-y-5 text-[var(--hexa-text)]">
      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4" aria-label="Banner overview">
        <Stat label="Banners" value={items.length} icon={Image01Icon} tone="bg-purple-500/10 text-purple-400" loading={loading}/>
        <Stat label="Enabled" value={activeCount} icon={CheckmarkCircle01Icon} tone="bg-emerald-500/10 text-emerald-400" loading={loading}/>
        <Stat label="Live by schedule" value={liveCount} icon={ViewIcon} tone="bg-sky-500/10 text-sky-400" loading={loading}/>
        <Stat label="Scheduled" value={scheduledCount} icon={Clock01Icon} tone="bg-amber-500/10 text-amber-400" loading={loading}/>
      </section>
      <section className={`${panel} overflow-hidden`} aria-busy={loading}>
        <div className="space-y-4 border-b border-[var(--hexa-border)] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-base font-semibold tracking-tight">Banner library</h2><p className={`mt-1 text-xs ${muted}`}>{loading ? 'Loading banners' : `${items.length} shown on this page`}</p></div><div className="flex flex-wrap gap-1 rounded-xl border border-[var(--hexa-border)] bg-[var(--hexa-surface)] p-1" role="group" aria-label="Banner status">{FILTERS.map((f) => <button type="button" key={f.value} aria-pressed={activeFilter === f.value} onClick={() => filterStatus(f.value)} className={`relative rounded-lg px-3 py-2 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500/60 ${activeFilter === f.value ? 'text-purple-400' : muted}`}>{activeFilter === f.value && <motion.span layoutId="banner-status-filter" transition={{ duration: reduced ? 0 : 0.2 }} className="absolute inset-0 rounded-lg border border-purple-500/20 bg-purple-500/10"/>}<span className="relative">{f.label}</span></button>)}</div></div>
          <form onSubmit={(e) => { e.preventDefault(); refresh() }} className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center"><div className="relative min-w-0 flex-1"><HugeiconsIcon icon={Search01Icon} size={17} className={`pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 ${muted}`}/><input aria-label="Search banners" className={`${field} !pl-10`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search banners"/></div><select aria-label="Filter placement" className={`${field} sm:!w-48`} value={placementFilter} onChange={(e) => filterPlacement(e.target.value)}><option value="">All placements</option>{PLACEMENTS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}</select><div className="flex gap-2"><button type="submit" className={`${secondary} flex-1`}>Search</button>{filtered && <button type="button" onClick={resetFilters} className={secondary}>Reset</button>}</div></form>
        </div>
        {loading ? <SkeletonGrid/> : loadError ? <div className="space-y-3 px-5 py-14 text-center"><p className="font-semibold">Couldn't load banners</p><p className={`text-sm ${muted}`} role="alert">{loadError}</p><button type="button" onClick={refresh} className={secondary}>Try again</button></div> : !items.length ? <div className="flex flex-col items-center gap-3 px-5 py-16 text-center"><span className="rounded-2xl bg-purple-500/10 p-4 text-purple-400"><HugeiconsIcon icon={Image01Icon} size={28}/></span><h3 className="font-semibold">{filtered ? 'No matching banners' : 'No banners yet'}</h3><p className={`text-sm ${muted}`}>{filtered ? 'Try a different search or filter.' : 'Create your first storefront banner.'}</p><button type="button" onClick={filtered ? resetFilters : create} className={primary}>{filtered ? 'Clear filters' : 'Add banner'}</button></div> : <div className="grid gap-4 p-4 sm:grid-cols-2 xl:grid-cols-3 sm:p-5">{items.map((item) => <BannerCard key={item._id} item={item} now={now} onEdit={edit} onDisable={askDisable} onPreview={setPreview} reduced={reduced}/>)}</div>}
        {!loadError && <AdminCursorPagination meta={meta} onNext={(c) => load(c, 'next')} onPrev={(c) => load(c, 'prev')} limit={limit} onLimitChange={(l) => { setLimit(l); load(null, 'next', l) }} loading={loading} pageSizeOptions={[15, 30, 50, 100]}/>}
      </section>
    </motion.div>
    {/* One editor modal, with a separate confirmation screen. No nested dialogs. */}
    <Modal open={open} onClose={closeEditor} title={review ? (review.id ? 'Confirm banner update' : 'Confirm banner creation') : editing ? 'Edit banner' : 'Create banner'} maxWidth={review ? 'max-w-lg' : 'max-w-5xl'}>
      {open && (review ? <div className="space-y-5 text-[var(--hexa-text)]">
        <div className="flex items-start gap-3"><span className="rounded-xl bg-purple-500/10 p-3 text-purple-400"><HugeiconsIcon icon={review.id ? Edit02Icon : PlusSignIcon} size={22}/></span><div><h3 className="font-semibold">{review.id ? 'Save changes to this banner?' : 'Create this banner?'}</h3><p className={`mt-1 text-sm leading-relaxed ${muted}`}>{review.id ? 'Your updated creative and settings will replace the existing configuration.' : 'The banner will follow the visibility and schedule settings below.'}</p></div></div>
        <div className={`${panel} overflow-hidden`}><div className="aspect-[16/7]"><BannerImage src={review.payload.image?.url} alt={review.payload.title} fit="contain" eager/></div><div className="space-y-2 p-4"><div className="flex items-start justify-between gap-3"><p className="break-words font-semibold">{review.payload.title}</p><StatusBadge value={review.payload.active ? 'active' : 'inactive'}/></div><p className={`text-xs ${muted}`}>{placementName(review.payload.placement)} · Order {review.payload.displayOrder}</p><div className={`space-y-1 border-t border-[var(--hexa-border)] pt-3 text-xs ${muted}`}><p>Start: {review.payload.startDate ? formatDate(review.payload.startDate) : 'Immediate'}</p><p>End: {review.payload.endDate ? formatDate(review.payload.endDate) : 'No end date'}</p></div></div></div>
        {actionError && <p role="alert" className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-3 text-sm text-rose-500">{actionError}</p>}
        <div className="flex flex-wrap justify-end gap-2 border-t border-[var(--hexa-border)] pt-4"><button type="button" disabled={saving} className={secondary} onClick={() => { setReview(null); setActionError('') }}>Back to editor</button><button type="button" disabled={saving} onClick={commitSave} className={primary}>{busyLabel(saving ? 'Saving…' : review.id ? 'Confirm update' : 'Confirm creation')}</button></div>
      </div> : <form onSubmit={prepareSave} className="space-y-5 text-[var(--hexa-text)]">
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <div className="min-w-0 space-y-4">
            <Section title="Banner content">
              <Field label="Title *"><input required className={field} value={form.title} onChange={(e) => update('title', e.target.value)}/></Field>
              <Field label="Subtitle" optional><textarea rows={3} className={`${field} resize-y`} value={form.subtitle} onChange={(e) => update('subtitle', e.target.value)}/></Field>
              <div className="grid gap-3 sm:grid-cols-2"><Field label="Badge" optional><input className={field} value={form.badge} onChange={(e) => update('badge', e.target.value)}/></Field><Field label="Display order"><input required type="number" min="0" step="1" className={field} value={form.displayOrder} onChange={(e) => update('displayOrder', e.target.value)}/></Field></div>
              <div className="grid gap-3 sm:grid-cols-2"><Field label="Button text"><input className={field} value={form.buttonText} onChange={(e) => update('buttonText', e.target.value)}/></Field><Field label="Button link"><input className={field} value={form.buttonLink} onChange={(e) => update('buttonLink', e.target.value)}/></Field></div>
            </Section>
            <Section title="Placement & schedule">
              <Field label="Placement *"><select className={field} value={form.placement} onChange={(e) => update('placement', e.target.value)}>{!PLACEMENTS.some((p) => p.value === form.placement) && <option value={form.placement}>{placementName(form.placement)}</option>}{PLACEMENTS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}</select></Field>
              <div className="grid gap-3 sm:grid-cols-2"><Field label="Start date" optional><input type="datetime-local" className={field} value={form.startDate || ''} onChange={(e) => update('startDate', e.target.value)}/></Field><Field label="End date" optional><input type="datetime-local" className={field} value={form.endDate || ''} onChange={(e) => update('endDate', e.target.value)}/></Field></div>
              <p className={`text-xs ${muted}`}>Dates use your device's local time zone. Leave blank for no scheduling limit.</p>
              <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--hexa-border)] bg-[var(--hexa-surface)] p-3"><div><p className="text-sm font-medium">Active on storefront</p><p className={`mt-1 text-xs ${muted}`}>Visibility is subject to the schedule.</p></div><button type="button" role="switch" aria-label="Active on storefront" aria-checked={Boolean(form.active)} onClick={() => update('active', !form.active)} className={`relative h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500/60 ${form.active ? 'bg-purple-600' : 'bg-gray-500'}`}><motion.span initial={false} animate={{ x: form.active ? 22 : 3 }} transition={{ duration: reduced ? 0 : 0.18 }} className="absolute left-0 top-[3px] h-[18px] w-[18px] rounded-full bg-white shadow-sm"/></button></div>
            </Section>
          </div>
          <aside className="min-w-0 space-y-4">
            <Section title="Banner image"><ImageUploader folder="banners" label="Cover image" value={form.image} onChange={(image) => update('image', image)}/><p className={`text-xs ${muted}`}>Recommended: 1920 × 600 or 1200 × 500 px.</p></Section>
            <Section title="Live preview"><LivePreview banner={form} now={now}/></Section>
          </aside>
        </div>
        {formError && <p role="alert" className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-3 text-sm text-rose-500">{formError}</p>}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--hexa-border)] pt-4"><button type="button" className={secondary} onClick={closeEditor}>Cancel</button><button type="submit" className={primary}>{editing ? 'Review changes' : 'Review banner'}</button></div>
      </form>)}
    </Modal>
    <Modal open={Boolean(disableItem)} onClose={closeDisable} title="Disable banner" maxWidth="max-w-md">
      {disableItem && <div className="space-y-4 text-[var(--hexa-text)]"><div className="flex items-start gap-3"><span className="rounded-xl bg-rose-500/10 p-3 text-rose-400"><HugeiconsIcon icon={Delete02Icon} size={22}/></span><div><h3 className="font-semibold">Disable this banner?</h3><p className={`mt-1 text-sm leading-relaxed ${muted}`}>This uses the existing disable operation and will remove the banner from active storefront placements.</p></div></div><div className={`${panel} flex items-center gap-3 p-3`}><div className="h-14 w-24 shrink-0 overflow-hidden rounded-lg"><BannerImage src={disableItem.image?.url} alt="" eager/></div><div className="min-w-0"><p className="break-words text-sm font-semibold">{disableItem.title}</p><p className={`mt-1 text-xs ${muted}`}>{placementName(disableItem.placement)}</p></div></div>{actionError && <p role="alert" className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-3 text-sm text-rose-500">{actionError}</p>}<div className="flex flex-wrap justify-end gap-2 border-t border-[var(--hexa-border)] pt-4"><button type="button" className={secondary} onClick={closeDisable} disabled={saving}>Cancel</button><button type="button" className={danger} onClick={commitDisable} disabled={saving}>{busyLabel(saving ? 'Disabling…' : 'Disable banner')}</button></div></div>}
    </Modal>
    <Modal open={Boolean(preview)} onClose={() => setPreview(null)} title="Banner preview" maxWidth="max-w-4xl">
      {preview && <div className="space-y-4 text-[var(--hexa-text)]"><LivePreview banner={preview} now={now} full/><div className={`${panel} space-y-2 p-4`}><div className="flex flex-wrap items-center justify-between gap-2"><p className="font-semibold">{preview.title}</p><StatusBadge value={preview.active ? 'active' : 'inactive'}/></div>{preview.subtitle && <p className={`break-words text-sm ${muted}`}>{preview.subtitle}</p>}<p className={`break-all text-xs ${muted}`}>Button link: {preview.buttonLink || '—'}</p></div><div className="flex justify-end gap-2"><button type="button" className={secondary} onClick={() => setPreview(null)}>Close</button><button type="button" className={primary} onClick={() => { setPreview(null); edit(preview) }}><HugeiconsIcon icon={Edit02Icon} size={16}/> Edit banner</button></div></div>}
    </Modal>
  </>
}
