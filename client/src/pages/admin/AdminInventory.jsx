import { useEffect, useMemo, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  Coins01Icon, Key01Icon, PackageIcon, PlusSignIcon,
  Shield01Icon, Store01Icon, UserCircleIcon,
} from '@hugeicons/core-free-icons'
import { adminGet, adminPost } from '../../api/admin.api'
import { apiErrorMessage } from '../../api/client'
import { useToast } from '../../contexts/ToastContext'
import AdminPageHeader from '../../components/AdminPageHeader'
import Modal from '../../components/Modal'
import StatusBadge from '../../components/StatusBadge'
import AdminCursorPagination from '../../components/AdminCursorPagination'
import StockEntryModal from '../../components/StockEntryModal'

const initialStockForm = { productId: '', variantId: '', quantity: 1, reason: 'Manual adjustment' }
const initialCredentialForm = {
  productId: '', variantId: '', previewLabel: '', expiresAt: '', credType: 'account',
  email: '', password: '', pin: '', licenseKey: '', instructions: '', customText: '', url: '',
}
const initialBulkForm = {
  productId: '', variantId: '', itemType: 'license_key', previewPrefix: '', rawLines: '', expiresAt: '', instructions: '',
}
const closedStock = { open: false, product: null, variantId: null }
const credentialTypes = [
  { id: 'account', label: 'Account', icon: UserCircleIcon },
  { id: 'license', label: 'License key', icon: Key01Icon },
  { id: 'custom', label: 'Custom', icon: Shield01Icon },
]
const pageSizes = [15, 25, 50, 100]
const surface = 'rounded-2xl border border-[var(--hexa-border)] bg-[var(--hexa-card)]'
const inputClass = 'hexa-input !w-full !min-h-[42px] !rounded-xl !text-sm focus-visible:!outline-none focus-visible:!ring-2 focus-visible:!ring-purple-500/40 disabled:opacity-60'
const buttonBase = 'inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500/60 disabled:cursor-not-allowed disabled:opacity-50'
const secondary = `${buttonBase} border border-[var(--hexa-border)] bg-[var(--hexa-surface)] text-[var(--hexa-text)] hover:border-purple-500/50`
const primary = `${buttonBase} bg-violet-600 text-white shadow-sm shadow-violet-600/15 hover:bg-violet-500`
const fmt = (v) => v == null || v === '' || !Number.isFinite(Number(v)) ? '—' : Number(v).toLocaleString('en-BD', { maximumFractionDigits: 2 })
const dateText = (value, time = false) => {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', ...(time ? { hour: '2-digit', minute: '2-digit' } : {}) }).format(date)
}
const splitLines = (text) => text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
const eligibleProduct = (p) => p.status !== 'archived' && p.productType !== 'bundle' && p.type !== 'bundle' && p.isBundle !== true
const productIdOf = (row) => row.product?._id || row.productId?._id || row.productId || row.product
const variantIdOf = (row) => row.variantId?._id || row.variantId || row.variant?._id

