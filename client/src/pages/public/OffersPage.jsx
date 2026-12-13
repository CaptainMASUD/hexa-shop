import {
  useEffect,
  useMemo,
  useState,
} from 'react'

import { Link } from 'react-router-dom'

import { HugeiconsIcon } from '@hugeicons/react'

import {
  ArrowLeft01Icon,
  ArrowRight01Icon,
  FlashIcon,
  GiftIcon,
  PackageIcon,
  ShoppingBag01Icon,
} from '@hugeicons/core-free-icons'

import {
  getBundles,
  getPromotions,
} from '../../api/features.api'

import { getBanners } from '../../api/catalog.api'

import { useCurrency } from '../../contexts/CurrencyContext'

import usePageMeta from '../../hooks/usePageMeta'

/* ========================================================================== */
/* Constants                                                                  */
/* ========================================================================== */

const FALLBACK_BANNER =
  '/images/offers-banner.jpg'

/* ========================================================================== */
/* Offers Page                                                                */
/* ========================================================================== */

export default function OffersPage() {
  const [bundles, setBundles] =
    useState([])

  const [
    promotions,
    setPromotions,
  ] = useState([])

  const [banners, setBanners] =
    useState([])

  const [activeBannerIndex, setActiveBannerIndex] =
    useState(0)

  const [isHovered, setIsHovered] =
    useState(false)

  const [loading, setLoading] =
    useState(true)

  const { format } =
    useCurrency()

  usePageMeta(
    'Offers & Bundles — HEXA',
    'Discover HEXA bundles and scheduled campaigns.'
  )

  /* ====================================================================== */
  /* Load Data                                                              */
  /* ====================================================================== */

  useEffect(() => {
    let active = true

    setLoading(true)

    Promise.all([
      getBundles(),
      getPromotions(),
      getBanners({ placement: 'offer' }),
    ])
      .then(
        ([
          bundleRows,
          promotionRows,
          bannerRows,
        ]) => {
          if (!active) {
            return
          }

          setBundles(
            Array.isArray(
              bundleRows
            )
              ? bundleRows
              : []
          )

          setPromotions(
            Array.isArray(
              promotionRows
            )
              ? promotionRows
              : []
          )

          setBanners(
            Array.isArray(
              bannerRows
            )
              ? bannerRows
              : []
          )
        }
      )
      .catch(() => {
        if (!active) {
          return
        }

        setBundles([])
        setPromotions([])
        setBanners([])
      })
      .finally(() => {
        if (active) {
          setLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [])

  /* ====================================================================== */
  /* Hero Cover & Slider Banners                                             */
  /* ====================================================================== */

  const promoBannerImage =
    useMemo(() => {
      const promotionWithImage =
        promotions.find(
          (promotion) =>
            promotion.image
              ?.url
        )

      return (
        promotionWithImage
          ?.image?.url ||
        FALLBACK_BANNER
      )
    }, [promotions])

  const offerBanners =
    useMemo(() => {
      if (!banners.length) return []
      const filtered = banners.filter(
        (b) =>
          b.placement === 'offer' ||
          b.placement === 'offers'
      )
      return filtered.length > 0 ? filtered : banners
    }, [banners])

  const currentBanner =
    offerBanners[activeBannerIndex] || null

  const activeTitle =
    currentBanner?.title ||
    'Bundles & limited campaigns'

  const activeSubtitle =
    currentBanner?.subtitle ||
    'Discover curated digital bundles and limited HEXA offers at special prices.'

  const activeBadge =
    currentBanner?.badge ||
    'HEXA Offers'

  const activeImage =
    currentBanner?.image?.url ||
    promoBannerImage

  useEffect(() => {
    if (activeBannerIndex >= offerBanners.length) {
      setActiveBannerIndex(0)
    }
  }, [activeBannerIndex, offerBanners.length])

  useEffect(() => {
    if (offerBanners.length <= 1 || isHovered) return undefined

    const interval = setInterval(() => {
      setActiveBannerIndex((curr) => (curr + 1) % offerBanners.length)
    }, 6000)

    return () => clearInterval(interval)
  }, [offerBanners.length, isHovered])

  const handlePrevSlide = (e) => {
    e?.stopPropagation()
    setActiveBannerIndex((curr) =>
      curr === 0 ? offerBanners.length - 1 : curr - 1
    )
  }

  const handleNextSlide = (e) => {
    e?.stopPropagation()
    setActiveBannerIndex((curr) =>
      (curr + 1) % offerBanners.length
    )
  }

  const totalOffers =
    bundles.length +
    promotions.length

  /* ====================================================================== */
  /* Render                                                                 */
  /* ====================================================================== */

  return (
    <main
      className="
        min-h-screen

        bg-[var(--hexa-bg)]
        text-[var(--hexa-text)]
      "
    >
      <div
        className="
          hexa-container

          py-4
          sm:py-10
        "
      >
        {/* ================================================================ */}
        {/* HERO COVER (Dynamic Banner with Multi-Banner Slider)             */}
        {/* ================================================================ */}

        <section
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
          style={{ clipPath: 'inset(0 round var(--offer-hero-radius))' }}
          className="
            [--offer-hero-radius:16px] sm:[--offer-hero-radius:24px]
            group

            relative

            aspect-video min-h-[168px] sm:aspect-auto

            overflow-hidden

            isolate rounded-2xl sm:rounded-[24px]

            sm:border
            sm:border-[var(--hexa-border)]

            bg-[#111014]

            sm:min-h-[360px]

            lg:min-h-[400px]
          "
        >
          {/* ============================================================= */}
          {/* Cover Image                                                   */}
          {/* ============================================================= */}

          <img
            key={activeImage}
            src={activeImage}
            alt={activeTitle}
            className="
              absolute
              inset-0

              h-full
              w-full

              transform-gpu

              object-cover
              object-center

              transition-all
              duration-700
              ease-out

              group-hover:scale-[1.015]
            "
            onError={(event) => {
              event.currentTarget.style.display =
                'none'
            }}
          />

          {/* ============================================================= */}
          {/* Overlay                                                       */}
          {/* ============================================================= */}

          <div
            className="
              pointer-events-none

              absolute
              inset-0

              bg-gradient-to-r

              from-black/60 sm:from-black/90
              via-black/25 sm:via-black/65
              to-transparent sm:to-black/20
            "
          />

          <div
            className="
              pointer-events-none

              absolute
              inset-0

              bg-gradient-to-t

              from-black/35 sm:from-black/55
              via-transparent
              to-black/10
            "
          />

          {/* ============================================================= */}
          {/* Hero Content                                                  */}
          {/* ============================================================= */}

          <div
            className="
              absolute inset-0 sm:relative sm:inset-auto
              z-10

              flex
              min-h-0
              max-w-[680px]
              flex-col
              justify-center

              px-4 pt-3 pb-8 sm:py-10

              sm:min-h-[360px]
              sm:px-8

              lg:min-h-[400px]
              lg:px-10
            "
          >
            {/* Badge */}

            <div
              className="
                hidden sm:inline-flex
                w-fit
                items-center
                gap-2

                rounded-full

                border
                border-white/20

                bg-black/25

                px-3
                py-1.5

                text-[11px]
                font-semibold
                text-white

                backdrop-blur-md
              "
            >
              <UIIcon
                icon={FlashIcon}
                size={14}
                strokeWidth={1.9}
              />

              {activeBadge}
            </div>

            {/* Title */}

            <h1
              className="
                mt-0 sm:mt-5

                max-w-[620px]

                line-clamp-2 text-[21px] sm:line-clamp-none
                font-black
                leading-[1.03]
                tracking-[-0.045em]

                text-white

                sm:text-[42px]
                lg:text-[48px]
              "
            >
              {activeTitle}
            </h1>

            {/* Description */}

            <p
              className="
                hidden sm:block mt-4

                max-w-[540px]

                text-[14px]
                leading-6

                text-white/70

                sm:text-[15px]
              "
            >
              {activeSubtitle}
            </p>

            {/* Actions (Static Buttons & Status) */}

            <div
              className="
                mt-3 sm:mt-7

                flex
                flex-wrap
                items-center
                gap-2 sm:gap-3
              "
            >
              <Link
                to="/products"
                className="
                  group/button

                  inline-flex
                  h-8 sm:h-11
                  transform-gpu
                  items-center
                  gap-2

                  rounded-lg sm:rounded-xl

                  bg-purple-600

                  px-3 sm:px-4

                  text-[11px] sm:text-[13px]
                  font-semibold
                  text-white

                  transition-[transform,background-color]
                  duration-150
                  ease-out

                  hover:scale-[1.015]
                  hover:bg-purple-500

                  active:scale-[0.985]
                "
              >
                <UIIcon
                  icon={
                    ShoppingBag01Icon
                  }
                  size={17}
                  className="hidden sm:block"
                  strokeWidth={1.8}
                />

                Explore offers

                <UIIcon
                  icon={
                    ArrowRight01Icon
                  }
                  size={15}
                  strokeWidth={1.9}
                  className="
                    hidden sm:block transition-transform
                    duration-150

                    group-hover/button:translate-x-0.5
                  "
                />
              </Link>

              {!loading &&
                totalOffers > 0 && (
                  <span
                    className="
                      hidden sm:inline-flex rounded-xl

                      border
                      border-white/15

                      bg-black/25

                      px-3
                      py-2.5

                      text-[11px]
                      font-medium
                      text-white/75

                      backdrop-blur-md
                    "
                  >
                    {totalOffers}{' '}
                    {totalOffers ===
                    1
                      ? 'offer'
                      : 'offers'}{' '}
                    available
                  </span>
                )}
            </div>
          </div>

          {/* ============================================================= */}
          {/* Multi-Banner Carousel Controls (Rendered when > 1 banner)      */}
          {/* ============================================================= */}
          {offerBanners.length > 1 && (
            <div className="absolute bottom-2 left-0 right-0 z-20 flex items-center justify-center gap-2 sm:bottom-7 sm:left-auto sm:right-8">
              {/* Prev Button */}
              <button
                type="button"
                onClick={handlePrevSlide}
                aria-label="Previous offer banner"
                className="hidden sm:flex h-8 w-8 items-center justify-center rounded-lg border border-white/20 bg-black/40 text-white/80 backdrop-blur-md transition hover:bg-black/70 hover:text-white"
              >
                <UIIcon icon={ArrowLeft01Icon} size={15} strokeWidth={2} />
              </button>

              {/* Slider Dots */}
              <div className="flex items-center gap-1.5 px-2 py-0.5 sm:py-1.5 rounded-full sm:rounded-lg border border-white/10 bg-black/30 backdrop-blur-md">
                {offerBanners.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveBannerIndex(idx)}
                    aria-label={`Go to offer banner slide ${idx + 1}`}
                    aria-current={idx === activeBannerIndex ? 'true' : undefined}
                    className={`relative flex h-5 sm:h-2 items-center justify-center rounded-full transition-[width] duration-300 ${
                      idx === activeBannerIndex
                        ? 'w-6'
                        : 'w-3 sm:w-2'
                    }`}
                  >
                    <span className={`block h-1 rounded-full sm:h-2 ${idx === activeBannerIndex ? 'w-full bg-white sm:bg-purple-500' : 'w-1.5 bg-white/40 hover:bg-white/70 sm:w-2'}`} />
                  </button>
                ))}
              </div>

              {/* Next Button */}
              <button
                type="button"
                onClick={handleNextSlide}
                aria-label="Next offer banner"
                className="hidden sm:flex h-8 w-8 items-center justify-center rounded-lg border border-white/20 bg-black/40 text-white/80 backdrop-blur-md transition hover:bg-black/70 hover:text-white"
              >
                <UIIcon icon={ArrowRight01Icon} size={15} strokeWidth={2} />
              </button>
            </div>
          )}
        </section>

        {/* ================================================================ */}
        {/* Page Content                                                     */}
        {/* ================================================================ */}

        {loading ? (
          <OffersSkeleton />
        ) : (
          <>
            {/* ============================================================ */}
            {/* Campaigns                                                    */}
            {/* ============================================================ */}

            {promotions.length >
              0 && (
              <section
                className="
                  mt-7 sm:mt-12
                "
              >
                <SectionHeader
                  icon={
                    FlashIcon
                  }
                  kicker="Limited campaigns"
                  title="Featured offers"
                  description="Explore active HEXA promotions and limited campaigns."
                />

                <div
                  className="
                    mt-4 sm:mt-6

                    grid
                    gap-2.5 sm:gap-4

                    md:grid-cols-2
                  "
                >
                  {promotions.map(
                    (promotion) => (
                      <PromotionCard
                        key={
                          promotion._id
                        }
                        promotion={
                          promotion
                        }
                      />
                    )
                  )}
                </div>
              </section>
            )}

            {/* ============================================================ */}
            {/* Bundles                                                      */}
            {/* ============================================================ */}

            <section
              className={`
                ${
                  promotions.length >
                  0
                    ? 'mt-8 sm:mt-14'
                    : 'mt-7 sm:mt-12'
                }
              `}
            >
              <SectionHeader
                icon={GiftIcon}
                kicker="Bundle pricing"
                title="HEXA bundles"
                description="Multiple digital products combined into one simple purchase."
              />

              {bundles.length >
              0 ? (
                <div
                  className="
                    mt-4 sm:mt-6

                    grid
                    gap-2.5 sm:gap-4

                    grid-cols-2 [&>*]:min-w-0
                    xl:grid-cols-3
                  "
                >
                  {bundles.map(
                    (bundle) => (
                      <BundleCard
                        key={
                          bundle._id
                        }
                        bundle={
                          bundle
                        }
                        format={
                          format
                        }
                      />
                    )
                  )}
                </div>
              ) : (
                <EmptyBundles />
              )}
            </section>
          </>
        )}
      </div>
    </main>
  )
}

/* ========================================================================== */
/* Promotion Card                                                             */
/* ========================================================================== */

function PromotionCard({
  promotion,
}) {
  const hasImage =
    Boolean(
      promotion.image?.url
    )

  return (
    <Link
      to={
        promotion.buttonLink ||
        '/products'
      }
      className="
        group

        relative

        block min-h-[150px] max-sm:aspect-[2/1]

        overflow-hidden

        rounded-[14px] sm:rounded-[20px]

        border
        border-[var(--hexa-border)]

        bg-[var(--hexa-card)]

        p-3.5 sm:p-5

        transition-[border-color]
        duration-200

        hover:border-purple-500/30

        sm:min-h-[275px]
        sm:p-6
      "
    >
      {/* ================================================================ */}
      {/* Campaign Cover                                                   */}
      {/* ================================================================ */}

      {hasImage && (
        <>
          <img
            src={
              promotion.image.url
            }
            alt={
              promotion.headline ||
              promotion.name
            }
            loading="lazy"
            decoding="async"
            className="
              absolute
              inset-0

              h-full
              w-full

              transform-gpu

              object-cover

              transition-transform
              duration-500
              ease-out

              group-hover:scale-[1.025]
            "
          />

          <div
            className="
              pointer-events-none

              absolute
              inset-0

              bg-gradient-to-r

              from-black/65 sm:from-black/85
              via-black/35 sm:via-black/60
              to-transparent sm:to-black/20
            "
          />

          <div
            className="
              pointer-events-none

              absolute
              inset-0

              bg-gradient-to-t

              from-black/30 sm:from-black/45
              via-transparent
              to-transparent
            "
          />
        </>
      )}

      {/* ================================================================ */}
      {/* Content                                                          */}
      {/* ================================================================ */}

      <div
        className="
          absolute inset-3.5 sm:relative sm:inset-auto
          z-10

          flex
          sm:h-full
          max-w-[470px]
          flex-col
          items-start justify-center sm:justify-start
        "
      >
        <span
          className={`
            hidden sm:inline-flex
            items-center
            gap-1.5

            rounded-full

            border

            px-2.5
            py-1

            text-[10px]
            font-semibold

            ${
              hasImage
                ? `
                  border-white/20
                  bg-black/25
                  text-white
                  backdrop-blur-md
                `
                : `
                  border-purple-500/15
                  bg-purple-500/[0.06]
                  text-purple-500
                `
            }
          `}
        >
          <UIIcon
            icon={FlashIcon}
            size={13}
            strokeWidth={1.9}
          />

          {promotion.badge ||
            'Campaign'}
        </span>

        <h2
          className={`
            mt-0 sm:mt-4

            max-w-md

            line-clamp-2 text-[17px] sm:line-clamp-none sm:text-[26px]
            font-black
            leading-[1.08]
            tracking-[-0.035em]

            sm:text-[30px]

            ${
              hasImage
                ? 'text-white'
                : 'text-[var(--hexa-text)]'
            }
          `}
        >
          {promotion.headline ||
            promotion.name}
        </h2>

        {promotion.description && (
          <p
            className={`
              hidden sm:line-clamp-3 mt-3

              max-w-md

              text-[12px] sm:text-[13px]
              leading-6

              ${
                hasImage
                  ? 'text-white/70'
                  : 'text-[var(--hexa-muted)]'
              }
            `}
          >
            {
              promotion.description
            }
          </p>
        )}

        <span
          className={`
            mt-3 sm:mt-auto
            pt-0 sm:pt-6

            inline-flex
            items-center
            gap-2

            text-[12px] sm:text-[13px]
            font-semibold

            ${
              hasImage
                ? 'text-white'
                : 'text-purple-500'
            }
          `}
        >
          <UIIcon
            icon={
              ShoppingBag01Icon
            }
            size={16}
            strokeWidth={1.8}
          />

          {promotion.buttonText ||
            'Explore offer'}

          <UIIcon
            icon={
              ArrowRight01Icon
            }
            size={15}
            strokeWidth={1.9}
            className="
              transition-transform
              duration-150

              group-hover:translate-x-1
            "
          />
        </span>
      </div>
    </Link>
  )
}

/* ========================================================================== */
/* Bundle Card                                                                */
/* ========================================================================== */

function BundleCard({
  bundle,
  format,
}) {
  const regular =
    Number(
      bundle.regularPrice ||
        0
    )

  const sale =
    Number(
      bundle.salePrice ||
        0
    )

  const price =
    sale > 0 &&
    sale < regular
      ? sale
      : regular

  const hasDiscount =
    regular > 0 &&
    price < regular

  const discount =
    hasDiscount
      ? Math.round(
          ((regular -
            price) /
            regular) *
            100
        )
      : 0

  const itemCount =
    bundle.items?.length ||
    0

  return (
    <Link
      to={`/bundle/${bundle.slug}`}
      className="
        group

        flex
        h-full
        flex-col

        overflow-hidden

        rounded-xl sm:rounded-[18px]

        border
        border-[var(--hexa-border)]

        bg-[var(--hexa-card)]

        transition-[border-color]
        duration-200
        ease-out

        hover:border-purple-500/30
      "
    >
      {/* ================================================================ */}
      {/* Bundle Cover                                                     */}
      {/* ================================================================ */}

      <div
        className="
          relative

          aspect-[16/9]

          overflow-hidden

          bg-[var(--hexa-bg-soft)]
        "
      >
        {bundle.image?.url ? (
          <img
            src={
              bundle.image.url
            }
            alt={bundle.name}
            loading="lazy"
            decoding="async"
            className="
              h-full
              w-full

              transform-gpu

              object-cover

              transition-transform
              duration-500
              ease-out

              group-hover:scale-[1.025]
            "
          />
        ) : (
          <div
            className="
              flex
              h-full
              items-center
              justify-center

              text-purple-500/35
            "
          >
            <UIIcon
              icon={GiftIcon}
              size={44}
              strokeWidth={1.4}
            />
          </div>
        )}

        <div
          className="
            absolute
            inset-x-0
            top-0

            flex
            items-start
            justify-between

            p-1.5 sm:p-3
          "
        >
          <span
            className="
              inline-flex
              items-center
              gap-1.5

              rounded-full

              border
              border-white/15

              bg-black/45

              px-1.5 sm:px-2.5
              py-0.5 sm:py-1

              text-[9px] sm:text-[10px]
              font-semibold
              text-white

              backdrop-blur-md
            "
          >
            <UIIcon
              icon={GiftIcon}
              size={13}
              className="hidden sm:block"
            />

            Bundle
          </span>

          {hasDiscount && (
            <span
              className="
                rounded-full

                bg-purple-600

                px-1.5 sm:px-2.5
                py-0.5 sm:py-1

                text-[9px] sm:text-[10px]
                font-bold

                text-white
              "
            >
              {discount}% OFF
            </span>
          )}
        </div>
      </div>

      {/* ================================================================ */}
      {/* Content                                                          */}
      {/* ================================================================ */}

      <div
        className="
          flex
          flex-1 min-w-0
          flex-col

          p-2.5 sm:p-5
        "
      >
        <div
          className="
            flex
            items-center
            gap-1 sm:gap-2

            text-[9px] sm:text-[10px]
            font-bold
            uppercase
            tracking-[0.11em]

            text-purple-500
          "
        >
          <UIIcon
            icon={PackageIcon}
            size={13}
            strokeWidth={1.9}
          />

          Bundle offer
        </div>

        <h3
          className="
            mt-1.5 sm:mt-2.5

            line-clamp-2 sm:line-clamp-1

            text-[13px] leading-4 sm:text-[18px] sm:leading-normal
            font-bold
            tracking-[-0.025em]

            text-[var(--hexa-text)]

            transition-colors
            duration-150

            group-hover:text-purple-500
          "
        >
          {bundle.name}
        </h3>

        {bundle.shortDescription && (
          <p
            className="
              hidden sm:line-clamp-2 mt-2
              min-h-10

              text-[13px]
              leading-5

              text-[var(--hexa-muted)]
            "
          >
            {
              bundle.shortDescription
            }
          </p>
        )}

        <div
          className="
            mt-2 sm:mt-3

            inline-flex
            w-fit
            items-center
            gap-1.5

            rounded-lg

            border
            border-[var(--hexa-border)]

            bg-[var(--hexa-bg-soft)]

            px-1.5 sm:px-2.5
            py-1 sm:py-1.5

            text-[9px] sm:text-[10px]
            font-medium

            text-[var(--hexa-muted)]
          "
        >
          <UIIcon
            icon={PackageIcon}
            size={13}
          />

          <span>{itemCount} {itemCount === 1 ? 'product' : 'products'}<span className="hidden sm:inline"> included</span></span>
        </div>

        {/* ================================================================ */}
        {/* Pricing                                                          */}
        {/* ================================================================ */}

        <div
          className="
            mt-auto
            pt-2.5 sm:pt-5
          "
        >
          <div
            className="
              border-t
              border-[var(--hexa-border)]

              pt-2 sm:pt-4
            "
          >
            <div
              className="
                flex
                items-end
                justify-between
                gap-1.5 sm:gap-4
              "
            >
              <div className="min-w-0 break-words">
                <p
                  className="
                    text-[9px] sm:text-[10px]
                    text-[var(--hexa-muted)]
                  "
                >
                  Bundle price
                </p>

                <div
                  className="
                    mt-1

                    flex
                    flex-wrap
                    items-baseline
                    gap-1 sm:gap-2
                  "
                >
                  <span
                    className="
                      text-[16px] leading-5 sm:text-[23px] sm:leading-normal
                      font-black
                      tracking-[-0.035em]

                      text-[var(--hexa-text)]
                    "
                  >
                    {format(
                      price
                    )}
                  </span>

                  {hasDiscount && (
                    <span
                      className="
                        text-[10px] sm:text-xs

                        text-[var(--hexa-muted)]

                        line-through
                      "
                    >
                      {format(
                        regular
                      )}
                    </span>
                  )}
                </div>
              </div>

              <span
                className="
                  flex
                  h-7 sm:h-9
                  w-7 sm:w-9
                  shrink-0
                  transform-gpu
                  items-center
                  justify-center

                  rounded-xl

                  border
                  border-[var(--hexa-border)]

                  bg-[var(--hexa-bg-soft)]

                  text-purple-500

                  transition-[transform,background-color,border-color]
                  duration-150

                  group-hover:translate-x-0.5
                  group-hover:border-purple-500/25
                  group-hover:bg-purple-500/[0.07]

                  group-active:scale-[0.95]
                "
              >
                <UIIcon
                  icon={
                    ArrowRight01Icon
                  }
                  size={16}
                  strokeWidth={1.9}
                />
              </span>
            </div>
          </div>
        </div>
      </div>
    </Link>
  )
}

/* ========================================================================== */
/* Section Header                                                             */
/* ========================================================================== */

function SectionHeader({
  icon,
  kicker,
  title,
  description,
}) {
  return (
    <div
      className="
        max-w-2xl
      "
    >
      <div
        className="
          flex
          items-center
          gap-2
        "
      >
        <span
          className="
            flex
            h-7
            w-7
            shrink-0
            items-center
            justify-center

            rounded-lg

            bg-purple-500/[0.07]

            text-purple-500
          "
        >
          <UIIcon
            icon={icon}
            size={14}
            strokeWidth={1.9}
          />
        </span>

        <p
          className="
            text-[10px]
            font-bold
            uppercase
            tracking-[0.12em]

            text-purple-500
          "
        >
          {kicker}
        </p>
      </div>

      <h2
        className="
          mt-1.5 sm:mt-2.5

          text-[20px] sm:text-[26px]
          font-black
          tracking-[-0.035em]

          text-[var(--hexa-text)]

          sm:text-[30px]
        "
      >
        {title}
      </h2>

      {description && (
        <p
          className="
            mt-2

            text-xs sm:text-[13px]
            leading-5

            text-[var(--hexa-muted)]
          "
        >
          {description}
        </p>
      )}
    </div>
  )
}

/* ========================================================================== */
/* Empty Bundles                                                              */
/* ========================================================================== */

function EmptyBundles() {
  return (
    <div
      className="
        mt-6

        flex
        min-h-[260px]
        items-center
        justify-center

        rounded-[20px]

        border
        border-[var(--hexa-border)]

        bg-[var(--hexa-card)]

        px-5
        py-10

        text-center
      "
    >
      <div
        className="
          max-w-sm
        "
      >
        <span
          className="
            mx-auto

            flex
            h-12
            w-12
            items-center
            justify-center

            rounded-2xl

            bg-purple-500/[0.07]

            text-purple-500
          "
        >
          <UIIcon
            icon={GiftIcon}
            size={23}
          />
        </span>

        <h3
          className="
            mt-4

            text-lg
            font-bold
            tracking-[-0.02em]

            text-[var(--hexa-text)]
          "
        >
          No bundles available
        </h3>

        <p
          className="
            mt-2

            text-[13px]
            leading-5

            text-[var(--hexa-muted)]
          "
        >
          New bundle offers will
          appear here when they
          become available.
        </p>

        <Link
          to="/products"
          className="
            group

            mt-5

            inline-flex
            items-center
            gap-2

            text-[12px]
            font-semibold

            text-purple-500
          "
        >
          <UIIcon
            icon={
              ShoppingBag01Icon
            }
            size={15}
          />

          Browse products

          <UIIcon
            icon={
              ArrowRight01Icon
            }
            size={14}
            className="
              transition-transform
              duration-150

              group-hover:translate-x-0.5
            "
          />
        </Link>
      </div>
    </div>
  )
}

/* ========================================================================== */
/* Loading Skeleton                                                           */
/* ========================================================================== */

function OffersSkeleton() {
  return (
    <div
      className="
        mt-7 sm:mt-12
      "
    >
      <div
        className="
          grid
          gap-2.5 sm:gap-4

          md:grid-cols-2
        "
      >
        {Array.from({
          length: 2,
        }).map(
          (_, index) => (
            <div
              key={index}
              className="
                min-h-[150px] max-sm:aspect-[2/1] sm:min-h-[270px]

                animate-pulse

                rounded-[14px] sm:rounded-[20px]

                border
                border-[var(--hexa-border)]

                bg-[var(--hexa-card)]
              "
            />
          )
        )}
      </div>

      <div
        className="
          mt-8 sm:mt-14

          grid
          gap-2.5 sm:gap-4

          grid-cols-2
          xl:grid-cols-3
        "
      >
        {Array.from({
          length: 3,
        }).map(
          (_, index) => (
            <div
              key={index}
              className="
                h-[220px] sm:h-[410px]

                animate-pulse

                rounded-xl sm:rounded-[18px]

                border
                border-[var(--hexa-border)]

                bg-[var(--hexa-card)]
              "
            />
          )
        )}
      </div>
    </div>
  )
}

/* ========================================================================== */
/* Hugeicons                                                                  */
/* ========================================================================== */

function UIIcon({
  icon,
  size = 18,
  strokeWidth = 1.7,
  className = '',
}) {
  return (
    <HugeiconsIcon
      icon={icon}
      size={size}
      color="currentColor"
      strokeWidth={strokeWidth}
      className={className}
    />
  )
}