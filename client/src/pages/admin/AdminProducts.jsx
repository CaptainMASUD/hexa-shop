import { useEffect, useMemo, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  Coins01Icon,
  Copy01Icon,
  Delete02Icon,
  DeliveryTruck01Icon,
  Edit02Icon,
  GameController01Icon,
  GiftIcon,
  HelpCircleIcon,
  Image01Icon,
  Key01Icon,
  Layers01Icon,
  PackageIcon,
  PlusSignIcon,
  Search01Icon,
  Settings02Icon,
  Shield01Icon,
  Tv01Icon,
  UserShield01Icon,
} from '@hugeicons/core-free-icons'
import { adminDelete, adminGet, adminPost, adminPut } from '../../api/admin.api'
import { apiErrorMessage } from '../../api/client'
import Modal from '../../components/Modal'
import ImageUploader from '../../components/ImageUploader'
import StatusBadge from '../../components/StatusBadge'
import { useToast } from '../../contexts/ToastContext'
import DynamicFieldBuilder from '../../components/DynamicFieldBuilder'
import VariantManager from '../../components/VariantManager'
import StockEntryModal from '../../components/StockEntryModal'
import AdminCursorPagination from '../../components/AdminCursorPagination'

const PRODUCT_TYPES = [
  { value: 'subscription', label: 'Streaming / Subscription', icon: Tv01Icon, badge: 'Streaming' },
  { value: 'game_topup', label: 'Game Direct Top-Up', icon: GameController01Icon, badge: 'Game Top-Up' },
  { value: 'game_license', label: 'Game Key / Direct License', icon: Key01Icon, badge: 'Game Key' },
  { value: 'software_license', label: 'Software License / OS', icon: Shield01Icon, badge: 'Software' },
  { value: 'gift_card', label: 'Gift Card / Voucher', icon: GiftIcon, badge: 'Gift Card' },
  { value: 'digital_account', label: 'Digital Account Credentials', icon: UserShield01Icon, badge: 'Account' },
  { value: 'digital-product', label: 'General Digital Product', icon: PackageIcon, badge: 'Digital' },
  { value: 'other', label: 'Other Digital Service', icon: PackageIcon, badge: 'Other' },
]

const FULFILLMENT_TYPES = [
  { value: 'manual', label: 'Manual Admin Delivery', desc: 'Admin reviews order and delivers credentials or completes top-up manually' },
  { value: 'license_key', label: 'License Key (from Vault)', desc: 'Automatically or manually assigns unused license keys from protected inventory' },
  { value: 'account_credentials', label: 'Account Credentials (from Vault)', desc: 'Delivers email/password/pin account logins stored in protected inventory' },
  { value: 'api_topup', label: 'Automated API Top-Up', desc: 'Dispatches automated order to third-party game top-up provider adapter' },
  { value: 'email_delivery', label: 'Email Delivery', desc: 'Delivers redemption code or access link directly to customer email' },
  { value: 'auto_delivery', label: 'Instant Auto Delivery', desc: 'Immediately unlocks digital delivery content upon payment verification' },
  { value: 'custom', label: 'Custom Delivery Instructions', desc: 'Displays custom access guide/instructions to the customer' },
]

const blank = () => ({
  name: '',
  slug: '',
  brand: '',
  shortDescription: '',
  description: '',
  category: '',
  subcategory: '',
  productType: 'game_topup',
  fulfillmentType: 'manual',
  fulfillmentConfig: {
    provider: 'default',
    serviceCode: '',
    autoDeliverKey: false,
    customInstructions: '',
  },
  regularPrice: 0,
  salePrice: 0,
  purchasePrice: 0,
  currency: 'BDT',
  stock: 100,
  allowUnlimitedStock: false,
  lowStockThreshold: 5,
  sortOrder: 0,
  thumbnail: undefined,
  bannerImage: undefined,
  galleryImages: [],
  seo: { title: '', description: '', keywords: [] },
  featured: false,
  popular: false,
  newArrival: false,
  status: 'active',
  tags: [],
  searchKeywords: [],
  details: {},
  customFields: [],
  variants: [],
  faqs: [],
  guide: { title: '', videoUrl: '', steps: [] },
})

