'use client'

import React, { useState } from 'react'
import { SmartLink as Link } from '@/shared/components'
import { useRouter } from 'next/navigation'
import { SmartImage as Image } from '@/shared/components'
import { motion } from 'framer-motion'
import { HandDrawnIcon } from '@/shared/components'
import { useWishlistStore } from '@/modules/products/stores/wishlistStore'
import { ProductListItem } from '@/modules/products/types'
import { cn, formatIDR, formatMYR } from '@/lib/utils'
import { useMarket } from '@/shared/stores/marketStore'
import { Badge } from '@/shared/components/Badge'
import toast from 'react-hot-toast'
import { getProxiedImageUrl } from '@/lib/getImageUrl'

interface ProductCardProps {
  product: ProductListItem
  className?: string
}

export const ProductCard = React.memo(function ProductCard({
  product,
  className,
}: ProductCardProps): React.JSX.Element | null {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const router = useRouter()
  const isLiked = useWishlistStore((state) => state.productIds.includes(product.id))
  const toggleWishlist = useWishlistStore((state) => state.toggleWishlist)
  const [isHovered, setIsHovered] = useState(false)
  const [showAltImage, setShowAltImage] = useState(false)
  const [imageLoaded, setImageLoaded] = useState(false)
  const market = useMarket()
  const isMY = market === 'MY'

  const liked = isLiked

  const {
    minPrice,
    maxPrice,
    comparePrice,
    discountPercent,
    minPriceMyr,
    maxPriceMyr,
    comparePriceMyr,
    discountPercentMyr,
    isAvailableInMY,
    primaryImage,
    hoverImage,
  } = product

  const hasMYPrice =
    isAvailableInMY ??
    product.product_variants.some((v) => v.is_active && v.price_myr != null && Number(v.price_myr) > 0)

  // Rule: Hide products without manual RM price when browsing Malaysia market
  if (isMY && !hasMYPrice) {
    return null
  }

  const activeDiscountPercent = isMY ? discountPercentMyr : discountPercent
  const isOutOfStock = isMY
    ? product.product_variants
        .filter((v) => v.is_active && v.price_myr != null && Number(v.price_myr) > 0)
        .every((v) => (v.stock_my ?? 0) <= 0)
    : product.product_variants.every((v) => v.stock <= 0)

  const displayAltImage = isHovered || showAltImage

  const productUrl = `/produk/${product.slug}`

  return (
    <div
      className={cn(
        'group relative flex flex-col w-full text-left bg-brand-card shadow-[0_6px_24px_-12px_rgba(45,38,64,0.08)] transition-all duration-500 hover:-translate-y-1.5 hover:shadow-[0_20px_40px_-12px_rgba(45,38,64,0.14)] rounded-2xl overflow-hidden border border-brand-plum/10 card-stitch-hover',
        className
      )}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* Product Image Area */}
      <div className="relative aspect-[3/4] w-full overflow-hidden bg-brand-surface/65 transition-colors duration-300">
        <Link
          href={productUrl}
          prefetch={true}
          className="block w-full h-full"
          onClick={() => {
            if (hoverImage && hoverImage !== primaryImage) {
              setShowAltImage((prev) => !prev)
            }
          }}
        >
          {primaryImage ? (
            <div
              className={cn(
                'relative w-full h-full',
                !imageLoaded && 'animate-pulse bg-brand-surface'
              )}
            >
              {/* Primary Image */}
              <Image
                src={getProxiedImageUrl(primaryImage)}
                alt={product.name}
                fill
                sizes="(max-w-7xl) 33vw, 50vw"
                className={cn(
                  'object-cover transition-all duration-700 ease-out group-hover:scale-[1.03]',
                  !imageLoaded
                    ? 'opacity-0'
                    : displayAltImage && hoverImage !== primaryImage
                      ? 'opacity-0'
                      : 'opacity-100'
                )}
                priority={false}
                onLoad={() => setImageLoaded(true)}
              />
              {/* Hover Swap Image */}
              {hoverImage && hoverImage !== primaryImage && (
                <Image
                  src={getProxiedImageUrl(hoverImage)}
                  alt={`${product.name} detail`}
                  fill
                  sizes="(max-w-7xl) 33vw, 50vw"
                  className={cn(
                    'object-cover absolute inset-0 transition-all duration-700 ease-out group-hover:scale-[1.03]',
                    displayAltImage ? 'opacity-100' : 'opacity-0'
                  )}
                />
              )}
            </div>
          ) : (
            <div className="flex items-center justify-center w-full h-full text-xs text-neutral-400 font-sans">
              {market === 'MY' ? 'No image' : 'Tidak ada gambar'}
            </div>
          )}
        </Link>

        {/* Discount badge */}
        {typeof activeDiscountPercent === 'number' && activeDiscountPercent > 0 && (
          <div className="absolute top-3 left-3 z-10">
            <Badge variant="sale" size="sm" className="-rotate-1">
              -{activeDiscountPercent}%
            </Badge>
          </div>
        )}

        {/* Featured badge — playful boutique sticker style */}
        {product.is_featured && !activeDiscountPercent && (
          <div className="absolute top-3 left-3 z-10">
            <Badge variant="gold" size="sm" isPlayful className="-rotate-2 px-2.5 shadow-xs">
              {market === 'MY' ? 'Featured ✨' : 'Pilihan ✨'}
            </Badge>
          </div>
        )}

        {/* Wishlist Button */}
        <button
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            toggleWishlist(product.id)
            if (liked) {
              toast.success(
                market === 'MY' ? 'Product removed from Wishlist' : 'Produk dihapus dari Wishlist',
                { icon: '🤍' }
              )
            } else {
              toast.success(
                market === 'MY' ? 'Product added to Wishlist' : 'Produk disimpan ke Wishlist',
                { icon: '❤️' }
              )
            }
          }}
          className="absolute top-3 right-3 p-2 bg-brand-card/90 hover:bg-white border border-brand-plum/10 transition-all rounded-xl duration-300 hover:scale-110 active:scale-90 z-10 shadow-sm cursor-pointer"
          aria-label={
            liked
              ? market === 'MY'
                ? 'Remove from wishlist'
                : 'Hapus dari wishlist'
              : market === 'MY'
                ? 'Add to wishlist'
                : 'Tambah ke wishlist'
          }
          aria-pressed={liked}
        >
          <motion.div
            key={liked ? 'liked' : 'unliked'}
            initial={{ scale: 0.6 }}
            animate={{ scale: [0.6, 1.4, 1] }}
            transition={{ duration: 0.35, ease: 'easeOut' }}
          >
            <HandDrawnIcon
              name={liked ? 'heart-filled' : 'heart'}
              className={cn(
                'h-3.5 w-3.5 transition-all duration-300',
                liked ? 'scale-110' : 'opacity-70 hover:opacity-100'
              )}
              aria-hidden="true"
            />
          </motion.div>
        </button>

        {/* Special Out of Stock overlay */}
        {isOutOfStock && (
          <div className="absolute inset-0 bg-brand-cream/65 backdrop-blur-[1px] flex items-center justify-center pointer-events-none">
            <Badge variant="brand" size="md">
              {market === 'MY' ? 'Sold Out' : 'Habis Terjual'}
            </Badge>
          </div>
        )}
      </div>

      {/* Product Information */}
      <div className="flex flex-col pt-3.5 pb-4 px-3.5 space-y-1 border-t border-brand-plum/6">
        {/* Category Name */}
        {product.categories && (
          <span className="text-[9.5px] uppercase tracking-[0.16em] font-sans font-bold text-brand-blue-text">
            {product.categories.name}
          </span>
        )}

        {/* Product Title */}
        <Link href={productUrl} prefetch={true} className="block">
          <span className="block text-[14.5px] md:text-[15px] font-sans font-semibold tracking-tight text-brand-plum group-hover:text-brand-blue-text transition-colors truncate">
            {product.name}
          </span>
        </Link>

        {/* Price Tag */}
        <div className="flex flex-col pt-0.5">
          {isMY && minPriceMyr != null ? (
            <div className="flex items-baseline space-x-2">
              <span className="text-[13.5px] font-sans font-bold text-brand-plum">
                {maxPriceMyr != null && minPriceMyr !== maxPriceMyr
                  ? `${formatMYR(minPriceMyr)} - ${formatMYR(maxPriceMyr)}`
                  : formatMYR(minPriceMyr)}
              </span>
              {comparePriceMyr && comparePriceMyr > minPriceMyr && (
                <span className="text-[11px] font-sans text-neutral-400 line-through">
                  {formatMYR(comparePriceMyr)}
                </span>
              )}
            </div>
          ) : (
            <div className="flex items-baseline space-x-2">
              <span className="text-[13.5px] font-sans font-bold text-brand-plum">
                {minPrice !== maxPrice
                  ? `${formatIDR(minPrice)} - ${formatIDR(maxPrice)}`
                  : formatIDR(minPrice)}
              </span>
              {comparePrice && comparePrice > minPrice && (
                <span className="text-[11px] font-sans text-neutral-400 line-through">
                  {formatIDR(comparePrice)}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
})
