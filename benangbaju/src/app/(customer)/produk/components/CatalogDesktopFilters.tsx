import React from 'react'
import { HandDrawnIcon } from '@/shared/components'
import { cn } from '@/lib/utils'
import type { Category } from '@/modules/categories/types'
import { useMarket } from '@/shared/stores/marketStore'

export interface PricePreset {
  id: string
  label: string
  min?: number
  max?: number
}

export const PRICE_PRESETS_ID: PricePreset[] = [
  { id: 'under-150', label: '< Rp 150rb', max: 150000 },
  { id: '150-250', label: 'Rp 150rb – 250rb', min: 150000, max: 250000 },
  { id: 'above-250', label: '> Rp 250rb', min: 250000 },
]

export const PRICE_PRESETS_MY: PricePreset[] = [
  { id: 'under-60', label: '< RM 60', max: 60 },
  { id: '60-120', label: 'RM 60 – 120', min: 60, max: 120 },
  { id: 'above-120', label: '> RM 120', min: 120 },
]

interface CatalogDesktopFiltersProps {
  categories: Category[]
  categorySlug?: string
  searchQuery?: string
  minPrice?: number
  maxPrice?: number
  inStockOnly?: boolean
  handleCategorySelect: (slug: string | null) => void
  handlePriceSelect: (min?: number, max?: number) => void
  handleToggleInStock: () => void
  handleClearAll: () => void
}

export function CatalogDesktopFilters({
  categories,
  categorySlug,
  searchQuery,
  minPrice,
  maxPrice,
  inStockOnly = false,
  handleCategorySelect,
  handlePriceSelect,
  handleToggleInStock,
  handleClearAll,
}: CatalogDesktopFiltersProps): React.JSX.Element {
  const market = useMarket()
  const isMY = market === 'MY'
  const presets = isMY ? PRICE_PRESETS_MY : PRICE_PRESETS_ID
  const hasAnyFilter = Boolean(
    categorySlug || searchQuery || minPrice !== undefined || maxPrice !== undefined || inStockOnly
  )

  return (
    <aside className="hidden md:block w-60 flex-shrink-0">
      <div className="sticky top-24 bg-brand-card border border-brand-plum/12 rounded-2xl p-5 space-y-6 shadow-[0_8px_28px_-12px_rgba(45,38,64,0.08)] relative overflow-hidden">
        <div className="card-accent-bar" aria-hidden="true" />

        {/* Header */}
        <div className="flex items-center justify-between border-b border-brand-plum/10 pb-3 pt-0.5">
          <span className="text-xs font-sans font-bold uppercase tracking-wider text-brand-plum flex items-center gap-1.5">
            <HandDrawnIcon name="sliders" className="w-3.5 h-3.5" />
            <span>{isMY ? 'Filter Catalog' : 'Filter Katalog'}</span>
          </span>
          {hasAnyFilter && (
            <button
              type="button"
              onClick={handleClearAll}
              className="text-[10px] font-sans font-bold uppercase tracking-wider text-brand-blue-text hover:text-brand-plum transition-colors cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>

        {/* Category Section */}
        <div className="space-y-2.5">
          <h2 className="text-[10px] uppercase tracking-widest font-sans font-bold text-neutral-400">
            {isMY ? 'Categories' : 'Kategori'}
          </h2>
          <ul className="space-y-1">
            <li>
              <button
                type="button"
                onClick={() => handleCategorySelect(null)}
                className={cn(
                  'text-xs font-sans tracking-wide text-left w-full px-3 py-2 rounded-xl transition-all flex items-center justify-between gap-2 cursor-pointer',
                  !categorySlug
                    ? 'bg-brand-blue-soft/85 text-brand-plum font-bold shadow-2xs'
                    : 'text-neutral-600 hover:bg-brand-gold/35 hover:text-brand-plum'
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
                    onClick={() => handleCategorySelect(cat.slug)}
                    className={cn(
                      'text-xs font-sans tracking-wide text-left w-full px-3 py-2 rounded-xl transition-all flex items-center justify-between gap-2 cursor-pointer',
                      isActive
                        ? 'bg-brand-blue-soft/85 text-brand-plum font-bold shadow-2xs'
                        : 'text-neutral-600 hover:bg-brand-gold/35 hover:text-brand-plum'
                    )}
                  >
                    <span className="truncate">{cat.name}</span>
                    {isActive && (
                      <span className="w-1.5 h-1.5 rounded-full bg-brand-plum shrink-0" />
                    )}
                  </button>
                </li>
              )
            })}
          </ul>
        </div>

        {/* Price Range Presets */}
        <div className="space-y-2.5 pt-4 border-t border-brand-plum/10">
          <h3 className="text-[10px] uppercase tracking-widest font-sans font-bold text-neutral-400">
            {isMY ? 'Price Range (RM)' : 'Rentang Harga'}
          </h3>
          <div className="flex flex-col gap-1.5">
            {presets.map((preset) => {
              const isPresetActive = minPrice === preset.min && maxPrice === preset.max
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() =>
                    isPresetActive
                      ? handlePriceSelect(undefined, undefined)
                      : handlePriceSelect(preset.min, preset.max)
                  }
                  className={cn(
                    'text-xs font-sans text-left px-3 py-2 rounded-xl border transition-all flex items-center justify-between cursor-pointer',
                    isPresetActive
                      ? 'bg-brand-gold/65 border-brand-gold-stroke text-brand-plum font-bold shadow-2xs'
                      : 'bg-brand-cream/55 border-brand-plum/10 text-neutral-600 hover:border-brand-plum/25 hover:text-brand-plum'
                  )}
                >
                  <span>{preset.label}</span>
                  {isPresetActive && <HandDrawnIcon name="check" className="w-3 h-3 text-brand-plum" />}
                </button>
              )
            })}
          </div>
        </div>

        {/* Stock Availability Toggle */}
        <div className="pt-4 border-t border-brand-plum/10">
          <button
            type="button"
            role="switch"
            aria-checked={inStockOnly}
            onClick={handleToggleInStock}
            className="w-full flex items-center justify-between text-xs font-sans font-semibold text-brand-plum cursor-pointer group"
          >
            <span>{isMY ? 'In Stock Only' : 'Stok Tersedia Saja'}</span>
            <span
              className={cn(
                'w-9 h-5 rounded-full p-0.5 transition-colors duration-200 flex items-center shrink-0',
                inStockOnly ? 'bg-brand-plum justify-end' : 'bg-neutral-200 justify-start'
              )}
            >
              <span className="w-4 h-4 rounded-full bg-white shadow-xs block transition-transform" />
            </span>
          </button>
        </div>
      </div>
    </aside>
  )
}