export default function AdminProducts() {
  const [items, setItems] = useState([])
  const [categories, setCategories] = useState([])
  const [meta, setMeta] = useState({})
  const [limit, setLimit] = useState(50)
  const [modal, setModal] = useState(false)
  const [form, setForm] = useState(blank)
  const [editing, setEditing] = useState(null)
  const [activeTab, setActiveTab] = useState('general') // 'general' | 'variants' | 'fields' | 'fulfillment' | 'media' | 'guide_faqs'
  const [stockEntryModal, setStockEntryModal] = useState({
    open: false,
    product: null,
    variantId: null,
  })
  const [filterType, setFilterType] = useState('')
  const [filterCategory, setFilterCategory] = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [saving, setSaving] = useState(false)
  const [view, setView] = useState('table')
  const [appliedQuery, setAppliedQuery] = useState('')
  const [opening, setOpening] = useState(null)
  const requestId = useRef(0)
  const editorLock = useRef(false)
  const saveLock = useRef(false)
  const reduceMotion = useReducedMotion()
  const [deleteModal, setDeleteModal] = useState({
    open: false,
    product: null,
    deleteMode: 'archive', // 'archive' | 'permanent'
    loading: false,
  })
  const { notify } = useToast()

  const load = (
    cursor = null,
    direction = 'next',
    currentLimit = limit,
    query = appliedQuery,
    cat = filterCategory,
    type = filterType,
    status = filterStatus
  ) => {
    const id = ++requestId.current
    setLoading(true)
    setLoadError('')
    const params = { limit: currentLimit }
    if (cursor) {
      params.cursor = cursor
      params.direction = direction
    }
    if (query && query.trim()) params.q = query.trim()
    if (cat && cat.trim()) params.category = cat.trim()
    if (type && type.trim()) params.productType = type.trim()
    if (status && status.trim()) params.status = status.trim()

    return Promise.all([adminGet('/products', params), adminGet('/categories')])
      .then(([p, c]) => {
        if (id !== requestId.current) return
        setItems(p.data || [])
        setMeta(p.meta || {})
        setCategories(c.data || [])
      })
      .catch((error) => {
        if (id !== requestId.current) return
        const message = apiErrorMessage(error, 'Unable to load products')
        setLoadError(message)
        notify(message, 'error')
      })
      .finally(() => { if (id === requestId.current) setLoading(false) })
  }

  // Debounce search and let the API filter the complete catalog, not just a page.
  useEffect(() => {
    const timer = setTimeout(() => setAppliedQuery(searchQuery.trim()), 300)
    return () => clearTimeout(timer)
  }, [searchQuery])

  useEffect(() => {
    load(null, 'next', limit, appliedQuery, filterCategory, filterType, filterStatus)
    return () => { requestId.current += 1 }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterCategory, filterType, filterStatus, appliedQuery, limit])

  const handleNext = (cursor) => { if (!loading && cursor) load(cursor, 'next') }
  const handlePrev = (cursor) => { if (!loading && cursor) load(cursor, 'prev') }
  const handleLimitChange = (newLimit) => setLimit(Number(newLimit))
  const handleSearchSubmit = (e) => {
    e.preventDefault()
    if (appliedQuery === searchQuery.trim()) load()
    else setAppliedQuery(searchQuery.trim())
  }
  const clearFilters = () => {
    setSearchQuery('')
    setAppliedQuery('')
    setFilterCategory('')
    setFilterType('')
    setFilterStatus('')
  }

  const handleDeleteProduct = async () => {
    if (!deleteModal.product?._id) return
    setDeleteModal((prev) => ({ ...prev, loading: true }))
    try {
      const isPermanent = deleteModal.deleteMode === 'permanent'
      const url = isPermanent
        ? `/products/${deleteModal.product._id}?permanent=true`
        : `/products/${deleteModal.product._id}`
      await adminDelete(url)
      notify(isPermanent ? 'Product permanently deleted' : 'Product archived successfully')
      setDeleteModal({ open: false, product: null, deleteMode: 'archive', loading: false })
      if (editing === deleteModal.product._id) {
        setModal(false)
      }
      load()
    } catch (err) {
      notify(apiErrorMessage(err), 'error')
      setDeleteModal((prev) => ({ ...prev, loading: false }))
    }
  }

  const openNew = () => {
    if (editorLock.current) return
    setEditing(null)
    setForm(blank())
    setActiveTab('general')
    setModal(true)
  }

  const openEdit = async (id) => {
    if (editorLock.current) return
    editorLock.current = true
    setOpening(id)
    try {
      const r = await adminGet(`/products/${id}`)
      const p = r.data
      setEditing(id)
      setForm({
        ...blank(),
        ...p,
        category: p.category?._id || p.category,
        brand: p.brand || '',
        purchasePrice: Number(p.purchasePrice ?? p.costPrice ?? 0),
        regularPrice: Number(p.regularPrice ?? 0),
        salePrice: Number(p.salePrice ?? 0),
        productType: p.productType || 'digital-product',
        fulfillmentType: p.fulfillmentType || (p.deliveryType === 'instant' ? 'license_key' : 'manual'),
        fulfillmentConfig: p.fulfillmentConfig || {
          provider: 'default',
          serviceCode: '',
          autoDeliverKey: false,
          customInstructions: '',
        },
        tags: p.tags || [],
        searchKeywords: p.searchKeywords || [],
        details: p.details || {},
        customFields: p.customFields || [],
        faqs: p.faqs || [],
        guide: p.guide || { title: '', videoUrl: '', steps: [] },
        seo: p.seo || { title: '', description: '', keywords: [] },
        bannerImage: p.bannerImage,
        thumbnail: p.thumbnail,
        variants: (p.variants || []).map((v) => {
          const reg = Number(v.regularPrice || 0)
          const sale = Number(v.salePrice || 0)
          const disc = reg > 0 && sale < reg ? Math.round(((reg - sale) / reg) * 100) : 0
          const buyCost = Number(v.purchasePrice ?? v.costPrice ?? 0)
          return {
            ...v,
            regularPrice: reg,
            salePrice: sale,
            costPrice: buyCost,
            purchasePrice: buyCost,
            discountPercent: disc,
            stock: Number(v.stock || 0),
            unlimitedStock: Boolean(v.unlimitedStock),
            region: v.region || '',
            platform: v.platform || '',
            duration: v.duration || '',
            sku: v.sku || '',
            active: v.active !== false,
          }
        }),
      })
      setActiveTab('general')
      setModal(true)
    } catch (e) {
      notify(apiErrorMessage(e), 'error')
    } finally {
      editorLock.current = false
      setOpening(null)
    }
  }

  const openDuplicate = async (id) => {
    if (editorLock.current) return
    editorLock.current = true
    setOpening(id)
    try {
      const r = await adminGet(`/products/${id}`)
      const p = r.data
      setEditing(null)
      setForm({
        ...blank(),
        ...p,
        _id: undefined,
        name: `${p.name} (Copy)`,
        slug: '',
        category: p.category?._id || p.category,
        brand: p.brand || '',
        purchasePrice: Number(p.purchasePrice ?? p.costPrice ?? 0),
        regularPrice: Number(p.regularPrice ?? 0),
        salePrice: Number(p.salePrice ?? 0),
        productType: p.productType || 'digital-product',
        fulfillmentType: p.fulfillmentType || (p.deliveryType === 'instant' ? 'license_key' : 'manual'),
        fulfillmentConfig: p.fulfillmentConfig || {
          provider: 'default',
          serviceCode: '',
          autoDeliverKey: false,
          customInstructions: '',
        },
        tags: p.tags ? [...p.tags] : [],
        searchKeywords: p.searchKeywords ? [...p.searchKeywords] : [],
        details: p.details ? { ...p.details } : {},
        customFields: p.customFields ? JSON.parse(JSON.stringify(p.customFields)) : [],
        faqs: p.faqs ? JSON.parse(JSON.stringify(p.faqs)) : [],
        guide: p.guide ? JSON.parse(JSON.stringify(p.guide)) : { title: '', videoUrl: '', steps: [] },
        seo: { title: '', description: '', keywords: [] },
        bannerImage: p.bannerImage,
        thumbnail: p.thumbnail,
        variants: (p.variants || []).map((v) => {
          const reg = Number(v.regularPrice || 0)
          const sale = Number(v.salePrice || 0)
          const disc = reg > 0 && sale < reg ? Math.round(((reg - sale) / reg) * 100) : 0
          const buyCost = Number(v.purchasePrice ?? v.costPrice ?? 0)
          return {
            ...v,
            _id: undefined,
            sku: v.sku ? `${v.sku}-COPY` : '',
            regularPrice: reg,
            salePrice: sale,
            costPrice: buyCost,
            purchasePrice: buyCost,
            discountPercent: disc,
            stock: 0,
            unlimitedStock: Boolean(v.unlimitedStock),
            region: v.region || '',
            platform: v.platform || '',
            duration: v.duration || '',
            active: v.active !== false,
          }
        }),
      })
      setActiveTab('general')
      setModal(true)
      notify(`Duplicated template from "${p.name}". Edit details and save to create copy.`, 'info')
    } catch (e) {
      notify(apiErrorMessage(e), 'error')
    } finally {
      editorLock.current = false
      setOpening(null)
    }
  }

  const exportCatalogCsv = () => {
    if (!items.length) {
      notify('No products available to export', 'error')
      return
    }

    const headers = [
      'Product Name',
      'Slug',
      'Category',
      'Brand',
      'Product Type',
      'Fulfillment Type',
      'Cost / Purchase Price (BDT)',
      'Regular Price (BDT)',
      'Sale Price (BDT)',
      'Stock Units',
      'Variants Count',
      'Status',
      'Featured',
      'Created At',
    ]

    const rows = items.map((p) => {
      const catName = typeof p.category === 'object' ? p.category?.name : (categories.find((c) => c._id === p.category)?.name || '')
      return [
        p.name || '',
        p.slug || '',
        catName || '',
        p.brand || '',
        p.productType || '',
        p.fulfillmentType || '',
        p.purchasePrice ?? p.costPrice ?? 0,
        p.regularPrice ?? 0,
        p.salePrice ?? 0,
        p.allowUnlimitedStock ? 'Unlimited' : (p.stock ?? 0),
        p.variants?.length || 0,
        p.status || '',
        p.featured ? 'Yes' : 'No',
        p.createdAt ? new Date(p.createdAt).toLocaleDateString() : '',
      ]
    })

    const csvContent = [
      headers.map((h) => `"${h.replace(/"/g, '""')}"`).join(','),
      ...rows.map((row) =>
        row.map((val) => `"${String(val ?? '').replace(/"/g, '""')}"`).join(',')
      ),
    ].join('\r\n')

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', `hexa_catalog_${new Date().toISOString().slice(0, 10)}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
    notify(`Exported ${items.length} products to CSV`, 'success')
  }

  const save = async (e) => {
    e.preventDefault()

    if (saveLock.current) return
    if (!form.name.trim()) {
      setActiveTab('general')
      notify('Product name is required', 'error')
      return
    }
    if (!form.category) {
      setActiveTab('general')
      notify('Please select a category', 'error')
      return
    }

    saveLock.current = true
    setSaving(true)
    try {
      const baseRegPrice = form.variants.length > 0
        ? Number(form.variants[0].regularPrice || 0)
        : Number(form.regularPrice || 0)
      const baseSalePrice = form.variants.length > 0
        ? Number(form.variants[0].salePrice || form.variants[0].regularPrice || 0)
        : Number(form.salePrice || form.regularPrice || 0)
      const basePurchasePrice = form.variants.length > 0
        ? Number(form.variants[0].purchasePrice ?? form.variants[0].costPrice ?? 0)
        : Number(form.purchasePrice ?? form.costPrice ?? 0)

      const payload = {
        ...form,
        name: form.name.trim(),
        brand: form.brand.trim(),
        regularPrice: baseRegPrice,
        salePrice: baseSalePrice,
        purchasePrice: basePurchasePrice,
        costPrice: basePurchasePrice,
        stock: Number(form.stock === '' ? 100 : (form.stock ?? 100)),
        lowStockThreshold: Number(form.lowStockThreshold === '' ? 5 : (form.lowStockThreshold ?? 5)),
        customFields: form.customFields || [],
        variants: (form.variants || []).map((v, idx) => {
          const vCost = Number(v.purchasePrice ?? v.costPrice ?? 0)
          return {
            name: v.name.trim(),
            sku: v.sku?.trim() || '',
            duration: v.duration?.trim() || '',
            region: v.region?.trim() || '',
            platform: v.platform?.trim() || '',
            regularPrice: Number(v.regularPrice || 0),
            salePrice: Number(v.salePrice || v.regularPrice || 0),
            costPrice: vCost,
            purchasePrice: vCost,
            stock: v.unlimitedStock ? 9999 : Number(v.stock || 0),
            unlimitedStock: Boolean(v.unlimitedStock),
            sortOrder: idx,
            active: v.active !== false,
            metadata: v.metadata || {},
          }
        }),
      }

      if (editing) await adminPut(`/products/${editing}`, payload)
      else await adminPost('/products', payload)

      notify(editing ? 'Product successfully updated' : 'Product successfully created')
      setModal(false)
      load()
    } catch (error) {
      notify(apiErrorMessage(error), 'error')
    } finally {
      saveLock.current = false
      setSaving(false)
    }
  }

  const stats = useMemo(() => ({
    total: items.length,
    active: items.filter(p => p.status === 'active').length,
    low: items.filter(p => stockInfo(p).low && p.status === 'active').length,
    featured: items.filter(p => p.featured).length,
  }), [items])
  const hasFilters = Boolean(searchQuery || filterCategory || filterType || filterStatus)
  const onStock = (product) => setStockEntryModal({ open: true, product, variantId: null })
  const onDelete = (product) => setDeleteModal({ open: true, product, deleteMode: 'archive', loading: false })
  const actions = { onStock, onDelete, onEdit: openEdit, onDuplicate: openDuplicate, opening }
  const tabs = [
    { id: 'general', label: 'Overview', desc: 'Identity & pricing', icon: Settings02Icon },
    { id: 'variants', label: 'Variants', desc: `${form.variants.length} configured`, icon: Layers01Icon },
    { id: 'fields', label: 'Customer fields', desc: `${form.customFields.length} configured`, icon: GameController01Icon },
    { id: 'fulfillment', label: 'Fulfillment', desc: 'Delivery & inventory', icon: DeliveryTruck01Icon },
    { id: 'media', label: 'Media & SEO', desc: 'Images & visibility', icon: Image01Icon },
    { id: 'guide_faqs', label: 'FAQs & guide', desc: 'Customer support', icon: HelpCircleIcon },
  ]
  const tabIndex = tabs.findIndex(t => t.id === activeTab)

  return (
    <>
      <motion.section initial={reduceMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className="min-w-0 space-y-6 pb-6 text-[var(--hexa-text)]">
        <header className="relative overflow-hidden rounded-3xl border border-[var(--hexa-border)] bg-[var(--hexa-surface)] p-5 sm:p-7">
          <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-28 h-72 w-72 rounded-full bg-violet-500/10 blur-3xl" />
          <div className="relative flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
            <div className="max-w-xl">
              <div className="mb-4 flex items-center gap-2 text-xs font-semibold text-[var(--hexa-muted)]"><span className="flex h-8 w-8 items-center justify-center rounded-xl border border-violet-500/20 bg-violet-500/10 text-violet-500"><HugeiconsIcon icon={PackageIcon} size={17} /></span> Commerce <span className="opacity-50">/</span> Catalog</div>
              <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Product catalog<span className="text-violet-500">.</span></h1>
              <p className="mt-2 text-sm leading-relaxed text-[var(--hexa-muted)]">Manage digital products, pricing, inventory and fulfillment from one workspace.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={exportCatalogCsv} disabled={loading || !!loadError || !items.length} className="hexa-btn-secondary disabled:opacity-40" title="Export the current page"><HugeiconsIcon icon={Copy01Icon} size={16} /> Export CSV</button>
              <button type="button" onClick={() => onStock(null)} disabled={loading || !!loadError} className="hexa-btn-secondary disabled:opacity-40"><HugeiconsIcon icon={Coins01Icon} size={16} /> Stock entry</button>
              <motion.button type="button" whileTap={reduceMotion ? undefined : { scale: 0.98 }} onClick={openNew} disabled={!!opening} className="hexa-btn disabled:opacity-50"><HugeiconsIcon icon={PlusSignIcon} size={18} /> Add product</motion.button>
            </div>
          </div>
        </header>

        <div>
          <div className="mb-3 flex items-center justify-between gap-3"><h2 className="text-sm font-semibold">Catalog overview</h2><span className="text-xs text-[var(--hexa-muted)]">Current page only</span></div>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <Metric label="Products" value={stats.total} icon={PackageIcon} note="Items on this page" loading={loading || !!loadError} />
            <Metric label="Active listings" value={stats.active} icon={Shield01Icon} note="Active on this page" loading={loading || !!loadError} tone="emerald" />
            <Metric label="Low stock" value={stats.low} icon={Layers01Icon} note="Active · at or below threshold" loading={loading || !!loadError} tone="amber" />
            <Metric label="Featured" value={stats.featured} icon={GiftIcon} note="Marked for promotion" loading={loading || !!loadError} tone="violet" />
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-[var(--hexa-border)] bg-[var(--hexa-surface)]" aria-busy={loading}>
          <div className="space-y-4 border-b border-[var(--hexa-border)] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><h2 className="text-base font-semibold tracking-tight">All products</h2><p aria-live="polite" className="mt-1 text-xs text-[var(--hexa-muted)]">{loading ? 'Loading catalog…' : loadError ? 'Unable to load catalog' : `${items.length} products on this page`}{opening ? ' · Opening editor…' : ''}</p></div>
              <div className="hidden items-center gap-1 rounded-xl border border-[var(--hexa-border)] p-1 md:flex" aria-label="Catalog view">
                {[{ id: 'table', label: 'Table', icon: Layers01Icon }, { id: 'grid', label: 'Cards', icon: PackageIcon }].map(v => <button key={v.id} type="button" aria-pressed={view === v.id} onClick={() => setView(v.id)} className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${view === v.id ? 'bg-violet-500/10 text-violet-500' : 'text-[var(--hexa-muted)] hover:text-[var(--hexa-text)]'}`}><HugeiconsIcon icon={v.icon} size={15} />{v.label}</button>)}
              </div>
            </div>
            <div className="flex flex-col gap-2.5 xl:flex-row xl:items-center">
              <form onSubmit={handleSearchSubmit} className="relative min-w-0 flex-1">
                <HugeiconsIcon icon={Search01Icon} size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--hexa-muted)]" />
                <input aria-label="Search products" className="hexa-input !pl-10 !pr-16" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} placeholder="Search products…" />
                {searchQuery && <button type="button" onClick={() => { setSearchQuery(''); setAppliedQuery('') }} className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[var(--hexa-muted)] hover:text-[var(--hexa-text)]" aria-label="Clear search">Clear</button>}
              </form>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 xl:flex xl:items-center">
                <select aria-label="Filter category" className="hexa-input xl:!w-40" value={filterCategory} onChange={e => setFilterCategory(e.target.value)}><option value="">All categories</option>{categories.filter(c => c.status !== 'archived').map(c => <option key={c._id} value={c._id}>{c.name}</option>)}</select>
                <select aria-label="Filter product type" className="hexa-input xl:!w-44" value={filterType} onChange={e => setFilterType(e.target.value)}><option value="">All types</option>{PRODUCT_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}</select>
                <select aria-label="Filter status" className="hexa-input xl:!w-36" value={filterStatus} onChange={e => setFilterStatus(e.target.value)}><option value="">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option><option value="archived">Archived</option></select>
              </div>
              {hasFilters && <button type="button" onClick={clearFilters} className="shrink-0 self-start rounded-lg px-2 py-2 text-xs font-semibold text-violet-500 hover:bg-violet-500/10 xl:self-auto">Reset filters</button>}
            </div>
          </div>

          {loadError ? <CatalogEmpty icon={HelpCircleIcon} title="Could not load products" description={loadError} button="Try again" onClick={() => load()} /> : loading ? <CatalogSkeleton view={view} /> : !items.length ? <CatalogEmpty icon={PackageIcon} title={hasFilters ? 'No matching products' : 'Your catalog is empty'} description={hasFilters ? 'Try a different search or reset the selected filters.' : 'Create your first digital product to start building your catalog.'} button={hasFilters ? 'Reset filters' : 'Add product'} onClick={hasFilters ? clearFilters : openNew} /> : (
            <motion.div initial={reduceMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.18 }}>
              {view === 'table' && <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[1020px] text-left text-sm">
                  <thead className="border-b border-[var(--hexa-border)] bg-[var(--hexa-card)] text-[11px] font-medium uppercase tracking-wide text-[var(--hexa-muted)]"><tr>{['Product / service', 'Category & type', 'Plans', 'Pricing & profit', 'Inventory', 'Status', 'Actions'].map(h => <th scope="col" key={h} className="px-4 py-3.5 font-semibold">{h}</th>)}</tr></thead>
                  <tbody className="divide-y divide-[var(--hexa-border)]">
                    {items.map(p => <tr key={p._id} className="group transition-colors hover:bg-violet-500/[0.035]">
                      <td className="px-4 py-4"><ProductIdentity product={p} onEdit={openEdit} disabled={!!opening} /></td>
                      <td className="px-4 py-4"><CategoryType product={p} categories={categories} /></td>
                      <td className="px-4 py-4"><PlanInfo product={p} /></td>
                      <td className="px-4 py-4"><PriceInfo product={p} /></td>
                      <td className="px-4 py-4"><InventoryInfo product={p} /></td>
                      <td className="px-4 py-4"><StatusBadge value={p.status} /></td>
                      <td className="px-4 py-4"><ProductActions product={p} {...actions} /></td>
                    </tr>)}
                  </tbody>
                </table>
              </div>}
              <div className={`${view === 'table' ? 'md:hidden' : ''} grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 2xl:grid-cols-3`}>
                {items.map(p => <article key={p._id} className="flex min-w-0 flex-col gap-4 rounded-2xl border border-[var(--hexa-border)] bg-[var(--hexa-card)] p-4 transition-colors hover:border-violet-500/40">
                  <div className="flex items-start justify-between gap-2"><ProductIdentity product={p} onEdit={openEdit} disabled={!!opening} /><StatusBadge value={p.status} /></div>
                  <div className="flex items-start justify-between gap-3"><CategoryType product={p} categories={categories} /><PlanInfo product={p} /></div>
                  <div className="grid grid-cols-2 gap-3 border-t border-[var(--hexa-border)] pt-3"><div><p className="mb-1 text-[11px] text-[var(--hexa-muted)]">Pricing</p><PriceInfo product={p} /></div><div><p className="mb-1 text-[11px] text-[var(--hexa-muted)]">Inventory</p><InventoryInfo product={p} /></div></div>
                  <div className="mt-auto flex items-center justify-between gap-2 border-t border-[var(--hexa-border)] pt-3"><span className="text-xs text-[var(--hexa-muted)]">Manage product</span><ProductActions product={p} {...actions} /></div>
                </article>)}
              </div>
            </motion.div>
          )}
          {!loadError && <div className="border-t border-[var(--hexa-border)]"><AdminCursorPagination meta={meta} onNext={handleNext} onPrev={handlePrev} limit={limit} onLimitChange={handleLimitChange} loading={loading} pageSizeOptions={[15, 30, 50, 100]} /></div>}
        </div>
      </motion.section>

      {/* Main Product Add/Edit Modal with Tabs */}
      <Modal
        open={modal}
        onClose={() => !saving && setModal(false)}
        title={editing ? `Edit Product: ${form.name || 'Product'}` : 'Create New Digital Product'}
        maxWidth="max-w-6xl"
      >
        <form onSubmit={save} className="space-y-5">
          <div className="rounded-2xl border border-[var(--hexa-border)] bg-[var(--hexa-surface)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3"><ProductThumbnail product={form} /><div><p className="text-xs font-medium text-violet-500">{editing ? 'Editing catalog item' : 'New catalog item'}</p><h3 className="mt-0.5 text-sm font-semibold text-[var(--hexa-text)]">{form.name || 'Untitled product'}</h3></div></div>
              <div className="text-right"><p className="text-xs font-semibold text-[var(--hexa-text)]">Section {tabIndex + 1} of {tabs.length}</p><p className="mt-0.5 text-xs text-[var(--hexa-muted)]">{tabs[tabIndex]?.desc}</p></div>
            </div>
            <div className="mt-4 flex gap-1.5" aria-hidden="true">{tabs.map((t,i) => <div key={t.id} className={`h-1 flex-1 rounded-full transition-colors ${i === tabIndex ? 'bg-violet-500' : 'bg-[var(--hexa-border)]'}`} />)}</div>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6" aria-label="Product editor sections">
            {tabs.map(tab => <button key={tab.id} type="button" aria-pressed={activeTab === tab.id} disabled={saving} onClick={() => setActiveTab(tab.id)} className={`relative flex min-w-0 flex-col items-start gap-1 rounded-xl border p-3 text-left transition-colors disabled:opacity-50 ${activeTab === tab.id ? 'border-violet-500/50 bg-violet-500/10 text-violet-500' : 'border-[var(--hexa-border)] text-[var(--hexa-muted)] hover:border-violet-500/30 hover:text-[var(--hexa-text)]'}`}><HugeiconsIcon icon={tab.icon} size={18} /><span className="text-xs font-semibold">{tab.label}</span><span className="text-[10px] leading-tight text-[var(--hexa-muted)]">{tab.desc}</span></button>)}
          </div>
          <fieldset disabled={saving} className="min-w-0 border-0 p-0 disabled:opacity-75">
          <motion.div key={activeTab} initial={reduceMotion ? false : { opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }} className="rounded-2xl border border-[var(--hexa-border)] bg-[var(--hexa-surface)] p-4 sm:p-5">
            <div className="mb-5 border-b border-[var(--hexa-border)] pb-4"><h3 className="text-base font-semibold text-[var(--hexa-text)]">{tabs[tabIndex]?.label}</h3><p className="mt-1 text-xs text-[var(--hexa-muted)]">{tabs[tabIndex]?.desc}</p></div>
          {/* TAB 1: General Info */}
          {activeTab === 'general' && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Product name *">
                  <input
                    required
                    className="hexa-input !text-sm"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                </Field>

                <Field label="Category *">
                  <select
                    required
                    className="hexa-input !text-sm"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                  >
                    <option value="">Select category</option>
                    {categories
                      .filter((c) => c.status !== 'archived')
                      .map((c) => (
                        <option key={c._id} value={c._id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </Field>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Product Type *">
                  <select
                    className="hexa-input !text-sm"
                    value={form.productType}
                    onChange={(e) => setForm({ ...form, productType: e.target.value })}
                  >
                    {PRODUCT_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field label="Brand">
                  <input
                    className="hexa-input !text-sm"
                    value={form.brand}
                    onChange={(e) => setForm({ ...form, brand: e.target.value })}
                  />
                </Field>

                <Field label="Status">
                  <select
                    className="hexa-input !text-sm"
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                  >
                    {['active', 'inactive', 'archived'].map((v) => (
                      <option key={v} value={v}>
                        {v.charAt(0).toUpperCase() + v.slice(1)}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="URL slug (optional)">
                  <input
                    className="hexa-input !text-sm"
                    value={form.slug}
                    onChange={(e) => setForm({ ...form, slug: e.target.value })}
                    placeholder="Auto-generated if empty"
                  />
                </Field>

                <Field label="Sort order">
                  <input
                    type="number"
                    min="0"
                    className="hexa-input !text-sm"
                    value={form.sortOrder}
                    onChange={(e) => setForm({ ...form, sortOrder: Number(e.target.value) })}
                  />
                </Field>
              </div>

              <Field label="Short description">
                <input
                  className="hexa-input !text-sm"
                  value={form.shortDescription}
                  onChange={(e) => setForm({ ...form, shortDescription: e.target.value })}
                />
              </Field>

              {/* Base Pricing, Purchase Cost & Profit Margin */}
              <div className="rounded-2xl border border-[var(--hexa-border)] bg-[var(--hexa-card)] p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-500/20 text-violet-500">
                      <HugeiconsIcon icon={Coins01Icon} size={15} />
                    </span>
                    <div>
                      <h4 className="text-xs font-bold text-[var(--hexa-text)]">Base pricing & margin</h4>
                      <p className="text-[11px] text-[var(--hexa-muted)]">Pricing for products without variants.</p>
                    </div>
                  </div>
                  {Number(form.salePrice || form.regularPrice || 0) > 0 && (
                    <div className="flex items-center gap-2">
                      <span className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border ${
                        Number(form.salePrice || form.regularPrice || 0) - Number(form.purchasePrice || 0) >= 0
                          ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20'
                          : 'text-rose-400 bg-rose-500/10 border-rose-500/20'
                      }`}>
                        Est. Profit: {Number(form.salePrice || form.regularPrice || 0) - Number(form.purchasePrice || 0) >= 0 ? '+' : ''}৳{(Number(form.salePrice || form.regularPrice || 0) - Number(form.purchasePrice || 0)).toLocaleString()}
                        {' '}({Math.round(((Number(form.salePrice || form.regularPrice || 0) - Number(form.purchasePrice || 0)) / Math.max(1, Number(form.salePrice || form.regularPrice || 0))) * 100)}% margin)
                      </span>
                    </div>
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-3 pt-1">
                  <Field label="Purchase cost (৳)">
                    <input
                      type="number"
                      min="0"
                      step="any"
                      className="hexa-input !text-sm"
                      value={form.purchasePrice}
                      onChange={(e) => setForm({ ...form, purchasePrice: Number(e.target.value) })}
                    />
                  </Field>

                  <Field label="Regular price (৳)">
                    <input
                      type="number"
                      min="0"
                      step="any"
                      className="hexa-input !text-sm"
                      value={form.regularPrice}
                      onChange={(e) => setForm({ ...form, regularPrice: Number(e.target.value) })}
                    />
                  </Field>

                  <Field label="Sale price (৳)">
                    <input
                      type="number"
                      min="0"
                      step="any"
                      className="hexa-input !text-sm font-semibold"
                      value={form.salePrice}
                      onChange={(e) => setForm({ ...form, salePrice: Number(e.target.value) })}
                    />
                  </Field>
                </div>

                {form.variants?.length > 0 && (
                  <p className="text-[11px] text-amber-400/90 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-1.5 flex items-center gap-1.5">
                    💡 This product currently has {form.variants.length} variant(s). You can set individual purchase costs and selling prices in <strong>Tab 2 (Variants & Pricing)</strong>.
                  </p>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-3 pt-2">
                <label className="flex items-center gap-2.5 rounded-xl border border-[var(--hexa-border)] p-3 text-xs font-semibold cursor-pointer transition hover:border-violet-500/30">
                  <input
                    type="checkbox"
                    className="accent-violet-600 rounded"
                    checked={form.featured}
                    onChange={(e) => setForm({ ...form, featured: e.target.checked })}
                  />
                  <span>Show as Featured on Home</span>
                </label>
                <label className="flex items-center gap-2.5 rounded-xl border border-[var(--hexa-border)] p-3 text-xs font-semibold cursor-pointer transition hover:border-violet-500/30">
                  <input
                    type="checkbox"
                    className="accent-violet-600 rounded"
                    checked={form.popular}
                    onChange={(e) => setForm({ ...form, popular: e.target.checked })}
                  />
                  <span>Mark as Popular / Bestseller</span>
                </label>
                <label className="flex items-center gap-2.5 rounded-xl border border-[var(--hexa-border)] p-3 text-xs font-semibold cursor-pointer transition hover:border-violet-500/30">
                  <input
                    type="checkbox"
                    className="accent-violet-600 rounded"
                    checked={form.newArrival}
                    onChange={(e) => setForm({ ...form, newArrival: e.target.checked })}
                  />
                  <span>Mark as New Arrival</span>
                </label>
              </div>
            </div>
          )}

          {/* TAB 2: Variants & Packages */}
          {activeTab === 'variants' && (
            <VariantManager
              variants={form.variants}
              onChange={(variants) => setForm({ ...form, variants })}
            />
          )}

          {/* TAB 3: Customer Input Fields */}
          {activeTab === 'fields' && (
            <DynamicFieldBuilder
              fields={form.customFields}
              onChange={(customFields) => setForm({ ...form, customFields })}
            />
          )}

          {/* TAB 4: Fulfillment & Stock */}
          {activeTab === 'fulfillment' && (
            <div className="space-y-5">
              <div>
                <h3 className="text-sm font-bold text-[var(--hexa-text)]">Fulfillment & Delivery Method</h3>
                <p className="text-xs text-[var(--hexa-muted)] mt-0.5">
                  Choose how orders for this product will be fulfilled once the customer completes payment.
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {FULFILLMENT_TYPES.map((f) => (
                  <label
                    key={f.value}
                    className={`flex items-start gap-3 rounded-2xl border p-4 cursor-pointer transition ${
                      form.fulfillmentType === f.value
                        ? 'border-violet-500 bg-violet-500/10 text-white shadow-sm'
                        : 'border-[var(--hexa-border)] bg-[var(--hexa-card)] text-[var(--hexa-muted)] hover:border-violet-500/30'
                    }`}
                  >
                    <input
                      type="radio"
                      name="fulfillmentType"
                      className="accent-violet-600 mt-1"
                      checked={form.fulfillmentType === f.value}
                      onChange={() => setForm({ ...form, fulfillmentType: f.value })}
                    />
                    <div>
                      <p className="text-xs font-bold text-[var(--hexa-text)]">{f.label}</p>
                      <p className="text-[11px] text-[var(--hexa-muted)] mt-0.5">{f.desc}</p>
                    </div>
                  </label>
                ))}
              </div>

              {/* Provider Config for API Top-Up */}
              {form.fulfillmentType === 'api_topup' && (
                <div className="rounded-2xl border border-violet-500/30 bg-violet-500/[0.04] p-4 space-y-3">
                  <h4 className="text-xs font-bold text-violet-500">Third-Party API Top-Up Adapter Settings</h4>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Provider Adapter">
                      <select
                        className="hexa-input !text-sm"
                        value={form.fulfillmentConfig?.provider || 'default'}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            fulfillmentConfig: { ...form.fulfillmentConfig, provider: e.target.value },
                          })
                        }
                      >
                        <option value="default">Default / Mock Adapter (Simulated)</option>
                        <option value="unipin">UniPin API Adapter</option>
                        <option value="smileone">SmileOne API Adapter</option>
                        <option value="lapakgaming">Lapakgaming API Adapter</option>
                      </select>
                    </Field>
                    <Field label="Service code / SKU">
                      <input
                        className="hexa-input !text-sm"
                        value={form.fulfillmentConfig?.serviceCode || ''}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            fulfillmentConfig: { ...form.fulfillmentConfig, serviceCode: e.target.value },
                          })
                        }
                      />
                    </Field>
                  </div>
                </div>
              )}

              {/* License Key Auto-Delivery Settings */}
              {form.fulfillmentType === 'license_key' && (
                <div className="rounded-2xl border border-[var(--hexa-border)] bg-[var(--hexa-surface)]/60 p-4">
                  <label className="flex items-center gap-2.5 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      className="accent-violet-600 rounded"
                      checked={Boolean(form.fulfillmentConfig?.autoDeliverKey)}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          fulfillmentConfig: { ...form.fulfillmentConfig, autoDeliverKey: e.target.checked },
                        })
                      }
                    />
                    <span>Automatically allocate and unlock available license key when payment is verified</span>
                  </label>
                  <p className="text-[11px] text-[var(--hexa-muted)] mt-1 ml-6">
                    If unchecked, admin manually clicks &ldquo;Deliver Key&rdquo; in the order inspection modal.
                  </p>
                </div>
              )}

              <Field label="Delivery instructions">
                <textarea
                  rows={3}
                  className="hexa-input !text-sm"
                  value={form.fulfillmentConfig?.customInstructions || ''}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      fulfillmentConfig: { ...form.fulfillmentConfig, customInstructions: e.target.value },
                    })
                  }
                />
              </Field>

              {/* Stock Management Settings */}
              <label className="flex items-center gap-3 rounded-xl border border-[var(--hexa-border)] bg-[var(--hexa-card)] p-4 text-sm cursor-pointer">
                <input type="checkbox" className="accent-violet-600" checked={Boolean(form.allowUnlimitedStock)} onChange={e => setForm({ ...form, allowUnlimitedStock: e.target.checked })} />
                <span><span className="block font-semibold">Unlimited base stock</span><span className="block text-xs text-[var(--hexa-muted)]">Use for products without a finite inventory. Variants retain their own stock settings.</span></span>
              </label>
              <div className="grid gap-4 sm:grid-cols-2 border-t border-[var(--hexa-border)] pt-4">
                <Field label="Base stock (no variants)">
                  <input
                    type="number"
                    min="0"
                    className="hexa-input !text-sm"
                    disabled={form.allowUnlimitedStock}
                    value={form.stock}
                    onChange={(e) => setForm({ ...form, stock: e.target.value })}
                  />
                </Field>

                <Field label="Low stock threshold">
                  <input
                    type="number"
                    min="0"
                    className="hexa-input !text-sm"
                    value={form.lowStockThreshold}
                    onChange={(e) => setForm({ ...form, lowStockThreshold: e.target.value })}
                  />
                </Field>
              </div>
            </div>
          )}

          {/* TAB 5: Media & SEO */}
          {activeTab === 'media' && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <ImageUploader
                  folder="products"
                  value={form.thumbnail}
                  onChange={(thumbnail) => setForm({ ...form, thumbnail })}
                  label="Product Thumbnail (Square / Card)"
                />
                <ImageUploader
                  folder="products/banners"
                  value={form.bannerImage}
                  onChange={(bannerImage) => setForm({ ...form, bannerImage })}
                  label="Product Hero / Banner Image"
                />
              </div>

              <Field label="Description">
                <textarea
                  rows={4}
                  className="hexa-input !text-sm"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </Field>

              <div className="rounded-xl border border-[var(--hexa-border)] bg-[var(--hexa-surface)]/60 p-4 space-y-3">
                <h4 className="text-xs font-bold text-[var(--hexa-text)]">Search Engine Optimization (SEO)</h4>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="SEO title">
                    <input
                      className="hexa-input !text-sm"
                      value={form.seo?.title || ''}
                      onChange={(e) => setForm({ ...form, seo: { ...form.seo, title: e.target.value } })}
                    />
                  </Field>
                  <Field label="SEO description">
                    <input
                      className="hexa-input !text-sm"
                      value={form.seo?.description || ''}
                      onChange={(e) => setForm({ ...form, seo: { ...form.seo, description: e.target.value } })}
                    />
                  </Field>
                </div>
              </div>
            </div>
          )}

          {/* TAB 6: FAQs & Redemption Guide */}
          {activeTab === 'guide_faqs' && (
            <div className="space-y-6">
              {/* Presets */}
              <div className="rounded-xl border border-violet-500/20 bg-violet-500/[0.04] p-4">
                <p className="text-xs font-bold text-violet-500 mb-2">⚡ Quick Templates (Click to Auto-fill FAQs & Steps):</p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setForm({
                        ...form,
                        faqs: [
                          { question: 'How do I log in to the profile?', answer: 'Use the email and password provided in your order. Select your designated profile and enter the PIN.' },
                          { question: 'Can I change the password or email?', answer: 'No. Changing account credentials or sharing the profile will void your subscription warranty.' },
                        ],
                        guide: {
                          title: 'How to Access Your Streaming Account',
                          videoUrl: '',
                          steps: [
                            { stepNumber: 1, title: 'Check Order Deliveries', description: 'Open your HEXA order details to view assigned email, password, and profile PIN.', imageUrl: '' },
                            { stepNumber: 2, title: 'Log In on Official App / Web', description: 'Enter credentials and select only your allocated profile number/name.', imageUrl: '' },
                            { stepNumber: 3, title: 'Enjoy Streaming', description: 'Stream smoothly across your supported TV, mobile, or browser device.', imageUrl: '' },
                          ],
                        },
                      })
                      notify('Streaming template loaded!')
                    }}
                    className="rounded-lg bg-violet-500/10 border border-violet-500/30 px-3 py-1.5 text-xs font-semibold text-violet-500 hover:bg-violet-500/20"
                  >
                    + Streaming Subscription Preset
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setForm({
                        ...form,
                        faqs: [
                          { question: 'Where do I find my Player ID / Zone ID?', answer: 'Open the game, click on your avatar profile at the top left. Your User ID and Zone ID are displayed there.' },
                          { question: 'How long does top-up take?', answer: 'Delivery is typically completed in 2 to 15 minutes after payment verification.' },
                        ],
                        guide: {
                          title: 'How Game Direct Top-Up Works',
                          videoUrl: '',
                          steps: [
                            { stepNumber: 1, title: 'Provide Player ID & Zone ID', description: 'Enter your in-game User ID and Zone ID in the required customer fields above.', imageUrl: '' },
                            { stepNumber: 2, title: 'Complete Payment', description: 'Submit order with your transaction details.', imageUrl: '' },
                            { stepNumber: 3, title: 'Receive Diamonds / In-game currency', description: 'Diamonds/credits are added directly to your account. Restart game if needed.', imageUrl: '' },
                          ],
                        },
                      })
                      notify('Game top-up template loaded!')
                    }}
                    className="rounded-lg bg-violet-500/10 border border-violet-500/30 px-3 py-1.5 text-xs font-semibold text-violet-500 hover:bg-violet-500/20"
                  >
                    + Game Direct Top-up Preset
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setForm({
                        ...form,
                        faqs: [
                          { question: 'Is this genuine official license?', answer: 'Yes. All license keys are 100% genuine retail/commercial keys activated directly on official vendor software.' },
                          { question: 'How many devices can I activate?', answer: 'Unless stated otherwise in the plan, each license key is valid for 1 PC/Device.' },
                        ],
                        guide: {
                          title: 'How to Redeem Your Software License Key',
                          videoUrl: '',
                          steps: [
                            { stepNumber: 1, title: 'Download Official Software', description: 'Download installer directly from official vendor website.', imageUrl: '' },
                            { stepNumber: 2, title: 'Enter License Key', description: 'Navigate to Activation / License settings and paste your delivered 25-digit key.', imageUrl: '' },
                            { stepNumber: 3, title: 'Online Activation', description: 'Click Activate. The software will verify against official servers.', imageUrl: '' },
                          ],
                        },
                      })
                      notify('License key template loaded!')
                    }}
                    className="rounded-lg bg-violet-500/10 border border-violet-500/30 px-3 py-1.5 text-xs font-semibold text-violet-500 hover:bg-violet-500/20"
                  >
                    + Software License Preset
                  </button>
                </div>
              </div>

              {/* FAQs Manager */}
              <div className="rounded-xl border border-[var(--hexa-border)] bg-[var(--hexa-card)] p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-[var(--hexa-border)] pb-3">
                  <div>
                    <h4 className="font-bold text-sm text-[var(--hexa-text)]">Product-Specific FAQs ({form.faqs?.length || 0})</h4>
                    <p className="text-xs text-[var(--hexa-muted)]">These appear as an accordion on the product details page.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, faqs: [...(form.faqs || []), { question: '', answer: '' }] })}
                    className="hexa-btn-secondary !py-1.5 !px-3 text-xs"
                  >
                    + Add FAQ
                  </button>
                </div>

                <div className="space-y-3">
                  {(form.faqs || []).map((faq, idx) => (
                    <div key={idx} className="rounded-xl border border-[var(--hexa-border)] bg-[var(--hexa-surface)]/50 p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-violet-500">FAQ #{idx + 1}</span>
                        <button
                          type="button"
                          onClick={() => setForm({ ...form, faqs: form.faqs.filter((_, i) => i !== idx) })}
                          className="text-xs text-rose-400 hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                      <input
                        className="hexa-input !text-sm"
                        placeholder="Question"
                        value={faq.question}
                        onChange={(e) => {
                          const updated = [...form.faqs]
                          updated[idx] = { ...updated[idx], question: e.target.value }
                          setForm({ ...form, faqs: updated })
                        }}
                      />
                      <textarea
                        rows={2}
                        className="hexa-input !text-sm"
                        placeholder="Answer"
                        value={faq.answer}
                        onChange={(e) => {
                          const updated = [...form.faqs]
                          updated[idx] = { ...updated[idx], answer: e.target.value }
                          setForm({ ...form, faqs: updated })
                        }}
                      />
                    </div>
                  ))}
                  {(!form.faqs || form.faqs.length === 0) && (
                    <p className="text-xs text-[var(--hexa-muted)] text-center py-3">No FAQs added yet. Click "+ Add FAQ" or use a quick template above.</p>
                  )}
                </div>
              </div>

              {/* Step-by-Step Redemption Guide Builder */}
              <div className="rounded-xl border border-[var(--hexa-border)] bg-[var(--hexa-card)] p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-[var(--hexa-border)] pb-3">
                  <div>
                    <h4 className="font-bold text-sm text-[var(--hexa-text)]">How-To-Redeem Guide & Steps ({form.guide?.steps?.length || 0})</h4>
                    <p className="text-xs text-[var(--hexa-muted)]">Visual step-by-step instructions shown on the product page.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const currentGuide = form.guide || { title: '', videoUrl: '', steps: [] }
                      const newSteps = [...(currentGuide.steps || []), { stepNumber: (currentGuide.steps?.length || 0) + 1, title: '', description: '', imageUrl: '' }]
                      setForm({ ...form, guide: { ...currentGuide, steps: newSteps } })
                    }}
                    className="hexa-btn-secondary !py-1.5 !px-3 text-xs"
                  >
                    + Add Step
                  </button>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Guide title">
                    <input
                      className="hexa-input !text-sm"
                      value={form.guide?.title || ''}
                      onChange={(e) => setForm({ ...form, guide: { ...(form.guide || {}), title: e.target.value } })}
                    />
                  </Field>
                  <Field label="Video URL (optional)">
                    <input
                      className="hexa-input !text-sm"
                      placeholder="https://"
                      value={form.guide?.videoUrl || ''}
                      onChange={(e) => setForm({ ...form, guide: { ...(form.guide || {}), videoUrl: e.target.value } })}
                    />
                  </Field>
                </div>

                <div className="space-y-3">
                  {(form.guide?.steps || []).map((step, idx) => (
                    <div key={idx} className="rounded-xl border border-[var(--hexa-border)] bg-[var(--hexa-surface)]/50 p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-violet-500">Step {idx + 1}</span>
                        <button
                          type="button"
                          onClick={() => {
                            const updatedSteps = form.guide.steps.filter((_, i) => i !== idx).map((step, i) => ({ ...step, stepNumber: i + 1 }))
                            setForm({ ...form, guide: { ...form.guide, steps: updatedSteps } })
                          }}
                          className="text-xs text-rose-400 hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <input
                          className="hexa-input !text-sm"
                          placeholder="Step title"
                          value={step.title}
                          onChange={(e) => {
                            const steps = [...form.guide.steps]
                            steps[idx] = { ...steps[idx], title: e.target.value }
                            setForm({ ...form, guide: { ...form.guide, steps } })
                          }}
                        />
                        <input
                          className="hexa-input !text-sm"
                          placeholder="Image URL (optional)"
                          value={step.imageUrl || ''}
                          onChange={(e) => {
                            const steps = [...form.guide.steps]
                            steps[idx] = { ...steps[idx], imageUrl: e.target.value }
                            setForm({ ...form, guide: { ...form.guide, steps } })
                          }}
                        />
                      </div>
                      <textarea
                        rows={2}
                        className="hexa-input !text-sm"
                        placeholder="Instructions"
                        value={step.description}
                        onChange={(e) => {
                          const steps = [...form.guide.steps]
                          steps[idx] = { ...steps[idx], description: e.target.value }
                          setForm({ ...form, guide: { ...form.guide, steps } })
                        }}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          </motion.div>
          </fieldset>

          {/* Modal Footer Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--hexa-border)] pt-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const tabs = ['general', 'variants', 'fields', 'fulfillment', 'media', 'guide_faqs']
                  const idx = tabs.indexOf(activeTab)
                  if (idx > 0) setActiveTab(tabs[idx - 1])
                }}
                disabled={saving || activeTab === 'general'}
                className="hexa-btn-secondary !px-3 !py-2 text-xs disabled:opacity-40"
              >
                &larr; Previous Step
              </button>

              <button
                type="button"
                onClick={() => {
                  const tabs = ['general', 'variants', 'fields', 'fulfillment', 'media', 'guide_faqs']
                  const idx = tabs.indexOf(activeTab)
                  if (idx < tabs.length - 1) setActiveTab(tabs[idx + 1])
                }}
                disabled={saving || activeTab === 'guide_faqs'}
                className="hexa-btn-secondary !px-3 !py-2 text-xs disabled:opacity-40"
              >
                Next Step &rarr;
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {editing && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    setDeleteModal({
                      open: true,
                      product: { _id: editing, name: form.name, thumbnail: form.thumbnail, slug: form.slug },
                      deleteMode: 'archive',
                      loading: false,
                    })
                  }}
                  className="hexa-btn-secondary !border-rose-500/30 !bg-rose-500/10 !text-rose-400 hover:!bg-rose-500/20 mr-auto"
                >
                  <HugeiconsIcon icon={Delete02Icon} size={15} />
                  <span>Delete Product</span>
                </button>
              )}
              <button type="button" disabled={saving} onClick={() => setModal(false)} className="hexa-btn-secondary disabled:opacity-40">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="hexa-btn disabled:opacity-50">
                {saving && <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent motion-reduce:animate-none" />}
                {saving ? 'Saving…' : editing ? 'Save changes' : 'Create product'}
              </button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Delete & Archive Confirmation Modal */}
      <Modal
        open={deleteModal.open}
        onClose={() => !deleteModal.loading && setDeleteModal({ open: false, product: null, deleteMode: 'archive', loading: false })}
        title="Delete or Archive Product"
      >
        <div className="space-y-4">
          <div className="flex items-center gap-3 rounded-xl border border-[var(--hexa-border)] bg-[var(--hexa-surface)]/60 p-3">
            <ProductThumbnail product={deleteModal.product || {}} />
            <div className="min-w-0 flex-1">
              <h4 className="font-bold text-sm text-[var(--hexa-text)] truncate">
                {deleteModal.product?.name}
              </h4>
              <p className="text-xs text-[var(--hexa-muted)]">
                /{deleteModal.product?.slug || deleteModal.product?._id}
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <label
              onClick={() => setDeleteModal((prev) => ({ ...prev, deleteMode: 'archive' }))}
              className={`flex items-start gap-3 rounded-xl border p-3.5 cursor-pointer transition ${
                deleteModal.deleteMode === 'archive'
                  ? 'border-violet-500 bg-violet-500/10'
                  : 'border-[var(--hexa-border)] bg-[var(--hexa-card)] hover:border-violet-500/30'
              }`}
            >
              <input
                type="radio"
                name="deleteOption"
                checked={deleteModal.deleteMode === 'archive'}
                onChange={() => setDeleteModal((prev) => ({ ...prev, deleteMode: 'archive' }))}
                className="mt-0.5 text-purple-600 focus:ring-purple-500"
              />
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-xs text-[var(--hexa-text)]">Archive Product (Safe / Soft Delete)</span>
                  <span className="rounded-md bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-violet-500 text-[10px] font-extrabold px-1.5 py-0.5">
                    Recommended
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[var(--hexa-muted)]">
                  Hides the product from the customer store and disables future orders, while keeping existing orders, customer receipts, and subscription records completely intact.
                </p>
              </div>
            </label>

            <label
              onClick={() => setDeleteModal((prev) => ({ ...prev, deleteMode: 'permanent' }))}
              className={`flex items-start gap-3 rounded-xl border p-3.5 cursor-pointer transition ${
                deleteModal.deleteMode === 'permanent'
                  ? 'border-rose-500 bg-rose-500/10'
                  : 'border-[var(--hexa-border)] bg-[var(--hexa-card)] hover:border-rose-500/30'
              }`}
            >
              <input
                type="radio"
                name="deleteOption"
                checked={deleteModal.deleteMode === 'permanent'}
                onChange={() => setDeleteModal((prev) => ({ ...prev, deleteMode: 'permanent' }))}
                className="mt-0.5 text-rose-600 focus:ring-rose-500"
              />
              <div>
                <span className="font-bold text-xs text-rose-400">Permanently Delete</span>
                <p className="mt-0.5 text-xs text-[var(--hexa-muted)]">
                  Completely removes this product, variants, and uploaded Cloudinary images from the database. (Cannot be undone).
                </p>
              </div>
            </label>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-[var(--hexa-border)] pt-4">
            <button
              type="button"
              disabled={deleteModal.loading}
              onClick={() => setDeleteModal({ open: false, product: null, deleteMode: 'archive', loading: false })}
              className="hexa-btn-secondary cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={deleteModal.loading}
              onClick={handleDeleteProduct}
              className={
                deleteModal.deleteMode === 'permanent'
                  ? 'hexa-btn !bg-rose-600 hover:!bg-rose-500 disabled:opacity-50 cursor-pointer'
                  : 'hexa-btn disabled:opacity-50 cursor-pointer'
              }
            >
              {deleteModal.loading
                ? 'Processing...'
                : deleteModal.deleteMode === 'permanent'
                ? 'Permanently Delete Product'
                : 'Archive Product'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Stock Entry & Profit Adjustment Modal */}
      <StockEntryModal
        open={stockEntryModal.open}
        onClose={() => setStockEntryModal({ open: false, product: null, variantId: null })}
        initialProduct={stockEntryModal.product}
        initialVariantId={stockEntryModal.variantId}
        products={items}
        onSuccess={() => {
          load()
        }}
      />
    </>
  )
}

function Field({ label, children }) {
  return (
    <label className="block min-w-0 space-y-1.5">
      <span className="hexa-label !text-sm !font-medium">{label}</span>
      {children}
    </label>
  )
}

// Presentation helpers — no additional API calls or external image assets.
const numberFormat = new Intl.NumberFormat('en-BD', { maximumFractionDigits: 2 })
const formatNumber = value => numberFormat.format(Number(value) || 0)
const money = value => `৳${formatNumber(value)}`
const moneyRange = values => {
  const min = Math.min(...values)
  const max = Math.max(...values)
  return min === max ? money(min) : `${money(min)} – ${money(max)}`
}
const getType = product => PRODUCT_TYPES.find(t => t.value === (product.productType === 'game' ? 'game_topup' : product.productType)) || PRODUCT_TYPES[6]

function stockInfo(product) {
  // Preserve the backend's base stock display and threshold semantics.
  const unlimited = Boolean(product.allowUnlimitedStock)
  const quantity = Number(product.stock ?? 0)
  const threshold = Number(product.lowStockThreshold ?? 5)
  return { unlimited, quantity, low: !unlimited && quantity <= threshold }
}

function Metric({ label, value, icon, note, loading, tone = 'neutral' }) {
  const tones = {
    neutral: 'bg-[var(--hexa-card)] text-[var(--hexa-muted)]',
    emerald: 'bg-emerald-500/10 text-emerald-500',
    amber: 'bg-amber-500/10 text-amber-500',
    violet: 'bg-violet-500/10 text-violet-500',
  }
  return (
    <div className="min-w-0 rounded-2xl border border-[var(--hexa-border)] bg-[var(--hexa-surface)] p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-[var(--hexa-muted)] sm:text-sm">{label}</p>
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tones[tone]}`}><HugeiconsIcon icon={icon} size={18} /></span>
      </div>
      {loading ? <div className="mt-3 h-8 w-16 animate-pulse rounded-lg bg-[var(--hexa-border)] motion-reduce:animate-none" /> : <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums">{formatNumber(value)}</p>}
      <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--hexa-muted)]">{note}</p>
    </div>
  )
}

function ProductThumbnail({ product }) {
  const src = typeof product.thumbnail === 'string' ? product.thumbnail : product.thumbnail?.url
  return <ThumbnailImage key={src || 'no-image'} src={src} icon={getType(product).icon} />
}

function ThumbnailImage({ src, icon }) {
  const [loaded, setLoaded] = useState(false)
  const [failed, setFailed] = useState(false)
  return (
    <div className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[var(--hexa-border)] bg-[var(--hexa-card)]">
      {!src || failed ? <HugeiconsIcon icon={icon} size={22} className="text-[var(--hexa-muted)]" /> : <>
        {!loaded && <div aria-hidden="true" className="absolute inset-0 animate-pulse bg-[var(--hexa-border)] motion-reduce:animate-none" />}
        <img src={src} alt="" loading="lazy" decoding="async" onLoad={() => setLoaded(true)} onError={() => setFailed(true)} className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 motion-reduce:transition-none ${loaded ? 'opacity-100' : 'opacity-0'}`} />
      </>}
    </div>
  )
}

