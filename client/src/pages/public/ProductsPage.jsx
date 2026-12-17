import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'

import {
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom'

import {
  AnimatePresence,
  motion,
  useReducedMotion,
} from 'framer-motion'

import {
  HugeiconsIcon,
} from '@hugeicons/react'

import {
  ArrowDown01Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  Cancel01Icon,
  FilterHorizontalIcon,
  Search01Icon,
  Tick02Icon,
} from '@hugeicons/core-free-icons'

import {
  getCategories,
  getProductFilters,
  getProducts,
} from '../../api/catalog.api'

import ProductCard from '../../components/ProductCard'
import EmptyState from '../../components/EmptyState'
import usePageMeta from '../../hooks/usePageMeta'

/* ========================================================================== */
/* Constants                                                                  */
/* ========================================================================== */

const EASE = [0.22, 1, 0.36, 1]

const EMPTY_FILTERS_META = {
  categories: [],
  productTypes: [],
  brands: [],
  platforms: [],
  regions: [],
  availability: {
    total: 0,
    in_stock: 0,
    out_of_stock: 0,
  },
  priceRange: {
    min: 0,
    max: 0,
  },
}

function formatFallbackLabel(value) {
  return String(value || '')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
}

const SORT_OPTIONS = [
  {
    value: 'newest',
    label: 'Newest',
  },
  {
    value: 'popular',
    label: 'Popular',
  },
  {
    value: 'price_asc',
    label: 'Price: low to high',
  },
  {
    value: 'price_desc',
    label: 'Price: high to low',
  },
  {
    value: 'discount',
    label: 'Discount',
  },
]

/* ========================================================================== */
/* Products Page                                                              */
/* ========================================================================== */

export default function ProductsPage() {
  const { slug } = useParams()
  const navigate = useNavigate()

  const [
    searchParams,
    setSearchParams,
  ] = useSearchParams()

  const reduceMotion = useReducedMotion()

  const [filtersMeta, setFiltersMeta] = useState(EMPTY_FILTERS_META)
  const [filtersLoading, setFiltersLoading] = useState(true)

  const [result, setResult] = useState({
    data: [],
    meta: {},
  })

  const [loading, setLoading] = useState(true)

  const [
    mobileFiltersOpen,
    setMobileFiltersOpen,
  ] = useState(false)

  const [q, setQ] = useState(
    searchParams.get('q') || ''
  )

  const paramsKey = searchParams.toString()
  const activeCategory = (
    slug ||
    searchParams.get('category') ||
    ''
  ).trim()

  const categories = filtersMeta.categories

  /* ====================================================================== */
  /* Real Backend Filters & Categories                                      */
  /* ====================================================================== */

  useEffect(() => {
    let active = true
    setFiltersLoading(true)

    getProductFilters(
      activeCategory
        ? { category: activeCategory }
        : {}
    )
      .then((data) => {
        if (!active) return
        if (data && Array.isArray(data.categories)) {
          setFiltersMeta({
            ...EMPTY_FILTERS_META,
            ...data,
          })
          return
        }
        return getCategories().then((cats) => {
          if (!active) return
          setFiltersMeta((prev) => ({
            ...prev,
            categories: Array.isArray(cats) ? cats : [],
          }))
        })
      })
      .catch(() => {
        getCategories()
          .then((cats) => {
            if (!active) return
            setFiltersMeta((prev) => ({
              ...prev,
              categories: Array.isArray(cats) ? cats : [],
            }))
          })
          .catch(() => {})
      })
      .finally(() => {
        if (active) setFiltersLoading(false)
      })

    return () => {
      active = false
    }
  }, [activeCategory])

  /* ====================================================================== */
  /* Products                                                               */
  /* ====================================================================== */

  useEffect(() => {
    let active = true

    setLoading(true)

    const params =
      Object.fromEntries(
        searchParams.entries()
      )

    if (slug) {
      params.category = slug
    }

    getProducts({
      ...params,
      limit: 12,
    })
      .then((response) => {
        if (!active) return

        setResult({
          data:
            response?.data || [],
          meta:
            response?.meta || {},
        })
      })
      .catch(() => {
        if (!active) return

        setResult({
          data: [],
          meta: {},
        })
      })
      .finally(() => {
        if (active) {
          setLoading(false)
        }
      })

    return () => {
      active = false
    }
    // paramsKey represents current URL filters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, paramsKey])

  /* ====================================================================== */
  /* Sync Search Field                                                      */
  /* ====================================================================== */

  useEffect(() => {
    setQ(
      searchParams.get('q') ||
        ''
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paramsKey])

  /* ====================================================================== */
  /* Current Category                                                       */
  /* ====================================================================== */

  const category = useMemo(() => {
    if (!activeCategory) return undefined
    const needle = activeCategory.toLowerCase()
    return categories.find(
      (item) =>
        String(item.slug || '').toLowerCase() === needle ||
        String(item._id || '').toLowerCase() === needle
    )
  }, [categories, activeCategory])

  /* ====================================================================== */
  /* Page Meta                                                              */
  /* ====================================================================== */

  usePageMeta(
    `${
      category?.name ||
      'Marketplace'
    } — HEXA`,

    category?.description ||
      'Browse and search HEXA digital products, subscriptions, games, software and tools.'
  )

  /* ====================================================================== */
  /* Query Update                                                           */
  /* ====================================================================== */

  const update = (
    key,
    value
  ) => {
    const next =
      new URLSearchParams(
        searchParams
      )

    if (value) {
      next.set(
        key,
        value
      )
    } else {
      next.delete(key)
    }

    if (key !== 'page') {
      next.delete('page')
    }

    setSearchParams(next)
  }

  /* ====================================================================== */
  /* Search                                                                 */
  /* ====================================================================== */

  const submit = (
    event
  ) => {
    event.preventDefault()

    update(
      'q',
      q.trim()
    )
  }

  const clearSearch = () => {
    setQ('')
    update('q', '')
  }

  const selectCategory = (nextSlug) => {
    const cleaned = String(nextSlug || '').trim()
    const next = new URLSearchParams()

    const currentQ = searchParams.get('q')
    const currentSort = searchParams.get('sort')
    const currentAvailability = searchParams.get('availability')

    if (currentQ) next.set('q', currentQ)
    if (currentSort) next.set('sort', currentSort)
    if (currentAvailability) next.set('availability', currentAvailability)

    if (slug) {
      const searchStr = next.toString()
      navigate({
        pathname: cleaned ? `/category/${cleaned}` : '/products',
        search: searchStr ? `?${searchStr}` : '',
      })
      return
    }

    if (cleaned) {
      next.set('category', cleaned)
    }

    setSearchParams(next)
  }

  /* ====================================================================== */
  /* Reset                                                                  */
  /* ====================================================================== */

  const resetFilters = () => {
    const next = new URLSearchParams()
    const search = searchParams.get('q')

    if (search) {
      next.set('q', search)
    }

    if (slug) {
      const searchStr = next.toString()
      navigate({
        pathname: '/products',
        search: searchStr ? `?${searchStr}` : '',
      })
      return
    }

    setSearchParams(next)
  }

  /* ====================================================================== */
  /* Current Filter State                                                   */
  /* ====================================================================== */

  const page = Number(
    searchParams.get('page') ||
      1
  )

  const totalPages =
    Math.max(
      1,
      Number(
        result.meta?.pages ||
          1
      )
    )

  const activeFilterCount =
    useMemo(() => {
      let count = 0

      if (activeCategory) count += 1
      if (searchParams.get('type')) count += 1
      if (searchParams.get('brand')) count += 1
      if (searchParams.get('platform')) count += 1
      if (searchParams.get('region')) count += 1
      if (searchParams.get('availability')) count += 1

      const sort = searchParams.get('sort')
      if (sort && sort !== 'newest') {
        count += 1
      }

      return count
    }, [
      activeCategory,
      searchParams,
    ])

  const hasActiveFilters =
    activeFilterCount > 0

  const productCount =
    result.meta?.total ??
    result.data?.length ??
    0

  /* ====================================================================== */
  /* Mobile Drawer: Body Scroll                                             */
  /* ====================================================================== */

  useEffect(() => {
    if (!mobileFiltersOpen) {
      return undefined
    }

    const previousOverflow =
      document.body.style
        .overflow

    document.body.style.overflow =
      'hidden'

    return () => {
      document.body.style.overflow =
        previousOverflow
    }
  }, [mobileFiltersOpen])

  /* ====================================================================== */
  /* Mobile Drawer: Escape                                                  */
  /* ====================================================================== */

  useEffect(() => {
    if (!mobileFiltersOpen) {
      return undefined
    }

    const handleKeyDown = (
      event
    ) => {
      if (
        event.key === 'Escape'
      ) {
        setMobileFiltersOpen(
          false
        )
      }
    }

    document.addEventListener(
      'keydown',
      handleKeyDown
    )

    return () => {
      document.removeEventListener(
        'keydown',
        handleKeyDown
      )
    }
  }, [mobileFiltersOpen])

  /* ====================================================================== */
  /* Close Drawer on Desktop Resize                                         */
  /* ====================================================================== */

  useEffect(() => {
    const handleResize = () => {
      if (
        window.innerWidth >=
        1024
      ) {
        setMobileFiltersOpen(
          false
        )
      }
    }

    window.addEventListener(
      'resize',
      handleResize
    )

    return () => {
      window.removeEventListener(
        'resize',
        handleResize
      )
    }
  }, [])

  /* ====================================================================== */
  /* Render                                                                 */
  /* ====================================================================== */

  return (
    <>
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
            py-10
            sm:py-12
          "
        >
          {/* ============================================================ */}
          {/* Page Header                                                  */}
          {/* ============================================================ */}

          <header
            className="
              max-w-3xl
            "
          >
            <p
              className="
                text-[11px]
                font-bold
                uppercase
                tracking-[0.12em]

                text-purple-500

                sm:text-xs
              "
            >
              Marketplace
            </p>

            <h1
              className="
                mt-2

                text-[30px]
                font-black
                leading-tight
                tracking-[-0.035em]

                text-[var(--hexa-text)]

                sm:text-[34px]
              "
            >
              {category?.name ||
                'All digital products'}
            </h1>

            <p
              className="
                mt-3

                max-w-2xl

                text-sm
                font-normal
                leading-6

                text-[var(--hexa-muted)]
              "
            >
              {category?.description ||
                'Search, filter and compare subscriptions, games, software and digital tools.'}
            </p>
          </header>

          {/* ============================================================ */}
          {/* Search & Mobile Filter                                      */}
          {/* ============================================================ */}

          <div
            className="
              mt-7

              flex
              items-center
              gap-2
            "
          >
            <form
              onSubmit={submit}
              className="
                flex
                min-w-0
                flex-1
                items-center
                gap-2
              "
            >
              <div
                className="
                  relative
                  min-w-0
                  flex-1
                "
              >
                <UIIcon
                  icon={
                    Search01Icon
                  }
                  size={18}
                  strokeWidth={1.8}
                  className="
                    pointer-events-none

                    absolute
                    left-3.5
                    top-1/2

                    -translate-y-1/2

                    text-[var(--hexa-muted)]
                  "
                />

                <input
                  value={q}
                  onChange={(
                    event
                  ) =>
                    setQ(
                      event.target
                        .value
                    )
                  }
                  placeholder="Search products..."
                  className="
                    hexa-input

                    !h-11
                    !rounded-xl
                    !pl-10
                    !pr-10

                    text-[14px]
                    font-normal

                    transition-[border-color,box-shadow]
                    duration-150

                    focus:!border-purple-500/50
                    focus:!shadow-[0_0_0_3px_rgba(147,51,234,0.07)]
                  "
                />

                {q && (
                  <button
                    type="button"
                    onClick={
                      clearSearch
                    }
                    aria-label="Clear search"
                    className="
                      absolute
                      right-2.5
                      top-1/2

                      flex
                      h-7
                      w-7
                      -translate-y-1/2
                      items-center
                      justify-center

                      rounded-lg

                      text-[var(--hexa-muted)]

                      transition-[background-color,color]
                      duration-150

                      hover:bg-purple-500/[0.07]
                      hover:text-purple-500
                    "
                  >
                    <UIIcon
                      icon={
                        Cancel01Icon
                      }
                      size={15}
                    />
                  </button>
                )}
              </div>

              <button
                type="submit"
                className="
                  hexa-btn

                  !flex
                  !h-11
                  !shrink-0
                  !items-center
                  !gap-2
                  !rounded-xl
                  !px-4
                  !py-0

                  transform-gpu

                  text-sm
                  font-semibold

                  transition-transform
                  duration-150
                  ease-out

                  hover:scale-[1.015]
                  active:scale-[0.98]
                "
              >
                <UIIcon
                  icon={
                    Search01Icon
                  }
                  size={17}
                  strokeWidth={1.9}
                />

                <span
                  className="
                    hidden
                    sm:inline
                  "
                >
                  Search
                </span>
              </button>
            </form>

            {/* ========================================================== */}
            {/* MOBILE FILTER BUTTON                                      */}
            {/* ========================================================== */}

            <motion.button
              type="button"
              whileTap={
                reduceMotion
                  ? undefined
                  : {
                      scale: 0.96,
                    }
              }
              onClick={() =>
                setMobileFiltersOpen(
                  true
                )
              }
              className="
                relative

                flex
                h-11
                shrink-0
                items-center
                gap-2

                rounded-xl

                border
                border-[var(--hexa-border)]

                bg-[var(--hexa-card)]

                px-3.5

                text-[13px]
                font-medium
                text-[var(--hexa-text)]

                transition-[background-color,border-color,color]
                duration-150

                hover:border-purple-500/25
                hover:bg-purple-500/[0.05]

                lg:hidden
              "
            >
              <UIIcon
                icon={
                  FilterHorizontalIcon
                }
                size={18}
                strokeWidth={1.8}
              />

              <span
                className="
                  hidden
                  min-[390px]:inline
                "
              >
                Filters
              </span>

              {activeFilterCount >
                0 && (
                <span
                  className="
                    flex
                    h-5
                    min-w-5
                    items-center
                    justify-center

                    rounded-full

                    bg-purple-600

                    px-1

                    text-[10px]
                    font-bold
                    leading-none
                    text-white
                  "
                >
                  {
                    activeFilterCount
                  }
                </span>
              )}
            </motion.button>
          </div>

          {/* ============================================================ */}
          {/* Real Backend Category Quick Pills                            */}
          {/* ============================================================ */}

          {categories.length > 0 && (
            <div
              role="navigation"
              aria-label="Product categories"
              className="mt-4 flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar"
            >
              <button
                type="button"
                onClick={() => selectCategory('')}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  !activeCategory
                    ? 'border-purple-600 bg-purple-600 text-white shadow-sm'
                    : 'border-[var(--hexa-border)] bg-[var(--hexa-card)] text-[var(--hexa-text)] hover:border-purple-500/40 hover:text-purple-500'
                }`}
              >
                <span>All</span>
              </button>

              {categories.map((item) => {
                const isSelected =
                  activeCategory &&
                  (String(item.slug || '').toLowerCase() === activeCategory.toLowerCase() ||
                    String(item._id || '').toLowerCase() === activeCategory.toLowerCase())

                return (
                  <button
                    key={item._id}
                    type="button"
                    onClick={() => selectCategory(item.slug)}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      isSelected
                        ? 'border-purple-600 bg-purple-600 text-white shadow-sm'
                        : 'border-[var(--hexa-border)] bg-[var(--hexa-card)] text-[var(--hexa-text)] hover:border-purple-500/40 hover:text-purple-500'
                    }`}
                  >
                    <span>{item.name}</span>
                    {typeof item.productCount === 'number' && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                          isSelected
                            ? 'bg-white/20 text-white'
                            : 'bg-purple-500/10 text-purple-600 dark:text-purple-300'
                        }`}
                      >
                        {item.productCount}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          )}

          {/* ============================================================ */}
          {/* Main Layout                                                  */}
          {/* ============================================================ */}

          <div
            className="
              mt-6

              grid
              items-start
              gap-5

              lg:grid-cols-[240px_minmax(0,1fr)]
            "
          >
            {/* ========================================================== */}
            {/* DESKTOP FILTER SIDEBAR                                    */}
            {/* ========================================================== */}

            <aside
              className="
                sticky
                top-24

                hidden

                rounded-[18px]

                border
                border-[var(--hexa-border)]

                bg-[var(--hexa-card)]

                p-4

                lg:block
              "
            >
              <FilterHeader
                activeFilterCount={
                  activeFilterCount
                }
                hasActiveFilters={
                  hasActiveFilters
                }
                onReset={
                  resetFilters
                }
              />

              <div
                className="
                  mt-4
                "
              >
                <FiltersContent
                  activeCategory={category?.slug || activeCategory}
                  filtersMeta={filtersMeta}
                  filtersLoading={filtersLoading}
                  searchParams={searchParams}
                  onSelectCategory={selectCategory}
                  update={update}
                  animated={false}
                />
              </div>
            </aside>

            {/* ========================================================== */}
            {/* Product Results                                           */}
            {/* ========================================================== */}

            <section
              className="
                min-w-0
              "
            >
              {/* Results count */}

              <div
                className="
                  flex
                  min-h-8
                  items-center
                  justify-between
                  gap-4
                "
              >
                <p
                  className="
                    text-[13px]
                    text-[var(--hexa-muted)]
                  "
                >
                  {loading ? (
                    'Loading products...'
                  ) : (
                    <>
                      <span
                        className="
                          font-semibold
                          text-[var(--hexa-text)]
                        "
                      >
                        {
                          productCount
                        }
                      </span>{' '}
                      {productCount ===
                      1
                        ? 'product'
                        : 'products'}
                    </>
                  )}
                </p>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={
                      resetFilters
                    }
                    className="
                      hidden

                      text-[12px]
                      font-medium
                      text-purple-500

                      transition-colors
                      duration-150

                      hover:text-purple-400

                      sm:block
                      lg:hidden
                    "
                  >
                    Clear filters
                  </button>
                )}
              </div>

              {/* ======================================================== */}
              {/* Loading                                                 */}
              {/* ======================================================== */}

              {loading ? (
                <CardsSkeleton />
              ) : result.data
                  ?.length ? (
                <>
                  {/* Product grid */}

                  <div
                    className="
                      mt-4

                      grid
                      grid-cols-2
                      gap-2.5

                      sm:gap-4
                      xl:grid-cols-3
                      [&>*]:min-w-0
                    "
                  >
                    {result.data.map(
                      (product) => (
                        <ProductCard
                          key={
                            product._id
                          }
                          product={
                            product
                          }
                        />
                      )
                    )}
                  </div>

                  {/* ==================================================== */}
                  {/* Pagination                                          */}
                  {/* ==================================================== */}

                  <div
                    className="
                      mt-8

                      flex
                      flex-col
                      items-center
                      justify-between
                      gap-3

                      border-t
                      border-[var(--hexa-border)]

                      pt-5

                      sm:flex-row
                    "
                  >
                    <p
                      className="
                        text-[12px]
                        text-[var(--hexa-muted)]
                      "
                    >
                      Page{' '}
                      <span
                        className="
                          font-semibold
                          text-[var(--hexa-text)]
                        "
                      >
                        {page}
                      </span>{' '}
                      of{' '}
                      <span
                        className="
                          font-semibold
                          text-[var(--hexa-text)]
                        "
                      >
                        {
                          totalPages
                        }
                      </span>
                    </p>

                    <div
                      className="
                        flex
                        items-center
                        gap-2
                      "
                    >
                      <PaginationButton
                        disabled={
                          page <= 1
                        }
                        onClick={() =>
                          update(
                            'page',
                            String(
                              page - 1
                            )
                          )
                        }
                      >
                        <UIIcon
                          icon={
                            ArrowLeft01Icon
                          }
                          size={15}
                        />

                        Previous
                      </PaginationButton>

                      <PaginationButton
                        disabled={
                          page >=
                          totalPages
                        }
                        onClick={() =>
                          update(
                            'page',
                            String(
                              page + 1
                            )
                          )
                        }
                      >
                        Next

                        <UIIcon
                          icon={
                            ArrowRight01Icon
                          }
                          size={15}
                        />
                      </PaginationButton>
                    </div>
                  </div>
                </>
              ) : (
                <div
                  className="
                    mt-4
                  "
                >
                  <EmptyState
                    title="No matching products"
                    description="Try another search or remove one of the filters."
                  />
                </div>
              )}
            </section>
          </div>
        </div>
      </main>

      {/* ================================================================== */}
      {/* MOBILE FILTER SLIDER / DRAWER                                      */}
      {/* ================================================================== */}

      <AnimatePresence>
        {mobileFiltersOpen && (
          <>
            {/* ============================================================ */}
            {/* Backdrop                                                     */}
            {/* ============================================================ */}

            <motion.button
              type="button"
              aria-label="Close filters"
              initial={
                reduceMotion
                  ? false
                  : {
                      opacity: 0,
                    }
              }
              animate={{
                opacity: 1,
              }}
              exit={{
                opacity: 0,
              }}
              transition={{
                duration:
                  reduceMotion
                    ? 0
                    : 0.18,
              }}
              onClick={() =>
                setMobileFiltersOpen(
                  false
                )
              }
              className="
                fixed
                inset-0

                z-[110]

                bg-black/45

                backdrop-blur-[2px]

                lg:hidden
              "
            />

            {/* ============================================================ */}
            {/* Drawer                                                       */}
            {/* ============================================================ */}

            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-labelledby="mobile-filter-title"
              initial={
                reduceMotion
                  ? false
                  : {
                      x: '100%',
                    }
              }
              animate={{
                x: 0,
              }}
              exit={{
                x: '100%',
              }}
              transition={
                reduceMotion
                  ? {
                      duration: 0,
                    }
                  : {
                      duration: 0.32,
                      ease: EASE,
                    }
              }
              className="
                fixed
                bottom-0
                right-0
                top-0

                z-[120]

                flex
                w-[min(88vw,360px)]
                flex-col

                border-l
                border-[var(--hexa-border)]

                bg-[var(--hexa-bg)]

                shadow-[-18px_0_50px_rgba(0,0,0,0.18)]

                lg:hidden
              "
            >
              {/* ========================================================== */}
              {/* Drawer Header                                             */}
              {/* ========================================================== */}

              <div
                className="
                  flex
                  h-16
                  shrink-0
                  items-center
                  justify-between
                  gap-4

                  border-b
                  border-[var(--hexa-border)]

                  px-4
                "
              >
                <div
                  className="
                    flex
                    min-w-0
                    items-center
                    gap-3
                  "
                >
                  <motion.span
                    initial={
                      reduceMotion
                        ? false
                        : {
                            scale: 0.8,
                            opacity: 0,
                          }
                    }
                    animate={{
                      scale: 1,
                      opacity: 1,
                    }}
                    transition={{
                      duration:
                        reduceMotion
                          ? 0
                          : 0.2,
                      delay:
                        reduceMotion
                          ? 0
                          : 0.08,
                    }}
                    className="
                      flex
                      h-9
                      w-9
                      shrink-0
                      items-center
                      justify-center

                      rounded-xl

                      bg-purple-500/[0.08]

                      text-purple-500
                    "
                  >
                    <UIIcon
                      icon={
                        FilterHorizontalIcon
                      }
                      size={18}
                      strokeWidth={1.9}
                    />
                  </motion.span>

                  <div
                    className="
                      min-w-0
                    "
                  >
                    <h2
                      id="mobile-filter-title"
                      className="
                        text-[15px]
                        font-semibold
                        text-[var(--hexa-text)]
                      "
                    >
                      Filters
                    </h2>

                    <p
                      className="
                        mt-0.5

                        text-[11px]
                        text-[var(--hexa-muted)]
                      "
                    >
                      {activeFilterCount >
                      0
                        ? `${activeFilterCount} active ${
                            activeFilterCount ===
                            1
                              ? 'filter'
                              : 'filters'
                          }`
                        : 'Refine products'}
                    </p>
                  </div>
                </div>

                <motion.button
                  type="button"
                  whileTap={
                    reduceMotion
                      ? undefined
                      : {
                          scale: 0.9,
                        }
                  }
                  onClick={() =>
                    setMobileFiltersOpen(
                      false
                    )
                  }
                  aria-label="Close filters"
                  className="
                    flex
                    h-9
                    w-9
                    shrink-0
                    items-center
                    justify-center

                    rounded-xl

                    text-[var(--hexa-muted)]

                    transition-[background-color,color]
                    duration-150

                    hover:bg-purple-500/[0.07]
                    hover:text-purple-500
                  "
                >
                  <UIIcon
                    icon={
                      Cancel01Icon
                    }
                    size={18}
                  />
                </motion.button>
              </div>

              {/* ========================================================== */}
              {/* Drawer Body                                               */}
              {/* ========================================================== */}

              <div
                className="
                  min-h-0
                  flex-1

                  overflow-y-auto
                  overscroll-contain

                  px-4
                  py-5
                "
              >
                {hasActiveFilters && (
                  <motion.div
                    initial={
                      reduceMotion
                        ? false
                        : {
                            opacity: 0,
                            y: -5,
                          }
                    }
                    animate={{
                      opacity: 1,
                      y: 0,
                    }}
                    className="
                      mb-5

                      flex
                      items-center
                      justify-between

                      rounded-xl

                      border
                      border-[var(--hexa-border)]

                      px-3
                      py-2.5
                    "
                  >
                    <div>
                      <p
                        className="
                          text-[12px]
                          font-medium
                          text-[var(--hexa-text)]
                        "
                      >
                        Active filters
                      </p>

                      <p
                        className="
                          mt-0.5

                          text-[10px]
                          text-[var(--hexa-muted)]
                        "
                      >
                        {
                          activeFilterCount
                        }{' '}
                        applied
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={
                        resetFilters
                      }
                      className="
                        rounded-lg

                        px-2.5
                        py-1.5

                        text-[11px]
                        font-medium
                        text-purple-500

                        transition-colors
                        duration-150

                        hover:bg-purple-500/[0.07]
                      "
                    >
                      Reset all
                    </button>
                  </motion.div>
                )}

                <FiltersContent
                  activeCategory={category?.slug || activeCategory}
                  filtersMeta={filtersMeta}
                  filtersLoading={filtersLoading}
                  searchParams={searchParams}
                  onSelectCategory={selectCategory}
                  update={update}
                  animated
                  reduceMotion={reduceMotion}
                />
              </div>

              {/* ========================================================== */}
              {/* Drawer Footer                                             */}
              {/* ========================================================== */}

              <div
                className="
                  shrink-0

                  border-t
                  border-[var(--hexa-border)]

                  bg-[var(--hexa-bg)]

                  p-4
                "
              >
                <motion.button
                  type="button"
                  whileTap={
                    reduceMotion
                      ? undefined
                      : {
                          scale: 0.985,
                        }
                  }
                  onClick={() =>
                    setMobileFiltersOpen(
                      false
                    )
                  }
                  className="
                    hexa-btn

                    !flex
                    !h-11
                    !w-full
                    !items-center
                    !justify-between
                    !rounded-xl
                    !px-4
                    !py-0

                    text-sm
                    font-semibold
                  "
                >
                  <span>
                    Show products
                  </span>

                  <span
                    className="
                      inline-flex
                      items-center
                      gap-2
                    "
                  >
                    {!loading && (
                      <span
                        className="
                          rounded-md

                          bg-white/15

                          px-2
                          py-0.5

                          text-[10px]
                          font-semibold
                        "
                      >
                        {
                          productCount
                        }
                      </span>
                    )}

                    <UIIcon
                      icon={
                        ArrowRight01Icon
                      }
                      size={16}
                      strokeWidth={1.9}
                    />
                  </span>
                </motion.button>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  )
}

/* ========================================================================== */
/* Filter Header                                                              */
/* ========================================================================== */

function FilterHeader({
  activeFilterCount,
  hasActiveFilters,
  onReset,
}) {
  return (
    <div
      className="
        flex
        items-center
        justify-between
        gap-3

        border-b
        border-[var(--hexa-border)]

        pb-3
      "
    >
      <div
        className="
          flex
          items-center
          gap-2.5
        "
      >
        <span
          className="
            flex
            h-8
            w-8
            shrink-0
            items-center
            justify-center

            rounded-lg

            bg-purple-500/[0.07]

            text-purple-500
          "
        >
          <UIIcon
            icon={
              FilterHorizontalIcon
            }
            size={17}
            strokeWidth={1.8}
          />
        </span>

        <div>
          <p
            className="
              text-sm
              font-semibold
              text-[var(--hexa-text)]
            "
          >
            Filters
          </p>

          {activeFilterCount >
            0 && (
            <p
              className="
                mt-0.5

                text-[10px]
                text-[var(--hexa-muted)]
              "
            >
              {
                activeFilterCount
              }{' '}
              active
            </p>
          )}
        </div>
      </div>

      {hasActiveFilters && (
        <button
          type="button"
          onClick={onReset}
          className="
            inline-flex
            items-center
            gap-1

            rounded-lg

            px-2
            py-1.5

            text-[11px]
            font-medium
            text-purple-500

            transition-colors
            duration-150

            hover:bg-purple-500/[0.07]
          "
        >
          <UIIcon
            icon={
              Cancel01Icon
            }
            size={13}
          />

          Reset
        </button>
      )}
    </div>
  )
}

/* ========================================================================== */
/* Filters Content                                                            */
/* ========================================================================== */

function FiltersContent({
  activeCategory,
  filtersMeta,
  filtersLoading,
  searchParams,
  onSelectCategory,
  update,
  animated = false,
  reduceMotion = false,
}) {
  const [openKey, setOpenKey] = useState(null)
  const containerRef = useRef(null)

  useEffect(() => {
    if (!openKey) return undefined
    const handlePointerDown = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpenKey(null)
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    return () => document.removeEventListener('mousedown', handlePointerDown)
  }, [openKey])

  const categories = filtersMeta?.categories || []
  const rawProductTypes = filtersMeta?.productTypes || []
  const rawBrands = filtersMeta?.brands || []
  const rawPlatforms = filtersMeta?.platforms || []
  const rawRegions = filtersMeta?.regions || []
  const availability = filtersMeta?.availability || {}

  const selectedType = searchParams.get('type') || ''
  const selectedBrand = searchParams.get('brand') || ''
  const selectedPlatform = searchParams.get('platform') || ''
  const selectedRegion = searchParams.get('region') || ''

  const productTypes =
    selectedType && !rawProductTypes.some((t) => t.value === selectedType)
      ? [{ value: selectedType, label: formatFallbackLabel(selectedType) }, ...rawProductTypes]
      : rawProductTypes

  const brands =
    selectedBrand && !rawBrands.some((b) => b.value.toLowerCase() === selectedBrand.toLowerCase())
      ? [{ value: selectedBrand, label: selectedBrand }, ...rawBrands]
      : rawBrands

  const platforms =
    selectedPlatform && !rawPlatforms.some((p) => p.value.toLowerCase() === selectedPlatform.toLowerCase())
      ? [{ value: selectedPlatform, label: selectedPlatform }, ...rawPlatforms]
      : rawPlatforms

  const regions =
    selectedRegion && !rawRegions.some((r) => r.value.toLowerCase() === selectedRegion.toLowerCase())
      ? [{ value: selectedRegion, label: selectedRegion }, ...rawRegions]
      : rawRegions

  const categoryOptions = [
    {
      value: '',
      label: filtersLoading && !categories.length ? 'Loading categories...' : 'All categories',
    },
    ...categories.map((item) => ({
      value: item.slug,
      label: item.name,
      count: typeof item.productCount === 'number' ? item.productCount : undefined,
    })),
  ]

  const typeOptions = [
    { value: '', label: 'All types' },
    ...productTypes.map((type) => ({
      value: type.value,
      label: type.label,
      count: typeof type.count === 'number' ? type.count : undefined,
    })),
  ]

  const brandOptions = [
    { value: '', label: 'All brands' },
    ...brands.map((brand) => ({
      value: brand.value,
      label: brand.label,
      count: typeof brand.count === 'number' ? brand.count : undefined,
    })),
  ]

  const platformOptions = [
    { value: '', label: 'All platforms' },
    ...platforms.map((platform) => ({
      value: platform.value,
      label: platform.label,
      count: typeof platform.count === 'number' ? platform.count : undefined,
    })),
  ]

  const regionOptions = [
    { value: '', label: 'All regions' },
    ...regions.map((region) => ({
      value: region.value,
      label: region.label,
      count: typeof region.count === 'number' ? region.count : undefined,
    })),
  ]

  const hasAvailCounts = typeof availability.total === 'number' && availability.total > 0
  const availabilityOptions = [
    { value: 'all', label: 'All products', count: hasAvailCounts ? availability.total : undefined },
    { value: 'in_stock', label: 'In stock', count: hasAvailCounts ? availability.in_stock : undefined },
    { value: 'out_of_stock', label: 'Out of stock', count: hasAvailCounts ? availability.out_of_stock : undefined },
  ]

  const makeProps = (key) => ({
    open: openKey === key,
    onToggle: () => setOpenKey((prev) => (prev === key ? null : key)),
    onClose: () => setOpenKey(null),
  })

  const filterBlocks = [
    {
      key: 'category',
      node: (
        <FilterSelect
          label="Category"
          value={activeCategory || ''}
          options={categoryOptions}
          onChange={(value) => {
            onSelectCategory(value)
            setOpenKey(null)
          }}
          {...makeProps('category')}
        />
      ),
    },
    ...(productTypes.length > 0
      ? [
          {
            key: 'type',
            node: (
              <FilterSelect
                label="Product type"
                value={selectedType}
                options={typeOptions}
                onChange={(value) => {
                  update('type', value)
                  setOpenKey(null)
                }}
                {...makeProps('type')}
              />
            ),
          },
        ]
      : []),
    ...(brands.length > 0
      ? [
          {
            key: 'brand',
            node: (
              <FilterSelect
                label="Brand"
                value={selectedBrand}
                options={brandOptions}
                onChange={(value) => {
                  update('brand', value)
                  setOpenKey(null)
                }}
                {...makeProps('brand')}
              />
            ),
          },
        ]
      : []),
    ...(platforms.length > 0
      ? [
          {
            key: 'platform',
            node: (
              <FilterSelect
                label="Platform"
                value={selectedPlatform}
                options={platformOptions}
                onChange={(value) => {
                  update('platform', value)
                  setOpenKey(null)
                }}
                {...makeProps('platform')}
              />
            ),
          },
        ]
      : []),
    ...(regions.length > 0
      ? [
          {
            key: 'region',
            node: (
              <FilterSelect
                label="Region"
                value={selectedRegion}
                options={regionOptions}
                onChange={(value) => {
                  update('region', value)
                  setOpenKey(null)
                }}
                {...makeProps('region')}
              />
            ),
          },
        ]
      : []),
    {
      key: 'availability',
      node: (
        <FilterSelect
          label="Availability"
          value={searchParams.get('availability') || 'all'}
          options={availabilityOptions}
          onChange={(value) => {
            update('availability', value === 'all' ? '' : value)
            setOpenKey(null)
          }}
          {...makeProps('availability')}
        />
      ),
    },
    {
      key: 'sort',
      node: (
        <FilterSelect
          label="Sort by"
          value={searchParams.get('sort') || 'newest'}
          options={SORT_OPTIONS}
          onChange={(value) => {
            update('sort', value)
            setOpenKey(null)
          }}
          {...makeProps('sort')}
        />
      ),
    },
  ]

  if (!animated) {
    return (
      <div ref={containerRef} className="space-y-4">
        {filterBlocks.map((block) => (
          <div
            key={block.key}
            className={`relative ${openKey === block.key ? 'z-40' : 'z-10'}`}
          >
            {block.node}
          </div>
        ))}
      </div>
    )
  }

  return (
    <motion.div
      ref={containerRef}
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: reduceMotion ? 0 : 0.055,
            delayChildren: reduceMotion ? 0 : 0.08,
          },
        },
      }}
      className="space-y-4"
    >
      {filterBlocks.map((block) => (
        <AnimatedFilterItem
          key={block.key}
          reduceMotion={reduceMotion}
          isElevated={openKey === block.key}
        >
          {block.node}
        </AnimatedFilterItem>
      ))}
    </motion.div>
  )
}

/* ========================================================================== */
/* Animated Filter Item                                                       */
/* ========================================================================== */

function AnimatedFilterItem({
  children,
  reduceMotion,
  isElevated = false,
}) {
  return (
    <motion.div
      className={`relative ${isElevated ? 'z-40' : 'z-10'}`}
      variants={{
        hidden:
          reduceMotion
            ? {}
            : {
                opacity: 0,
                x: 12,
              },

        visible: {
          opacity: 1,
          x: 0,

          transition: {
            duration:
              reduceMotion
                ? 0
                : 0.24,
            ease: EASE,
          },
        },
      }}
    >
      {children}
    </motion.div>
  )
}

/* ========================================================================== */
/* Custom shadcn/ui-Style Filter Dropdown                                     */
/* ========================================================================== */

function FilterSelect({
  label,
  value,
  options = [],
  onChange,
  open = false,
  onToggle,
  onClose,
}) {
  const triggerRef = useRef(null)
  const [openUpward, setOpenUpward] = useState(false)
  const [highlightedIndex, setHighlightedIndex] = useState(() =>
    Math.max(0, options.findIndex((opt) => String(opt.value) === String(value)))
  )

  useEffect(() => {
    if (!open) return
    const idx = options.findIndex((opt) => String(opt.value) === String(value))
    setHighlightedIndex(idx >= 0 ? idx : 0)

    if (triggerRef.current && typeof window !== 'undefined') {
      const rect = triggerRef.current.getBoundingClientRect()
      const spaceBelow = window.innerHeight - rect.bottom
      const spaceAbove = rect.top
      setOpenUpward(spaceBelow < 220 && spaceAbove > spaceBelow)
    }
  }, [open, value, options])

  const selectedOption =
    options.find((opt) => String(opt.value) === String(value)) ||
    options[0] || { value: '', label: 'Select...' }

  const handleKeyDown = (event) => {
    if (!options.length) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (!open) {
        onToggle()
        return
      }
      setHighlightedIndex((prev) => (prev + 1) % options.length)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (!open) {
        onToggle()
        return
      }
      setHighlightedIndex((prev) => (prev - 1 + options.length) % options.length)
    } else if (event.key === 'Enter' || event.key === ' ') {
      if (open) {
        event.preventDefault()
        const target = options[highlightedIndex]
        if (target) onChange(target.value)
      }
    } else if (event.key === 'Escape' && open) {
      event.preventDefault()
      event.stopPropagation()
      onClose()
    }
  }

  return (
    <div className="block" onKeyDown={handleKeyDown}>
      <span className="mb-1.5 block text-[11px] font-medium text-[var(--hexa-text-soft)]">
        {label}
      </span>

      <div className="relative">
        <button
          ref={triggerRef}
          type="button"
          onClick={onToggle}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label={label}
          className={`
            group
            flex
            h-10
            w-full
            items-center
            justify-between
            gap-2
            rounded-xl
            border
            bg-[var(--hexa-card)]
            px-3
            text-left
            text-[13px]
            font-medium
            text-[var(--hexa-text)]
            transition-[border-color,background-color,box-shadow]
            duration-150
            ease-out
            cursor-pointer
            focus-visible:outline-none
            focus-visible:ring-2
            focus-visible:ring-purple-500/30
            ${
              open
                ? 'border-purple-500/60 ring-2 ring-purple-500/20'
                : 'border-[var(--hexa-border)] hover:border-purple-500/35 hover:bg-purple-500/[0.04]'
            }
          `}
        >
          <span className="flex min-w-0 items-center gap-1.5 truncate">
            <span className="truncate">{selectedOption.label}</span>
            {typeof selectedOption.count === 'number' && (
              <span className="shrink-0 rounded-md bg-purple-500/10 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-purple-600 dark:text-purple-300">
                {selectedOption.count}
              </span>
            )}
          </span>

          <UIIcon
            icon={ArrowDown01Icon}
            size={14}
            strokeWidth={1.9}
            className={`
              shrink-0
              text-[var(--hexa-muted)]
              transition-transform
              duration-200
              ease-out
              ${open ? 'rotate-180 text-purple-500' : 'group-hover:text-[var(--hexa-text)]'}
            `}
          />
        </button>

        {/* shadcn/ui Popover Menu */}
        <div
          role="listbox"
          aria-label={label}
          className={`
            hexa-dropdown
            absolute
            inset-x-0
            ${openUpward ? 'bottom-full mb-1.5 origin-bottom' : 'top-full mt-1.5 origin-top'}
            z-50
            max-h-60
            overflow-y-auto
            overscroll-contain
            !rounded-xl
            p-1
            shadow-[0_12px_32px_rgba(0,0,0,0.28)]
            transform-gpu
            transition-[opacity,transform,visibility]
            duration-150
            ease-out
            ${
              open
                ? 'visible translate-y-0 scale-100 opacity-100'
                : 'pointer-events-none invisible -translate-y-1 scale-[0.97] opacity-0'
            }
          `}
        >
          <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--hexa-muted)]">
            {label}
          </div>

          <div className="flex flex-col gap-0.5">
            {options.map((opt, index) => {
              const isSelected = String(opt.value) === String(selectedOption.value)
              const isHighlighted = index === highlightedIndex

              return (
                <button
                  key={`${opt.value}-${index}`}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setHighlightedIndex(index)}
                  onClick={() => onChange(opt.value)}
                  className={`
                    flex
                    w-full
                    items-center
                    justify-between
                    gap-2
                    rounded-lg
                    px-2.5
                    py-1.5
                    text-left
                    text-[13px]
                    transition-colors
                    duration-100
                    cursor-pointer
                    ${
                      isSelected
                        ? 'bg-purple-500/[0.14] font-semibold text-purple-600 dark:text-purple-300'
                        : isHighlighted
                        ? 'bg-purple-500/[0.08] font-medium text-[var(--hexa-text)]'
                        : 'font-normal text-[var(--hexa-text)] hover:bg-purple-500/[0.08]'
                    }
                  `}
                >
                  <span className="truncate">{opt.label}</span>

                  <span className="flex shrink-0 items-center gap-1.5">
                    {typeof opt.count === 'number' && (
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold leading-none ${
                          isSelected
                            ? 'bg-purple-500/20 text-purple-600 dark:text-purple-200'
                            : 'bg-[var(--hexa-surface)] text-[var(--hexa-muted)]'
                        }`}
                      >
                        {opt.count}
                      </span>
                    )}

                    {isSelected && (
                      <UIIcon
                        icon={Tick02Icon}
                        size={14}
                        strokeWidth={2.2}
                        className="shrink-0 text-purple-600 dark:text-purple-400"
                      />
                    )}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

/* ========================================================================== */
/* Pagination                                                                 */
/* ========================================================================== */

function PaginationButton({
  disabled,
  onClick,
  children,
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="
        flex
        h-9
        transform-gpu
        items-center
        gap-1.5

        rounded-xl

        border
        border-[var(--hexa-border)]

        bg-[var(--hexa-card)]

        px-3

        text-[12px]
        font-medium
        text-[var(--hexa-text)]

        transition-[transform,background-color,border-color,color]
        duration-150
        ease-out

        hover:scale-[1.015]
        hover:border-purple-500/25
        hover:bg-purple-500/[0.05]
        hover:text-purple-500

        active:scale-[0.98]

        disabled:pointer-events-none
        disabled:opacity-35
      "
    >
      {children}
    </button>
  )
}

/* ========================================================================== */
/* Skeleton                                                                   */
/* ========================================================================== */

function CardsSkeleton() {
  return (
    <div
      className="
        mt-4

        grid
        grid-cols-2
        gap-2.5

        sm:gap-4
        xl:grid-cols-3
        [&>*]:min-w-0
      "
    >
      {Array.from({
        length: 6,
      }).map(
        (_, index) => (
          <div
            key={index}
            className="
              h-[240px] sm:h-[390px]

              animate-pulse

              rounded-[18px]

              border
              border-[var(--hexa-border)]

              bg-[var(--hexa-card)]
            "
          />
        )
      )}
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
      strokeWidth={
        strokeWidth
      }
      className={
        className
      }
    />
  )
}