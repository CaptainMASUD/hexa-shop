
import { FaHeart, FaTrash } from 'react-icons/fa'
import { useWishlist } from '../../contexts/WishlistContext'
import ProductCard from '../../components/ProductCard'
import EmptyState from '../../components/EmptyState'
import usePageMeta from '../../hooks/usePageMeta'

const GRID_CLASS =
  'mt-6 grid grid-cols-2 gap-2.5 sm:mt-8 sm:gap-5 lg:grid-cols-4'

export default function WishlistPage() {
  const {
    wishlistItems: items,
    loading,
    remove,
  } = useWishlist()

  usePageMeta(
    'My Wishlist — HEXA',
    'View and manage your saved products on HEXA.'
  )

  return (
    <div className="hexa-container py-6 sm:py-12">
      {/* Page Header */}

      <div className="max-w-3xl">
        <span className="hexa-badge">
          <FaHeart className="text-rose-500" />
          Wishlist
        </span>

        <h1 className="hexa-title mt-3 sm:mt-4">
          Saved for Later
        </h1>

        <p className="mt-2 text-xs leading-5 text-[var(--hexa-muted)] sm:mt-3 sm:text-sm sm:leading-6">
          Keep the subscriptions, game top-ups, tools, and
          keys you want to compare or purchase later.
        </p>
      </div>

      {/* Loading Skeleton */}

      {loading ? (
        <div className={GRID_CLASS}>
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="min-w-0"
            >
              <div
                className="
                  hexa-card
                  h-[240px]
                  animate-pulse
                  !rounded-xl
                  sm:h-96
                  sm:!rounded-[18px]
                "
              />

              <div
                className="
                  mt-2
                  h-8
                  animate-pulse
                  rounded-lg
                  bg-[var(--hexa-card)]
                  sm:mt-2.5
                  sm:h-9
                "
              />
            </div>
          ))}
        </div>
      ) : items.length ? (
        /* Product Grid */

        <div className={GRID_CLASS}>
          {items.map((product) => (
            <div
              key={product._id}
              className="flex min-w-0 flex-col"
            >
              <div className="min-w-0 flex-1">
                <ProductCard product={product} />
              </div>

              {/* Remove Button */}

              <button
                type="button"
                onClick={() => remove(product._id)}
                aria-label={`Remove ${product.name} from wishlist`}
                className="
                  mt-2

                  inline-flex
                  h-8
                  w-full
                  items-center
                  justify-center
                  gap-1.5

                  rounded-lg

                  border
                  border-rose-500/20

                  bg-rose-500/[0.06]

                  px-2

                  text-[11px]
                  font-medium
                  text-rose-400

                  transition-[background-color,border-color,transform]
                  duration-150
                  ease-out

                  hover:border-rose-500/30
                  hover:bg-rose-500/10

                  active:scale-[0.97]

                  sm:mt-2.5
                  sm:h-9
                  sm:rounded-xl
                  sm:text-xs
                  sm:font-semibold
                "
              >
                <FaTrash className="shrink-0 text-[10px]" />

                <span className="sm:hidden">
                  Remove
                </span>

                <span className="hidden sm:inline">
                  Remove from wishlist
                </span>
              </button>
            </div>
          ))}
        </div>
      ) : (
        /* Empty State */

        <div className="mt-6 sm:mt-8">
          <EmptyState
            title="Your wishlist is empty"
            description="Click the heart icon on any product card across the marketplace to save it here."
          />
        </div>
      )}
    </div>
  )
}
