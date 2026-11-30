'use client'

import React from 'react'
import { motion } from 'framer-motion'
import { useWishlistStore } from '@/modules/products/stores/wishlistStore'
import { useProducts } from '@/modules/products/hooks/useProducts'
import { ProductCard } from '@/modules/products/components/ProductCard'
import {
  Button,
  PageContainer,
  ProductGridSkeleton,
  EmptyState,
  PageHero,
  HandDrawnIcon,
} from '@/shared/components'
import { useCartStore } from '@/modules/cart/stores/cartStore'
import { useMarket } from '@/shared/stores/marketStore'
import toast from 'react-hot-toast'

export default function WishlistPage(): React.JSX.Element {
  const market = useMarket()
  const isMY = market === 'MY'
  const productIds = useWishlistStore((state) => state.productIds)
  const clearWishlist = useWishlistStore((state) => state.clearWishlist)

  const addItem = useCartStore((state) => state.addItem)
  const setCartDrawerOpen = useCartStore((state) => state.setCartDrawerOpen)

  const {
    data: dataRes,
    isLoading,
    isError,
  } = useProducts({
    productIds: productIds.length > 0 ? productIds : ['00000000-0000-0000-0000-000000000000'],
    limit: 40,
    market,
  })

  const products = dataRes?.data || []
  const hasItems = productIds.length > 0 && products.length > 0

  const handleMoveAllToCart = async () => {
    if (products.length === 0) return
    try {
      toast.loading(isMY ? 'Moving items to bag...' : 'Memindahkan produk ke keranjang...', {
        id: 'move-all',
      })
      let addedCount = 0
      for (const product of products) {
        const availableVariant = isMY
          ? product.product_variants.find(
              (v) =>
                v.is_active &&
                v.price_myr != null &&
                Number(v.price_myr) > 0 &&
                (v.stock_my ?? 0) > 0
            )
          : product.product_variants.find((v) => v.is_active && v.stock > 0)
        if (availableVariant) {
          const primaryImage =
            product.product_images?.find((img) => img.is_primary)?.url ||
            product.product_images?.[0]?.url ||
            null
          await addItem(
            {
              variantId: availableVariant.id,
              productName: product.name,
              variantName: availableVariant.name,
              name: product.name,
              sku: availableVariant.sku,
              price: Number(availableVariant.price),
              comparePrice: availableVariant.compare_price
                ? Number(availableVariant.compare_price)
                : null,
              imageUrl: primaryImage,
              slug: product.slug,
              priceMyr:
                availableVariant.price_myr != null ? Number(availableVariant.price_myr) : null,
              comparePriceMyr:
                availableVariant.compare_price_myr != null
                  ? Number(availableVariant.compare_price_myr)
                  : null,
              stock: availableVariant.stock,
              stockMy: availableVariant.stock_my ?? 0,
            },
            1
          )
          addedCount++
        }
      }
      if (addedCount === 0) {
        toast.error(
          isMY
            ? 'No saved items are currently in stock for Malaysia.'
            : 'Tidak ada produk di wishlist yang sedang tersedia stoknya.',
          { id: 'move-all' }
        )
        return
      }
      toast.success(
        isMY
          ? `${addedCount} items moved to bag!`
          : `${addedCount} produk dipindahkan ke keranjang!`,
        { id: 'move-all' }
      )
      setCartDrawerOpen(true)
    } catch {
      toast.error(isMY ? 'Failed to move items.' : 'Gagal memindahkan produk.', { id: 'move-all' })
    }
  }

  if (isError) {
    return (
      <div className="bg-brand-cream min-h-screen">
        <PageHero
          eyebrow={isMY ? 'Saved Collection' : 'Koleksi Disukai'}
          title={isMY ? 'Wishlist' : 'Daftar Keinginan'}
          subtitle={
            isMY
              ? 'Save your favorite pieces and shop anytime.'
              : 'Simpan produk favorit Anda dan belanja kapan saja.'
          }
        />
        <PageContainer className="pt-10 pb-20 md:pb-24 page-content">
          <EmptyState
            title={isMY ? 'Failed to Load Wishlist' : 'Gagal Memuat Wishlist'}
            description={
              isMY
                ? 'An error occurred while loading your wishlist. Please try again.'
                : 'Terjadi kesalahan saat memuat daftar keinginan Anda. Silakan coba kembali.'
            }
            action={{
              label: isMY ? 'Try Again' : 'Coba Lagi',
              onClick: () => window.location.reload(),
            }}
          />
        </PageContainer>
      </div>
    )
  }

  return (
    <div className="bg-brand-cream min-h-screen">
      <PageHero
        eyebrow={isMY ? 'Saved Collection' : 'Koleksi Disukai'}
        title={isMY ? 'Wishlist' : 'Daftar Keinginan'}
        subtitle={
          isMY
            ? 'Save your favorite pieces and shop anytime.'
            : 'Simpan produk favorit Anda dan belanja kapan saja.'
        }
      />
      <PageContainer className="py-10 page-content">
        {isLoading ? (
          <ProductGridSkeleton count={4} />
        ) : !hasItems ? (
          <EmptyState
            title={isMY ? 'Your Wishlist is Empty' : 'Daftar Keinginan Kosong'}
            description={
              isMY
                ? 'You have not added any pieces to your wishlist yet.'
                : 'Anda belum menambahkan produk apapun ke dalam daftar keinginan Anda.'
            }
            action={{
              label: isMY ? 'Explore Collection' : 'Cari Produk Pilihan',
              href: '/produk',
            }}
          />
        ) : (
          <div className="space-y-6">
            {/* Toolbar Action Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 sm:px-5 bg-brand-card border border-brand-plum/12 rounded-2xl shadow-2xs relative overflow-hidden">
              <div className="card-accent-bar" aria-hidden="true" />
              <div className="flex items-center space-x-2">
                <HandDrawnIcon name="heart-filled" className="w-4 h-4" />
                <span className="text-xs font-sans font-bold uppercase tracking-wider text-brand-plum">
                  {products.length} {isMY ? 'Saved Items' : 'Produk Tersimpan'}
                </span>
              </div>
              <div className="flex items-center space-x-2">
                <Button
                  onClick={clearWishlist}
                  variant="ghost"
                  size="sm"
                  className="text-[10px] uppercase font-bold text-neutral-500 hover:text-red-600"
                >
                  <HandDrawnIcon name="trash" className="w-3.5 h-3.5 mr-1" />{' '}
                  {isMY ? 'Clear All' : 'Kosongkan'}
                </Button>
                <Button
                  onClick={handleMoveAllToCart}
                  variant="cta"
                  size="sm"
                  className="text-[10px] uppercase font-bold flex items-center"
                >
                  <HandDrawnIcon
                    name="shopping-bag"
                    className="w-3.5 h-3.5 mr-1.5 brightness-0 invert"
                  />{' '}
                  {isMY ? 'Move All to Bag' : 'Pindahkan Semua ke Keranjang'}
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-x-4 gap-y-8">
              {products.map((product, index) => (
                <motion.div
                  key={product.id}
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, delay: index * 0.05, ease: [0.16, 1, 0.3, 1] }}
                >
                  <ProductCard product={product} />
                </motion.div>
              ))}
            </div>
          </div>
        )}
      </PageContainer>
    </div>
  )
}
