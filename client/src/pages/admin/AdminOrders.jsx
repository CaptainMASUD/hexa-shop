import { useEffect, useMemo, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  CheckmarkCircle01Icon,
  Clock01Icon,
  Copy01Icon,
  Edit02Icon,
  GameController01Icon,
  GiftIcon,
  Invoice01Icon,
  Key01Icon,
  PackageIcon,
  PlusSignIcon,
  Search01Icon,
  Tv01Icon,
  UserCircleIcon,
  ViewIcon,
} from '@hugeicons/core-free-icons'
import { adminGet, adminPatch, adminPost } from '../../api/admin.api'
import { apiErrorMessage } from '../../api/client'
import { useToast } from '../../contexts/ToastContext'
import AdminPageHeader from '../../components/AdminPageHeader'
import Modal from '../../components/Modal'
import StatusBadge from '../../components/StatusBadge'
import DeliveryDetailsViewer from '../../components/DeliveryDetailsViewer'
import AdminCursorPagination from '../../components/AdminCursorPagination'
import BrandLogo from '../../components/BrandLogo'

const defaultDeliveryState = {
  orderItemId: '',
  summary: '',
  credType: 'subscription', // 'subscription' | 'license' | 'topup' | 'giftcard' | 'account' | 'custom' | 'vault'
  email: '',
  password: '',
  profileName: '',
  pin: '',
  licenseKey: '',
  activationCode: '',
  expiryDate: '',
  referenceId: '',
  downloadUrl: '',
  customText: '',
  instructions: '',
  customFields: [],
  inventoryItemIds: [],
  markDelivered: true,
}

function getInitialDeliveryForItem(item, existingDelivery, order) {
  if (!item) return defaultDeliveryState

  if (existingDelivery && existingDelivery.details) {
    const d = existingDelivery.details
    let credType = 'custom'
    let email = ''
    let password = ''
    let profileName = ''
    let pin = ''
    let licenseKey = ''
    let activationCode = ''
    let expiryDate = ''
    let referenceId = ''
    let downloadUrl = ''
    let customText = ''
    let instructions = ''
    const customFields = []

    if (d.deliveryType === 'topup' || d.topUpStatus === 'completed') {
      credType = 'topup'
      referenceId = d.referenceId || ''
      instructions = d.note || ''
    } else if (d.licenseKey || d.key || d.license || d.serial) {
      credType = 'license'
      licenseKey = d.licenseKey || d.key || d.license || d.serial || ''
      activationCode = d.activationCode || (d.code && d.code !== licenseKey ? d.code : '')
      downloadUrl = d.url || d.downloadUrl || d.link || ''
      expiryDate = d.expiryDate || d.expiresAt || ''
      instructions = d.instructions || d.notes || d.note || ''
    } else if (d.email || d.username || d.password) {
      credType = (item.productType === 'subscription' || item.fulfillmentType === 'account_credentials') ? 'subscription' : 'account'
      email = d.email || d.username || d.account || ''
      password = d.password || d.pass || ''
      profileName = d.profileName || d.profileSlot || ''
      pin = d.pin || d.profilePin || d.screen || ''
      expiryDate = d.expiryDate || d.expiresAt || ''
      downloadUrl = d.url || d.loginUrl || d.link || ''
      instructions = d.instructions || d.notes || d.note || ''
    } else if (d.giftCardCode || d.voucherCode || (item.productType === 'gift_card' && d.code)) {
      credType = 'giftcard'
      licenseKey = d.giftCardCode || d.voucherCode || d.code || ''
      pin = d.pin || ''
      expiryDate = d.expiryDate || d.expiresAt || ''
      downloadUrl = d.url || d.link || ''
      instructions = d.instructions || d.notes || d.note || ''
    } else if (typeof d === 'string') {
      credType = 'custom'
      customText = d
    } else if (d.details) {
      credType = 'custom'
      customText = typeof d.details === 'string' ? d.details : JSON.stringify(d.details, null, 2)
      instructions = d.instructions || d.notes || d.note || ''
    }

    const standardKeys = new Set([
      'email', 'username', 'user', 'login', 'account',
      'password', 'pass', 'secret',
      'key', 'licenseKey', 'license', 'serial',
      'activationCode', 'code', 'giftCardCode', 'voucherCode',
      'profileName', 'profileSlot',
      'pin', 'profilePin', 'profile', 'screen',
      'expiryDate', 'expiresAt', 'validUntil', 'expiration',
      'referenceId', 'transactionId', 'trxId', 'orderRef',
      'url', 'link', 'loginUrl', 'downloadUrl',
      'instructions', 'notes', 'note', 'guide',
      'productName', 'variantName', 'productId', 'variantId',
      'deliveryType', 'topUpStatus', 'gameAccount', 'details',
    ])

    if (typeof d === 'object' && d !== null) {
      for (const [k, v] of Object.entries(d)) {
        if (!standardKeys.has(k) && v !== undefined && v !== null) {
          customFields.push({ key: k, value: typeof v === 'object' ? JSON.stringify(v) : String(v) })
        }
      }
    }

    return {
      orderItemId: item._id,
      summary: existingDelivery.summary || `${item.productName} credentials`,
      credType,
      email,
      password,
      profileName,
      pin,
      licenseKey,
      activationCode,
      expiryDate,
      referenceId,
      downloadUrl,
      customText,
      instructions,
      customFields,
      inventoryItemIds: [],
      markDelivered: order?.status !== 'delivered',
    }
  }

  // Determine default credType based on product/fulfillment type
  let defaultType = 'license'
  if (item.productType === 'subscription' || item.fulfillmentType === 'account_credentials') {
    defaultType = 'subscription'
  } else if (
    item.productType === 'game' ||
    item.productType === 'game_topup' ||
    item.fulfillmentType === 'api_topup' ||
    (item.customerInputs && Object.keys(item.customerInputs).length > 0)
  ) {
    defaultType = 'topup'
  } else if (
    item.productType === 'software' ||
    item.productType === 'software_license' ||
    item.productType === 'game_license' ||
    item.fulfillmentType === 'license_key'
  ) {
    defaultType = 'license'
  } else if (item.productType === 'gift_card') {
    defaultType = 'giftcard'
  } else if (item.productType === 'account' || item.productType === 'digital_account') {
    defaultType = 'account'
  }

  return {
    orderItemId: item._id,
    summary: `${item.productName} fulfillment`,
    credType: defaultType,
    email: '',
    password: '',
    profileName: '',
    pin: '',
    licenseKey: '',
    activationCode: '',
    expiryDate: item.variantDuration || '',
    referenceId: '',
    downloadUrl: '',
    customText: '',
    instructions: '',
    customFields: [],
    inventoryItemIds: [],
    markDelivered: true,
  }
}