function ProductIdentity({ product, onEdit, disabled }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <ProductThumbnail product={product} />
      <div className="min-w-0 max-w-[230px]">
        <button type="button" disabled={disabled} onClick={() => onEdit(product._id)} title={product.name} className="block max-w-full truncate text-left text-sm font-semibold text-[var(--hexa-text)] transition-colors hover:text-violet-500 disabled:cursor-wait">{product.name || 'Untitled product'}</button>
        <p title={[product.brand, product.slug && `/${product.slug}`].filter(Boolean).join(' · ')} className="mt-1 truncate text-xs text-[var(--hexa-muted)]">{[product.brand, product.slug && `/${product.slug}`].filter(Boolean).join(' · ') || 'No brand or slug'}</p>
        {product.featured && <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-medium text-violet-500"><HugeiconsIcon icon={GiftIcon} size={11} /> Featured</span>}
      </div>
    </div>
  )
}

function CategoryType({ product, categories }) {
  const type = getType(product)
  const category = product.category?.name || categories.find(c => c._id === (product.category?._id || product.category))?.name || 'Uncategorized'
  return <div className="min-w-0 space-y-1.5"><p className="max-w-[160px] truncate text-xs font-medium text-[var(--hexa-text)]" title={category}>{category}</p><span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--hexa-border)] px-2 py-1 text-[11px] font-medium text-[var(--hexa-muted)]"><HugeiconsIcon icon={type.icon} size={13} />{type.badge}</span></div>
}

