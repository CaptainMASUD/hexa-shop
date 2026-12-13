/**
 * Automatically injects Cloudinary delivery optimizations (f_auto, q_auto, width limit)
 * while leaving non-Cloudinary or already-transformed URLs untouched.
 */
export function optimizeImageUrl(url, width = 600) {
  if (!url || typeof url !== 'string') return url || ''
  if (url.includes('res.cloudinary.com') && url.includes('/image/upload/')) {
    const marker = '/image/upload/'
    const idx = url.indexOf(marker)
    const prefix = url.slice(0, idx)
    const rest = url.slice(idx + marker.length)
    if (rest && !/^(?:[a-z]{1,2}_[^/]+,)*[a-z]{1,2}_[^/]+\//.test(rest)) {
      return `${prefix}${marker}f_auto,q_auto,w_${width},c_limit/${rest}`
    }
  }
  return url
}
