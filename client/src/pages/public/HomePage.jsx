import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { HugeiconsIcon } from '@hugeicons/react'
import {
 ArrowDown01Icon,
 ArrowRight01Icon,
 FlameIcon,
 GiftIcon,
 HelpCircleIcon,
 PackageIcon,
 Shield01Icon,
 ShoppingBag01Icon,
 SparklesIcon,
 Tick02Icon,
} from '@hugeicons/core-free-icons'

import { getBanners, getCategories, getProducts } from '../../api/catalog.api'
import {
 getHomeData,
 getBundles,
 getPromotions,
 getPublicSettings,
 getRecommendations,
 getRecentlyViewed,
} from '../../api/features.api'

import ProductCard from '../../components/ProductCard'
import EmptyState from '../../components/EmptyState'
import usePageMeta from '../../hooks/usePageMeta'
import { useAuth } from '../../contexts/AuthContext'
import { useCurrency } from '../../contexts/CurrencyContext'
import { optimizeImageUrl } from '../../utils/optimizeImage'

const EASE = [0.22, 1, 0.36, 1]
const HERO_INTERVAL = 6000

const reveal = {
 hidden: { opacity: 0, y: 12 },
 visible: { opacity: 1, y: 0, transition: { duration: 0.34, ease: EASE } },
}
const stagger = {
 hidden: {},
 visible: { transition: { staggerChildren: 0.045 } },
}

export default function HomePage() {
 const { user } = useAuth()
 const { format } = useCurrency()
 const reduceMotion = useReducedMotion()

 const [categories, setCategories] = useState([])
 const [featured, setFeatured] = useState([])
 const [popular, setPopular] = useState([])
 const [banners, setBanners] = useState([])
 const [bundles, setBundles] = useState([])
 const [promotions, setPromotions] = useState([])
 const [recommended, setRecommended] = useState([])
 const [recent, setRecent] = useState([])
 const [settings, setSettings] = useState(null)
 const [loading, setLoading] = useState(true)

 usePageMeta(
  settings?.seo?.title || 'HEXA — Digital Products, Games & Subscriptions',
  settings?.seo?.description || 'Shop streaming subscriptions, games, software, AI tools and other digital products through HEXA.'
 )

 useEffect(() => {
  let mounted = true
  getHomeData()
   .then((homeData) => {
    if (!mounted) return
    if (!homeData) throw new Error('Homepage data unavailable')
    setCategories(homeData.categories || [])
    setFeatured(homeData.featured || [])
    setPopular(homeData.popular || [])
    setBanners(homeData.banners || [])
    setBundles(homeData.bundles || [])
    setPromotions(homeData.promotions || [])
    setSettings(homeData.settings || null)
   })
   .catch(() => Promise.allSettled([
    getCategories(),
    getProducts({ featured: 'true', limit: 8 }),
    getProducts({ popular: 'true', limit: 8, sort: 'popular' }),
    getBanners(),
    getBundles({ featured: 'true' }),
    getPromotions(),
    getPublicSettings(),
   ]).then(([
    categoryResponse, featuredResponse, popularResponse, bannerResponse,
    bundleResponse, promotionResponse, publicSettings,
   ]) => {
    if (!mounted) return
    const value = (result) => result.status === 'fulfilled' ? result.value : undefined
    setCategories(value(categoryResponse) || [])
    setFeatured(value(featuredResponse)?.data || [])
    setPopular(value(popularResponse)?.data || [])
    setBanners(value(bannerResponse) || [])
    setBundles(value(bundleResponse) || [])
    setPromotions(value(promotionResponse) || [])
    setSettings(value(publicSettings) || null)
   }))
   .catch(() => {})
   .finally(() => { if (mounted) setLoading(false) })
  return () => { mounted = false }
 }, [])

 useEffect(() => {
  if (!user) {
   setRecommended([])
   setRecent([])
   return undefined
  }
  let mounted = true
  Promise.all([getRecommendations(), getRecentlyViewed()])
   .then(([recommendationResponse, recentlyViewedResponse]) => {
    if (!mounted) return
    setRecommended(recommendationResponse || [])
    setRecent((recentlyViewedResponse || []).map((item) => item?.product).filter(Boolean))
   })
   .catch(() => {})
  return () => { mounted = false }
 }, [user])

 const heroBanners = useMemo(() => {
  return banners.filter((item) => item?.placement === 'hero' && typeof item.image?.url === 'string' && item.image.url.trim())
 }, [banners])
 const adBanners = useMemo(() => banners.filter((item) => item.placement !== 'hero'), [banners])
 const productBanners = useMemo(() => featured.filter((item) => item.bannerImage?.url).slice(0, 3), [featured])

 return (
  <div className="min-h-screen overflow-hidden bg-[var(--hexa-bg)] text-[var(--hexa-text)] transition-colors duration-200">
   <HeroSection heroBanners={heroBanners} loading={loading} reduceMotion={reduceMotion} />
   {settings?.homepage?.showCategories !== false && categories.length > 0 && <CategorySection categories={categories} reduceMotion={reduceMotion} />}
   {adBanners.length > 0 && <CampaignSection banners={adBanners.slice(0, 2)} reduceMotion={reduceMotion} />}
   {settings?.homepage?.showFeatured !== false && <ProductSection loading={loading} products={featured} kicker="Featured picks" title="Featured products" link="/products?featured=true" reduceMotion={reduceMotion} />}
   {productBanners.length > 0 && <SpotlightSection products={productBanners} reduceMotion={reduceMotion} />}
   {settings?.homepage?.showBundles !== false && bundles.length > 0 && <BundleSection bundles={bundles.slice(0, 6)} format={format} reduceMotion={reduceMotion} />}
   {settings?.homepage?.showPromotions !== false && promotions.length > 0 && <PromotionSection promotions={promotions.slice(0, 6)} reduceMotion={reduceMotion} />}
   {recommended.length > 0 && <ProductSection products={recommended.slice(0, 8)} kicker="For you" title="Recommended for you" reduceMotion={reduceMotion} />}
   {settings?.homepage?.showPopular !== false && popular.length > 0 && <ProductSection products={popular} kicker="Trending now" title="Popular right now" reduceMotion={reduceMotion} />}
   {recent.length > 0 && <ProductSection products={recent.slice(0, 4)} kicker="Continue browsing" title="Recently viewed" reduceMotion={reduceMotion} />}
   {settings?.homepage?.showWhyHexa !== false && <WhyHexaSection reduceMotion={reduceMotion} />}
   {settings?.faq?.length > 0 && <FaqSection faqs={settings.faq.slice(0, 6)} reduceMotion={reduceMotion} />}
  </div>
 )
}

