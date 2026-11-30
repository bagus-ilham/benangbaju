'use client'

import React, { useState, useEffect } from 'react'
import { SmartLink as Link, HandDrawnIcon } from '@/shared/components'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import { Input } from '@/shared/components'
import { formatIDR, formatMYR } from '@/lib/utils'
import { useMarket } from '@/shared/stores/marketStore'
import { safeLogError } from '@/lib/logger'
import { getProductsAction } from '@/modules/products/actions'
import { type ProductListItem } from '@/modules/products/types'
import { createBrowserClient } from '@/lib/supabase/client'
import { useFocusTrap } from '@/shared/hooks/useFocusTrap'
import { getProxiedImageUrl } from '@/lib/getImageUrl'

interface SearchOverlayProps {
  isOpen: boolean
  onClose: () => void
}

const POPULAR_TAGS_ID = ['Kemeja', 'Blus', 'Rok', 'Outer', 'Celana']
const POPULAR_TAGS_MY = ['Blouse', 'Skirt', 'Shirt', 'Outerwear', 'Pants']

export function SearchOverlay({ isOpen, onClose }: SearchOverlayProps) {
  const router = useRouter()
  const [supabase] = useState(() => createBrowserClient())
  const market = useMarket()
  const isMY = market === 'MY'

  const [searchQuery, setSearchQuery] = useState('')
  const [instantResults, setInstantResults] = useState<ProductListItem[]>([])
  const [isSearchingInstant, setIsSearchingInstant] = useState(false)
  const [recentSearches, setRecentSearches] = useState<string[]>([])

  const overlayRef = React.useRef<HTMLDivElement>(null)
  useFocusTrap(isOpen, overlayRef, { onClose })

  // Load recent searches from localStorage
  useEffect(() => {
    try {
      const stored = localStorage.getItem('benangbaju_recent_searches')
      if (stored) {
        setRecentSearches(JSON.parse(stored))
      }
    } catch {
      // Ignore storage errors
    }
  }, [isOpen])

  // Cmd+K / Ctrl+K keyboard shortcut listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        if (isOpen) {
          onClose()
        } else {
          const searchBtn = (document.querySelector(
            '[aria-label="Search products"]'
          ) || document.querySelector('[aria-label="Cari produk"]')) as HTMLButtonElement
          searchBtn?.click()
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  useEffect(() => {
    if (!isOpen || searchQuery.trim().length < 2) {
      const t = setTimeout(() => {
        setInstantResults([])
        setIsSearchingInstant(false)
      }, 0)
      return () => clearTimeout(t)
    }

    const startTimer = setTimeout(() => setIsSearchingInstant(true), 0)
    const delayDebounceFn = setTimeout(async () => {
      try {
        const res = await getProductsAction({ searchQuery: searchQuery.trim(), limit: 4, market })
        const items = (res.data || []).filter((p) => (market === 'MY' ? p.isAvailableInMY : true))
        setInstantResults(items)
      } catch (err) {
        safeLogError('Instant search error:', err)
      } finally {
        setIsSearchingInstant(false)
      }
    }, 300)

    return () => {
      clearTimeout(startTimer)
      clearTimeout(delayDebounceFn)
    }
  }, [searchQuery, isOpen, supabase, market])

  const saveRecentSearch = (query: string) => {
    try {
      const updated = [
        query,
        ...recentSearches.filter((q) => q.toLowerCase() !== query.toLowerCase()),
      ].slice(0, 5)
      setRecentSearches(updated)
      localStorage.setItem('benangbaju_recent_searches', JSON.stringify(updated))
    } catch {
      // Ignore storage errors
    }
  }

  const clearRecentSearches = () => {
    setRecentSearches([])
    localStorage.removeItem('benangbaju_recent_searches')
  }

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = searchQuery.trim()
    if (!trimmed) return
    saveRecentSearch(trimmed)
    router.push(`/search?q=${encodeURIComponent(trimmed)}`)
    onClose()
  }

  const handleSelectTag = (tag: string) => {
    setSearchQuery(tag)
    saveRecentSearch(tag)
    router.push(`/search?q=${encodeURIComponent(tag)}`)
    onClose()
  }

  const popularTags = isMY ? POPULAR_TAGS_MY : POPULAR_TAGS_ID

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-neutral-900/45 backdrop-blur-md flex flex-col items-center justify-start pt-16 md:pt-20 px-4"
        >
          <div className="absolute inset-0 -z-10" onClick={onClose} />

          <motion.div
            ref={overlayRef}
            initial={{ y: -40, scale: 0.96 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: -24, scale: 0.96 }}
            transition={{ type: 'spring' as const, stiffness: 320, damping: 30 }}
            className="w-full max-w-2xl bg-brand-card p-6 md:p-8 shadow-[0_24px_64px_-15px_rgba(45,38,64,0.28)] relative border border-brand-plum/12 rounded-3xl overflow-hidden"
          >
            <div className="card-accent-bar" aria-hidden="true" />
            <button
              onClick={onClose}
              className="absolute top-5 right-5 text-neutral-400 hover:text-brand-plum transition-colors cursor-pointer p-1.5 rounded-full hover:bg-brand-cream"
              aria-label={isMY ? 'Close search' : 'Tutup pencarian'}
            >
              <HandDrawnIcon name="close" className="h-5 w-5" />
            </button>

            <div className="space-y-6">
              <div className="flex items-center justify-between pr-8">
                <div className="space-y-1">
                  <span className="inline-block text-base font-accent font-bold text-brand-blue-text leading-none">
                    {isMY ? 'Explore Collection' : 'Cari Koleksi'}
                  </span>
                  <h3 className="text-xl font-serif font-semibold tracking-tight text-brand-plum">
                    {isMY ? 'Product Search' : 'Pencarian Produk'}
                  </h3>
                </div>
                <span className="text-[10px] font-mono text-brand-plum/70 bg-brand-gold/65 border border-brand-gold-stroke/50 px-2.5 py-1 rounded-full hidden sm:inline-block">
                  ⌘K / Ctrl+K
                </span>
              </div>

              <form onSubmit={handleSearchSubmit} className="relative">
                <Input
                  label={isMY ? 'Keywords' : 'Kata kunci'}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    isMY
                      ? 'Search apparel (e.g. blouse, skirt, shirt)...'
                      : 'Masukkan kata kunci produk (cth: kemeja, blus, rok)...'
                  }
                  className="w-full bg-brand-cream/65 focus:bg-white text-sm md:text-base font-sans text-brand-plum"
                  leftIcon={<HandDrawnIcon name="search" className="h-4 w-4 text-brand-plum/55" />}
                  rightIcon={
                    searchQuery ? (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Hapus teks pencarian"
                        className="cursor-pointer p-1 text-neutral-400 hover:text-brand-plum"
                      >
                        <HandDrawnIcon name="close" className="h-3.5 w-3.5" />
                      </button>
                    ) : null
                  }
                  autoFocus
                />
              </form>

              {/* Recent & Popular Searches when query is empty */}
              {searchQuery.trim().length < 2 && (
                <div className="space-y-4 pt-3 border-t border-brand-plum/10">
                  {recentSearches.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-1.5 text-neutral-500">
                          <HandDrawnIcon name="history" className="h-3.5 w-3.5" />
                          <span className="text-[10px] font-sans font-bold uppercase tracking-wider">
                            {isMY ? 'Recent Searches' : 'Pencarian Terakhir'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={clearRecentSearches}
                          className="text-[10px] text-neutral-400 hover:text-red-500 font-sans font-semibold transition-colors cursor-pointer"
                        >
                          {isMY ? 'Clear' : 'Hapus'}
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {recentSearches.map((item) => (
                          <button
                            type="button"
                            key={item}
                            onClick={() => handleSelectTag(item)}
                            className="text-[11px] font-sans font-medium bg-brand-cream hover:bg-brand-gold/65 border border-brand-plum/12 text-brand-plum px-3 py-1.5 rounded-full transition-colors cursor-pointer"
                          >
                            {item}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="flex items-center space-x-1.5 text-brand-plum/70">
                      <HandDrawnIcon name="sparkles" className="h-3.5 w-3.5" />
                      <span className="text-[10px] font-sans font-bold uppercase tracking-wider">
                        {isMY ? 'Popular Keywords' : 'Pencarian Populer'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {popularTags.map((tag) => (
                        <button
                          type="button"
                          key={tag}
                          onClick={() => handleSelectTag(tag)}
                          className="text-[11px] font-sans font-semibold bg-brand-blue-soft/65 hover:bg-brand-blue border border-brand-blue-stroke/70 text-brand-plum px-3.5 py-1.5 rounded-full transition-colors cursor-pointer"
                        >
                          {tag}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {searchQuery.trim().length >= 2 && (
                <div className="border border-brand-plum/10 bg-brand-cream/75 p-4 -mt-2 space-y-3 rounded-2xl">
                  <div className="flex items-center justify-between">
                    <span className="text-[9px] uppercase tracking-widest font-sans font-bold text-neutral-500">
                      {isMY ? 'Instant Results' : 'Hasil Pencarian Instan'}
                    </span>
                    {isSearchingInstant && (
                      <div className="flex items-center space-x-1.5 text-brand-plum">
                        <img
                          src="/image/svg/logo/logo-jarum-benang.svg"
                          alt=""
                          className="h-3.5 w-3.5 animate-[spin_3s_linear_infinite] object-contain shrink-0"
                          aria-hidden="true"
                        />
                        <span className="text-[9px] font-sans font-bold uppercase tracking-wider">
                          {isMY ? 'Searching...' : 'Mencari...'}
                        </span>
                      </div>
                    )}
                  </div>

                  {instantResults.length > 0 ? (
                    <div className="space-y-2">
                      {instantResults.map((product) => {
                        const primaryImg =
                          product.product_images?.find((img) => img.is_primary)?.url ||
                          product.product_images?.[0]?.url ||
                          null

                        const prices = product.product_variants?.map((v) => Number(v.price)) || []
                        const minPrice = prices.length > 0 ? Math.min(...prices) : 0

                        return (
                          <Link
                            key={product.id}
                            href={`/produk/${product.slug}`}
                            onClick={onClose}
                            className="flex items-center space-x-3 p-2.5 bg-brand-card border border-brand-plum/10 hover:border-brand-gold-stroke hover:shadow-xs transition-all duration-200 group rounded-2xl"
                          >
                            <div className="relative aspect-[3/4] w-11 bg-brand-surface/65 border border-brand-plum/10 overflow-hidden flex-shrink-0 rounded-xl">
                              {primaryImg ? (
                                <Image
                                  src={getProxiedImageUrl(primaryImg)}
                                  alt={product.name}
                                  fill
                                  sizes="44px"
                                  className="object-cover"
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-[7px] text-neutral-400 uppercase font-sans">
                                  No Image
                                </div>
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <h4 className="text-sm font-serif font-semibold text-brand-plum truncate group-hover:text-brand-blue-text transition-colors">
                                {product.name}
                              </h4>
                              <div className="mt-0.5">
                                {isMY && product.minPriceMyr != null ? (
                                  <span className="text-xs font-sans font-bold text-brand-plum">
                                    {formatMYR(product.minPriceMyr)}
                                  </span>
                                ) : (
                                  <span className="text-xs font-sans font-bold text-brand-plum">
                                    {formatIDR(minPrice)}
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="pr-2 text-neutral-400 group-hover:text-brand-plum group-hover:translate-x-0.5 transition-all">
                              <HandDrawnIcon name="chevron-right" className="h-4 w-4" />
                            </div>
                          </Link>
                        )
                      })}

                      <button
                        type="button"
                        onClick={handleSearchSubmit}
                        className="w-full mt-1 py-2.5 rounded-xl bg-brand-plum hover:bg-[#3B3254] text-brand-cream text-[10px] uppercase tracking-widest font-sans font-bold transition-colors cursor-pointer"
                      >
                        {isMY
                          ? `View all results for "${searchQuery}" →`
                          : `Lihat semua hasil untuk "${searchQuery}" →`}
                      </button>
                    </div>
                  ) : !isSearchingInstant ? (
                    <div className="py-5 text-center">
                      <p className="text-xs text-neutral-500 font-sans">
                        {isMY
                          ? `No products match "${searchQuery}"`
                          : `Tidak ada produk yang cocok dengan "${searchQuery}"`}
                      </p>
                    </div>
                  ) : null}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
