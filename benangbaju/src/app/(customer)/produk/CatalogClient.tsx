'use client'

import React, { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { motion } from 'framer-motion'
import { ProductListItem } from '@/modules/products/types'
import { useProducts } from '@/modules/products/hooks/useProducts'
import { Category } from '@/modules/categories/types'
import { ProductCard } from '@/modules/products/components/ProductCard'
import {
  PageContainer,
  PageHero,
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  EmptyState,
  HandDrawnIcon,
  Pagination,
  type HandDrawnIconName,
} from '@/shared/components'
import { CatalogDesktopFilters, CatalogMobileFilters } from './components'
import { cn, formatIDR, formatMYR } from '@/lib/utils'
import { useMarket } from '@/shared/stores/marketStore'

const SORT_OPTIONS: Array<{
  value: string
  label: string
  labelEn: string
  icon: HandDrawnIconName
}> = [
  { value: 'newest', label: 'Terkini', labelEn: 'Newest', icon: 'clock' },
  { value: 'featured', label: 'Pilihan', labelEn: 'Featured', icon: 'sparkles' },
  { value: 'price-low', label: 'Harga Terendah', labelEn: 'Price: Low to High', icon: 'arrow-up' },
  { value: 'price-high', label: 'Harga Tertinggi', labelEn: 'Price: High to Low', icon: 'arrow-down' },
  { value: 'popular', label: 'Terpopuler', labelEn: 'Most Popular', icon: 'star' },
]

interface CatalogClientProps {
  initialProducts: ProductListItem[]
  totalCount: number
  categories: Category[]
  filters: {
    categorySlug?: string
    sortBy?: string
    searchQuery?: string
    minPrice?: number
    maxPrice?: number
    inStockOnly?: boolean
    page?: number
    limit?: number
  }
}

export function CatalogClient({
  initialProducts,
  totalCount,
  categories,
  filters,
}: CatalogClientProps): React.JSX.Element {
  const market = useMarket()
  const isMY = market === 'MY'
  const router = useRouter()

  const {
    categorySlug,
    sortBy = 'newest',
    searchQuery,
    minPrice,
    maxPrice,
    inStockOnly = false,
    page = 1,
    limit = 12,
  } = filters

  // Fetch Malaysia-filtered & Malaysia-price-sorted catalog directly from DB when in MY mode
  const { data: myProductsRes, isLoading: isMyLoading } = useProducts(
    {
      categorySlug,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      sortBy: sortBy as any,
      searchQuery,
      minPrice,
      maxPrice,
      page,
      limit,
      market: 'MY',
    },
    { enabled: isMY }
  )

  const activeProducts = isMY
    ? myProductsRes?.data ?? initialProducts.filter((p) => p.isAvailableInMY)
    : initialProducts
  const activeTotalCount = isMY
    ? myProductsRes?.pagination?.total_count ?? activeProducts.length
    : totalCount

  const [showMobileFilters, setShowMobileFilters] = useState(false)
  const [isPending, startTransition] = useTransition()

  const updateFilters = (newParams: Record<string, string | null>) => {
    const searchParams = new URLSearchParams()

    if (categorySlug) searchParams.set('kategori', categorySlug)
    if (sortBy && sortBy !== 'newest') searchParams.set('urutkan', sortBy)
    if (searchQuery) searchParams.set('q', searchQuery)
    if (minPrice !== undefined) searchParams.set('harga_min', String(minPrice))
    if (maxPrice !== undefined) searchParams.set('harga_max', String(maxPrice))
    if (inStockOnly) searchParams.set('stok', '1')
    if (page > 1) searchParams.set('halaman', String(page))

    Object.entries(newParams).forEach(([key, val]) => {
      if (val === null) {
        searchParams.delete(key)
      } else {
        searchParams.set(key, val)
      }
    })

    if (!newParams.halaman && searchParams.has('halaman')) {
      searchParams.delete('halaman')
    }

    const query = searchParams.toString()
    startTransition(() => {
      router.push(`/produk${query ? `?${query}` : ''}`)
    })
  }

  const handleCategorySelect = (slug: string | null) => {
    updateFilters({ kategori: slug })
  }

  const handlePriceSelect = (nextMin?: number, nextMax?: number) => {
    updateFilters({
      harga_min: nextMin !== undefined ? String(nextMin) : null,
      harga_max: nextMax !== undefined ? String(nextMax) : null,
    })
  }

  const handleToggleInStock = () => {
    updateFilters({ stok: inStockOnly ? null : '1' })
  }

  const handleSortSelect = (val: string) => {
    updateFilters({ urutkan: val === 'newest' ? null : val })
  }

  const handlePageSelect = (targetPage: number) => {
    updateFilters({ halaman: String(targetPage) })
  }

  const handleClearAll = () => {
    startTransition(() => {
      router.push('/produk')
    })
  }

  const visibleProducts = React.useMemo(() => {
    let list = isMY ? activeProducts.filter((p) => p.isAvailableInMY) : activeProducts
    if (inStockOnly) {
      list = list.filter((p) =>
        isMY
          ? p.product_variants.some(
              (v) => v.is_active && v.price_myr != null && Number(v.price_myr) > 0 && (v.stock_my ?? 0) > 0
            )
          : p.product_variants.some((v) => v.is_active && v.stock > 0)
      )
    }
    return list
  }, [activeProducts, isMY, inStockOnly])

  const totalPages = Math.ceil(activeTotalCount / limit)
  const activeSortObj = SORT_OPTIONS.find((opt) => opt.value === sortBy) || SORT_OPTIONS[0]

  const hasActivePills = Boolean(
    categorySlug ||
      searchQuery ||
      (sortBy && sortBy !== 'newest') ||
      minPrice !== undefined ||
      maxPrice !== undefined ||
      inStockOnly
  )

  const formatFilterPrice = (val: number) => (isMY ? formatMYR(val) : formatIDR(val))

  return (
    <div className="bg-brand-cream min-h-screen">
      <PageHero
        eyebrow={isMY ? 'Apparel Catalog' : 'Katalog Pakaian'}
        title={
          isMY
            ? categorySlug
              ? categories.find((c) => c.slug === categorySlug)?.name || 'Product Category'
              : 'Our Collection'
            : categorySlug
              ? categories.find((c) => c.slug === categorySlug)?.name || 'Kategori Produk'
              : 'Koleksi Kami'
        }
        subtitle={
          isMY
            ? 'Explore simple yet distinctively crafted apparel by Benangbaju.'
            : 'Jelajahi koleksi pakaian sederhana namun unik dari Benangbaju.'
        }
      />
      <PageContainer
        className={cn(
          'pt-10 pb-20 md:pb-24 page-content transition-opacity duration-300',
          (isPending || (isMY && isMyLoading)) && 'opacity-50 pointer-events-none'
        )}
      >
        {searchQuery && (
          <p className="text-xs text-neutral-500 font-sans -mt-4 mb-6">
            {isMY ? 'Search results for:' : 'Hasil pencarian untuk:'}{' '}
            <strong className="text-brand-plum">&quot;{searchQuery}&quot;</strong> ({activeTotalCount}{' '}
            {isMY ? 'items' : 'produk'})
          </p>
        )}

        {/* Toolbar (Mobile Filter Trigger, Desktop Count & Sort Dropdown) */}
        <div className="flex items-center justify-between mb-6 pb-4 border-b border-brand-plum/10 gap-3">
          <button
            type="button"
            onClick={() => setShowMobileFilters(true)}
            className="flex items-center space-x-2 text-xs font-sans font-bold uppercase tracking-wider text-brand-plum bg-brand-card border border-brand-plum/15 px-4 py-2 rounded-full md:hidden cursor-pointer shadow-2xs"
          >
            <HandDrawnIcon name="sliders" className="h-3.5 w-3.5" />
            <span>Filter</span>
          </button>

          <div className="hidden md:flex items-center gap-2 text-xs font-sans text-neutral-500">
            <span>
              {isMY ? 'Showing' : 'Menampilkan'}{' '}
              <strong className="text-brand-plum font-bold">{visibleProducts.length}</strong>{' '}
              {isMY ? `of ${activeTotalCount} pieces` : `dari ${activeTotalCount} produk`}
            </span>
          </div>

          {/* Sort Selector */}
          <div className="flex items-center space-x-2">
            <span className="text-[10px] uppercase tracking-wider font-sans font-bold text-neutral-500 hidden sm:inline">
              {isMY ? 'Sort:' : 'Urutkan:'}
            </span>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="flex items-center space-x-2 bg-brand-card hover:bg-brand-gold/45 border border-brand-plum/15 text-[11px] font-sans font-bold uppercase tracking-wider text-brand-plum transition-colors px-3.5 py-2 rounded-full cursor-pointer shadow-2xs">
                  <HandDrawnIcon name={activeSortObj.icon} className="w-3.5 h-3.5 opacity-75" />
                  <span>{isMY ? activeSortObj.labelEn : activeSortObj.label}</span>
                  <HandDrawnIcon name="chevron-down" className="w-3 h-3 opacity-65" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="right" className="w-52">
                {SORT_OPTIONS.map((opt) => (
                  <DropdownMenuItem
                    key={opt.value}
                    active={sortBy === opt.value}
                    icon={<HandDrawnIcon name={opt.icon} className="w-3.5 h-3.5 opacity-75" />}
                    onClick={() => handleSortSelect(opt.value)}
                  >
                    {isMY ? opt.labelEn : opt.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* Active Filter Chips / Pills Bar */}
        {hasActivePills && (
          <div className="flex flex-wrap items-center gap-2 mb-8 p-3.5 bg-brand-gold/55 border border-brand-gold-stroke/50 rounded-2xl">
            <span className="text-[9px] font-sans font-bold uppercase tracking-wider text-brand-plum/75">
              {isMY ? 'Active Filters:' : 'Filter Aktif:'}
            </span>

            {categorySlug && (
              <span className="inline-flex items-center space-x-1.5 text-[10px] font-sans font-semibold bg-brand-card border border-brand-plum/15 text-brand-plum px-2.5 py-1 rounded-full shadow-2xs">
                <span>
                  {isMY ? 'Category: ' : 'Kategori: '}
                  {categories.find((c) => c.slug === categorySlug)?.name || categorySlug}
                </span>
                <button
                  type="button"
                  onClick={() => handleCategorySelect(null)}
                  className="hover:text-red-500 transition-colors ml-1 cursor-pointer"
                  aria-label="Hapus filter kategori"
                >
                  ✕
                </button>
              </span>
            )}

            {(minPrice !== undefined || maxPrice !== undefined) && (
              <span className="inline-flex items-center space-x-1.5 text-[10px] font-sans font-semibold bg-brand-card border border-brand-plum/15 text-brand-plum px-2.5 py-1 rounded-full shadow-2xs">
                <span>
                  {isMY ? 'Price: ' : 'Harga: '}
                  {minPrice !== undefined && maxPrice !== undefined
                    ? `${formatFilterPrice(minPrice)} – ${formatFilterPrice(maxPrice)}`
                    : minPrice !== undefined
                      ? `> ${formatFilterPrice(minPrice)}`
                      : `< ${formatFilterPrice(maxPrice!)}`}
                </span>
                <button
                  type="button"
                  onClick={() => handlePriceSelect(undefined, undefined)}
                  className="hover:text-red-500 transition-colors ml-1 cursor-pointer"
                  aria-label="Hapus filter harga"
                >
                  ✕
                </button>
              </span>
            )}

            {inStockOnly && (
              <span className="inline-flex items-center space-x-1.5 text-[10px] font-sans font-semibold bg-brand-card border border-brand-plum/15 text-brand-plum px-2.5 py-1 rounded-full shadow-2xs">
                <span>{isMY ? 'In Stock Only' : 'Stok Tersedia'}</span>
                <button
                  type="button"
                  onClick={handleToggleInStock}
                  className="hover:text-red-500 transition-colors ml-1 cursor-pointer"
                  aria-label="Hapus filter stok"
                >
                  ✕
                </button>
              </span>
            )}

            {searchQuery && (
              <span className="inline-flex items-center space-x-1.5 text-[10px] font-sans font-semibold bg-brand-card border border-brand-plum/15 text-brand-plum px-2.5 py-1 rounded-full shadow-2xs">
                <span>
                  {isMY ? 'Search: ' : 'Cari: '}&quot;{searchQuery}&quot;
                </span>
                <button
                  type="button"
                  onClick={() => updateFilters({ q: null })}
                  className="hover:text-red-500 transition-colors ml-1 cursor-pointer"
                  aria-label="Hapus filter pencarian"
                >
                  ✕
                </button>
              </span>
            )}

            {sortBy && sortBy !== 'newest' && (
              <span className="inline-flex items-center space-x-1.5 text-[10px] font-sans font-semibold bg-brand-card border border-brand-plum/15 text-brand-plum px-2.5 py-1 rounded-full shadow-2xs">
                <span>
                  {isMY ? 'Sort: ' : 'Urutan: '}
                  {isMY ? activeSortObj.labelEn : activeSortObj.label}
                </span>
                <button
                  type="button"
                  onClick={() => handleSortSelect('newest')}
                  className="hover:text-red-500 transition-colors ml-1 cursor-pointer"
                  aria-label="Hapus filter urutan"
                >
                  ✕
                </button>
              </span>
            )}

            <button
              type="button"
              onClick={handleClearAll}
              className="text-[10px] font-heading font-bold uppercase tracking-wider text-brand-plum/75 hover:text-brand-plum underline underline-offset-2 transition-colors ml-auto cursor-pointer"
            >
              {isMY ? 'Clear All' : 'Hapus Semua'}
            </button>
          </div>
        )}

        <div className="flex flex-col md:flex-row md:space-x-8">
          {/* 1. Desktop Filters Sidebar */}
          <CatalogDesktopFilters
            categories={categories}
            categorySlug={categorySlug}
            searchQuery={searchQuery}
            minPrice={minPrice}
            maxPrice={maxPrice}
            inStockOnly={inStockOnly}
            handleCategorySelect={handleCategorySelect}
            handlePriceSelect={handlePriceSelect}
            handleToggleInStock={handleToggleInStock}
            handleClearAll={handleClearAll}
          />

          {/* 2. Mobile Filters Overlay */}
          <CatalogMobileFilters
            showMobileFilters={showMobileFilters}
            setShowMobileFilters={setShowMobileFilters}
            categories={categories}
            categorySlug={categorySlug}
            minPrice={minPrice}
            maxPrice={maxPrice}
            inStockOnly={inStockOnly}
            handleCategorySelect={handleCategorySelect}
            handlePriceSelect={handlePriceSelect}
            handleToggleInStock={handleToggleInStock}
            handleClearAll={handleClearAll}
          />

          {/* 3. Product Grid */}
          <div className="flex-1">
            {visibleProducts.length === 0 ? (
              <EmptyState
                handDrawnIcon="package"
                title={isMY ? 'No Products Found' : 'Produk Tidak Ditemukan'}
                description={
                  isMY
                    ? 'No products are currently available matching your selection. Check back soon or adjust your filters.'
                    : 'Maaf, belum ada produk yang sesuai dengan filter atau pencarian Anda. Coba atur ulang filter untuk melihat koleksi lainnya.'
                }
                action={
                  hasActivePills
                    ? {
                        label: isMY ? 'Reset All Filters' : 'Reset Semua Filter',
                        onClick: handleClearAll,
                      }
                    : undefined
                }
                className="py-12 md:py-20"
              />
            ) : (
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-8 lg:gap-y-10">
                {visibleProducts.map((product, index) => (
                  <motion.div
                    key={product.id}
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4, delay: index * 0.04, ease: [0.16, 1, 0.3, 1] }}
                  >
                    <ProductCard product={product} />
                  </motion.div>
                ))}
              </div>
            )}

            {/* Pagination Controls */}
            {totalPages > 1 && (
              <div className="mt-16 pt-8 border-t border-brand-plum/10 flex justify-center">
                <Pagination
                  currentPage={page}
                  totalPages={totalPages}
                  onPageChange={(p) => handlePageSelect(p)}
                />
              </div>
            )}
          </div>
        </div>
      </PageContainer>
    </div>
  )
}