// Only real campaign images are eligible. No bundled/default artwork is used.
const heroImageCache = new Map()
const HERO_IMAGE_TIMEOUT = 10000

function getHeroImage(banner) {
 const url = banner?.image?.url?.trim()
 return url ? optimizeImageUrl(url, 1800) || null : null
}

function preloadHeroImage(src) {
 if (!src) return Promise.resolve(false)
 if (heroImageCache.has(src)) return heroImageCache.get(src)
 const promise = new Promise((resolve) => {
  const img = new Image()
  let settled = false
  const finish = (ok) => {
   if (settled) return
   settled = true
   clearTimeout(timeout)
   img.onload = null
   img.onerror = null
   resolve(ok)
  }
  const timeout = setTimeout(() => finish(false), HERO_IMAGE_TIMEOUT)
  img.onload = () => {
   if (!img.naturalWidth) return finish(false)
   if (img.decode) img.decode().then(() => finish(true), () => finish(false))
   else finish(true)
  }
  img.onerror = () => finish(false)
  img.src = src
 })
 heroImageCache.set(src, promise)
 if (heroImageCache.size > 16) heroImageCache.delete(heroImageCache.keys().next().value)
 promise.then((ok) => {
  if (!ok && heroImageCache.get(src) === promise) heroImageCache.delete(src)
 })
 return promise
}

// Matches the final banner footprint. The shimmer is deliberately restrained.
function HeroSkeleton({ reduceMotion }) {
 return (
  <motion.div
   key="hero-skeleton"
   aria-hidden="true"
   initial={false}
   animate={{ opacity: 1 }}
   exit={{ opacity: 0 }}
   transition={{ duration: reduceMotion ? 0 : 0.42, ease: EASE }}
   className="pointer-events-none absolute inset-0 z-[5] overflow-hidden bg-[var(--hexa-card)]"
  >
   <div className="absolute inset-0 rounded-[inherit] border border-[var(--hexa-border)] bg-[radial-gradient(ellipse_at_78%_25%,rgba(139,92,246,.075),transparent_65%)]" />
   {!reduceMotion && (
    <motion.div
     className="absolute inset-y-0 left-0 w-[42%] bg-[linear-gradient(105deg,transparent,rgba(148,112,235,.075)_40%,rgba(148,112,235,.13)_50%,rgba(148,112,235,.075)_60%,transparent)]"
     initial={{ x: '-110%' }}
     animate={{ x: ['-110%', '350%'] }}
     transition={{ duration: 1.85, repeat: Infinity, repeatDelay: 0.2, ease: 'easeInOut' }}
    />
   )}
   <div className="absolute inset-0 flex flex-col justify-end gap-2.5 p-4 sm:justify-center sm:gap-4 sm:px-12 lg:px-14">
    <div className="h-2 w-16 rounded-full bg-purple-500/[0.11] sm:h-3 sm:w-24" />
    <div className="h-5 w-[48%] max-w-[320px] rounded-md bg-purple-500/[0.10] sm:h-9" />
    <div className="h-2.5 w-[33%] max-w-[240px] rounded-full bg-purple-500/[0.07] sm:h-3" />
    <div className="mt-1 flex gap-2 sm:mt-3">
     <div className="h-8 w-20 rounded-lg bg-purple-500/[0.13] sm:h-11 sm:w-28" />
     <div className="h-8 w-20 rounded-lg border border-purple-500/[0.10] bg-purple-500/[0.04] sm:h-11 sm:w-28" />
    </div>
   </div>
  </motion.div>
 )
}