// Each table has independent loading, errors, and cursor navigation.
export default function AdminInventory() {
  const [products, setProducts] = useState([])
  const [items, setItems] = useState([])
  const [itemsMeta, setItemsMeta] = useState({})
  const [itemsLimit, setItemsLimit] = useState(25)
  const [history, setHistory] = useState([])
  const [historyMeta, setHistoryMeta] = useState({})
  const [historyLimit, setHistoryLimit] = useState(25)
  const [itemsLoading, setItemsLoading] = useState(true)
  const [historyLoading, setHistoryLoading] = useState(true)
  const [productsLoading, setProductsLoading] = useState(true)
  const [itemsError, setItemsError] = useState('')
  const [historyError, setHistoryError] = useState('')
  const [productsError, setProductsError] = useState('')
  const [activeView, setActiveView] = useState('vault')
  const [vaultQuery, setVaultQuery] = useState('')
  const [vaultStatus, setVaultStatus] = useState('')
  const [historyQuery, setHistoryQuery] = useState('')
  const [stockOpen, setStockOpen] = useState(false)
  const [credOpen, setCredOpen] = useState(false)
  const [bulkOpen, setBulkOpen] = useState(false)
  const [stockEntryModal, setStockEntryModal] = useState(closedStock)
  const [stockForm, setStockForm] = useState(initialStockForm)
  const [cred, setCred] = useState(initialCredentialForm)
  const [bulkForm, setBulkForm] = useState(initialBulkForm)
  const [showPassword, setShowPassword] = useState(false)
  const [saving, setSaving] = useState(false)
  const requests = useRef({ items: 0, history: 0, products: 0 })
  const submitting = useRef(false)
  const reduceMotion = useReducedMotion()
  const { notify } = useToast()

  const loadItems = async (cursor = null, direction = 'next', currentLimit = itemsLimit) => {
    const request = ++requests.current.items
    setItemsLoading(true)
    setItemsError('')
    try {
      const result = await adminGet('/inventory/items', { limit: currentLimit, ...(cursor ? { cursor, direction } : {}) })
      if (request !== requests.current.items) return
      setItems(result.data || [])
      setItemsMeta(result.meta || {})
    } catch (error) {
      if (request !== requests.current.items) return
      setItemsError(apiErrorMessage(error, 'Unable to load inventory'))
    } finally {
      if (request === requests.current.items) setItemsLoading(false)
    }
  }
  const loadHistory = async (cursor = null, direction = 'next', currentLimit = historyLimit) => {
    const request = ++requests.current.history
    setHistoryLoading(true)
    setHistoryError('')
    try {
      const result = await adminGet('/inventory/history', { limit: currentLimit, ...(cursor ? { cursor, direction } : {}) })
      if (request !== requests.current.history) return
      setHistory(result.data || [])
      setHistoryMeta(result.meta || {})
    } catch (error) {
      if (request !== requests.current.history) return
      setHistoryError(apiErrorMessage(error, 'Unable to load stock movements'))
    } finally {
      if (request === requests.current.history) setHistoryLoading(false)
    }
  }
  const loadProducts = async () => {
    const request = ++requests.current.products
    setProductsLoading(true)
    setProductsError('')
    try {
      const result = await adminGet('/products', { limit: 100 })
      if (request === requests.current.products) setProducts(result.data || [])
    } catch (error) {
      if (request === requests.current.products) setProductsError(apiErrorMessage(error, 'Unable to load products'))
    } finally {
      if (request === requests.current.products) setProductsLoading(false)
    }
  }
  const load = () => Promise.all([loadProducts(), loadItems(), loadHistory()])
  useEffect(() => {
    load()
    return () => { requests.current.items++; requests.current.history++; requests.current.products++ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const selectableProducts = useMemo(() => products.filter(eligibleProduct), [products])
  const productMap = useMemo(() => new Map(products.map((p) => [p._id, p])), [products])
  const selected = productMap.get(stockForm.productId)
  const credProduct = productMap.get(cred.productId)
  const bulkProduct = productMap.get(bulkForm.productId)
  const productName = (row) => row.product?.name || productMap.get(productIdOf(row))?.name || 'Unknown product'
  const variantName = (row) => row.variant?.name || row.variantId?.name || productMap.get(productIdOf(row))?.variants?.find((v) => v._id === variantIdOf(row))?.name || (variantIdOf(row) ? 'Variant' : 'Base product')
  const available = items.filter((item) => item.status === 'available').length
  const reserved = items.filter((item) => item.status === 'reserved').length
  const statuses = [...new Set(items.map((item) => item.status).filter(Boolean))].sort()
  const matches = (query, values) => values.some((v) => String(v ?? '').toLowerCase().includes(query.trim().toLowerCase()))
  const visibleItems = items.filter((item) => (!vaultStatus || item.status === vaultStatus) && matches(vaultQuery, [productName(item), variantName(item), item.previewLabel]))
  const visibleHistory = history.filter((row) => matches(historyQuery, [productName(row), variantName(row), row.reason]))
  const bulkCount = splitLines(bulkForm.rawLines).length
  const canOpen = !productsLoading && !productsError && selectableProducts.length > 0 && !saving
  const busy = productsLoading || itemsLoading || historyLoading
  const changeStock = (patch) => setStockForm((prev) => ({ ...prev, ...patch }))
  const changeCred = (patch) => setCred((prev) => ({ ...prev, ...patch }))
  const changeBulk = (patch) => setBulkForm((prev) => ({ ...prev, ...patch }))
  const closeStock = (force = false) => { if (!submitting.current || force) { setStockOpen(false); setStockForm(initialStockForm) } }
  const closeCred = (force = false) => { if (!submitting.current || force) { setCredOpen(false); setCred(initialCredentialForm); setShowPassword(false) } }
  const closeBulk = (force = false) => { if (!submitting.current || force) { setBulkOpen(false); setBulkForm(initialBulkForm) } }
  const validTarget = (form) => {
    const product = selectableProducts.find((p) => p._id === form.productId)
    if (!product) throw new Error('Select a product')
    if (form.variantId && !product.variants?.some((v) => v._id === form.variantId && v.active !== false)) throw new Error('Select an available variant')
  }
  const submit = async (event, action) => {
    event.preventDefault()
    if (submitting.current) return
    submitting.current = true
    setSaving(true)
    try { await action() } catch (error) { notify(apiErrorMessage(error, error.message || 'Unable to save'), 'error') }
    finally { submitting.current = false; setSaving(false) }
  }
  const adjust = (event) => submit(event, async () => {
    validTarget(stockForm)
    const quantity = Number(stockForm.quantity)
    if (!Number.isSafeInteger(quantity) || quantity === 0) throw new Error('Enter a non-zero whole quantity')
    if (!stockForm.reason.trim()) throw new Error('Enter an adjustment reason')
    await adminPost(`/inventory/stock/${stockForm.productId}`, { variantId: stockForm.variantId || null, quantity, reason: stockForm.reason.trim() })
    notify('Stock updated')
    closeStock(true)
    setActiveView('history')
    await load()
  })
  const addCredential = (event) => submit(event, async () => {
    validTarget(cred)
    let payload
    if (cred.credType === 'account') {
      if (!cred.email.trim() || !cred.password.trim()) throw new Error('Username and password are required')
      payload = { email: cred.email.trim(), password: cred.password, ...(cred.pin.trim() ? { profilePin: cred.pin.trim() } : {}) }
    } else if (cred.credType === 'license') {
      if (!cred.licenseKey.trim()) throw new Error('License key is required')
      payload = { licenseKey: cred.licenseKey.trim() }
    } else {
      if (!cred.customText.trim()) throw new Error('Enter access details')
      payload = { details: cred.customText.trim() }
    }
    // Preserve the existing API contract: optional service URL goes in delivery instructions.
    const instructions = [cred.credType !== 'custom' && cred.url.trim() ? `URL: ${cred.url.trim()}` : '', cred.instructions.trim()].filter(Boolean).join('\n')
    if (instructions) payload.instructions = instructions
    const fallbackLabel = { account: 'Account credential', license: 'Digital license', custom: 'Custom credential' }[cred.credType]
    await adminPost('/inventory/items', { productId: cred.productId, variantId: cred.variantId || null, previewLabel: cred.previewLabel.trim() || fallbackLabel, expiresAt: cred.expiresAt ? new Date(cred.expiresAt).toISOString() : null, payload })
    notify('Credential saved to vault')
    closeCred(true)
    setActiveView('vault')
    await load()
  })
  const saveBulk = (event) => submit(event, async () => {
    validTarget(bulkForm)
    const lines = splitLines(bulkForm.rawLines)
    if (!lines.length) throw new Error('Enter at least one inventory item')
    const res = await adminPost('/inventory/items/bulk', { productId: bulkForm.productId, variantId: bulkForm.variantId || null, itemType: bulkForm.itemType, lines, previewPrefix: bulkForm.previewPrefix.trim(), expiresAt: bulkForm.expiresAt ? new Date(bulkForm.expiresAt).toISOString() : null, instructions: bulkForm.instructions.trim() })
    notify(res.message || `Imported ${lines.length} inventory items`)
    closeBulk(true)
    setActiveView('vault')
    await load()
  })
  const isVault = activeView === 'vault'

  return (
    <>
      <AdminPageHeader title="Inventory" description="Manage digital credentials, stock and movement history." action={
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={secondary} disabled={busy || saving} onClick={load} aria-label="Refresh inventory"><RefreshIcon spinning={busy && !reduceMotion} /> Refresh</button>
          <button type="button" className={primary} disabled={!canOpen} onClick={() => setCredOpen(true)}><HugeiconsIcon icon={PlusSignIcon} size={16} /> Add credential</button>
        </div>
      } />
      <motion.div initial={reduceMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduceMotion ? 0 : 0.24 }} className="space-y-5 text-[var(--hexa-text)]">
        <div className="grid gap-3 sm:grid-cols-3">
          <InventoryStat icon={Shield01Icon} label="Protected credentials" value={items.length} loading={itemsLoading} error={itemsError} tone="violet" />
          <InventoryStat icon={Key01Icon} label="Available" value={available} loading={itemsLoading} error={itemsError} tone="emerald" />
          <InventoryStat icon={Store01Icon} label="Reserved" value={reserved} loading={itemsLoading} error={itemsError} tone="amber" />
        </div>
        <section className={`${surface} flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5`}>
          <div><h2 className="text-sm font-semibold">Inventory actions</h2><p className="mt-1 text-xs text-[var(--hexa-muted)]">Manage stock or import digital items.</p></div>
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            <button type="button" className={secondary} disabled={!canOpen} onClick={() => setStockEntryModal({ ...closedStock, open: true })}><HugeiconsIcon icon={Coins01Icon} size={16} /> Stock entry</button>
            <button type="button" className={secondary} disabled={!canOpen} onClick={() => setStockOpen(true)}><HugeiconsIcon icon={Store01Icon} size={16} /> Adjust stock</button>
            <button type="button" className={secondary} disabled={!canOpen} onClick={() => setBulkOpen(true)}><HugeiconsIcon icon={PackageIcon} size={16} /> Bulk import</button>
          </div>
          {productsError && <div className="w-full"><ErrorNotice message={productsError} retry={loadProducts} /></div>}
          {!productsLoading && !productsError && !selectableProducts.length && <p className="w-full text-xs text-[var(--hexa-muted)]">Create an eligible product before adding inventory.</p>}
        </section>
        <section className={`${surface} min-w-0 overflow-hidden`}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--hexa-border)] px-4 pt-3 sm:px-5">
            <div className="flex flex-wrap gap-5" aria-label="Inventory views">
              {[{ id: 'vault', label: 'Digital vault', icon: Shield01Icon }, { id: 'history', label: 'Stock movements', icon: Store01Icon }].map((tab) => (
                <button type="button" key={tab.id} onClick={() => setActiveView(tab.id)} aria-pressed={activeView === tab.id} className={`relative flex items-center gap-2 px-1 pb-3 pt-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500/60 ${activeView === tab.id ? 'text-[var(--hexa-text)]' : 'text-[var(--hexa-muted)] hover:text-[var(--hexa-text)]'}`}>
                  <HugeiconsIcon icon={tab.icon} size={16} />{tab.label}
                  {activeView === tab.id && <motion.span layoutId="inventory-view-indicator" transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 36 }} className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-violet-500" />}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-3 border-b border-[var(--hexa-border)] p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div className="flex min-w-0 flex-1 flex-wrap gap-2">
              <div className="relative min-w-[180px] flex-1 sm:max-w-xs"><SearchIcon /><input aria-label={isVault ? 'Search credentials on this page' : 'Search movements on this page'} className={`${inputClass} !pl-9`} placeholder="Search this page" value={isVault ? vaultQuery : historyQuery} onChange={(e) => isVault ? setVaultQuery(e.target.value) : setHistoryQuery(e.target.value)} /></div>
              {isVault && <select aria-label="Filter credential status" className={`${inputClass} sm:!w-auto`} value={vaultStatus} onChange={(e) => setVaultStatus(e.target.value)}><option value="">All statuses</option>{[...new Set([...statuses, ...(vaultStatus ? [vaultStatus] : [])])].map((status) => <option key={status} value={status}>{status.charAt(0).toUpperCase() + status.slice(1)}</option>)}</select>}
              {(isVault ? vaultQuery || vaultStatus : historyQuery) && <button type="button" className={secondary} onClick={() => isVault ? (setVaultQuery(''), setVaultStatus('')) : setHistoryQuery('')}>Clear</button>}
            </div>
            <span aria-live="polite" className="text-xs tabular-nums text-[var(--hexa-muted)]">{(isVault ? itemsLoading : historyLoading) ? 'Loading…' : `${isVault ? visibleItems.length : visibleHistory.length} of ${isVault ? items.length : history.length} on this page`}</span>
          </div>
          {isVault ? <>
            {itemsError ? <ErrorNotice message={itemsError} retry={() => loadItems()} /> : <div className="overflow-x-auto" aria-busy={itemsLoading}>
              <table className="w-full min-w-[660px] text-left text-sm">
                <TableHead headings={['Product / variant', 'Preview label', 'Status', 'Expiration']} />
                <tbody className="divide-y divide-[var(--hexa-border)]">
                  {itemsLoading ? <SkeletonRows columns={4} /> : visibleItems.length ? visibleItems.map((item) => (
                    <tr key={item._id} className="transition-colors hover:bg-purple-500/[0.035]">
                      <td className="px-5 py-4"><ProductCell name={productName(item)} variant={variantName(item)} /></td>
                      <td className="px-5 py-4"><span className="block max-w-[280px] break-words text-xs font-medium text-[var(--hexa-text)]">{item.previewLabel || 'Protected item'}</span></td>
                      <td className="px-5 py-4"><StatusBadge value={item.status} /></td>
                      <td className="whitespace-nowrap px-5 py-4 text-xs text-[var(--hexa-muted)]">{dateText(item.expiresAt)}</td>
                    </tr>
                  )) : <EmptyRow columns={4} icon={Shield01Icon} title={items.length ? 'No matching credentials' : 'No credentials yet'} action={items.length ? 'Clear filters' : 'Add credential'} onAction={items.length ? () => { setVaultQuery(''); setVaultStatus('') } : () => setCredOpen(true)} disabled={!items.length && !canOpen} />}
                </tbody>
              </table>
            </div>}
            {!itemsError && <AdminCursorPagination meta={itemsMeta} onNext={(c) => loadItems(c, 'next', itemsLimit)} onPrev={(c) => loadItems(c, 'prev', itemsLimit)} limit={itemsLimit} onLimitChange={(l) => { setItemsLimit(l); loadItems(null, 'next', l) }} loading={itemsLoading} pageSizeOptions={pageSizes} />}
          </> : <>
            {historyError ? <ErrorNotice message={historyError} retry={() => loadHistory()} /> : <div className="overflow-x-auto" aria-busy={historyLoading}>
              <table className="w-full min-w-[850px] text-left text-sm">
                <TableHead headings={['Product / variant', 'Change', 'Buy cost', 'Previous', 'New', 'Reason', 'Date']} />
                <tbody className="divide-y divide-[var(--hexa-border)]">
                  {historyLoading ? <SkeletonRows columns={7} /> : visibleHistory.length ? visibleHistory.map((row) => (
                    <tr key={row._id} className="transition-colors hover:bg-purple-500/[0.035]">
                      <td className="px-5 py-4"><ProductCell name={productName(row)} variant={variantName(row)} /></td>
                      <td className="px-4 py-4"><span className={`inline-flex rounded-md px-2 py-1 text-xs font-semibold tabular-nums ${Number(row.quantityChanged) > 0 ? 'bg-emerald-500/10 text-emerald-500' : Number(row.quantityChanged) < 0 ? 'bg-rose-500/10 text-rose-500' : 'text-[var(--hexa-muted)]'}`}>{Number(row.quantityChanged) > 0 ? '+' : ''}{fmt(row.quantityChanged)}</span></td>
                      <td className="whitespace-nowrap px-4 py-4 text-xs tabular-nums">{Number(row.purchasePrice) > 0 ? `৳${fmt(row.purchasePrice)}` : '—'}</td>
                      <td className="px-4 py-4 tabular-nums text-[var(--hexa-muted)]">{fmt(row.previousStock)}</td>
                      <td className="px-4 py-4 font-semibold tabular-nums">{fmt(row.newStock)}</td>
                      <td className="px-4 py-4 text-xs text-[var(--hexa-muted)]"><span className="block max-w-[200px] break-words">{row.reason || '—'}</span></td>
                      <td className="whitespace-nowrap px-4 py-4 text-xs text-[var(--hexa-muted)]">{dateText(row.createdAt, true)}</td>
                    </tr>
                  )) : <EmptyRow columns={7} icon={Store01Icon} title={history.length ? 'No matching movements' : 'No stock movements yet'} action={history.length ? 'Clear search' : 'Adjust stock'} onAction={history.length ? () => setHistoryQuery('') : () => setStockOpen(true)} disabled={!history.length && !canOpen} />}
                </tbody>
              </table>
            </div>}
            {!historyError && <AdminCursorPagination meta={historyMeta} onNext={(c) => loadHistory(c, 'next', historyLimit)} onPrev={(c) => loadHistory(c, 'prev', historyLimit)} limit={historyLimit} onLimitChange={(l) => { setHistoryLimit(l); loadHistory(null, 'next', l) }} loading={historyLoading} pageSizeOptions={pageSizes} />}
          </>}
        </section>
        <details className={`${surface} px-4 py-3 text-xs text-[var(--hexa-muted)]`}><summary className="cursor-pointer font-medium text-[var(--hexa-text)]">How bundle inventory works</summary><p className="mt-2 leading-relaxed">Bundles use the stock of their component products and variants. They do not require a separate stock pool.</p></details>
      </motion.div>

      <Modal open={stockOpen} onClose={() => closeStock()} title="Adjust stock">
        <form onSubmit={adjust} className="space-y-4">
          <fieldset disabled={saving} className="min-w-0 space-y-4 disabled:opacity-70">
            <TargetFields products={selectableProducts} product={selected} form={stockForm} update={changeStock} />
            <Field label="Quantity change" required hint="Positive adds stock. Negative deducts stock."><input required type="number" step="1" className={inputClass} value={stockForm.quantity} onChange={(e) => changeStock({ quantity: e.target.value })} /></Field>
            <Field label="Reason" required><input required className={inputClass} value={stockForm.reason} onChange={(e) => changeStock({ reason: e.target.value })} /></Field>
            {Number(stockForm.quantity) !== 0 && Number.isSafeInteger(Number(stockForm.quantity)) && <div className={`${surface} flex items-center justify-between p-3 text-sm`}><span className="text-[var(--hexa-muted)]">Adjustment</span><span className={`font-semibold tabular-nums ${Number(stockForm.quantity) > 0 ? 'text-emerald-500' : 'text-rose-500'}`}>{Number(stockForm.quantity) > 0 ? '+' : ''}{fmt(stockForm.quantity)} units</span></div>}
          </fieldset>
          <FormFooter saving={saving} onCancel={() => closeStock()} label="Apply adjustment" busyLabel="Saving…" />
        </form>
      </Modal>

      <Modal open={credOpen} onClose={() => closeCred()} title="Add credential" maxWidth="max-w-2xl">
        <form onSubmit={addCredential} className="space-y-4" autoComplete="off">
          <fieldset disabled={saving} className="min-w-0 space-y-4 disabled:opacity-70">
            <TargetFields products={selectableProducts} product={credProduct} form={cred} update={changeCred} />
            <div><span className="mb-2 block text-xs font-semibold text-[var(--hexa-text)]">Credential type</span><div className="grid grid-cols-3 gap-2">{credentialTypes.map((type) => <button key={type.id} type="button" aria-pressed={cred.credType === type.id} onClick={() => { changeCred({ credType: type.id, url: '' }); setShowPassword(false) }} className={`flex min-w-0 flex-col items-center justify-center gap-2 rounded-xl border px-2 py-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500/60 ${cred.credType === type.id ? 'border-violet-500/60 bg-violet-500/10 text-[var(--hexa-text)]' : 'border-[var(--hexa-border)] text-[var(--hexa-muted)] hover:border-violet-500/40'}`}><HugeiconsIcon icon={type.icon} size={19} />{type.label}</button>)}</div></div>
            <motion.div key={cred.credType} initial={reduceMotion ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduceMotion ? 0 : 0.16 }} className={`${surface} space-y-4 p-4`}>
              {cred.credType === 'account' ? <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Email or username" required><input required autoComplete="off" className={inputClass} value={cred.email} onChange={(e) => changeCred({ email: e.target.value })} /></Field>
                  <div><label htmlFor="inventory-password" className="mb-2 block text-xs font-semibold">Password <span className="text-violet-400">*</span></label><div className="relative"><input id="inventory-password" required type={showPassword ? 'text' : 'password'} autoComplete="new-password" className={`${inputClass} !pr-16`} value={cred.password} onChange={(e) => changeCred({ password: e.target.value })} /><button type="button" aria-controls="inventory-password" aria-pressed={showPassword} onClick={() => setShowPassword((v) => !v)} className="absolute inset-y-0 right-2 px-2 text-xs font-medium text-[var(--hexa-muted)] hover:text-[var(--hexa-text)]">{showPassword ? 'Hide' : 'Show'}</button></div></div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2"><Field label="Profile PIN" optional><input className={inputClass} value={cred.pin} onChange={(e) => changeCred({ pin: e.target.value })} /></Field><Field label="Login URL" optional><input type="url" className={inputClass} value={cred.url} onChange={(e) => changeCred({ url: e.target.value })} /></Field></div>
              </> : cred.credType === 'license' ? <>
                <Field label="License key" required><input required autoComplete="off" spellCheck={false} className={inputClass} value={cred.licenseKey} onChange={(e) => changeCred({ licenseKey: e.target.value })} /></Field>
                <Field label="Redemption URL" optional><input type="url" className={inputClass} value={cred.url} onChange={(e) => changeCred({ url: e.target.value })} /></Field>
              </> : <Field label="Access details" required><textarea required rows={4} className={`${inputClass} resize-y`} value={cred.customText} onChange={(e) => changeCred({ customText: e.target.value })} /></Field>}
            </motion.div>
            <div className="grid gap-3 sm:grid-cols-2"><Field label="Preview label" optional hint="Use a non-sensitive reference."><input className={inputClass} value={cred.previewLabel} onChange={(e) => changeCred({ previewLabel: e.target.value })} /></Field><Field label="Expiration date" optional><input type="date" className={inputClass} value={cred.expiresAt} onChange={(e) => changeCred({ expiresAt: e.target.value })} /></Field></div>
            <Field label="Delivery instructions" optional><textarea rows={2} className={`${inputClass} resize-y`} value={cred.instructions} onChange={(e) => changeCred({ instructions: e.target.value })} /></Field>
            <SecurityNote>Keep passwords and keys out of preview labels.</SecurityNote>
          </fieldset>
          <FormFooter saving={saving} onCancel={() => closeCred()} label="Save credential" busyLabel="Saving…" />
        </form>
      </Modal>

      <Modal open={bulkOpen} onClose={() => closeBulk()} title="Bulk import" maxWidth="max-w-2xl">
        <form onSubmit={saveBulk} className="space-y-4" autoComplete="off">
          <fieldset disabled={saving} className="min-w-0 space-y-4 disabled:opacity-70">
            <TargetFields products={selectableProducts} product={bulkProduct} form={bulkForm} update={changeBulk} />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Item type"><select className={inputClass} value={bulkForm.itemType} onChange={(e) => changeBulk({ itemType: e.target.value })}><option value="license_key">License keys</option><option value="account_credentials">Account credentials</option><option value="custom">Custom text</option></select></Field>
              <Field label="Preview prefix" optional><input className={inputClass} value={bulkForm.previewPrefix} onChange={(e) => changeBulk({ previewPrefix: e.target.value })} /></Field>
            </div>
            <Field label="Inventory items" required hint={bulkForm.itemType === 'account_credentials' ? 'One account per line, in email:password format.' : 'One item per line.'}><textarea required rows={8} spellCheck={false} autoComplete="off" className={`${inputClass} resize-y font-mono leading-relaxed`} value={bulkForm.rawLines} onChange={(e) => changeBulk({ rawLines: e.target.value })} /></Field>
            <div aria-live="polite" className="flex items-center justify-between text-xs text-[var(--hexa-muted)]"><span>Items detected</span><span className="font-semibold tabular-nums text-[var(--hexa-text)]">{bulkCount}</span></div>
            <Field label="Expiration date" optional><input type="date" className={inputClass} value={bulkForm.expiresAt} onChange={(e) => changeBulk({ expiresAt: e.target.value })} /></Field>
            <Field label="Delivery instructions" optional><textarea rows={2} className={`${inputClass} resize-y`} value={bulkForm.instructions} onChange={(e) => changeBulk({ instructions: e.target.value })} /></Field>
            <SecurityNote>Review the batch before importing. Use a non-sensitive preview prefix.</SecurityNote>
          </fieldset>
          <FormFooter saving={saving} disabled={!bulkCount} onCancel={() => closeBulk()} label={`Import ${bulkCount || ''} item${bulkCount === 1 ? '' : 's'}`.replace(/\s+/g, ' ')} busyLabel="Importing…" />
        </form>
      </Modal>
      <StockEntryModal open={stockEntryModal.open} onClose={() => setStockEntryModal(closedStock)} initialProduct={stockEntryModal.product} initialVariantId={stockEntryModal.variantId} products={selectableProducts} onSuccess={() => { setActiveView('history'); load() }} />
    </>
  )
}

function InventoryStat({ icon, label, value, loading, error, tone }) {
  const tones = { violet: 'bg-violet-500/10 text-violet-400', emerald: 'bg-emerald-500/10 text-emerald-500', amber: 'bg-amber-500/10 text-amber-500' }
  return <div className={`${surface} p-5`}><div className="flex items-center justify-between gap-3"><p className="text-xs font-medium text-[var(--hexa-muted)]">{label}</p><span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tones[tone]}`}><HugeiconsIcon icon={icon} size={18} /></span></div>{loading ? <div className="mt-3 h-8 w-20 rounded-md bg-[var(--hexa-muted)]/15 motion-safe:animate-pulse" /> : <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums">{error ? '—' : fmt(value)}</p>}<p className="mt-2 text-[11px] text-[var(--hexa-muted)]">Current page</p></div>
}
function TableHead({ headings }) {
  return <thead className="border-b border-[var(--hexa-border)] bg-[var(--hexa-surface)] text-xs text-[var(--hexa-muted)]"><tr>{headings.map((heading) => <th key={heading} scope="col" className="whitespace-nowrap px-5 py-3.5 font-semibold">{heading}</th>)}</tr></thead>
}
function ProductCell({ name, variant }) {
  return <div className="flex min-w-[160px] items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--hexa-border)] bg-[var(--hexa-surface)] text-violet-400"><HugeiconsIcon icon={PackageIcon} size={17} /></span><div className="min-w-0"><p className="max-w-[240px] break-words text-sm font-semibold">{name}</p><p className="mt-0.5 text-xs text-[var(--hexa-muted)]">{variant}</p></div></div>
}
function SkeletonRows({ columns }) {
  return Array.from({ length: 5 }, (_, i) => <tr key={i} aria-hidden="true">{Array.from({ length: columns }, (_, j) => <td key={j} className="px-5 py-5"><div className={`h-3 rounded bg-[var(--hexa-muted)]/15 motion-safe:animate-pulse ${j === 0 ? 'w-32' : 'w-16'}`} /></td>)}</tr>)
}
function EmptyRow({ columns, icon, title, action, onAction, disabled }) {
  return <tr><td colSpan={columns} className="px-5 py-14 text-center"><span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-500/10 text-violet-400"><HugeiconsIcon icon={icon} size={23} /></span><p className="mt-3 text-sm font-semibold">{title}</p><button type="button" disabled={disabled} onClick={onAction} className={`${secondary} mt-4`}>{action}</button></td></tr>
}
function ErrorNotice({ message, retry }) {
  return <div role="alert" className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm"><span className="text-rose-500">{message}</span><button type="button" className={secondary} onClick={retry}>Retry</button></div>
}
function Field({ label, optional, required, hint, children }) {
  return <label className="block min-w-0"><span className="mb-2 block text-xs font-semibold text-[var(--hexa-text)]">{label}{required && <span className="ml-1 text-violet-400">*</span>}{optional && <span className="ml-1.5 font-normal text-[var(--hexa-muted)]">(optional)</span>}</span>{children}{hint && <span className="mt-1.5 block text-[11px] leading-relaxed text-[var(--hexa-muted)]">{hint}</span>}</label>
}
function TargetFields({ products, product, form, update }) {
  const variants = product?.variants?.filter((v) => v.active !== false) || []
  return <div className={`grid gap-3 ${variants.length ? 'sm:grid-cols-2' : ''}`}><Field label="Product" required><select required className={inputClass} value={form.productId} onChange={(e) => update({ productId: e.target.value, variantId: '' })}><option value="">Select product</option>{products.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}</select></Field>{variants.length > 0 && <Field label="Variant"><select className={inputClass} value={form.variantId} onChange={(e) => update({ variantId: e.target.value })}><option value="">Base product</option>{variants.map((v) => <option key={v._id} value={v._id}>{v.name}</option>)}</select></Field>}</div>
}
function FormFooter({ saving, disabled, onCancel, label, busyLabel }) {
  return <div className="flex flex-wrap justify-end gap-2 border-t border-[var(--hexa-border)] pt-4"><button type="button" disabled={saving} className={secondary} onClick={onCancel}>Cancel</button><button type="submit" disabled={saving || disabled} className={primary}>{saving ? <><span className="h-3.5 w-3.5 rounded-full border-2 border-white/30 border-t-white motion-safe:animate-spin" />{busyLabel}</> : label}</button></div>
}
function SecurityNote({ children }) {
  return <div className="flex items-start gap-2 rounded-xl border border-[var(--hexa-border)] px-3 py-2.5 text-[11px] leading-relaxed text-[var(--hexa-muted)]"><HugeiconsIcon icon={Shield01Icon} size={15} className="shrink-0 text-violet-400" />{children}</div>
}
function SearchIcon() {
  return <svg aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--hexa-muted)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4 4" /></svg>
}
function RefreshIcon({ spinning }) {
  return <svg aria-hidden="true" className={`h-4 w-4 ${spinning ? 'motion-safe:animate-spin' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.6 8a7 7 0 0 1 11.7-2L20 12M4 12l2.7 6A7 7 0 0 0 18.4 16"/></svg>
}