function PlanInfo({ product }) {
  const variants = product.variants?.length || 0
  const fields = product.customFields?.length || 0
  return <div className="shrink-0"><p className="text-xs font-semibold text-[var(--hexa-text)]">{variants ? `${variants} ${variants === 1 ? 'variant' : 'variants'}` : 'Single product'}</p><p className="mt-1 text-[11px] text-[var(--hexa-muted)]">{fields} customer {fields === 1 ? 'field' : 'fields'}</p></div>
}

function PriceInfo({ product }) {
  const plans = product.variants?.length ? product.variants : [product]
  const prices = plans.map(v => Number(v.salePrice || v.regularPrice || 0))
  const costs = plans.map(v => Number(v.purchasePrice ?? v.costPrice ?? 0))
  // Calculate profit using each plan's own price/cost pair, not unrelated minima.
  const known = plans.map((v, i) => ({ price: prices[i], cost: costs[i] })).filter(v => v.cost > 0)
  const profits = known.map(v => v.price - v.cost)
  const margins = known.filter(v => v.price > 0).map(v => Math.round((v.price - v.cost) / v.price * 100))
  const worst = profits.length ? Math.min(...profits) : 0
  const margin = margins.length ? (Math.min(...margins) === Math.max(...margins) ? `${margins[0]}%` : `${Math.min(...margins)}–${Math.max(...margins)}%`) : ''
  return (
    <div className="space-y-1 tabular-nums">
      <p className="text-sm font-semibold leading-tight text-[var(--hexa-text)]">{moneyRange(prices)}</p>
      {known.length ? <>
        <p className="text-[11px] text-[var(--hexa-muted)]">Cost: {moneyRange(known.map(v => v.cost))}</p>
        <p className={`text-[11px] font-medium ${worst < 0 ? 'text-rose-500' : 'text-emerald-500'}`}>Profit: {moneyRange(profits)}{margin && ` · ${margin}`}</p>
        {known.length !== costs.length && <p className="text-[10px] text-[var(--hexa-muted)]">Some costs not set</p>}
      </> : <p className="text-[11px] text-[var(--hexa-muted)]">Cost not set</p>}
    </div>
  )
}