function HeroSection({ heroBanners, loading, reduceMotion }) {
 const heroRef = useRef(null)
 const progressRef = useRef(null)
 const elapsedRef = useRef(0)
 const gestureRef = useRef(null)
 const [hovered, setHovered] = useState(false)
 const [focused, setFocused] = useState(false)
 const [dragging, setDragging] = useState(false)
 const [inView, setInView] = useState(false)
 const [pageVisible, setPageVisible] = useState(() => typeof document === 'undefined' || !document.hidden)
 const [userPaused, setUserPaused] = useState(false)
 const [canHover, setCanHover] = useState(() => typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches)
 const [selectedKey, setSelectedKey] = useState(null)
 const [failedImages, setFailedImages] = useState(() => new Set())
 const [frame, setFrame] = useState({ current: null, previous: null, revision: 0 })

 const slides = useMemo(() => heroBanners.flatMap((banner, index) => {
  const src = getHeroImage(banner)
  if (!src || failedImages.has(src)) return []
  return [{ key: `${banner._id || index}:${src}`, banner, src }]
 }), [heroBanners, failedImages])
 const count = slides.length
 const current = frame.current && slides.some((slide) => slide.key === frame.current.key) ? frame.current : null
 const currentIndex = current ? slides.findIndex((slide) => slide.key === current.key) : -1
 const selectedIndex = slides.findIndex((slide) => slide.key === selectedKey)
 const requested = selectedIndex >= 0 ? selectedIndex : Math.max(0, currentIndex)
 const requestedSlide = slides[requested]
 const requestKey = requestedSlide?.key
 const requestedImage = requestedSlide?.src
 const requestedBanner = requestedSlide?.banner
 const banner = current?.banner
 const isPending = Boolean(requestedSlide && current?.key !== requestKey)
 const showContent = Boolean(current && (!canHover || hovered || focused))
 const hasSlides = count > 1
 const shouldRender = loading || count > 0
 const isPlaying = Boolean(current && hasSlides && !reduceMotion && !userPaused && !hovered && !focused && !dragging && inView && pageVisible && !isPending)

 const resetProgress = useCallback(() => {
  elapsedRef.current = 0
  if (progressRef.current) progressRef.current.style.transform = 'scaleX(0)'
 }, [])

 const markImageFailed = useCallback((src) => {
  heroImageCache.delete(src)
  setFailedImages((old) => old.has(src) ? old : new Set([...old, src]))
  setFrame((old) => {
   const previous = old.previous?.src === src ? null : old.previous
   if (old.current?.src === src) return { ...old, current: previous, previous: null }
   return previous === old.previous ? old : { ...old, previous }
  })
  resetProgress()
 }, [resetProgress])

 useEffect(() => {
  const query = window.matchMedia('(hover: hover) and (pointer: fine)')
  const update = () => {
   setCanHover(query.matches)
   if (!query.matches) setHovered(false)
  }
  update()
  if (query.addEventListener) {
   query.addEventListener('change', update)
   return () => query.removeEventListener('change', update)
  }
  query.addListener(update)
  return () => query.removeListener(update)
 }, [])

 useEffect(() => {
  const update = () => setPageVisible(!document.hidden)
  document.addEventListener('visibilitychange', update)
  update()
  return () => document.removeEventListener('visibilitychange', update)
 }, [])

 useEffect(() => {
  const node = heroRef.current
  if (!node) return undefined
  if (typeof IntersectionObserver === 'undefined') {
   setInView(true)
   return undefined
  }
  const observer = new IntersectionObserver(([entry]) => {
   setInView(entry.isIntersecting && entry.intersectionRatio >= 0.35)
  }, { threshold: [0, 0.35] })
  observer.observe(node)
  return () => observer.disconnect()
 }, [shouldRender])

 // Keep the current genuine banner visible until the incoming artwork is decoded.
 useEffect(() => {
  if (!requestKey || !requestedImage) return undefined
  let cancelled = false
  preloadHeroImage(requestedImage).then((ok) => {
   if (cancelled) return
   if (!ok) {
    markImageFailed(requestedImage)
    return
   }
   setFrame((old) => {
    if (old.current?.key === requestKey) {
     return old.current.banner === requestedBanner ? old : { ...old, current: { ...old.current, banner: requestedBanner } }
    }
    const revision = old.revision + 1
    return {
     revision,
     previous: old.current,
     current: { key: requestKey, banner: requestedBanner, src: requestedImage, revision },
    }
   })
  })
  return () => { cancelled = true }
 }, [requestKey, requestedImage, requestedBanner, markImageFailed])

 // Preload only the next eligible slide; failures are handled on selection.
 useEffect(() => {
  if (!current || !hasSlides || isPending || !inView || !pageVisible) return
  preloadHeroImage(slides[(currentIndex + 1) % count]?.src)
 }, [slides, current, currentIndex, count, hasSlides, isPending, inView, pageVisible])

 useEffect(() => {
  resetProgress()
 }, [current?.revision, resetProgress])

 // One clock drives both the progress indicator and autoplay, with pause/resume.
 useEffect(() => {
  if (!isPlaying) return undefined
  let raf = 0
  let last = null
  let stopped = false
  function tick(now) {
   if (stopped) return
   if (last !== null) elapsedRef.current = Math.min(HERO_INTERVAL, elapsedRef.current + Math.max(0, now - last))
   last = now
   if (progressRef.current) progressRef.current.style.transform = `scaleX(${elapsedRef.current / HERO_INTERVAL})`
   if (elapsedRef.current >= HERO_INTERVAL) {
    setSelectedKey(slides[(currentIndex + 1) % count].key)
    return
   }
   raf = requestAnimationFrame(tick)
  }
  raf = requestAnimationFrame(tick)
  return () => { stopped = true; cancelAnimationFrame(raf) }
 }, [isPlaying, current?.revision, currentIndex, count, slides])

 function selectSlide(index) {
  if (!hasSlides) return
  const target = (index + count) % count
  if (target === requested) {
   if (target === currentIndex && !isPending && !reduceMotion) setUserPaused((value) => !value)
   return
  }
  resetProgress()
  setSelectedKey(slides[target].key)
 }

 function changeSlide(direction) {
  if (!hasSlides) return
  selectSlide(requested + direction)
 }

 function startGesture(event) {
  if (!hasSlides || !event.isPrimary || event.button !== 0 || event.target.closest('a,button,input,select,textarea,[role="button"]')) return
  gestureRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
  setDragging(true)
  if (event.pointerType === 'mouse') event.currentTarget.setPointerCapture?.(event.pointerId)
 }

 function finishGesture(event, cancelled = false) {
  const gesture = gestureRef.current
  if (!gesture || gesture.id !== event.pointerId) return
  gestureRef.current = null
  setDragging(false)
  if (event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
  if (cancelled) return
  const dx = event.clientX - gesture.x
  const dy = event.clientY - gesture.y
  if (Math.abs(dx) >= 50 && Math.abs(dx) > Math.abs(dy) * 1.25) changeSlide(dx < 0 ? 1 : -1)
 }

 const title = banner?.title || 'Your digital world, in one place.'
 const subtitle = banner?.subtitle
 const layers = current ? [frame.previous, current].filter((layer) => layer && !failedImages.has(layer.src)) : []

 // A missing or completely broken hero is not a reason to show unrelated artwork.
 // Once loading is finished, omit the entire section instead of spinning forever.
 if (!shouldRender) return null

 return (
  <section className="mx-auto w-full max-w-[1920px] px-3 pt-3 sm:px-5 sm:pt-6 lg:px-8 2xl:px-10" aria-label="Featured campaigns">
   <div
    ref={heroRef}
    role="region"
    aria-roledescription="carousel"
    aria-label="HEXA featured banners"
    aria-busy={!current || isPending}
    onPointerEnter={(event) => { if (event.pointerType !== 'touch') setHovered(true) }}
    onPointerLeave={() => setHovered(false)}
    onPointerDown={startGesture}
    onPointerUp={(event) => finishGesture(event)}
    onPointerCancel={(event) => finishGesture(event, true)}
    onLostPointerCapture={(event) => finishGesture(event, true)}
    onFocusCapture={(event) => setFocused(event.target.matches(':focus-visible'))}
    onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false) }}
    onKeyDown={(event) => {
     if (!hasSlides || event.altKey || event.ctrlKey || event.metaKey) return
     if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault()
      changeSlide(event.key === 'ArrowLeft' ? -1 : 1)
     }
    }}
    className={`relative isolate aspect-[16/9] min-h-[180px] touch-pan-y select-none overflow-hidden bg-[var(--hexa-card)] [--hero-radius:16px] sm:aspect-auto sm:min-h-[340px] lg:min-h-[380px] xl:min-h-[410px] sm:[--hero-radius:26px] ${hasSlides ? (dragging ? 'cursor-grabbing' : 'cursor-grab') : ''}`}
    style={{ borderRadius: 'var(--hero-radius)', clipPath: 'inset(0 round var(--hero-radius))', WebkitClipPath: 'inset(0 round var(--hero-radius))' }}
   >
    <AnimatePresence initial={false}>
     {!current && <HeroSkeleton key="hero-skeleton" reduceMotion={reduceMotion} />}
    </AnimatePresence>
    {!current && <span role="status" className="sr-only">Loading featured banners</span>}
    {layers.map((layer) => {
     const active = layer.revision === current.revision
     return (
      <motion.div
       key={layer.revision}
       aria-hidden="true"
       initial={reduceMotion ? false : { opacity: 0 }}
       animate={{ opacity: 1 }}
       transition={{ duration: reduceMotion ? 0 : 0.46, ease: EASE }}
       className="pointer-events-none absolute inset-0"
       style={{ zIndex: active ? 1 : 0 }}
       onAnimationComplete={() => {
        if (active) setFrame((old) => old.current?.revision === layer.revision && old.previous ? { ...old, previous: null } : old)
       }}
      >
       <motion.img
        src={layer.src}
        alt=""
        draggable={false}
        loading="eager"
        decoding="async"
        fetchPriority={active ? 'high' : 'auto'}
        initial={false}
        animate={{ scale: !reduceMotion && canHover && hovered ? 1.025 : 1 }}
        transition={{ duration: reduceMotion ? 0 : 0.45, ease: EASE }}
        onError={() => markImageFailed(layer.src)}
        className="absolute inset-0 block h-full w-full origin-center object-cover object-center"
       />
      </motion.div>
     )
    })}

    {/* No permanent shade: the artwork remains unobstructed at rest. */}
    {current && <>
    <motion.div
     aria-hidden="true"
     initial={false}
     animate={{ opacity: showContent ? 1 : 0 }}
     transition={{ duration: reduceMotion ? 0 : 0.22, ease: EASE }}
     className="pointer-events-none absolute inset-0 z-[2] bg-[linear-gradient(0deg,rgba(8,7,12,.72)_0%,rgba(8,7,12,.25)_42%,transparent_78%)] sm:bg-[linear-gradient(90deg,rgba(8,7,12,.65)_0%,rgba(8,7,12,.44)_23%,rgba(8,7,12,.14)_48%,transparent_72%)]"
    />

    <div className={`pointer-events-none absolute inset-0 z-10 flex items-end px-3.5 pt-3 sm:items-center sm:px-9 sm:pb-16 sm:pt-12 lg:px-12 xl:px-14 ${hasSlides ? 'pb-11' : 'pb-4'}`}>
     <motion.div
      key={`content-${current.revision}`}
      role="group"
      aria-roledescription="slide"
      aria-label={`${currentIndex + 1} of ${count}`}
      initial={false}
      className="w-full max-w-[510px] sm:max-w-[49%]"
     >
      <motion.div
       initial={{ opacity: 0, y: reduceMotion ? 0 : 12 }}
       animate={{ opacity: showContent ? 1 : 0, y: reduceMotion || showContent ? 0 : 14 }}
       transition={{ duration: reduceMotion ? 0 : showContent ? 0.24 : 0.16, ease: EASE }}
      >
       <h1 className="line-clamp-2 text-[clamp(1.15rem,5vw,1.6rem)] font-semibold leading-[1.12] sm:line-clamp-none sm:text-[clamp(1.9rem,4.2vw,3.4rem)] sm:leading-[1.08] tracking-[-0.045em] text-white [text-wrap:balance] [text-shadow:0_2px_16px_rgba(0,0,0,.55)]">{title}</h1>
       {subtitle && <p className="mt-3 hidden max-w-[390px] text-[13px] sm:line-clamp-2 leading-relaxed text-white/90 [text-shadow:0_1px_8px_rgba(0,0,0,.65)] sm:text-sm lg:text-[15px]">{subtitle}</p>}
      </motion.div>
      <motion.div
       initial={{ opacity: 0, y: reduceMotion ? 0 : 20 }}
       animate={{ opacity: showContent ? 1 : 0, y: reduceMotion || showContent ? 0 : 22 }}
       transition={{ duration: reduceMotion ? 0 : showContent ? 0.26 : 0.15, delay: !reduceMotion && showContent ? 0.055 : 0, ease: EASE }}
       className={`mt-2.5 flex flex-wrap items-center gap-1.5 sm:mt-7 sm:gap-2.5 ${showContent ? 'pointer-events-auto' : 'pointer-events-none'}`}
      >
       <Link to={banner?.buttonLink || '/products'} className="inline-flex min-h-9 cursor-pointer items-center justify-center rounded-lg bg-white px-3 text-[11px] sm:min-h-11 sm:rounded-xl font-semibold text-[#16131d] transition-[background-color,transform] duration-200 hover:bg-purple-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white motion-safe:active:scale-[0.98] sm:px-5 sm:text-sm">{banner?.buttonText || 'Shop now'}</Link>
       <Link to="/offers" className="inline-flex min-h-9 cursor-pointer items-center justify-center rounded-lg border border-white/20 bg-white/[0.06] px-3 text-[11px] sm:min-h-11 sm:rounded-xl font-medium text-white backdrop-blur-md transition-colors duration-200 hover:border-white/40 hover:bg-white/[0.12] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white sm:px-5 sm:text-sm">View offers</Link>
      </motion.div>
     </motion.div>
    </div>

    </>}

    <AnimatePresence>
     {current && isPending && (
      <motion.div
       key="pending-banner"
       aria-hidden="true"
       initial={{ opacity: 0 }}
       animate={{ opacity: 1 }}
       exit={{ opacity: 0 }}
       transition={{ duration: reduceMotion ? 0 : 0.18 }}
       className="pointer-events-none absolute inset-x-0 bottom-0 z-[21] h-0.5 overflow-hidden bg-purple-500/15"
      >
       <motion.div
        className="h-full w-1/3 rounded-full bg-violet-400/80"
        initial={false}
        animate={reduceMotion ? { x: '100%' } : { x: ['-100%', '310%'] }}
        transition={reduceMotion ? { duration: 0 } : { duration: 1.15, repeat: Infinity, ease: 'easeInOut' }}
       />
      </motion.div>
     )}
    </AnimatePresence>

    {current && hasSlides && (
     <div className="pointer-events-none absolute inset-x-0 bottom-1.5 z-20 flex justify-center px-4 sm:bottom-5">
      <div role="group" aria-label="Banner navigation" className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-0.5 rounded-full bg-black/35 px-2 py-0.5 backdrop-blur-md sm:gap-1 sm:px-2.5 sm:py-1">
       {slides.map(({ banner: item, key }, index) => {
        const active = index === currentIndex
        const label = active && !reduceMotion ? `${userPaused ? 'Resume' : 'Pause'} automatic banner rotation` : `Show banner ${index + 1}${item.title ? `: ${item.title}` : ''}`
        return (
         <button key={key} type="button" onClick={() => selectSlide(index)} aria-label={label} title={label} aria-current={active ? 'true' : undefined} className="group flex h-6 min-w-6 cursor-pointer sm:h-8 sm:min-w-7 items-center justify-center rounded-full px-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
          <span className={`relative block h-1 overflow-hidden sm:h-[5px] rounded-full transition-[width,background-color] duration-200 motion-reduce:transition-none ${active ? 'w-6 bg-white/40 sm:w-9' : 'w-1.5 bg-white/45 group-hover:bg-white/80 sm:w-[7px]'}`}>
           {active && (reduceMotion ? <span className="absolute inset-0 rounded-full bg-white" /> : <span ref={progressRef} className="absolute inset-0 origin-left rounded-full bg-white" style={{ transform: `scaleX(${elapsedRef.current / HERO_INTERVAL})` }} />)}
          </span>
         </button>
        )
       })}
      </div>
     </div>
    )}
   </div>
  </section>
 )
}

