import React from 'react'
import { HandDrawnIcon } from '@/shared/components'
import { cn } from '@/lib/utils'
import type { Category } from '@/modules/categories/types'
import { useMarket } from '@/shared/stores/marketStore'
import { PRICE_PRESETS_ID, PRICE_PRESETS_MY } from './CatalogDesktopFilters'

interface CatalogMobileFiltersProps {
  showMobileFilters: boolean
  setShowMobileFilters: (val: boolean) => void
  categories: Category[]
  categorySlug?: string
  minPrice?: number
  maxPrice?: number
  inStockOnly?: boolean
  handleCategorySelect: (slug: string | null) => void
  handlePriceSelect: (min?: number, max?: number) => void
  handleToggleInStock: () => void
  handleClearAll: () => void
}

export function CatalogMobileFilters({
  showMobileFilters,
  setShowMobileFilters,
  categories,
  categorySlug,
  minPrice,
  maxPrice,
  inStockOnly = false,
  handleCategorySelect,
  handlePriceSelect,
  handleToggleInStock,
  handleClearAll,
}: CatalogMobileFiltersProps): React.JSX.Element {
  const market = useMarket()
  const isMY = market === 'MY'
  const presets = isMY ? PRICE_PRESETS_MY : PRICE_PRESETS_ID

  return (
    <>
      <div
        className={cn(
          'fixed inset-0 z-50 bg-neutral-900/45 backdrop-blur-xs transition-opacity md:hidden',
          showMobileFilters ? 'opacity-100' : 'opacity-0 pointer-events-none'
        )}
        onClick={() => setShowMobileFilters(false)}
      />
      <div
        className={cn(
          'fixed inset-y-0 left-0 z-50 w-4/5 max-w-sm bg-brand-card shadow-2xl transform transition-transform duration-300 ease-in-out md:hidden flex flex-col font-sans overflow-hidden',
          showMobileFilters ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div className="card-accent-bar" aria-hidden="true" />
        <div className="flex items-center justify-between p-5 pt-6 border-b border-brand-plum/10 bg-brand-gold/40">
          <h2 className="text-lg font-serif font-semibold text-brand-plum tracking-tight flex items-center gap-2">
            <HandDrawnIcon name="sliders" className="w-4 h-4" />
            <span>Filter</span>
          </h2>
          <button
            type="button"
            onClick={() => setShowMobileFilters(false)}
            className="p-2 -mr-2 text-brand-plum/70 hover:text-brand-plum transition-colors cursor-pointer"
            aria-label={isMY ? 'Close filter' : 'Tutup filter'}
          >
            <HandDrawnIcon name="close" className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Categories */}
          <div>
            <h3 className="text-[10px] font-sans font-bold uppercase tracking-widest text-neutral-400 mb-3">
              {isMY ? 'Categories' : 'Kategori'}
            </h3>
            <ul className="space-y-1.5">
              <li>
                <button
                  type="button"
                  onClick={() => {
                    handleCategorySelect(null)
                    setShowMobileFilters(false)
                  }}
                  className={cn(
                    'text-xs font-sans tracking-wide text-left w-full px-3.5 py-2.5 rounded-xl transition-all flex items-center justify-between gap-2 cursor-pointer',
                    !categorySlug
                      ? 'bg-brand-blue-soft/85 text-brand-plum font-bold shadow-2xs'
                      : 'text-neutral-600 hover:bg-brand-gold/40'
                  )}
                >
                  <span>{isMY ? 'All Categories' : 'Semua Kategori'}</span>
                  {!categorySlug && (
                    <span className="w-1.5 h-1.5 rounded-full bg-brand-plum shrink-0" />
                  )}
                </button>
              </li>
              {categories.map((cat) => {
                const isActive = categorySlug === cat.slug
                return (
                  <li key={cat.id}>
                    <button
                      type="button"
                      onClick={() => {
                        handleCategorySelect(cat.slug)
                        setShowMobileFilters(false)
                      }}
                      className={cn(
                        'text-xs font-sans tracking-wide text-left w-full px-3.5 py-2.5 rounded-xl transition-all flex items-center justify-between gap-2 cursor-pointer',
                        isActive
                          ? 'bg-brand-blue-soft/85 text-brand-plum font-bold shadow-2xs'
                          : 'text-neutral-600 hover:bg-brand-gold/40'
                      )}
                    >
                      <span>{cat.name}</span>
                      {isActive && (
                        <span className="w-1.5 h-1.5 rounded-full bg-brand-plum shrink-0" />
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>

          {/* Price Range */}
          <div className="pt-4 border-t border-brand-plum/10">
            <h3 className="text-[10px] font-sans font-bold uppercase tracking-widest text-neutral-400 mb-3">
              {isMY ? 'Price Range (RM)' : 'Rentang Harga'}
            </h3>
            <div className="grid grid-cols-1 gap-2">
              {presets.map((preset) => {
                const isPresetActive = minPrice === preset.min && maxPrice === preset.max
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      if (isPresetActive) {
                        handlePriceSelect(undefined, undefined)
                      } else {
                        handlePriceSelect(preset.min, preset.max)
                      }
                      setShowMobileFilters(false)
                    }}
                    className={cn(
                      'text-xs font-sans text-left px-3.5 py-2.5 rounded-xl border transition-all flex items-center justify-between cursor-pointer',
                      isPresetActive
                        ? 'bg-brand-gold/65 border-brand-gold-stroke text-brand-plum font-bold'
                        : 'bg-brand-cream/65 border-brand-plum/10 text-neutral-600'
                    )}
                  >
                    <span>{preset.label}</span>
                    {isPresetActive && <HandDrawnIcon name="check" className="w-3.5 h-3.5" />}
                  </button>
                )
              })}
            </div>
          </div>

          {/* In Stock Toggle */}
          <div className="pt-4 border-t border-brand-plum/10">
            <button
              type="button"
              role="switch"
              aria-checked={inStockOnly}
              onClick={handleToggleInStock}
              className="w-full flex items-center justify-between text-xs font-sans font-semibold text-brand-plum cursor-pointer py-1"
            >
              <span>{isMY ? 'In Stock Only' : 'Stok Tersedia Saja'}</span>
              <span
                className={cn(
                  'w-9 h-5 rounded-full p-0.5 transition-colors duration-200 flex items-center shrink-0',
                  inStockOnly ? 'bg-brand-plum justify-end' : 'bg-neutral-200 justify-start'
                )}
              >
                <span className="w-4 h-4 rounded-full bg-white shadow-xs block" />
              </span>
            </button>
          </div>
        </div>

        <div className="p-5 border-t border-brand-plum/10 bg-brand-cream/55 flex gap-3">
          <button
            type="button"
            onClick={() => {
              handleClearAll()
              setShowMobileFilters(false)
            }}
            className="flex-1 py-3 text-xs font-sans font-bold uppercase tracking-widest border border-brand-plum/20 text-brand-plum hover:bg-brand-gold/40 rounded-xl cursor-pointer"
          >
            Reset
          </button>
          <button
            type="button"
            onClick={() => setShowMobileFilters(false)}
            className="flex-1 py-3 bg-brand-plum text-brand-cream text-xs font-sans font-bold uppercase tracking-widest hover:bg-[#3B3254] rounded-xl cursor-pointer shadow-xs"
          >
            {isMY ? 'Apply' : 'Terapkan'}
          </button>
        </div>
      </div>
    </>
  )
}
