import { api } from './client'
import { cachedGet, invalidateClientCache } from './apiCache'

export const getCategories = () => cachedGet('/categories', {}, 120000).then((r) => r.data)
export const getHomeData = () => cachedGet('/marketplace/home', {}, 60000).then((r) => r.data)
export const getBundles = (params = {}) => cachedGet('/marketplace/bundles', { params }, 60000).then((r) => r.data)
export const getBundle = (slug) => cachedGet(`/marketplace/bundles/${slug}`, {}, 60000).then((r) => r.data)
export const getPromotions = () => cachedGet('/marketplace/promotions', {}, 60000).then((r) => r.data)
export const getPublicSettings = () => cachedGet('/marketplace/settings', {}, 120000).then((r) => r.data)
export const validateCoupon = (payload) => api.post('/marketplace/coupons/validate', payload).then((r) => r.data.data)
export const getCheckoutQuote = (payload) => api.post('/marketplace/quote', payload).then((r) => r.data.data)
export const getInvoice = (orderId) => api.get(`/marketplace/invoice/${orderId}`).then((r) => r.data.data)

export const getWishlist = () => cachedGet('/engagement/wishlist', {}, 20000, true).then((r) => r.data)
export const addWishlist = (id) =>
  api.post(`/engagement/wishlist/${id}`).then((r) => {
    invalidateClientCache('/engagement/wishlist')
    invalidateClientCache('/engagement/recommendations')
    return r.data
  })
export const removeWishlist = (id) =>
  api.delete(`/engagement/wishlist/${id}`).then((r) => {
    invalidateClientCache('/engagement/wishlist')
    invalidateClientCache('/engagement/recommendations')
    return r.data
  })
export const getProductReviews = (id, params = {}) => cachedGet(`/engagement/reviews/product/${id}`, { params }, 30000)
export const checkCanReview = (id) => api.get(`/engagement/reviews/can-review/${id}`).then((r) => r.data.data)
export const saveReview = (payload) =>
  api.post('/engagement/reviews', payload).then((r) => {
    invalidateClientCache('/engagement/reviews/product')
    invalidateClientCache('/products')
    return r.data
  })
export const deleteReview = (id) =>
  api.delete(`/engagement/reviews/${id}`).then((r) => {
    invalidateClientCache('/engagement/reviews/product')
    invalidateClientCache('/products')
    return r.data
  })
export const recordRecentlyViewed = (id) =>
  api.post(`/engagement/recently-viewed/${id}`).then((r) => {
    invalidateClientCache('/engagement/recently-viewed')
    return r.data
  })
export const getRecentlyViewed = () => cachedGet('/engagement/recently-viewed', {}, 30000, true).then((r) => r.data)
export const getRecommendations = () => cachedGet('/engagement/recommendations', {}, 30000, true).then((r) => r.data)
export const getNotifications = () => cachedGet('/engagement/notifications', {}, 20000, true).then((r) => r.data)
export const readNotification = (id) =>
  api.patch(`/engagement/notifications/${id}/read`).then((r) => {
    invalidateClientCache('/engagement/notifications')
    return r.data
  })
export const readAllNotifications = () =>
  api.patch('/engagement/notifications/read-all').then((r) => {
    invalidateClientCache('/engagement/notifications')
    return r.data
  })
export const getSubscriptions = () => cachedGet('/engagement/subscriptions', {}, 30000, true).then((r) => r.data)
export const setAutoRenew = (id, autoRenew) =>
  api.patch(`/engagement/subscriptions/${id}/auto-renew`, { autoRenew }).then((r) => {
    invalidateClientCache('/engagement/subscriptions')
    return r.data.data
  })
export const getWallet = () => api.get('/engagement/wallet').then((r) => r.data.data)
export const getReferral = () => api.get('/engagement/referral').then((r) => r.data.data)
export const getTickets = () => api.get('/engagement/support-tickets').then((r) => r.data.data)
export const getTicket = (id) => api.get(`/engagement/support-tickets/${id}`).then((r) => r.data.data)
export const createTicket = (payload) => api.post('/engagement/support-tickets', payload).then((r) => r.data.data)
export const replyTicket = (id, message) => api.post(`/engagement/support-tickets/${id}/replies`, { message }).then((r) => r.data.data)
export const getRefunds = () => api.get('/engagement/refunds').then((r) => r.data.data)
export const createRefund = (payload) => api.post('/engagement/refunds', payload).then((r) => r.data.data)
export const getSessions = () => api.get('/engagement/sessions').then((r) => r.data.data)
export const revokeSession = (id) => api.delete(`/engagement/sessions/${id}`).then((r) => r.data)
export const getActivity = () => api.get('/engagement/activity').then((r) => r.data.data)
export const cancelOrder = (id) =>
  api.patch(`/orders/${id}/cancel`).then((r) => {
    invalidateClientCache('/engagement/subscriptions')
    invalidateClientCache('/marketplace/home')
    invalidateClientCache('/products')
    return r.data.data
  })
export const setup2FA = () => api.post('/auth/2fa/setup').then((r) => r.data.data)
export const enable2FA = (otp) => api.post('/auth/2fa/enable', { otp }).then((r) => r.data)
export const disable2FA = (otp) => api.post('/auth/2fa/disable', { otp }).then((r) => r.data)
export const getAffiliatePayouts = () => api.get('/marketplace/affiliate/payouts').then((r) => r.data.data)
export const requestAffiliatePayout = (payload) => api.post('/marketplace/affiliate/payouts', payload).then((r) => r.data)

export const getWalletCreditPackages = () => cachedGet('/engagement/wallet/packages', {}, 120000).then((r) => r.data)
export const createWalletCreditPurchase = (payload) => api.post('/engagement/wallet/purchases', payload).then((r) => r.data.data)
export const getMyWalletCreditPurchases = (params = {}) => api.get('/engagement/wallet/purchases', { params }).then((r) => r.data)
export const getMyWalletCreditPurchase = (id) => api.get(`/engagement/wallet/purchases/${id}`).then((r) => r.data.data)
export const getMyWalletTransactions = (params = {}) => api.get('/engagement/wallet/transactions', { params }).then((r) => r.data)