function CategorySection({ categories, reduceMotion }) {
 return (
  <section className="hexa-container py-12 sm:py-14">
   <SectionHead kicker="Explore by category" title="Find the service you need faster" link="/products" />
   <motion.div variants={stagger} initial={reduceMotion ? false : 'hidden'} whileInView="visible" viewport={{ once: true, amount: 0.1 }} className="mt-6 grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
    {categories.slice(0, 8).map((category) => (
     <motion.div key={category._id} variants={reveal} className="min-w-0">
      <Link to={`/category/${category.slug}`} className="group relative block h-full min-h-[152px] overflow-hidden rounded-[14px] sm:min-h-[235px] sm:rounded-[20px] border border-[var(--hexa-border)] bg-[var(--hexa-card)] transition-[border-color] duration-200 hover:border-purple-500/30">
       {category.image?.url ? (
        <>
         <img src={optimizeImageUrl(category.image.url, 400)} alt={category.name} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full transform-gpu object-cover object-center brightness-[0.90] saturate-[1.02] transition-[transform,filter] duration-500 ease-out group-hover:scale-[1.025] group-hover:brightness-100 group-hover:saturate-[1.06]" />
         <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(7,7,10,.02)_0%,rgba(7,7,10,.10)_38%,rgba(7,7,10,.72)_76%,rgba(7,7,10,.95)_100%)]" />
         <div className="absolute inset-0 bg-[radial-gradient(circle_at_70%_18%,rgba(168,85,247,.10),transparent_36%)]" />
        </>
       ) : (
        <>
         <div className="absolute inset-0 bg-[var(--hexa-card)]" />
         <div className="absolute -right-16 -top-16 h-44 w-44 rounded-full bg-purple-500/[0.10] blur-3xl" />
         <div className="absolute -bottom-16 -left-10 h-40 w-40 rounded-full bg-violet-500/[0.07] blur-3xl" />
        </>
       )}
       <div className="relative z-10 flex min-h-[152px] flex-col justify-end p-3 sm:min-h-[235px] sm:p-5">
        <h3 className={`break-words text-[15px] leading-tight sm:text-[21px] font-semibold tracking-[-0.025em] ${category.image?.url ? 'text-white' : 'text-[var(--hexa-text)]'}`}>{category.name}</h3>
        <span className={`mt-2 inline-flex w-fit max-w-full items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] sm:mt-3 sm:gap-1.5 sm:rounded-xl sm:px-3 sm:py-2 sm:text-[13px] font-medium transition-[background-color,border-color,color] duration-150 ${category.image?.url ? 'border border-white/15 bg-white/10 text-white backdrop-blur-md group-hover:border-purple-300/30 group-hover:bg-purple-500/20' : 'border border-purple-500/15 bg-purple-500/[0.06] text-purple-500 group-hover:bg-purple-500/[0.10]'}`}>
         <span className="sm:hidden">Explore</span><span className="hidden sm:inline">Explore category</span> <UIIcon icon={ArrowRight01Icon} size={14} strokeWidth={1.9} className="shrink-0 transition-transform duration-150 group-hover:translate-x-0.5" />
        </span>
       </div>
      </Link>
     </motion.div>
    ))}
   </motion.div>
  </section>
 )
}

