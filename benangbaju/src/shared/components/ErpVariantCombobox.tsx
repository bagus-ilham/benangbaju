'use client'

import React, { useMemo, useState } from 'react'
import { SearchableSelect, type SearchableSelectOption } from './SearchableSelect'
import type { ErpVariantOption, StockBucket } from '@/modules/erp/types'
import { STOCK_BUCKET_LABELS } from '@/modules/erp/utils'

export interface ErpVariantComboboxProps {
  variants: ErpVariantOption[]
  value: string
  onChange: (variantId: string, variant?: ErpVariantOption) => void
  stockBucket?: StockBucket
  showAllBuckets?: boolean
  defaultShowInactive?: boolean
  placeholder?: string
  className?: string
  disabled?: boolean
}

function getBucketQty(v: ErpVariantOption, bucket: StockBucket): number {
  if (bucket === 'reject') return v.stock_reject
  if (bucket === 'sample') return v.stock_sample
  if (bucket === 'display') return v.stock_display
  return v.stock
}

/**
 * Specialized searchable combobox for Benangbaju ERP variant selection (200+ SKUs).
 * Filters out deactivated products (e.g. Free Items) by default with an optional toggle.
 */
export function ErpVariantCombobox({
  variants,
  value,
  onChange,
  stockBucket,
  showAllBuckets = false,
  defaultShowInactive = false,
  placeholder = '-- Cari & Pilih Varian (SKU / Nama / Warna / Ukuran) --',
  className,
  disabled = false,
}: ErpVariantComboboxProps): React.JSX.Element {
  const [showInactive, setShowInactive] = useState(defaultShowInactive)

  const inactiveCount = useMemo(
    () => variants.filter((v) => !v.is_active).length,
    [variants]
  )

  const options: SearchableSelectOption[] = useMemo(() => {
    const filtered = showInactive
      ? variants
      : variants.filter((v) => v.is_active || v.id === value)

    return filtered.map((v) => {
      const rightText = showAllBuckets
        ? `A:${v.stock} | R:${v.stock_reject} | S:${v.stock_sample} | D:${v.stock_display}`
        : stockBucket
          ? `${STOCK_BUCKET_LABELS[stockBucket].split(' ')[0]}: ${getBucketQty(v, stockBucket)}`
          : `Stok: ${v.stock}`

      const inactiveTag = !v.is_active ? ' • NONAKTIF' : ''
      return {
        value: v.id,
        badge: v.sku || '-',
        label: `${v.product_name} — ${v.variant_name}`,
        sublabel: `HPP Rp${v.hpp_cost.toLocaleString('id-ID')} • Jual Rp${v.price.toLocaleString('id-ID')}${inactiveTag}`,
        rightText,
        keywords: `${v.sku} ${v.product_name} ${v.variant_name} ${v.product_slug || ''}`,
      }
    })
  }, [variants, showInactive, value, stockBucket, showAllBuckets])

  const headerExtra =
    inactiveCount > 0 ? (
      <label className="flex items-center gap-1.5 text-[10px] text-neutral-600 cursor-pointer select-none px-0.5">
        <input
          type="checkbox"
          checked={showInactive}
          onChange={(e) => setShowInactive(e.target.checked)}
        />
        <span>Tampilkan juga produk nonaktif ({inactiveCount} varian)</span>
      </label>
    ) : undefined

  return (
    <SearchableSelect
      options={options}
      value={value}
      onChange={(nextId) => {
        const matched = variants.find((v) => v.id === nextId)
        onChange(nextId, matched)
      }}
      placeholder={placeholder}
      searchPlaceholder="Ketik SKU, nama produk, warna, atau ukuran..."
      emptyMessage="Varian tidak ditemukan. Coba kata kunci lain."
      disabled={disabled}
      className={className}
      headerExtra={headerExtra}
    />
  )
}