export default function AdminOrders() {
  const [items, setItems] = useState([])
  const [meta, setMeta] = useState({})
  const [limit, setLimit] = useState(50)
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [paymentStatus, setPaymentStatus] = useState('')
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [inspecting, setInspecting] = useState(null)
  const [detailTab, setDetailTab] = useState('overview')
  const [busy, setBusy] = useState(false)
  const mutationLock = useRef(false)
  const listRequest = useRef(0)
  const inspectLock = useRef(false)
  const invoiceLock = useRef(false)
  const reduceMotion = useReducedMotion()
  const [selected, setSelected] = useState(null)
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState('')
  const [availableInventory, setAvailableInventory] = useState([])
  const [delivery, setDelivery] = useState(defaultDeliveryState)
  const [invoiceOrder, setInvoiceOrder] = useState(null)
  const [invoiceLoading, setInvoiceLoading] = useState(false)
  const { notify } = useToast()

  const openInvoice = async (orderOrId) => {
    if (invoiceLock.current) return
    invoiceLock.current = true
    try {
      const orderId = typeof orderOrId === 'object' ? orderOrId._id : orderOrId
      if (typeof orderOrId === 'object' && orderOrId.items?.length && orderOrId.payment) {
        setInvoiceOrder(orderOrId)
        return
      }
      setInvoiceLoading(true)
      const res = await adminGet(`/orders/${orderId}`)
      setInvoiceOrder(res.data)
    } catch (err) {
      notify(apiErrorMessage(err, 'Failed to load invoice details'), 'error')
    } finally {
      invoiceLock.current = false
      setInvoiceLoading(false)
    }
  }

  const exportOrdersCsv = () => {
    if (!items.length) {
      notify('No orders available to export', 'error')
      return
    }

    const headers = [
      'Order Number',
      'Placed At',
      'Customer Name',
      'Customer Email',
      'Customer Phone',
      'Items Count',
      'Items Description',
      'Subtotal (BDT)',
      'Discount (BDT)',
      'Total (BDT)',
      'Payment Method',
      'Payment Status',
      'Trx ID',
      'Sender Number',
      'Fulfillment Status',
    ]

    const rows = items.map((o) => {
      const itemsDesc = (o.items || [])
        .map((i) => `${i.productName || 'Item'}${i.variantName ? ` (${i.variantName})` : ''} x${i.quantity}`)
        .join('; ')
      const totalDiscount =
        Number(o.coupon?.discount || 0) +
        Number(o.promotion?.discount || 0) +
        Number(o.walletApplied || 0)

      return [
        o.orderNumber || '',
        o.createdAt ? new Date(o.createdAt).toLocaleString() : '',
        o.customer?.name || '',
        o.customer?.email || '',
        o.customer?.phone || '',
        o.items?.length || 0,
        itemsDesc,
        o.subtotal || 0,
        totalDiscount,
        o.total || 0,
        o.payment?.methodName || '',
        o.payment?.status || '',
        o.payment?.transactionId || '',
        o.payment?.senderNumber || '',
        o.status || '',
      ]
    })

    const csvContent = [
      headers.map((h) => `"${h.replace(/"/g, '""')}"`).join(','),
      ...rows.map((row) =>
        row.map(csvCell).join(',')
      ),
    ].join('\r\n')

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', `hexa_orders_${new Date().toISOString().slice(0, 10)}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
    notify(`Exported ${items.length} orders to CSV`, 'success')
  }

  const load = async (
    cursor = null,
    direction = 'next',
    currentLimit = limit,
    queryQ = q,
    queryStatus = status,
    queryPayment = paymentStatus
  ) => {
    const request = ++listRequest.current
    setLoading(true)
    setLoadError(false)
    try {
      const params = { limit: currentLimit }
      if (cursor) {
        params.cursor = cursor
        params.direction = direction
      }
      if (queryQ && queryQ.trim()) params.q = queryQ.trim()
      if (queryStatus && queryStatus.trim()) params.status = queryStatus.trim()
      if (queryPayment && queryPayment.trim()) params.paymentStatus = queryPayment.trim()
      const response = await adminGet('/orders', params)
      if (request !== listRequest.current) return
      setItems(response.data || [])
      setMeta(response.meta || {})
    } catch (error) {
      if (request !== listRequest.current) return
      setLoadError(true)
      notify(apiErrorMessage(error), 'error')
    } finally {
      if (request === listRequest.current) setLoading(false)
    }
  }

  useEffect(() => {
    load(null, 'next', limit, '', '', '').catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleStatusChange = (val) => {
    setStatus(val)
    load(null, 'next', limit, q, val, paymentStatus)
  }

  const handlePaymentStatusChange = (val) => {
    setPaymentStatus(val)
    load(null, 'next', limit, q, status, val)
  }

  const resetFilters = () => {
    setQ('')
    setStatus('')
    setPaymentStatus('')
    load(null, 'next', limit, '', '', '')
  }

  const search = (event) => {
    event.preventDefault()
    load(null, 'next', limit, q, status, paymentStatus)
  }

  const handleNext = (nextCursor) => {
    load(nextCursor, 'next', limit, q, status, paymentStatus)
  }

  const handlePrev = (prevCursor) => {
    load(prevCursor, 'prev', limit, q, status, paymentStatus)
  }

  const handleLimitChange = (newLimit) => {
    setLimit(newLimit)
    load(null, 'next', newLimit, q, status, paymentStatus)
  }

  const inspect = async (id) => {
    if (inspectLock.current) return
    inspectLock.current = true
    setInspecting(id)
    try {
      const [orderRes, inventoryRes] = await Promise.all([
        adminGet(`/orders/${id}`),
        adminGet('/inventory/items', { status: 'available' }),
      ])
      const order = orderRes.data
      const firstUndelivered = (order.items || []).find((item) => !(order.deliveries || []).some((entry) => String(entry.orderItemId) === String(item._id))) || order.items?.[0]
      setSelected(order)
      setAvailableInventory(inventoryRes.data || [])
      setNote(order.internalNotes || '')

      const existingDelivery = (order.deliveries || []).find((entry) => String(entry.orderItemId) === String(firstUndelivered?._id))
      setDelivery(getInitialDeliveryForItem(firstUndelivered, existingDelivery, order))
      setDetailTab('overview')
      setOpen(true)
    } catch (error) {
      notify(apiErrorMessage(error), 'error')
    } finally {
      inspectLock.current = false
      setInspecting(null)
    }
  }

  const selectOrderItem = (orderItemId, currentOrder = selected) => {
    if (!currentOrder) return
    const item = (currentOrder.items || []).find((i) => String(i._id) === String(orderItemId)) || currentOrder.items?.[0]
    if (!item) return
    const existingDelivery = (currentOrder.deliveries || []).find((d) => String(d.orderItemId) === String(item._id))
    const populated = getInitialDeliveryForItem(item, existingDelivery, currentOrder)
    setDelivery(populated)
  }

  const refreshSelected = async () => {
    if (!selected) return
    const [orderRes, inventoryRes] = await Promise.all([
      adminGet(`/orders/${selected._id}`),
      adminGet('/inventory/items', { status: 'available' }),
    ])
    const order = orderRes.data
    setSelected(order)
    setAvailableInventory(inventoryRes.data || [])
    await load(null, 'next', limit, q, status, paymentStatus)

    // Refresh active delivery form with updated credentials for current item
    const currentItem = (order.items || []).find((i) => String(i._id) === String(delivery.orderItemId)) || order.items?.[0]
    if (currentItem) {
      const existingDelivery = (order.deliveries || []).find((d) => String(d.orderItemId) === String(currentItem._id))
      setDelivery(getInitialDeliveryForItem(currentItem, existingDelivery, order))
    }
  }

  const payment = async (next) => {
    if (!selected || mutationLock.current) return
    mutationLock.current = true
    setBusy(true)
    try {
      await adminPatch(`/orders/${selected._id}/payment`, { status: next, note: '' })
      notify(`Payment ${next}`)
      await refreshSelected()
    } catch (error) {
      notify(apiErrorMessage(error), 'error')
    } finally {
      mutationLock.current = false
      setBusy(false)
    }
  }

  const orderStatus = async (next) => {
    if (!selected || mutationLock.current) return
    mutationLock.current = true
    setBusy(true)
    try {
      await adminPatch(`/orders/${selected._id}/status`, { status: next, note: '' })
      notify(`Order marked ${next}`)
      await refreshSelected()
    } catch (error) {
      notify(apiErrorMessage(error), 'error')
    } finally {
      mutationLock.current = false
      setBusy(false)
    }
  }

  const saveNote = async () => {
    if (!selected || mutationLock.current) return
    mutationLock.current = true
    setBusy(true)
    try {
      await adminPatch(`/orders/${selected._id}/note`, { note })
      notify('Internal note saved')
      await refreshSelected()
    } catch (error) {
      notify(apiErrorMessage(error), 'error')
    } finally {
      mutationLock.current = false
      setBusy(false)
    }
  }

  const blacklistCustomer = async (type, value) => {
    if (!value) return
    const reason = window.prompt(`Enter reason for security blacklisting (${type}: ${value}):`, `Fraud/suspicious order ${selected?.orderNumber}`)
    if (!reason) return
    if (!selected || mutationLock.current) return
    mutationLock.current = true
    setBusy(true)
    try {
      await adminPost('/features/fraud-blocks', {
        type,
        value,
        reason,
      })
      notify(`${type.toUpperCase()} (${value}) added to security blacklist!`)
    } catch (err) {
      notify(apiErrorMessage(err), 'error')
    } finally {
      mutationLock.current = false
      setBusy(false)
    }
  }

  const currentOrderItem = useMemo(
    () => selected?.items?.find((item) => String(item._id) === String(delivery.orderItemId)) || null,
    [selected, delivery.orderItemId],
  )

  const expectedInventory = useMemo(() => buildExpectedInventory(currentOrderItem), [currentOrderItem])
  const matchingInventory = useMemo(
    () => availableInventory.filter((inventory) => expectedInventory.some((expected) => inventoryMatches(inventory, expected))),
    [availableInventory, expectedInventory],
  )

  const deliveredIds = useMemo(
    () => new Set((selected?.deliveries || []).map((entry) => String(entry.orderItemId))),
    [selected],
  )
  const currentDelivered = currentOrderItem ? deliveredIds.has(String(currentOrderItem._id)) : false
  const allItemsDelivered = selected?.items?.length > 0 && selected.items.every((item) => deliveredIds.has(String(item._id)))

  const autoSelectInventory = () => {
    if (!currentOrderItem) return
    const picked = []
    const used = new Set()
    for (const expected of expectedInventory) {
      let remaining = expected.quantity
      for (const inventory of matchingInventory) {
        if (remaining <= 0) break
        if (used.has(inventory._id) || !inventoryMatches(inventory, expected)) continue
        picked.push(inventory._id)
        used.add(inventory._id)
        remaining -= 1
      }
      if (remaining > 0) {
        notify(`Not enough available protected inventory for ${expected.name}`, 'error')
        return
      }
    }
    setDelivery((current) => ({ ...current, inventoryItemIds: picked }))
    notify(`${picked.length} matching credential item(s) selected`)
  }

  const toggleInventory = (id) => {
    setDelivery((current) => ({
      ...current,
      inventoryItemIds: current.inventoryItemIds.includes(id)
        ? current.inventoryItemIds.filter((value) => value !== id)
        : [...current.inventoryItemIds, id],
    }))
  }

  const copyCustomerValue = async (value) => {
    try {
      await navigator.clipboard.writeText(String(value))
      notify('Copied to clipboard')
    } catch {
      notify('Unable to copy. Please select the value manually.', 'error')
    }
  }

  const addCustomField = () => {
    setDelivery((current) => ({
      ...current,
      customFields: [...(current.customFields || []), { key: '', value: '' }],
    }))
  }

  const updateCustomField = (index, field, val) => {
    setDelivery((current) => {
      const copy = [...(current.customFields || [])]
      copy[index] = { ...copy[index], [field]: val }
      return { ...current, customFields: copy }
    })
  }

  const removeCustomField = (index) => {
    setDelivery((current) => ({
      ...current,
      customFields: (current.customFields || []).filter((_, i) => i !== index),
    }))
  }

  const isTopUpItem = currentOrderItem && (
    currentOrderItem.productType === 'game' ||
    currentOrderItem.productType === 'game_topup' ||
    currentOrderItem.fulfillmentType === 'api_topup' ||
    (currentOrderItem.customerInputs && Object.keys(currentOrderItem.customerInputs).length > 0)
  )

  const deliver = async (event) => {
    event.preventDefault()

    if (!selected || mutationLock.current) return
    mutationLock.current = true
    setBusy(true)
    try {
      const payload = {
        orderItemId: delivery.orderItemId,
        summary: delivery.summary || (isTopUpItem ? `In-Game Top-Up (${currentOrderItem?.productName})` : `${currentOrderItem?.productName || 'Digital item'} delivery`),
        markDelivered: Boolean(delivery.markDelivered),
      }

      if (delivery.credType === 'vault') {
        if (!delivery.inventoryItemIds.length) {
          throw new Error('Please select at least one protected inventory item from the vault')
        }
        payload.inventoryItemIds = delivery.inventoryItemIds
      } else if (delivery.credType === 'topup') {
        payload.details = {
          deliveryType: 'topup',
          topUpStatus: 'completed',
          gameAccount: currentOrderItem?.customerInputs || {},
          referenceId: delivery.referenceId?.trim() || undefined,
          note: delivery.instructions?.trim() || delivery.customText?.trim() || 'Direct In-Game Top-Up Completed Successfully.',
        }
      } else {
        const details = {}

        if (delivery.credType === 'subscription' || delivery.credType === 'account') {
          if (!delivery.email.trim() || !delivery.password.trim()) {
            throw new Error('Email/Username and Password are required')
          }
          details.email = delivery.email.trim()
          details.password = delivery.password.trim()
          if (delivery.profileName?.trim()) details.profileName = delivery.profileName.trim()
          if (delivery.pin?.trim()) details.pin = delivery.pin.trim()
          if (delivery.expiryDate?.trim()) details.expiryDate = delivery.expiryDate.trim()
          if (delivery.downloadUrl?.trim()) details.url = delivery.downloadUrl.trim()
          if (delivery.instructions?.trim()) details.instructions = delivery.instructions.trim()
        } else if (delivery.credType === 'license') {
          if (!delivery.licenseKey.trim()) {
            throw new Error('License / Product Key is required')
          }
          details.licenseKey = delivery.licenseKey.trim()
          if (delivery.activationCode?.trim()) details.activationCode = delivery.activationCode.trim()
          if (delivery.downloadUrl?.trim()) details.url = delivery.downloadUrl.trim()
          if (delivery.expiryDate?.trim()) details.expiryDate = delivery.expiryDate.trim()
          if (delivery.instructions?.trim()) details.instructions = delivery.instructions.trim()
        } else if (delivery.credType === 'giftcard') {
          if (!delivery.licenseKey.trim()) {
            throw new Error('Gift Card / Voucher Code is required')
          }
          details.code = delivery.licenseKey.trim()
          if (delivery.pin?.trim()) details.pin = delivery.pin.trim()
          if (delivery.expiryDate?.trim()) details.expiryDate = delivery.expiryDate.trim()
          if (delivery.downloadUrl?.trim()) details.url = delivery.downloadUrl.trim()
          if (delivery.instructions?.trim()) details.instructions = delivery.instructions.trim()
        } else {
          // custom
          if (!delivery.customText.trim() && !(delivery.customFields || []).some(cf => cf.key?.trim() && cf.value?.trim())) {
            throw new Error('Please enter the delivery credentials or custom fields')
          }
          if (delivery.customText.trim()) details.details = delivery.customText.trim()
          if (delivery.instructions?.trim()) details.instructions = delivery.instructions.trim()
        }

        // Attach any extra dynamic custom fields
        for (const cf of delivery.customFields || []) {
          const key = cf.key?.trim()
          const value = cf.value?.trim()
          if (key && value) {
            if (['__proto__', 'constructor', 'prototype'].includes(key) || Object.prototype.hasOwnProperty.call(details, key)) throw new Error('Additional fields must have unique, non-reserved names')
            details[key] = value
          }
        }

        payload.details = details
      }

      await adminPost(`/orders/${selected._id}/delivery`, payload)
      notify(currentDelivered ? 'Delivery credentials successfully updated' : 'Delivery credentials securely assigned and unlocked for customer')
      await refreshSelected()
    } catch (error) {
      notify(apiErrorMessage(error), 'error')
    } finally {
      mutationLock.current = false
      setBusy(false)
    }
  }

  return (
    <>
      <AdminPageHeader
        title="Orders"
        description="Manage payments, fulfillment and customer orders."
        action={<button type="button" onClick={exportOrdersCsv} disabled={loading || loadError || !items.length} className={secondaryButton} title="Export current page"><HugeiconsIcon icon={Copy01Icon} size={16} /> Export CSV</button>}
      />

      <motion.section initial={reduceMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduceMotion ? 0 : 0.22 }} className="mb-6">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[var(--hexa-text)]">Order overview</h2>
          <span className="text-xs text-[var(--hexa-muted)]">Current page</span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <OrderMetric icon={PackageIcon} label="Orders" value={items.length.toLocaleString()} loading={loading} error={loadError} />
          <OrderMetric icon={Clock01Icon} label="Payment review" value={items.filter(o => o.payment?.status === 'submitted').length} loading={loading} error={loadError} tone="amber" />
          <OrderMetric icon={CheckmarkCircle01Icon} label="Delivered" value={items.filter(o => o.status === 'delivered').length} loading={loading} error={loadError} tone="emerald" />
          <OrderMetric icon={Invoice01Icon} label="Verified order value" value={money(items.filter(o => o.payment?.status === 'verified').reduce((sum, o) => sum + Number(o.total || 0), 0))} loading={loading} error={loadError} />
        </div>
      </motion.section>

      <section className="overflow-hidden rounded-2xl border border-[var(--hexa-border)] bg-[var(--hexa-card)]">
        <div className="border-b border-[var(--hexa-border)] p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-base font-semibold text-[var(--hexa-text)]">All orders</h2><p className="mt-1 text-xs text-[var(--hexa-muted)]">{loading ? 'Loading orders' : loadError ? 'Unable to load orders' : `${items.length} orders on this page`}</p></div>
            <button type="button" disabled={loading} onClick={() => load()} className={secondaryButton}>Refresh</button>
          </div>
          <form onSubmit={search} className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_180px_180px_auto]">
            <div className="relative min-w-0">
              <HugeiconsIcon icon={Search01Icon} size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--hexa-muted)]" />
              <input aria-label="Search orders" className="hexa-input !min-h-[42px] !pl-10 !text-sm" value={q} onChange={event => setQ(event.target.value)} placeholder="Search orders" />
            </div>
            <select aria-label="Order status" className={orderInput} value={status} onChange={event => handleStatusChange(event.target.value)}>
              <option value="">All statuses</option>
              {['pending', 'payment_verification', 'confirmed', 'processing', 'delivered', 'rejected', 'cancelled', 'refunded'].map(value => <option key={value} value={value}>{humanize(value)}</option>)}
            </select>
            <select aria-label="Payment status" className={orderInput} value={paymentStatus} onChange={event => handlePaymentStatusChange(event.target.value)}>
              <option value="">All payments</option>
              {['unpaid', 'submitted', 'verified', 'rejected', 'refunded'].map(value => <option key={value} value={value}>{humanize(value)}</option>)}
            </select>
            <div className="flex gap-2">
              <button type="submit" className="hexa-btn min-h-[42px] flex-1 justify-center !px-4">Search</button>
              {(q || status || paymentStatus) && <button type="button" onClick={resetFilters} className={secondaryButton}>Reset</button>}
            </div>
          </form>
        </div>

        {loadError ? <OrderEmpty icon={PackageIcon} title="Unable to load orders" description="Check your connection and try again." action={<button type="button" onClick={() => load()} className={secondaryButton}>Try again</button>} /> : <>
          <div className="hidden overflow-x-auto md:block" aria-busy={loading}>
            <table className="w-full min-w-[960px] text-left text-sm">
              <thead className="border-b border-[var(--hexa-border)] bg-[var(--hexa-surface)] text-[11px] font-medium text-[var(--hexa-muted)]">
                <tr>{['Order', 'Customer', 'Payment', 'Transaction', 'Total', 'Status', 'Placed', 'Actions'].map(header => <th key={header} scope="col" className="whitespace-nowrap px-4 py-3.5 font-semibold">{header}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-[var(--hexa-border)]">
                {loading ? Array.from({ length: 6 }, (_, i) => <tr key={i}>{Array.from({ length: 8 }, (_, j) => <td key={j} className="px-4 py-5"><div className="motion-safe:animate-pulse h-3 w-full max-w-[100px] rounded-md bg-[var(--hexa-border)]" /></td>)}</tr>) : items.map(order => (
                  <tr key={order._id} className="transition-colors hover:bg-purple-500/[0.035]">
                    <td className="px-4 py-4"><button type="button" disabled={Boolean(inspecting)} onClick={() => inspect(order._id)} className="text-left font-semibold text-[var(--hexa-text)] hover:text-purple-400 disabled:opacity-60">{order.orderNumber}</button><p className="mt-1 text-xs text-[var(--hexa-muted)]">{order.items?.length || 0} items</p></td>
                    <td className="px-4 py-4"><p className="font-medium text-[var(--hexa-text)]">{order.customer?.name || 'Customer'}</p><p className="mt-1 max-w-[190px] truncate text-xs text-[var(--hexa-muted)]" title={order.customer?.email}>{order.customer?.email || '—'}</p></td>
                    <td className="px-4 py-4"><StatusBadge value={order.payment?.status} /><p className="mt-1 text-xs text-[var(--hexa-muted)]">{order.payment?.methodName || '—'}</p></td>
                    <td className="px-4 py-4"><span className="block max-w-[130px] truncate text-xs text-[var(--hexa-muted)]" title={order.payment?.transactionId}>{order.payment?.transactionId || '—'}</span></td>
                    <td className="whitespace-nowrap px-4 py-4 font-semibold tabular-nums text-[var(--hexa-text)]">{money(order.total)}</td>
                    <td className="px-4 py-4"><StatusBadge value={order.status} /></td>
                    <td className="whitespace-nowrap px-4 py-4 text-xs text-[var(--hexa-muted)]">{orderDate(order.createdAt)}</td>
                    <td className="px-4 py-4"><OrderActions order={order} inspect={inspect} openInvoice={openInvoice} inspecting={inspecting} invoiceLoading={invoiceLoading} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="divide-y divide-[var(--hexa-border)] md:hidden" aria-busy={loading}>
            {loading ? Array.from({ length: 4 }, (_, i) => <div key={i} className="space-y-3 p-4 motion-safe:animate-pulse"><div className="h-4 w-1/2 rounded bg-[var(--hexa-border)]"/><div className="h-3 w-3/4 rounded bg-[var(--hexa-border)]"/><div className="h-8 rounded bg-[var(--hexa-border)]"/></div>) : items.map(order => <article key={order._id} className="space-y-3 p-4"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="font-semibold text-[var(--hexa-text)]">{order.orderNumber}</p><p className="mt-1 truncate text-xs text-[var(--hexa-muted)]">{order.customer?.name || 'Customer'} · {orderDate(order.createdAt)}</p></div><p className="shrink-0 font-semibold tabular-nums">{money(order.total)}</p></div><p className="break-all text-xs text-[var(--hexa-muted)]">{order.customer?.email || '—'} · {order.payment?.transactionId || 'No transaction ID'}</p><div className="flex flex-wrap items-center gap-2"><StatusBadge value={order.status}/><StatusBadge value={order.payment?.status}/><span className="text-xs text-[var(--hexa-muted)]">{order.payment?.methodName}</span></div><OrderActions order={order} inspect={inspect} openInvoice={openInvoice} inspecting={inspecting} invoiceLoading={invoiceLoading}/></article>)}
          </div>
          {!loading && !items.length && <OrderEmpty icon={PackageIcon} title="No orders found" description="Try changing your search or filters." action={(q || status || paymentStatus) ? <button type="button" onClick={resetFilters} className={secondaryButton}>Clear filters</button> : null} />}
          <div className="border-t border-[var(--hexa-border)]"><AdminCursorPagination meta={meta} onNext={handleNext} onPrev={handlePrev} limit={limit} onLimitChange={handleLimitChange} loading={loading} pageSizeOptions={[15, 30, 50, 100]}/></div>
        </>}
      </section>

      <Modal open={open} onClose={() => { if (!mutationLock.current) { setOpen(false); setSelected(null); setDelivery(defaultDeliveryState); setAvailableInventory([]); setNote('') } }} title={selected?.orderNumber || 'Order'} maxWidth="max-w-6xl">
        {selected && (
          <div className="space-y-5 text-[var(--hexa-text)]">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--hexa-border)] bg-[var(--hexa-surface)] p-4">
              <div className="flex items-center gap-2">
                <span className="text-xs text-[var(--hexa-muted)]">{orderDate(selected.createdAt)}</span>
                <StatusBadge value={selected.status} />
              </div>
              <button
                type="button"
                disabled={invoiceLoading || busy} onClick={() => openInvoice(selected)}
                className="hexa-btn-secondary text-xs flex items-center gap-1.5 !py-1.5"
                title="View & Print Official Invoice"
              >
                <HugeiconsIcon icon={Invoice01Icon} size={14} /> Printable Invoice
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 flex-wrap gap-1 rounded-xl border border-[var(--hexa-border)] bg-[var(--hexa-surface)] p-1" role="group" aria-label="Order sections">
                {[{ id: 'overview', label: 'Overview', icon: Invoice01Icon }, { id: 'fulfillment', label: 'Fulfillment', icon: Key01Icon }, { id: 'activity', label: 'Activity', icon: Clock01Icon }].map(tab => <button key={tab.id} type="button" disabled={busy} aria-pressed={detailTab === tab.id} onClick={() => setDetailTab(tab.id)} className={`relative inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${detailTab === tab.id ? 'bg-purple-500/15 text-[var(--hexa-text)]' : 'text-[var(--hexa-muted)] hover:text-[var(--hexa-text)]'}`}><HugeiconsIcon icon={tab.icon} size={15}/>{tab.label}</button>)}
              </div>
              <span className="text-xs text-[var(--hexa-muted)]">{(selected.items || []).filter(item => deliveredIds.has(String(item._id))).length} / {selected.items?.length || 0} items delivered</span>
            </div>
            <motion.div key={detailTab} initial={reduceMotion ? false : { opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduceMotion ? 0 : 0.18 }} className="space-y-5">
            {detailTab === 'overview' && <>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div className="min-w-0 break-words rounded-xl border border-[var(--hexa-border)] bg-[var(--hexa-card)] p-4 text-xs">
                <span className="font-semibold text-[var(--hexa-muted)] block mb-1.5 uppercase tracking-wider text-[10px]">Customer</span>
                <p className="font-bold text-sm text-[var(--hexa-text)]">{selected.customer?.name}</p>
                <p className="text-[var(--hexa-muted)] mt-0.5">{selected.customer?.email}</p>
                <p className="font-mono text-purple-400 mt-0.5">{selected.customer?.phone || 'No phone'}</p>
                <div className="mt-2.5 flex flex-wrap gap-1.5 pt-2 border-t border-[var(--hexa-border)]">
                  {selected.customer?.phone && (
                    <button
                      type="button"
                      disabled={busy} onClick={() => blacklistCustomer('phone', selected.customer?.phone)}
                      className="rounded bg-rose-500/10 px-1.5 py-0.5 text-[10px] font-bold text-rose-400 hover:bg-rose-500/20 transition"
                      title="Blacklist customer phone"
                    >
                      Block phone
                    </button>
                  )}
                  {selected.customer?.email && (
                    <button
                      type="button"
                      disabled={busy} onClick={() => blacklistCustomer('email', selected.customer?.email)}
                      className="rounded bg-rose-500/10 px-1.5 py-0.5 text-[10px] font-bold text-rose-400 hover:bg-rose-500/20 transition"
                      title="Blacklist customer email"
                    >
                      Block email
                    </button>
                  )}
                </div>
              </div>
              <div className="min-w-0 break-words rounded-xl border border-[var(--hexa-border)] bg-[var(--hexa-card)] p-4 text-xs">
                <span className="font-semibold text-[var(--hexa-muted)] block mb-1.5 uppercase tracking-wider text-[10px]">Payment Details</span>
                <p className="font-semibold text-sm text-[var(--hexa-text)]">{selected.payment?.methodName}</p>
                {selected.payment?.paymentAccountNumber && (
                  <p className="text-[var(--hexa-muted)] mt-0.5">
                    Account: <span className="font-mono text-purple-400">{selected.payment?.paymentAccountNumber}</span>
                    {selected.payment?.accountType ? ` (${selected.payment?.accountType})` : ''}
                  </p>
                )}
                <p className="text-[var(--hexa-muted)] mt-1">
                  Sender: <span className="font-mono text-purple-300 font-semibold">{selected.payment?.senderNumber || '—'}</span>
                </p>
                <p className="text-[var(--hexa-muted)]">
                  TrxID: <span className="font-mono font-bold text-[var(--hexa-text)]">{selected.payment?.transactionId || '—'}</span>
                </p>
              </div>
              <Info label="Payment status" node={<StatusBadge value={selected.payment?.status} />} />
              <Info label="Order status" node={<StatusBadge value={selected.status} />} />
            </div>

            <section className="rounded-2xl border border-[var(--hexa-border)] bg-[var(--hexa-card)] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">Order items</h3><button type="button" onClick={() => setDetailTab('fulfillment')} className={secondaryButton}>Manage fulfillment</button></div>
              <div className="mt-3 space-y-3">
                {(selected.items || []).map((item) => {
                  const isBundle = (item.itemType || 'product') === 'bundle'
                  const delivered = deliveredIds.has(String(item._id))
                  return (
                    <div key={item._id} className="rounded-xl border border-[var(--hexa-border)] p-4">
                      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-semibold">{item.productName}</p>
                            {isBundle && <span className="rounded-full bg-purple-500/[0.09] px-2 py-0.5 text-[10px] font-bold uppercase text-purple-600"><HugeiconsIcon icon={GiftIcon} size={11} className="mr-1 inline" />Bundle</span>}
                            {delivered && <span className="rounded-full bg-emerald-500/[0.09] px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-600">Delivered</span>}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-[var(--hexa-muted)]">
                            <span>{isBundle ? `${item.components?.length || 0} component type(s)` : item.variantName || item.productType} × {item.quantity}</span>
                            {item.variantRegion && (
                              <span className="rounded bg-white/5 px-1.5 py-0.5 text-[10px] font-semibold text-purple-400">
                                {item.variantRegion}
                              </span>
                            )}
                            {item.variantPlatform && (
                              <span className="rounded bg-white/5 px-1.5 py-0.5 text-[10px] font-semibold text-sky-400">
                                {item.variantPlatform}
                              </span>
                            )}
                            {item.variantSku && (
                              <span className="rounded bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-emerald-400">
                                SKU: {item.variantSku}
                              </span>
                            )}
                          </div>
                          {item.dynamicFieldSnapshots?.length > 0 ? (
                            <div className="mt-2 flex flex-wrap items-center gap-1.5 rounded-lg border border-purple-500/20 bg-purple-500/[0.05] p-2">
                              <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-purple-400">
                                <HugeiconsIcon icon={GameController01Icon} size={13} /> Customer Data:
                              </span>
                              {item.dynamicFieldSnapshots.map((f, fIdx) => (
                                <button
                                  key={`item-df-${item._id}-${f.name || fIdx}`}
                                  type="button"
                                  title="Click to copy"
                                  onClick={() => copyCustomerValue(f.value)}
                                  className="inline-flex items-center gap-1 rounded bg-purple-500/10 px-2 py-0.5 text-xs font-semibold text-purple-300 transition hover:bg-purple-500/25"
                                >
                                  <span className="text-[10px] text-[var(--hexa-muted)]">{f.label}:</span>
                                  <span>{String(f.value)}</span>
                                  <HugeiconsIcon icon={Copy01Icon} size={10} className="opacity-70" />
                                </button>
                              ))}
                            </div>
                          ) : item.customerInputs && Object.keys(item.customerInputs).length > 0 && (
                            <div className="mt-2 flex flex-wrap items-center gap-1.5 rounded-lg border border-purple-500/20 bg-purple-500/[0.05] p-2">
                              <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-purple-400">
                                <HugeiconsIcon icon={GameController01Icon} size={13} /> Customer Data:
                              </span>
                              {Object.entries(item.customerInputs).filter(([, v]) => v).map(([k, v]) => (
                                <button
                                  key={`item-ci-${item._id}-${k}`}
                                  type="button"
                                  title="Click to copy"
                                  onClick={() => copyCustomerValue(v)}
                                  className="inline-flex items-center gap-1 rounded bg-purple-500/10 px-2 py-0.5 text-xs font-semibold text-purple-300 transition hover:bg-purple-500/25"
                                >
                                  <span className="text-[10px] text-[var(--hexa-muted)] capitalize">{k.replace(/([A-Z])/g, ' $1')}:</span>
                                  <span>{String(v)}</span>
                                  <HugeiconsIcon icon={Copy01Icon} size={10} className="opacity-70" />
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                        <span className="font-semibold">৳{Number(item.price * item.quantity).toLocaleString()}</span>
                      </div>

                      {isBundle && item.components?.length > 0 && (
                        <div className="mt-3 grid gap-2 sm:grid-cols-2">
                          {item.components.map((component, compIdx) => (
                            <div key={`comp-${item._id}-${component.productId}-${component.variantId || compIdx}`} className="rounded-lg bg-purple-500/[0.04] p-3 text-xs">
                              <p className="font-semibold">{component.productName}</p>
                              <p className="mt-1 text-[var(--hexa-muted)]">{component.variantName || 'Base product'} · {component.quantityPerBundle} per bundle × {item.quantity}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>

              <div className="mt-4 space-y-2 border-t border-[var(--hexa-border)] pt-4 text-sm">
                <PriceRow label="Subtotal" value={`৳${Number(selected.subtotal || 0).toLocaleString()}`} />
                {(selected.bundles || []).reduce((sum, bundle) => sum + Number(bundle.savings || 0), 0) > 0 && (
                  <PriceRow label="Bundle savings included" value={`৳${(selected.bundles || []).reduce((sum, bundle) => sum + Number(bundle.savings || 0), 0).toLocaleString()}`} positive />
                )}
                {selected.promotion?.discount > 0 && <PriceRow label="Campaign discount" value={`-৳${Number(selected.promotion.discount).toLocaleString()}`} />}
                {selected.coupon?.discount > 0 && <PriceRow label={`Coupon ${selected.coupon.code}`} value={`-৳${Number(selected.coupon.discount).toLocaleString()}`} />}
                {selected.walletApplied > 0 && <PriceRow label="Wallet" value={`-৳${Number(selected.walletApplied).toLocaleString()}`} />}
                <div className="flex justify-between border-t border-[var(--hexa-border)] pt-3 text-lg font-bold"><span>Total</span><span>৳{Number(selected.total || 0).toLocaleString()}</span></div>
              </div>
            </section>

            </>}
            {detailTab === 'fulfillment' && <div className="grid items-start gap-5 xl:grid-cols-[minmax(240px,0.85fr)_minmax(0,1.8fr)]">
              <section className="rounded-2xl border border-[var(--hexa-border)] bg-[var(--hexa-card)] p-4 sm:p-5">
                <h3 className="font-semibold">Payment verification</h3>
                <div className="mt-4 flex flex-wrap gap-2">
                  {[
                    { id: 'verified', label: 'Verify payment', activeLabel: '✓ Payment Verified' },
                    { id: 'rejected', label: 'Reject payment', activeLabel: '✓ Payment Rejected' },
                    { id: 'refunded', label: 'Refund payment', activeLabel: '✓ Payment Refunded' },
                  ].map((p) => {
                    const isActive = selected.payment?.status === p.id
                    return (
                      <button
                        key={p.id}
                        type="button"
                        disabled={busy || isActive || (p.id === 'verified' && ['rejected', 'refunded'].includes(selected.payment?.status))}
                        onClick={() => payment(p.id)}
                        className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
                          isActive
                            ? 'bg-purple-500/15 text-purple-400 border border-purple-500/40'
                            : 'border border-[var(--hexa-border)] bg-[var(--hexa-surface)] text-[var(--hexa-muted)] hover:text-[var(--hexa-text)] hover:border-purple-500/30'
                        } disabled:opacity-40 disabled:cursor-not-allowed`}
                      >
                        {isActive ? p.activeLabel : p.label}
                      </button>
                    )
                  })}
                </div>

                <h3 className="mt-6 font-semibold">Fulfillment status</h3>
                <div className="mt-3 flex flex-wrap gap-2">
                  {['confirmed', 'processing', 'delivered', 'cancelled'].map((value) => {
                    const isActive = selected.status === value
                    const isDisabled = value === 'delivered' && (!allItemsDelivered || selected.payment?.status !== 'verified')
                    return (
                      <button
                        key={value}
                        type="button"
                        disabled={busy || isActive || isDisabled}
                        onClick={() => orderStatus(value)}
                        className={`rounded-xl px-3.5 py-2 text-xs font-bold capitalize transition ${
                          isActive
                            ? 'bg-purple-500/15 text-purple-400 border border-purple-500/40'
                            : 'border border-[var(--hexa-border)] bg-[var(--hexa-surface)] text-[var(--hexa-muted)] hover:text-[var(--hexa-text)] hover:border-purple-500/30'
                        } disabled:opacity-40 disabled:cursor-not-allowed`}
                      >
                        {isActive ? `✓ ${value}` : value}
                      </button>
                    )
                  })}
                </div>
                {!allItemsDelivered && <p className="mt-2 text-xs text-[var(--hexa-muted)]">The UI enables “delivered” only after every order line has a delivery record.</p>}
              </section>

              <form onSubmit={deliver} aria-busy={busy} className="min-w-0 rounded-2xl border border-[var(--hexa-border)] bg-[var(--hexa-card)] p-4 sm:p-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[var(--hexa-border)] pb-4">
                  <div>
                    <h3 className="flex items-center gap-2 font-bold text-base text-[var(--hexa-text)]">
                      <HugeiconsIcon icon={Key01Icon} size={18} className="text-purple-400" />
                      Credential delivery
                    </h3>
                    <p className="mt-1 text-xs text-[var(--hexa-muted)]">
                      Deliver or update credentials for an order item.
                    </p>
                  </div>
                  {currentDelivered ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-3 py-1 text-xs font-bold text-emerald-400 self-start sm:self-auto">
                      <HugeiconsIcon icon={CheckmarkCircle01Icon} size={13} /> Delivered · Live Editing
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 border border-amber-500/30 px-3 py-1 text-xs font-bold text-amber-400 self-start sm:self-auto">
                      <HugeiconsIcon icon={Clock01Icon} size={13} /> Pending Fulfillment
                    </span>
                  )}
                </div>

                <fieldset disabled={busy} className="min-w-0 border-0 p-0">
                <div className="mt-4">
                  <label className="block">
                    <span className="hexa-label">Order item</span>
                    <select
                      className={orderInput}
                      value={delivery.orderItemId}
                      disabled={busy} onChange={(event) => selectOrderItem(event.target.value)}
                    >
                      {(selected.items || []).map((item) => {
                        const isDelivered = (selected.deliveries || []).some((d) => String(d.orderItemId) === String(item._id))
                        return (
                          <option key={item._id} value={item._id}>
                            {isDelivered ? '✓ [Delivered] ' : '⏳ [Pending] '}
                            {(item.itemType || 'product') === 'bundle' ? '[Bundle] ' : ''}
                            {item.productName}
                            {item.variantName ? ` — ${item.variantName}` : ''}
                            {` (Qty: ${item.quantity})`}
                          </option>
                        )
                      })}
                    </select>
                  </label>
                </div>

                {currentDelivered && (
                  <div className="mt-3.5 rounded-xl border border-purple-500/30 bg-purple-500/10 p-3 text-xs text-purple-200 flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2">
                      <HugeiconsIcon icon={Edit02Icon} size={16} className="shrink-0 mt-0.5 text-purple-400" />
                      <div>
                        <p className="font-semibold text-purple-300">Existing delivery</p>
                        <p className="mt-0.5 text-purple-200/80">
                          Saving changes updates the customer&apos;s delivery.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setDelivery((prev) => ({
                          ...prev,
                          email: '',
                          password: '',
                          licenseKey: '',
                          activationCode: '',
                          pin: '',
                          referenceId: '',
                          customText: '',
                          inventoryItemIds: [],
                          instructions: '',
                        }))
                        notify('Form cleared for issuing replacement credentials. Enter fresh details or choose Vault and click Deliver Credentials.')
                      }}
                      className="shrink-0 rounded-lg bg-purple-600/30 hover:bg-purple-600/50 border border-purple-400/40 px-2.5 py-1 text-xs font-semibold text-purple-200 transition"
                      title="Clear previously saved credentials to issue replacement keys"
                    >
                      Clear & Replace
                    </button>
                  </div>
                )}

                {/* Delivery Type Switcher Tabs */}
                <div className="mt-5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--hexa-muted)] block mb-2">
                    Delivery type
                  </span>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 2xl:grid-cols-4">
                    {[
                      { id: 'subscription', label: 'Subscription', icon: Tv01Icon },
                      { id: 'license', label: 'License / Key', icon: Key01Icon },
                      { id: 'topup', label: 'Game Top-Up', icon: GameController01Icon },
                      { id: 'giftcard', label: 'Gift Card', icon: GiftIcon },
                      { id: 'account', label: 'Account Login', icon: UserCircleIcon },
                      { id: 'custom', label: 'Custom Text', icon: Edit02Icon },
                      { id: 'vault', label: 'Vault Inventory', icon: PackageIcon },
                    ].map((tab) => {
                      const isActive = delivery.credType === tab.id
                      const Icon = tab.icon
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          disabled={busy} aria-pressed={isActive} onClick={() => setDelivery((current) => ({ ...current, credType: tab.id }))}
                          className={`flex items-center justify-center gap-1.5 rounded-xl border p-2.5 text-xs font-semibold transition ${
                            isActive
                              ? 'border-purple-500 bg-purple-500/15 text-purple-300 shadow-xs'
                              : 'border-[var(--hexa-border)] bg-[var(--hexa-card)]/60 text-[var(--hexa-muted)] hover:border-purple-500/30 hover:text-[var(--hexa-text)]'
                          }`}
                        >
                          <HugeiconsIcon icon={Icon} size={14} />
                          <span>{tab.label}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Form Fields by credType */}
                <div className="mt-5 space-y-4">
                  {/* Subscription Form */}
                  {delivery.credType === 'subscription' && (
                    <div className="space-y-4 rounded-xl border border-[var(--hexa-border)] bg-[var(--hexa-surface)] p-3 sm:p-4">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="block">
                          <span className="hexa-label">Email or username *</span>
                          <input
                            className={orderInput}
                            value={delivery.email}
                            onChange={(e) => setDelivery({ ...delivery, email: e.target.value })}
                            required
                          />
                        </label>
                        <div className="block">
                          <span className="hexa-label">Password *</span>
                          <SecretInput key={delivery.orderItemId} value={delivery.password} onChange={value => setDelivery(current => ({ ...current, password: value }))} />
                        </div>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-3">
                        <label className="block">
                          <span className="hexa-label">Profile</span>
                          <input
                            className={orderInput}
                            value={delivery.profileName}
                            onChange={(e) => setDelivery({ ...delivery, profileName: e.target.value })}
                          />
                        </label>
                        <label className="block">
                          <span className="hexa-label">PIN</span>
                          <input
                            className={orderInput}
                            value={delivery.pin}
                            onChange={(e) => setDelivery({ ...delivery, pin: e.target.value })}
                          />
                        </label>
                        <label className="block">
                          <span className="hexa-label">Validity</span>
                          <input
                            className={orderInput}
                            value={delivery.expiryDate}
                            onChange={(e) => setDelivery({ ...delivery, expiryDate: e.target.value })}
                          />
                        </label>
                      </div>
                      <label className="block">
                        <span className="hexa-label">Login URL</span>
                        <input
                          className={orderInput}
                          value={delivery.downloadUrl}
                          onChange={(e) => setDelivery({ ...delivery, downloadUrl: e.target.value })}
                        />
                      </label>
                      <label className="block">
                        <span className="hexa-label">Instructions</span>
                        <textarea
                          rows={2}
                          className={orderInput}
                          value={delivery.instructions}
                          onChange={(e) => setDelivery({ ...delivery, instructions: e.target.value })}
                        />
                      </label>
                    </div>
                  )}

                  {/* License Key Form */}
                  {delivery.credType === 'license' && (
                    <div className="space-y-4 rounded-xl border border-[var(--hexa-border)] bg-[var(--hexa-surface)] p-3 sm:p-4">
                      <label className="block">
                        <span className="hexa-label">License key *</span>
                        <input
                          className={orderInput}
                          value={delivery.licenseKey}
                          onChange={(e) => setDelivery({ ...delivery, licenseKey: e.target.value })}
                          required
                        />
                      </label>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="block">
                          <span className="hexa-label">Activation code</span>
                          <input
                            className={orderInput}
                            value={delivery.activationCode}
                            onChange={(e) => setDelivery({ ...delivery, activationCode: e.target.value })}
                          />
                        </label>
                        <label className="block">
                          <span className="hexa-label">Validity</span>
                          <input
                            className={orderInput}
                            value={delivery.expiryDate}
                            onChange={(e) => setDelivery({ ...delivery, expiryDate: e.target.value })}
                          />
                        </label>
                      </div>
                      <label className="block">
                        <span className="hexa-label">Download URL</span>
                        <input
                          className={orderInput}
                          value={delivery.downloadUrl}
                          onChange={(e) => setDelivery({ ...delivery, downloadUrl: e.target.value })}
                        />
                      </label>
                      <label className="block">
                        <span className="hexa-label">Activation Instructions</span>
                        <textarea
                          rows={2}
                          className={orderInput}
                          value={delivery.instructions}
                          onChange={(e) => setDelivery({ ...delivery, instructions: e.target.value })}
                        />
                      </label>
                    </div>
                  )}

                  {/* Game Top-Up Form */}
                  {delivery.credType === 'topup' && (
                    <div className="space-y-4 rounded-xl border border-purple-500/30 bg-purple-500/[0.04] p-4">
                      <div className="flex items-center gap-2">
                        <HugeiconsIcon icon={GameController01Icon} size={20} className="text-purple-400" />
                        <h4 className="font-bold text-sm text-[var(--hexa-text)]">
                          Game top-up
                        </h4>
                      </div>

                      {/* Customer player info */}
                      {currentOrderItem?.dynamicFieldSnapshots?.length > 0 ? (
                        <div className="rounded-xl border border-purple-500/20 bg-[var(--hexa-card)] p-3.5 space-y-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-purple-400">
                            Player Account Data (Click to copy):
                          </span>
                          <div className="grid gap-2 sm:grid-cols-2">
                            {currentOrderItem.dynamicFieldSnapshots.map((f, fIdx) => (
                              <button
                                key={`topup-df-${currentOrderItem?._id || 'topup'}-${f.name || fIdx}`}
                                type="button"
                                onClick={() => copyCustomerValue(f.value)}
                                className="flex items-center justify-between gap-2 rounded-lg bg-purple-500/10 border border-purple-500/20 p-2 text-left hover:bg-purple-500/20 transition"
                              >
                                <div className="min-w-0">
                                  <p className="text-[10px] text-[var(--hexa-muted)] font-semibold">{f.label}</p>
                                  <p className="font-mono text-xs font-bold text-purple-300 truncate">{String(f.value)}</p>
                                </div>
                                <HugeiconsIcon icon={Copy01Icon} size={14} className="text-purple-400 shrink-0" />
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : currentOrderItem?.customerInputs && Object.keys(currentOrderItem.customerInputs).length > 0 ? (
                        <div className="rounded-xl border border-purple-500/20 bg-[var(--hexa-card)] p-3.5 space-y-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-purple-400">
                            Player Account Data (Click to copy):
                          </span>
                          <div className="grid gap-2 sm:grid-cols-2">
                            {Object.entries(currentOrderItem.customerInputs).filter(([, v]) => v).map(([k, v]) => (
                              <button
                                key={`topup-ci-${currentOrderItem?._id || 'topup'}-${k}`}
                                type="button"
                                onClick={() => copyCustomerValue(v)}
                                className="flex items-center justify-between gap-2 rounded-lg bg-purple-500/10 border border-purple-500/20 p-2 text-left hover:bg-purple-500/20 transition"
                              >
                                <div className="min-w-0">
                                  <p className="text-[10px] text-[var(--hexa-muted)] uppercase font-semibold">{k.replace(/([A-Z])/g, ' $1')}</p>
                                  <p className="font-mono text-xs font-bold text-purple-300 truncate">{String(v)}</p>
                                </div>
                                <HugeiconsIcon icon={Copy01Icon} size={14} className="text-purple-400 shrink-0" />
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs text-[var(--hexa-muted)]">No custom player IDs attached to this line.</p>
                      )}

                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="block">
                          <span className="hexa-label">Transaction reference</span>
                          <input
                            className={orderInput}
                            value={delivery.referenceId}
                            onChange={(e) => setDelivery({ ...delivery, referenceId: e.target.value })}
                          />
                        </label>
                        <label className="block">
                          <span className="hexa-label">Confirmation Note</span>
                          <input
                            className={orderInput}
                            value={delivery.instructions}
                            onChange={(e) => setDelivery({ ...delivery, instructions: e.target.value })}
                          />
                        </label>
                      </div>
                    </div>
                  )}

                  {/* Gift Card Form */}
                  {delivery.credType === 'giftcard' && (
                    <div className="space-y-4 rounded-xl border border-[var(--hexa-border)] bg-[var(--hexa-surface)] p-3 sm:p-4">
                      <label className="block">
                        <span className="hexa-label">Voucher code *</span>
                        <input
                          className={orderInput}
                          value={delivery.licenseKey}
                          onChange={(e) => setDelivery({ ...delivery, licenseKey: e.target.value })}
                          required
                        />
                      </label>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="block">
                          <span className="hexa-label">PIN</span>
                          <input
                            className={orderInput}
                            value={delivery.pin}
                            onChange={(e) => setDelivery({ ...delivery, pin: e.target.value })}
                          />
                        </label>
                        <label className="block">
                          <span className="hexa-label">Expiry Date</span>
                          <input
                            className={orderInput}
                            value={delivery.expiryDate}
                            onChange={(e) => setDelivery({ ...delivery, expiryDate: e.target.value })}
                          />
                        </label>
                      </div>
                      <label className="block">
                        <span className="hexa-label">Redemption URL</span>
                        <input
                          className={orderInput}
                          value={delivery.downloadUrl}
                          onChange={(e) => setDelivery({ ...delivery, downloadUrl: e.target.value })}
                        />
                      </label>
                      <label className="block">
                        <span className="hexa-label">Redemption Instructions</span>
                        <textarea
                          rows={2}
                          className={orderInput}
                          value={delivery.instructions}
                          onChange={(e) => setDelivery({ ...delivery, instructions: e.target.value })}
                        />
                      </label>
                    </div>
                  )}

                  {/* Digital Account Form */}
                  {delivery.credType === 'account' && (
                    <div className="space-y-4 rounded-xl border border-[var(--hexa-border)] bg-[var(--hexa-surface)] p-3 sm:p-4">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="block">
                          <span className="hexa-label">Email or username *</span>
                          <input
                            className={orderInput}
                            value={delivery.email}
                            onChange={(e) => setDelivery({ ...delivery, email: e.target.value })}
                            required
                          />
                        </label>
                        <div className="block">
                          <span className="hexa-label">Password *</span>
                          <SecretInput key={delivery.orderItemId} value={delivery.password} onChange={value => setDelivery(current => ({ ...current, password: value }))} />
                        </div>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="block">
                          <span className="hexa-label">Backup code or PIN</span>
                          <input
                            className={orderInput}
                            value={delivery.pin}
                            onChange={(e) => setDelivery({ ...delivery, pin: e.target.value })}
                          />
                        </label>
                        <label className="block">
                          <span className="hexa-label">Validity</span>
                          <input
                            className={orderInput}
                            value={delivery.expiryDate}
                            onChange={(e) => setDelivery({ ...delivery, expiryDate: e.target.value })}
                          />
                        </label>
                      </div>
                      <label className="block">
                        <span className="hexa-label">Login Portal URL</span>
                        <input
                          className={orderInput}
                          value={delivery.downloadUrl}
                          onChange={(e) => setDelivery({ ...delivery, downloadUrl: e.target.value })}
                        />
                      </label>
                      <label className="block">
                        <span className="hexa-label">Instructions</span>
                        <textarea
                          rows={2}
                          className={orderInput}
                          value={delivery.instructions}
                          onChange={(e) => setDelivery({ ...delivery, instructions: e.target.value })}
                        />
                      </label>
                    </div>
                  )}

                  {/* Custom Text Form */}
                  {delivery.credType === 'custom' && (
                    <div className="space-y-4 rounded-xl border border-[var(--hexa-border)] bg-[var(--hexa-surface)] p-3 sm:p-4">
                      <label className="block">
                        <span className="hexa-label">Delivery details *</span>
                        <textarea
                          rows={4}
                          className={orderInput}
                          value={delivery.customText}
                          onChange={(e) => setDelivery({ ...delivery, customText: e.target.value })}
                        />
                      </label>
                      <label className="block">
                        <span className="hexa-label">Instructions (Optional)</span>
                        <textarea
                          rows={2}
                          className={orderInput}
                          value={delivery.instructions}
                          onChange={(e) => setDelivery({ ...delivery, instructions: e.target.value })}
                        />
                      </label>
                    </div>
                  )}

                  {/* Vault Inventory Picker */}
                  {delivery.credType === 'vault' && (
                    <div className="rounded-xl border border-[var(--hexa-border)] bg-[var(--hexa-card)] p-4">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="flex items-center gap-2 text-sm font-semibold">
                            <HugeiconsIcon icon={PackageIcon} size={16} className="text-purple-400" />
                            Inventory vault
                          </p>
                          <p className="mt-1 text-xs text-[var(--hexa-muted)]">
                            Required credential units: {expectedInventory.reduce((sum, entry) => sum + entry.quantity, 0)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={autoSelectInventory}
                          className="hexa-btn-secondary !px-3 !py-1.5 text-xs font-bold"
                        >
                          Auto-select
                        </button>
                      </div>

                      <div className="mt-3 max-h-48 space-y-1.5 overflow-y-auto pr-1">
                        {matchingInventory.length ? (
                          matchingInventory.map((inventory) => (
                            <label
                              key={inventory._id}
                              className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-[var(--hexa-border)]/60 bg-[var(--hexa-surface)]/50 p-2.5 text-xs hover:border-purple-500/30 transition"
                            >
                              <input
                                type="checkbox"
                                className="accent-purple-600 rounded"
                                checked={delivery.inventoryItemIds.includes(inventory._id)}
                                onChange={() => toggleInventory(inventory._id)}
                              />
                              <span className="min-w-0 flex-1 truncate font-medium">
                                {inventory.product?.name || 'Product'} · {inventory.previewLabel || 'Protected item'}
                                {inventory.variantId ? ' · (variant)' : ''}
                              </span>
                            </label>
                          ))
                        ) : (
                          <p className="text-xs text-[var(--hexa-muted)] py-3 text-center">
                            No matching available credentials for this item in vault.
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Dynamic Custom Fields Section */}
                  {!['vault', 'topup'].includes(delivery.credType) && (
                    <div className="rounded-xl border border-dashed border-[var(--hexa-border)] bg-[var(--hexa-surface)]/40 p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[var(--hexa-text)] flex items-center gap-1.5">
                          <HugeiconsIcon icon={PlusSignIcon} size={13} className="text-purple-400" />
                          Additional fields
                        </span>
                        <button
                          type="button"
                          onClick={addCustomField}
                          className="text-xs font-semibold text-purple-400 hover:text-purple-300 hover:underline"
                        >
                          + Add Field
                        </button>
                      </div>

                      {(delivery.customFields || []).map((cf, index) => (
                        <div key={index} className="flex items-center gap-2">
                          <input
                            className="hexa-input !w-1/3 !text-sm"
                            placeholder="Field name" aria-label="Custom field name"
                            value={cf.key}
                            onChange={(e) => updateCustomField(index, 'key', e.target.value)}
                          />
                          <input
                            className="hexa-input min-w-0 flex-1 !text-sm"
                            placeholder="Value" aria-label="Custom field value"
                            value={cf.value}
                            onChange={(e) => updateCustomField(index, 'value', e.target.value)}
                          />
                          <button
                            type="button"
                            onClick={() => removeCustomField(index)}
                            className="rounded-lg p-2 text-rose-400 hover:bg-rose-500/10 text-xs font-bold"
                            title="Remove field"
                          >
                            ✕
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Summary & Mark as Delivered Checkbox */}
                <div className="mt-5 pt-4 border-t border-[var(--hexa-border)] space-y-3">
                  <label className="block">
                    <span className="hexa-label">Delivery summary</span>
                    <input
                      className={orderInput}
                      value={delivery.summary}
                      onChange={(e) => setDelivery({ ...delivery, summary: e.target.value })}
                    />
                  </label>

                  <label className="flex items-center gap-2.5 cursor-pointer rounded-xl border border-[var(--hexa-border)] bg-[var(--hexa-card)] p-3 text-xs">
                    <input
                      type="checkbox"
                      className="accent-purple-600 rounded h-4 w-4"
                      checked={Boolean(delivery.markDelivered)}
                      onChange={(e) => setDelivery({ ...delivery, markDelivered: e.target.checked })}
                    />
                    <div>
                      <span className="font-bold text-[var(--hexa-text)]">
                        Mark order as &quot;Delivered&quot; upon saving
                      </span>
                      <p className="text-[11px] text-[var(--hexa-muted)] mt-0.5">
                        Requests final delivery status when saving.
                      </p>
                    </div>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={busy || !currentOrderItem} className="hexa-btn mt-5 w-full justify-center !py-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <HugeiconsIcon icon={Key01Icon} size={18} />
                  {busy ? 'Saving…' : currentDelivered ? 'Update delivery' : 'Save & deliver'}
                </button>
                </fieldset>
              </form>
            </div>

            }
            {detailTab === 'fulfillment' && selected.deliveries?.length > 0 && (
              <section className="rounded-xl border border-purple-500/30 bg-purple-500/[0.03] p-5">
                <h3 className="font-bold text-base text-[var(--hexa-text)] flex items-center gap-2 mb-3">
                  <HugeiconsIcon icon={Key01Icon} size={18} className="text-purple-500" /> Delivered credentials
                </h3>
                <div className="space-y-4">
                  {selected.deliveries.map((deliveryEntry) => (
                    <div key={deliveryEntry._id} className="rounded-xl border border-[var(--hexa-border)] bg-[var(--hexa-card)] p-4 shadow-sm">
                      <div className="flex items-center justify-between mb-3 border-b border-[var(--hexa-border)]/50 pb-2">
                        <span className="font-bold text-xs text-[var(--hexa-text)]">{deliveryEntry.summary || 'Digital Delivery'}</span>
                        <span className="text-[11px] text-[var(--hexa-muted)]">{new Date(deliveryEntry.deliveredAt).toLocaleString()}</span>
                      </div>
                      <DeliveryDetailsViewer details={deliveryEntry.details} summary={deliveryEntry.summary} />
                    </div>
                  ))}
                </div>
              </section>
            )}

            {detailTab === 'activity' && <>
            <section className="rounded-2xl border border-[var(--hexa-border)] bg-[var(--hexa-card)] p-4 sm:p-5">
              <h3 className="font-semibold">Internal note</h3>
              <p className="mt-1 text-xs text-[var(--hexa-muted)]">Visible to administrators only. Do not place passwords or login secrets here.</p>
              <textarea rows="4" maxLength="3000" className="hexa-input mt-3" value={note} onChange={(event) => setNote(event.target.value)} />
              <div className="mt-3 flex justify-end"><button type="button" onClick={saveNote} disabled={busy} className={secondaryButton}>Save note</button></div>
            </section>

            <section className="rounded-2xl border border-[var(--hexa-border)] bg-[var(--hexa-card)] p-4 sm:p-5">
              <h3 className="font-semibold">Timeline</h3>
              <div className="mt-4 space-y-3">
                {!selected.timeline?.length && <p className="text-sm text-[var(--hexa-muted)]">No activity yet.</p>}
                {(selected.timeline || []).map((event) => (
                  <div key={event._id} className="border-l-2 border-purple-500/40 pl-4 py-2">
                    <p className="text-sm font-medium">{event.event}</p>
                    <p className="mt-1 text-xs text-[var(--hexa-muted)]">{new Date(event.createdAt).toLocaleString()}</p>
                  </div>
                ))}
              </div>
            </section>
            </>}
            </motion.div>
          </div>
        )}
      </Modal>

      {/* Printable Invoice Modal */}
      <Modal
        open={Boolean(invoiceOrder)}
        onClose={() => setInvoiceOrder(null)}
        title={`Invoice: ${invoiceOrder?.orderNumber || ''}`}
        maxWidth="max-w-3xl"
      >
        {invoiceOrder && (
          <div className="space-y-6 text-xs text-[var(--hexa-text)]">
            {/* Action Bar */}
            <div className="flex items-center justify-between pb-4 border-b border-[var(--hexa-border)]">
              <span className="text-xs text-[var(--hexa-muted)]">
                Order Placed: {new Date(invoiceOrder.createdAt).toLocaleDateString()}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="hexa-btn text-xs !bg-sky-600 hover:!bg-sky-500 flex items-center gap-1.5"
                >
                  <HugeiconsIcon icon={Invoice01Icon} size={14} /> Print Invoice
                </button>
                <button
                  type="button"
                  onClick={() => setInvoiceOrder(null)}
                  className="hexa-btn-secondary text-xs"
                >
                  Close
                </button>
              </div>
            </div>

            {/* Printable Content Area */}
            <div id="printable-invoice" className="space-y-6 rounded-xl border border-gray-200 bg-white p-4 text-gray-900 sm:p-8">
              {/* Header */}
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-gray-200 pb-5">
                <div className="flex items-center gap-3">
                  <BrandLogo variant="icon" size="lg" />
                  <div>
                    <h2 className="text-2xl font-black tracking-tight text-gray-900">HEXA SHOP</h2>
                    <p className="text-xs text-gray-500 font-medium">Digital Gaming & Premium Software Store</p>
                    <p className="text-xs text-gray-400 mt-0.5">support@hexashop.com · www.hexashop.com</p>
                  </div>
                </div>
                <div className="text-right">
                  <h3 className="text-lg font-bold text-gray-800">INVOICE</h3>
                  <p className="font-mono text-xs font-semibold text-purple-600 mt-0.5">#{invoiceOrder.orderNumber}</p>
                  <p className="text-xs text-gray-500 mt-1">Date: {new Date(invoiceOrder.createdAt).toLocaleDateString()}</p>
                  <div className={`mt-2 inline-flex items-center rounded-full px-2.5 py-1 text-[10px] font-semibold ${invoiceOrder.payment?.status === 'verified' ? 'bg-emerald-100 text-emerald-800' : ['rejected', 'refunded'].includes(invoiceOrder.payment?.status) ? 'bg-gray-100 text-gray-800' : 'bg-amber-100 text-amber-800'}`}>
                    Payment: {invoiceOrder.payment?.status || 'unpaid'}
                  </div>
                </div>
              </div>

              {/* Bill To & Payment Info */}
              <div className="grid gap-4 border-b border-gray-200 pb-5 text-xs sm:grid-cols-2">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Billed To:</p>
                  <p className="font-bold text-sm text-gray-800 mt-1">{invoiceOrder.customer?.name || 'Customer'}</p>
                  <p className="text-gray-600">{invoiceOrder.customer?.email}</p>
                  {invoiceOrder.customer?.phone && <p className="text-gray-600">Phone: {invoiceOrder.customer?.phone}</p>}
                </div>
                <div className="sm:text-right">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Payment Details:</p>
                  <p className="font-semibold text-gray-800 mt-1">Method: {invoiceOrder.payment?.methodName || 'Online'}</p>
                  {invoiceOrder.payment?.transactionId && (
                    <p className="font-mono text-gray-600">TrxID: {invoiceOrder.payment.transactionId}</p>
                  )}
                  {invoiceOrder.payment?.senderNumber && (
                    <p className="text-gray-600">Sender: {invoiceOrder.payment.senderNumber}</p>
                  )}
                  <p className="text-gray-500 mt-1">Fulfillment: <span className="font-semibold capitalize text-gray-700">{invoiceOrder.status}</span></p>
                </div>
              </div>

              {/* Items Table */}
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b-2 border-gray-200 text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                    <th className="py-2">Item Description</th>
                    <th className="py-2 text-center">Qty</th>
                    <th className="py-2 text-right">Price</th>
                    <th className="py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {(invoiceOrder.items || []).map((item, idx) => (
                    <tr key={item._id || idx}>
                      <td className="py-2.5">
                        <p className="font-bold text-gray-800">{item.productName}</p>
                        {item.variantName && (
                          <p className="text-[11px] text-gray-500">{item.variantName}</p>
                        )}
                      </td>
                      <td className="py-2.5 text-center font-medium text-gray-700">{item.quantity}</td>
                      <td className="py-2.5 text-right font-medium text-gray-700">৳{Number(item.price || 0).toLocaleString()}</td>
                      <td className="py-2.5 text-right font-bold text-gray-900">৳{Number((item.price || 0) * (item.quantity || 1)).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Total Calculation */}
              <div className="border-t-2 border-gray-200 pt-4 space-y-1.5 text-xs text-right">
                <div className="flex justify-between text-gray-600">
                  <span>Subtotal:</span>
                  <span className="font-medium">৳{Number(invoiceOrder.subtotal || 0).toLocaleString()}</span>
                </div>
                {invoiceOrder.coupon?.discount > 0 && (
                  <div className="flex justify-between text-emerald-600">
                    <span>Coupon ({invoiceOrder.coupon.code}):</span>
                    <span>-৳{Number(invoiceOrder.coupon.discount).toLocaleString()}</span>
                  </div>
                )}
                {invoiceOrder.promotion?.discount > 0 && (
                  <div className="flex justify-between text-emerald-600">
                    <span>Promotion Discount:</span>
                    <span>-৳{Number(invoiceOrder.promotion.discount).toLocaleString()}</span>
                  </div>
                )}
                {invoiceOrder.walletApplied > 0 && (
                  <div className="flex justify-between text-emerald-600">
                    <span>Wallet Credit Applied:</span>
                    <span>-৳{Number(invoiceOrder.walletApplied).toLocaleString()}</span>
                  </div>
                )}
                <div className="flex justify-between text-base font-black text-gray-900 border-t border-gray-200 pt-2">
                  <span>Grand Total:</span>
                  <span className="text-purple-700">৳{Number(invoiceOrder.total || 0).toLocaleString()}</span>
                </div>
              </div>

              {/* Footer Note */}
              <div className="border-t border-gray-200 pt-4 text-center text-[11px] text-gray-400">
                <p>Thank you for purchasing with Hexa Shop! All digital licenses & account credentials can be reviewed in your customer portal.</p>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </>
  )
}

function buildExpectedInventory(item) {
  if (!item) return []
  if ((item.itemType || 'product') === 'bundle') {
    return (item.components || []).map((component) => ({
      productId: String(component.productId),
      variantId: component.variantId ? String(component.variantId) : '',
      quantity: Number(component.quantityPerBundle || 1) * Number(item.quantity || 1),
      name: component.productName,
    }))
  }
  return [{
    productId: String(item.productId),
    variantId: item.variantId ? String(item.variantId) : '',
    quantity: Number(item.quantity || 1),
    name: item.productName,
  }]
}

function inventoryMatches(inventory, expected) {
  const productId = typeof inventory.product === 'object' ? inventory.product?._id : inventory.product
  return String(productId || '') === expected.productId && String(inventory.variantId || '') === expected.variantId
}

function PriceRow({ label, value, positive = false }) {
  return <div className="flex justify-between gap-3 text-[var(--hexa-muted)]"><span>{label}</span><span className={positive ? 'font-semibold text-emerald-600' : ''}>{value}</span></div>
}

function Info({ label, value, node }) {
  return (
    <div className="rounded-xl border border-[var(--hexa-border)] p-4">
      <p className="text-xs uppercase tracking-wider text-[var(--hexa-muted)]">{label}</p>
      {node || <p className="mt-2 whitespace-pre-line text-sm leading-6 text-[var(--hexa-text-soft)]">{value}</p>}
    </div>
  )
}


const orderInput = 'hexa-input !w-full !min-h-[42px] !rounded-xl !text-sm focus-visible:!outline-none focus-visible:!ring-2 focus-visible:!ring-purple-500/40 disabled:opacity-60'
const secondaryButton = 'inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-xl border border-[var(--hexa-border)] bg-[var(--hexa-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--hexa-text)] transition-colors hover:border-purple-500/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500/50 disabled:cursor-not-allowed disabled:opacity-50'
const money = value => `৳${Number(value || 0).toLocaleString('en-BD', { maximumFractionDigits: 2 })}`
const humanize = value => String(value || '').replace(/_/g, ' ').replace(/^./, c => c.toUpperCase())
function orderDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('en-BD', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}
function csvCell(value) {
  let text = String(value ?? '')
  if (typeof value === 'string' && /^[\s]*[=+@-]|^[\t\r\n]/.test(text)) text = "'" + text
  return `"${text.replace(/"/g, '""')}"`
}
function OrderMetric({ icon, label, value, loading, error, tone = 'purple' }) {
  const colors = { purple: 'bg-purple-500/10 text-purple-400', amber: 'bg-amber-500/10 text-amber-400', emerald: 'bg-emerald-500/10 text-emerald-400' }
  return <div className="min-w-0 rounded-2xl border border-[var(--hexa-border)] bg-[var(--hexa-card)] p-4 sm:p-5"><div className="flex items-center justify-between gap-2"><p className="text-xs font-medium text-[var(--hexa-muted)]">{label}</p><span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${colors[tone]}`}><HugeiconsIcon icon={icon} size={18}/></span></div>{loading ? <div className="mt-3 h-7 w-24 rounded-lg bg-[var(--hexa-border)] motion-safe:animate-pulse"/> : <p className="mt-2 break-words text-2xl font-semibold tracking-tight tabular-nums text-[var(--hexa-text)]">{error ? '—' : value}</p>}</div>
}
function OrderEmpty({ icon, title, description, action }) {
  return <div className="flex flex-col items-center gap-3 px-5 py-14 text-center"><span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--hexa-border)] bg-[var(--hexa-surface)] text-[var(--hexa-muted)]"><HugeiconsIcon icon={icon} size={22}/></span><div><h3 className="text-sm font-semibold text-[var(--hexa-text)]">{title}</h3><p className="mt-1 text-xs text-[var(--hexa-muted)]">{description}</p></div>{action}</div>
}
function OrderActions({ order, inspect, openInvoice, inspecting, invoiceLoading }) {
  return <div className="flex items-center gap-2"><button type="button" onClick={() => inspect(order._id)} disabled={Boolean(inspecting)} title="Inspect order" aria-label={`Inspect order ${order.orderNumber}`} className={secondaryButton}><HugeiconsIcon icon={ViewIcon} size={15}/><span className="md:hidden">{inspecting === order._id ? 'Opening…' : 'Inspect'}</span>{inspecting === order._id && <span className="hidden md:inline">…</span>}</button><button type="button" onClick={() => openInvoice(order)} disabled={invoiceLoading} title="View invoice" aria-label={`Invoice ${order.orderNumber}`} className={secondaryButton}><HugeiconsIcon icon={Invoice01Icon} size={15}/><span className="md:hidden">Invoice</span></button></div>
}
function SecretInput({ value, onChange }) {
  const [visible, setVisible] = useState(false)
  return <div className="relative"><input required aria-label="Password" autoComplete="off" type={visible ? 'text' : 'password'} value={value} onChange={event => onChange(event.target.value)} className={`${orderInput} !pr-16`} /><button type="button" aria-label={visible ? 'Hide password' : 'Show password'} aria-pressed={visible} onClick={() => setVisible(v => !v)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md px-2 py-1.5 text-xs font-medium text-[var(--hexa-muted)] hover:text-[var(--hexa-text)]">{visible ? 'Hide' : 'Show'}</button></div>
}