function CampaignSection({ banners, reduceMotion }) {
 return (
  <section className="hexa-container pb-8 sm:pb-14">
   <motion.div variants={stagger} initial={reduceMotion ? false : 'hidden'} whileInView="visible" viewport={{ once: true, amount: 0.12 }} className="grid gap-2.5 sm:gap-4 lg:grid-cols-2">
    {banners.map((banner) => (
     <motion.div key={banner._id} variants={reveal}>
      <Link to={banner.buttonLink || '/products'} className="group relative isolate block aspect-[2/1] min-h-[136px] overflow-hidden rounded-[14px] bg-[#101018] sm:aspect-auto sm:min-h-64 sm:rounded-[20px] border border-[var(--hexa-border)] transition-[border-color] duration-200 hover:border-purple-500/30">
       {banner.image?.url && <img src={optimizeImageUrl(banner.image.url, 1200)} alt={banner.title || 'Featured campaign'} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full transform-gpu object-cover transition-transform duration-500 ease-out group-hover:scale-[1.02]" />}
       <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(8,8,12,.80)_0%,rgba(8,8,12,.48)_55%,rgba(8,8,12,.08)_100%)] sm:bg-[linear-gradient(90deg,rgba(8,8,12,.94)_0%,rgba(8,8,12,.72)_52%,rgba(8,8,12,.22)_100%)]" />
       <div className="absolute inset-0 flex sm:relative sm:min-h-64 max-w-md flex-col justify-center p-3.5 sm:p-7">
        <span className="hidden sm:inline-flex w-fit items-center gap-1.5 rounded-full border border-white/15 bg-black/25 px-3 py-1.5 text-[11px] font-medium text-purple-200 backdrop-blur-md"><UIIcon icon={SparklesIcon} size={13} strokeWidth={1.8} />{banner.badge || 'Featured campaign'}</span>
        <h3 className="line-clamp-2 text-[17px] leading-tight sm:line-clamp-none sm:mt-4 sm:text-[28px] sm:leading-normal font-semibold tracking-[-0.03em] text-white">{banner.title}</h3>
        <span className="mt-2.5 sm:mt-5 inline-flex w-fit items-center gap-1.5 rounded-lg sm:rounded-xl border border-white/15 bg-white/10 px-2.5 py-1.5 text-[11px] sm:px-3.5 sm:py-2 sm:text-[13px] font-medium text-white backdrop-blur-md transition-[background-color,border-color] duration-150 group-hover:border-white/25 group-hover:bg-white/15">{banner.buttonText || 'Shop now'}<UIIcon icon={ShoppingBag01Icon} size={14} strokeWidth={1.9} className="hidden sm:block transition-transform duration-150 group-hover:translate-x-0.5" /></span>
       </div>
      </Link>
     </motion.div>
    ))}
   </motion.div>
  </section>
 )
}