function InventoryInfo({ product }) {
  const stock = stockInfo(product)
  const tone = stock.unlimited ? 'bg-sky-500' : stock.low ? 'bg-amber-500' : 'bg-emerald-500'
  return <div className="space-y-1.5"><p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--hexa-text)]"><span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${tone}`} />{stock.unlimited ? 'Unlimited' : `${formatNumber(stock.quantity)} units`}</p><div><StatusBadge value={product.stockStatus || (stock.unlimited ? 'in_stock' : stock.quantity <= 0 ? 'out_of_stock' : stock.low ? 'low_stock' : 'in_stock')} /></div></div>
}

function ProductActions({ product, onStock, onEdit, onDuplicate, onDelete, opening }) {
  const buttons = [
    ...(!product.allowUnlimitedStock ? [{ label: 'Stock entry', icon: Coins01Icon, action: onStock, tone: 'hover:bg-emerald-500/10 hover:text-emerald-500' }] : []),
    { label: 'Edit product', icon: Edit02Icon, action: p => onEdit(p._id), tone: 'hover:bg-violet-500/10 hover:text-violet-500' },
    { label: 'Duplicate product', icon: Copy01Icon, action: p => onDuplicate(p._id), tone: 'hover:bg-violet-500/10 hover:text-violet-500' },
    { label: 'Archive or delete', icon: Delete02Icon, action: onDelete, tone: 'hover:bg-rose-500/10 hover:text-rose-500' },
  ]
  return <div className="flex shrink-0 items-center gap-1">{buttons.map(b => <button key={b.label} type="button" title={b.label} aria-label={`${b.label}: ${product.name || 'product'}`} disabled={Boolean(opening)} onClick={() => b.action(product)} className={`inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--hexa-muted)] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-500 disabled:opacity-40 ${b.tone}`}><HugeiconsIcon icon={b.icon} size={16} /></button>)}</div>
}