function SpotlightSection({ products, reduceMotion }) {
 return (
  <section className="hexa-container pb-8 pt-2 sm:pb-14">
   <SectionHead kicker="Spotlight" title="Featured service campaigns" />
   <div className="mt-4 space-y-2.5 sm:mt-6 sm:space-y-4">
    {products.map((product, index) => (
     <motion.div key={product._id} initial={reduceMotion ? false : { opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.14 }} transition={{ duration: reduceMotion ? 0 : 0.34, ease: EASE }}>
      <Link to={`/product/${product.slug}`} className="group relative isolate block aspect-[2/1] min-h-[136px] overflow-hidden rounded-[14px] bg-[#101018] sm:aspect-auto sm:min-h-60 sm:rounded-[20px] border border-[var(--hexa-border)] transition-[border-color] duration-200 hover:border-purple-500/30">
       <img src={optimizeImageUrl(product.bannerImage.url, 800)} alt={`${product.name} campaign`} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full transform-gpu object-cover transition-transform duration-500 ease-out group-hover:scale-[1.018]" />
       <div className={`absolute inset-0 ${index % 2 ? 'bg-[linear-gradient(270deg,rgba(8,8,12,.80),rgba(8,8,12,.10))] sm:bg-[linear-gradient(270deg,rgba(8,8,12,.94),rgba(8,8,12,.28))]' : 'bg-[linear-gradient(90deg,rgba(8,8,12,.80),rgba(8,8,12,.10))] sm:bg-[linear-gradient(90deg,rgba(8,8,12,.94),rgba(8,8,12,.28))]'}`} />
       <div className={`absolute inset-0 flex sm:relative sm:min-h-60 max-w-2xl flex-col justify-center p-3.5 sm:p-7 ${index % 2 ? 'ml-auto items-end text-right' : ''}`}>
        <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/25 px-3 py-1.5 text-[11px] font-medium text-purple-200 backdrop-blur-md"><UIIcon icon={SparklesIcon} size={13} strokeWidth={1.8} />Product spotlight</span>
        <h3 className="line-clamp-2 text-[17px] leading-tight sm:line-clamp-none sm:mt-4 sm:text-3xl sm:leading-9 font-semibold tracking-[-0.03em] text-white">{product.name}</h3>
        <span className="mt-2.5 sm:mt-5 inline-flex w-fit sm:w-auto items-center gap-1.5 rounded-lg sm:rounded-xl border border-white/15 bg-white/10 px-2.5 py-1.5 text-[11px] sm:px-3.5 sm:py-2 sm:text-[13px] font-medium text-white backdrop-blur-md transition-[background-color,border-color] duration-150 group-hover:border-white/25 group-hover:bg-white/15">View plans<UIIcon icon={ArrowRight01Icon} size={14} strokeWidth={1.9} className="hidden sm:block transition-transform duration-150 group-hover:translate-x-0.5" /></span>
       </div>
      </Link>
     </motion.div>
    ))}
   </div>
  </section>
 )
}

function BundleSection({ bundles, format, reduceMotion }) {
 return (
  <section className="border-y border-[var(--hexa-border)] bg-[var(--hexa-bg-soft)] py-12 sm:py-14">
   <div className="hexa-container">
    <SectionHead kicker="Save more together" title="HEXA bundles & combo offers" link="/offers" />
    <motion.div variants={stagger} initial={reduceMotion ? false : 'hidden'} whileInView="visible" viewport={{ once: true, amount: 0.1 }} className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
     {bundles.map((bundle) => {
      const hasSale = bundle.salePrice > 0 && bundle.salePrice < bundle.regularPrice
      return (
       <motion.div key={bundle._id} variants={reveal}>
        <Link to={`/bundle/${bundle.slug}`} className="group block h-full overflow-hidden rounded-[18px] border border-[var(--hexa-border)] bg-[var(--hexa-card)] transition-[border-color] duration-200 hover:border-purple-500/30">
         <div className="aspect-[16/9] overflow-hidden bg-purple-500/[0.05]">
          {bundle.image?.url ? (
           <img src={optimizeImageUrl(bundle.image.url, 600)} alt={bundle.name} loading="lazy" decoding="async" className="h-full w-full transform-gpu object-cover transition-transform duration-500 ease-out group-hover:scale-[1.02]" />
          ) : (
           <div className="flex h-full items-center justify-center text-purple-500/35"><UIIcon icon={PackageIcon} size={46} strokeWidth={1.25} /></div>
          )}
         </div>
         <div className="p-5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-purple-500/15 bg-purple-500/[0.06] px-2.5 py-1 text-[11px] font-medium text-purple-500"><UIIcon icon={GiftIcon} size={13} strokeWidth={1.8} />Bundle</span>
          <h3 className="mt-3 text-xl font-semibold tracking-[-0.02em] text-[var(--hexa-text)]">{bundle.name}</h3>
          <div className="mt-5 flex items-end justify-between gap-4">
           <div className="min-w-0">
            <p className="text-xs font-normal text-[var(--hexa-muted)]">Bundle price</p>
            <p className="mt-1 text-2xl font-semibold tracking-[-0.02em] text-[var(--hexa-text)]">{format(bundle.salePrice || bundle.regularPrice)}</p>
            {hasSale && <p className="mt-0.5 text-xs text-[var(--hexa-muted)] line-through">{format(bundle.regularPrice)}</p>}
           </div>
           <span className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-purple-600 px-3.5 py-2 text-[13px] font-medium text-white">View bundle<UIIcon icon={ArrowRight01Icon} size={14} strokeWidth={1.9} className="transition-transform duration-150 group-hover:translate-x-0.5" /></span>
          </div>
         </div>
        </Link>
       </motion.div>
      )
     })}
    </motion.div>
   </div>
  </section>
 )
}

function PromotionSection({ promotions, reduceMotion }) {
 return (
  <section className="hexa-container py-12 sm:py-14">
   <SectionHead kicker="Limited campaigns" title="Special offers" link="/offers" />
   <motion.div variants={stagger} initial={reduceMotion ? false : 'hidden'} whileInView="visible" viewport={{ once: true, amount: 0.1 }} className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
    {promotions.map((promotion) => (
     <motion.div key={promotion._id} variants={reveal}>
      <Link to={promotion.buttonLink || '/offers'} className="group relative block min-h-56 overflow-hidden rounded-[18px] border border-[var(--hexa-border)] bg-[var(--hexa-card)] p-5 transition-[border-color] duration-200 hover:border-purple-500/30">
       {promotion.image?.url && (
        <>
         <img src={optimizeImageUrl(promotion.image.url, 600)} alt={promotion.headline || promotion.name || 'Offer'} loading="lazy" decoding="async" className="absolute right-0 top-0 h-full w-2/5 object-cover opacity-25 transition-opacity duration-200 group-hover:opacity-35" />
         <div className="absolute inset-0 bg-[linear-gradient(90deg,var(--hexa-card)_58%,transparent_100%)]" />
        </>
       )}
       <div className="relative flex min-h-44 max-w-[80%] flex-col">
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-purple-500/15 bg-purple-500/[0.06] px-2.5 py-1 text-[11px] font-medium text-purple-500"><UIIcon icon={FlameIcon} size={13} strokeWidth={1.8} />{promotion.badge || 'Offer'}</span>
        <h3 className="mt-4 text-[22px] font-semibold tracking-[-0.025em] text-[var(--hexa-text)]">{promotion.headline || promotion.name}</h3>
        <span className="mt-auto inline-flex w-fit items-center gap-1.5 rounded-xl border border-purple-500/15 bg-purple-500/[0.06] px-3 py-2 text-[13px] font-medium text-purple-500 transition-colors duration-150 group-hover:bg-purple-500/[0.10]">{promotion.buttonText || 'View offer'}<UIIcon icon={ArrowRight01Icon} size={14} strokeWidth={1.9} className="transition-transform duration-150 group-hover:translate-x-0.5" /></span>
       </div>
      </Link>
     </motion.div>
    ))}
   </motion.div>
  </section>
 )
}

function ProductSection({ products = [], loading = false, kicker, title, link, reduceMotion }) {
 return (
  <section className="hexa-container py-12 sm:py-14">
   <SectionHead kicker={kicker} title={title} link={link} />
   {loading ? <CardsSkeleton /> : products.length ? (
    <motion.div variants={stagger} initial={reduceMotion ? false : 'hidden'} whileInView="visible" viewport={{ once: true, amount: 0.08 }} className="mt-6 grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
     {products.map((product) => <motion.div key={product._id} variants={reveal} className="min-w-0"><ProductCard product={product} /></motion.div>)}
    </motion.div>
   ) : <div className="mt-6"><EmptyState title="Nothing here yet" /></div>}
  </section>
 )
}