function CatalogEmpty({ icon, title, description, button, onClick }) {
  return <div className="flex min-h-[280px] flex-col items-center justify-center gap-3 px-5 py-12 text-center"><div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--hexa-border)] bg-[var(--hexa-card)] text-violet-500"><HugeiconsIcon icon={icon} size={25} /></div><div><h3 className="text-base font-semibold text-[var(--hexa-text)]">{title}</h3><p className="mt-1 max-w-sm text-sm leading-relaxed text-[var(--hexa-muted)]">{description}</p></div><button type="button" onClick={onClick} className="hexa-btn-secondary mt-1">{button}</button></div>
}

function CatalogSkeleton({ view }) {
  const skeleton = 'rounded-md bg-[var(--hexa-border)]'
  return <div role="status" aria-label="Loading products" className="animate-pulse motion-reduce:animate-none">
    {view === 'table' && <div className="hidden overflow-hidden md:block"><div className="grid min-w-[1020px] grid-cols-7 gap-5 border-b border-[var(--hexa-border)] bg-[var(--hexa-card)] px-4 py-4">{Array.from({ length: 7 }, (_, i) => <div key={i} className={`${skeleton} h-3 w-20`} />)}</div>{Array.from({ length: 6 }, (_, i) => <div key={i} className="grid min-w-[1020px] grid-cols-7 items-center gap-5 border-b border-[var(--hexa-border)] px-4 py-4 last:border-b-0"><div className="flex items-center gap-2"><div className={`${skeleton} h-12 w-12 shrink-0 rounded-xl`} /><div className="flex-1 space-y-2"><div className={`${skeleton} h-3 w-full`} /><div className={`${skeleton} h-2 w-2/3`} /></div></div>{Array.from({ length: 6 }, (_, j) => <div key={j} className="space-y-2"><div className={`${skeleton} h-3 w-3/4`} /><div className={`${skeleton} h-2 w-1/2`} /></div>)}</div>)}</div>}
    <div className={`${view === 'table' ? 'md:hidden' : ''} grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 2xl:grid-cols-3`}>{Array.from({ length: 6 }, (_, i) => <div key={i} className="space-y-4 rounded-2xl border border-[var(--hexa-border)] p-4"><div className="flex items-center gap-3"><div className={`${skeleton} h-12 w-12 rounded-xl`} /><div className="flex-1 space-y-2"><div className={`${skeleton} h-3 w-2/3`} /><div className={`${skeleton} h-2 w-1/2`} /></div></div><div className={`${skeleton} h-3 w-1/2`} /><div className={`${skeleton} h-12 w-full`} /><div className={`${skeleton} h-3 w-1/3`} /></div>)}</div>
    <span className="sr-only">Loading catalog…</span>
  </div>
}