function WhyHexaSection({ reduceMotion }) {
 const benefits = [
  'Secure digital credential delivery',
  'Coupons, loyalty points and wallet credit',
  'Subscription expiry and renewal awareness',
  'Wishlist, reviews and recommendations',
  'Support tickets and refund workflow',
 ]
 return (
  <section className="hexa-container py-12 sm:py-14">
   <motion.div initial={reduceMotion ? false : { opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.12 }} transition={{ duration: reduceMotion ? 0 : 0.34, ease: EASE }} className="grid gap-4 lg:grid-cols-[1.15fr_.85fr]">
    <div className="rounded-[20px] border border-[var(--hexa-border)] bg-[var(--hexa-card)] p-6 sm:p-7">
     <span className="inline-flex items-center gap-1.5 rounded-full border border-purple-500/15 bg-purple-500/[0.06] px-2.5 py-1 text-[11px] font-medium text-purple-500"><UIIcon icon={Shield01Icon} size={13} strokeWidth={1.8} />Why HEXA</span>
     <h2 className="mt-4 max-w-xl text-[28px] font-black leading-tight tracking-[-0.035em] text-[var(--hexa-text)] sm:text-3xl">Built around trust and simple purchasing.</h2>
     <ul className="mt-6 grid gap-3 sm:grid-cols-2">
      {benefits.map((benefit) => (
       <li key={benefit} className="flex items-start gap-2.5 text-sm font-normal leading-6 text-[var(--hexa-text-soft)]">
        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-purple-500/[0.08] text-purple-500"><UIIcon icon={Tick02Icon} size={13} strokeWidth={2} /></span><span>{benefit}</span>
       </li>
      ))}
     </ul>
    </div>
    <div className="relative overflow-hidden rounded-[20px] border border-[var(--hexa-border)] bg-[var(--hexa-card)] p-6 sm:p-7">
     <div className="pointer-events-none absolute -right-20 -top-20 h-52 w-52 rounded-full bg-purple-500/[0.10] blur-3xl" />
     <div className="relative flex h-full flex-col justify-center">
      <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-purple-500/15 bg-purple-500/[0.06] px-2.5 py-1 text-[11px] font-medium text-purple-500"><UIIcon icon={HelpCircleIcon} size={13} strokeWidth={1.8} />Need help?</span>
      <h2 className="mt-4 text-[28px] font-black leading-tight tracking-[-0.035em] text-[var(--hexa-text)] sm:text-3xl">Purchase with confidence.</h2>
      <p className="mt-3 max-w-md text-sm leading-6 text-[var(--hexa-muted)]">Browse the marketplace or open the support center whenever you need help with an order or service.</p>
      <div className="mt-6 flex flex-wrap gap-2.5">
       <Link to="/account/support" className="hexa-btn group !inline-flex !min-h-10 !items-center !gap-2 !rounded-xl !px-4 !py-0 text-sm !font-medium transform-gpu transition-transform duration-150 hover:scale-[1.015] active:scale-[0.98]">Open support center<UIIcon icon={ArrowRight01Icon} size={15} strokeWidth={1.9} /></Link>
       <Link to="/products" className="hexa-btn-secondary group !inline-flex !min-h-10 !items-center !gap-2 !rounded-xl !px-4 !py-0 text-sm !font-medium transform-gpu transition-transform duration-150 hover:scale-[1.015] active:scale-[0.98]">Browse marketplace</Link>
      </div>
     </div>
    </div>
   </motion.div>
  </section>
 )
}

function FaqSection({ faqs, reduceMotion }) {
 return (
  <section className="hexa-container pb-16 pt-3 sm:pb-20">
   <SectionHead kicker="FAQ" title="Frequently asked questions" />
   <motion.div variants={stagger} initial={reduceMotion ? false : 'hidden'} whileInView="visible" viewport={{ once: true, amount: 0.1 }} className="mt-6 grid gap-3 lg:grid-cols-2">
    {faqs.map((faq, index) => (
     <motion.details key={`${faq.question}-${index}`} variants={reveal} className="group rounded-[16px] border border-[var(--hexa-border)] bg-[var(--hexa-card)] p-4 transition-[border-color] duration-150 open:border-purple-500/25">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-medium text-[var(--hexa-text)] [&::-webkit-details-marker]:hidden sm:text-[15px]">
       <span>{faq.question}</span>
       <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-purple-500/[0.06] text-purple-500"><UIIcon icon={ArrowDown01Icon} size={16} strokeWidth={1.9} className="transition-transform duration-200 ease-out group-open:rotate-180" /></span>
      </summary>
      <p className="mt-4 border-t border-[var(--hexa-border)] pt-4 text-sm font-normal leading-6 text-[var(--hexa-muted)]">{faq.answer}</p>
     </motion.details>
    ))}
   </motion.div>
  </section>
 )
}

function SectionHead({ kicker, title, link }) {
 return (
  <div className="flex items-end justify-between gap-4">
   <div className="min-w-0">
    <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-purple-500 sm:text-xs">{kicker}</p>
    <h2 className="mt-2 text-2xl font-black tracking-[-0.035em] text-[var(--hexa-text)] sm:text-[28px]">{title}</h2>
   </div>
   {link && <Link to={link} className="group hidden shrink-0 items-center gap-1.5 rounded-xl border border-purple-500/15 bg-purple-500/[0.05] px-3.5 py-2 text-[13px] font-medium text-purple-500 transition-[background-color,border-color] duration-150 hover:border-purple-500/25 hover:bg-purple-500/[0.09] sm:inline-flex">View all<UIIcon icon={ArrowRight01Icon} size={14} strokeWidth={1.9} className="transition-transform duration-150 group-hover:translate-x-0.5" /></Link>}
  </div>
 )
}

function UIIcon({ icon, size = 18, strokeWidth = 1.7, className = '' }) {
 return <HugeiconsIcon icon={icon} size={size} color="currentColor" strokeWidth={strokeWidth} className={className} />
}

function CardsSkeleton() {
 return (
  <div className="mt-6 grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
   {Array.from({ length: 4 }).map((_, index) => <div key={index} className="min-w-0 animate-pulse overflow-hidden rounded-[12px] border border-[var(--hexa-border)] bg-[var(--hexa-card)] sm:h-[390px] sm:rounded-[18px]">
    <div className="aspect-[16/10] bg-purple-500/[0.06] sm:hidden" />
    <div className="space-y-2 p-2.5 sm:hidden">
     <div className="h-2.5 w-2/5 rounded bg-purple-500/10" />
     <div className="h-9 rounded bg-purple-500/[0.06]" />
     <div className="h-5 w-3/5 rounded bg-purple-500/10" />
     <div className="h-3 w-1/2 rounded bg-purple-500/[0.06]" />
     <div className="flex gap-1.5"><div className="h-10 w-10 rounded-lg bg-purple-500/[0.06]" /><div className="h-10 flex-1 rounded-lg bg-purple-500/10" /></div>
    </div>
   </div>)}
  </div>
 )
}
