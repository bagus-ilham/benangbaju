'use client'

import React, { useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import * as XLSX from 'xlsx'
import { AdminSearchInput } from '@/shared/components/AdminSearchInput'
import { Button } from '@/shared/components/Button'
import { ErpVariantCombobox } from '@/shared/components/ErpVariantCombobox'
import { HandDrawnIcon } from '@/shared/components/HandDrawnIcon'
import { Pagination } from '@/shared/components/Pagination'
import { useClientPagination } from '@/shared/hooks/useClientPagination'
import { useImportMarketplaceSalesBatch } from '@/modules/erp/hooks'
import {
  autoMatchMarketplaceItem,
  buildGroupedWorkbookSummary,
  makeMarketplaceAliasKey,
  parseMarketplaceOrdersWorkbook,
  type GroupedMarketplaceItem,
  type MarketplaceImportChannel,
  type ParsedMarketplaceWorkbook,
  type VariantMatchResult,
} from '@/modules/erp/marketplace-order-parser'
import { formatIdr, getTodayWib } from '@/modules/erp/utils'
import type { ErpVariantOption, OfflineSale } from '@/modules/erp/types'

const ALIAS_STORAGE_KEY = 'benangbaju_mp_variant_aliases_v1'

function loadSavedAliases(): Record<string, string> {
  if (typeof window === 'undefined') return {}
  try {
    const raw = window.localStorage.getItem(ALIAS_STORAGE_KEY)
    return raw ? (JSON.parse(raw) as Record<string, string>) : {}
  } catch {
    return {}
  }
}

function saveAlias(key: string, variantId: string) {
  if (typeof window === 'undefined') return
  try {
    const current = loadSavedAliases()
    current[key] = variantId
    window.localStorage.setItem(ALIAS_STORAGE_KEY, JSON.stringify(current))
  } catch {
    // ignore storage quota errors
  }
}

function extractImportedOrderIds(sales: OfflineSale[]): Set<string> {
  const set = new Set<string>()
  for (const s of sales) {
    if (!s.notes) continue
    const match = s.notes.match(/\[ORDER_IDS:([^\]]+)\]/)
    if (match?.[1]) {
      for (const id of match[1].split(',')) {
        const trimmed = id.trim()
        if (trimmed) set.add(trimmed)
      }
    }
  }
  return set
}

interface MappedImportRow {
  item: GroupedMarketplaceItem
  variantId: string
  confidence: VariantMatchResult['confidence']
  qty: number
  included: boolean
}

interface ImportExcelTabProps {
  variants: ErpVariantOption[]
  sales: OfflineSale[]
  onImported: () => void
}

export function ImportExcelTab({
  variants,
  sales,
  onImported,
}: ImportExcelTabProps): React.JSX.Element {
  const importBatch = useImportMarketplaceSalesBatch()

  const [rawWorkbook, setRawWorkbook] = useState<ParsedMarketplaceWorkbook | null>(null)
  const [channel, setChannel] = useState<MarketplaceImportChannel>('shopee_manual')
  const [saleDate, setSaleDate] = useState<string>(getTodayWib)
  const [skipDuplicates, setSkipDuplicates] = useState<boolean>(true)
  const [duplicateOrderCount, setDuplicateOrderCount] = useState<number>(0)
  const [rows, setRows] = useState<MappedImportRow[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [onlyUnmatched, setOnlyUnmatched] = useState(false)
  const [notes, setNotes] = useState('')

  const variantMap = useMemo(() => new Map(variants.map((v) => [v.id, v])), [variants])
  const alreadyImportedOrderIds = useMemo(() => extractImportedOrderIds(sales), [sales])

  const rebuildRows = (wb: ParsedMarketplaceWorkbook, useSkipDuplicates: boolean) => {
    const aliases = loadSavedAliases()
    let dupCount = 0
    const filteredLines = wb.lines.filter((line) => {
      if (useSkipDuplicates && line.orderId && alreadyImportedOrderIds.has(line.orderId)) {
        dupCount++
        return false
      }
      return true
    })

    const effectiveSummary = buildGroupedWorkbookSummary({
      channel: wb.channel,
      fileName: wb.fileName,
      latestDate: wb.latestDate,
      totalRawRows: wb.totalRawRows,
      skippedCancelledCount: wb.skippedCancelledCount,
      skippedZeroQtyCount: wb.skippedZeroQtyCount,
      lines: filteredLines,
    })

    const mapped: MappedImportRow[] = effectiveSummary.groupedItems.map((item) => {
      const m = autoMatchMarketplaceItem(wb.channel, item, variants, aliases)
      return {
        item,
        variantId: m.variantId || '',
        confidence: m.confidence,
        qty: item.totalQty,
        included: true,
      }
    })

    setDuplicateOrderCount(dupCount)
    setRows(mapped)
  }

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const buf = await file.arrayBuffer()
      const parsed = parseMarketplaceOrdersWorkbook(buf, file.name, getTodayWib())
      setRawWorkbook(parsed)
      setChannel(parsed.channel)
      setSaleDate(parsed.latestDate || getTodayWib())
      setSearchQuery('')
      setOnlyUnmatched(false)
      rebuildRows(parsed, skipDuplicates)

      toast.success(
        `File terbaca (${parsed.channel === 'shopee_manual' ? 'Shopee' : 'TikTok Shop'}): ${parsed.uniqueOrderIds.length} pesanan valid`
      )
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal membaca file Excel/CSV')
    } finally {
      e.target.value = ''
    }
  }

  const handleToggleSkipDuplicates = (checked: boolean) => {
    setSkipDuplicates(checked)
    if (rawWorkbook) {
      rebuildRows(rawWorkbook, checked)
    }
  }

  const handleDownloadTemplate = () => {
    const wb = XLSX.utils.book_new()
    const ws = XLSX.utils.aoa_to_sheet([
      ['No. Pesanan', 'Status Pesanan', 'Nomor Referensi SKU', 'Nama Produk', 'Nama Variasi', 'Jumlah', 'Total Harga Produk', 'Waktu Pesanan Dibuat'],
      ['ORD-001', 'Selesai', 'PL-SMK', 'Pleats 2in1 Blouse-Shirt', 'Smokey Black', 2, 339800, getTodayWib()],
    ])
    XLSX.utils.book_append_sheet(wb, ws, 'Orders')
    XLSX.writeFile(wb, `Template_Potong_Stok_Marketplace_${getTodayWib()}.xlsx`)
    toast.success('Template Excel berhasil diunduh')
  }

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return rows.filter((r) => {
      if (onlyUnmatched && r.variantId) return false
      if (q) {
        const v = variantMap.get(r.variantId)
        const hay = `${r.item.productName} ${r.item.variation} ${r.item.sellerSku} ${v?.sku || ''} ${v?.product_name || ''} ${v?.variant_name || ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [rows, searchQuery, onlyUnmatched, variantMap])

  const pagination = useClientPagination(filteredRows, { initialPageSize: 15 })

  const summary = useMemo(() => {
    const includedRows = rows.filter((r) => r.included && r.qty > 0)
    const readyRows = includedRows.filter((r) => Boolean(r.variantId))
    const unmatchedRows = includedRows.filter((r) => !r.variantId)
    const totalPcsReady = readyRows.reduce((a, r) => a + r.qty, 0)
    const totalOrdersReady = new Set(readyRows.flatMap((r) => r.item.orderIds)).size
    return {
      totalGroups: rows.length,
      readyCount: readyRows.length,
      unmatchedCount: unmatchedRows.length,
      totalPcsReady,
      totalOrdersReady,
    }
  }, [rows])

  const handleVariantChange = (groupKey: string, nextVariantId: string) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.item.groupKey !== groupKey) return r
        if (nextVariantId) {
          const aliasKey = makeMarketplaceAliasKey(channel, r.item.productName, r.item.variation)
          saveAlias(aliasKey, nextVariantId)
        }
        return {
          ...r,
          variantId: nextVariantId,
          confidence: nextVariantId ? 'alias' : 'none',
        }
      })
    )
  }

  const handleConfirmImport = async () => {
    if (!rawWorkbook) return
    const readyRows = rows.filter((r) => r.included && r.qty > 0 && r.variantId)
    if (readyRows.length === 0) {
      toast.error('Belum ada baris yang dicocokkan ke varian produk')
      return
    }
    if (summary.unmatchedCount > 0) {
      const proceed = window.confirm(
        `Masih ada ${summary.unmatchedCount} baris produk yang belum dipilih variannya (akan dilewati). Lanjut potong stok untuk ${summary.totalPcsReady} pcs yang sudah cocok?`
      )
      if (!proceed) return
    }

    const orderIds = Array.from(new Set(readyRows.flatMap((r) => r.item.orderIds)))
    const itemsPayload = readyRows.map((r) => {
      const v = variantMap.get(r.variantId)!
      return {
        variant_id: v.id,
        sku: v.sku,
        product_name: v.product_name,
        variant_name: v.variant_name,
        qty: r.qty,
        unit_price: r.item.avgUnitPrice || v.price,
        unit_hpp: v.hpp_cost,
      }
    })

    try {
      const res = await importBatch.mutateAsync({
        sale_date: saleDate,
        channel,
        file_name: rawWorkbook.fileName,
        order_ids: orderIds,
        notes: notes.trim() || null,
        items: itemsPayload,
      })
      toast.success(
        `Berhasil! ${res.total_pcs} pcs (${res.variant_count} varian) langsung dipotong dari stok gudang [${res.sale_code}].`
      )
      setRawWorkbook(null)
      setRows([])
      setNotes('')
      onImported()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memotong stok massal')
    }
  }

  return (
    <div className="space-y-5">
      {/* UPLOAD CARD */}
      <section className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div>
            <h3 className="text-sm font-heading uppercase tracking-wider font-semibold text-brand-plum">
              Import Excel / CSV Pesanan Shopee &amp; TikTok (Potong Stok Massal)
            </h3>
            <p className="text-xs text-neutral-500 mt-0.5 leading-relaxed">
              Upload file ekspor pesanan dari <strong>Shopee</strong> (<em>Pesanan Saya → Export</em>) atau{' '}
              <strong>TikTok Shop</strong> (<em>Kelola Pesanan → Ekspor</em>). Pesanan <strong>Dibatalkan / Belum Bayar</strong>{' '}
              dan pesanan yang <strong>sudah pernah di-import</strong> akan otomatis dilewati!
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={handleDownloadTemplate} className="shrink-0">
            <HandDrawnIcon name="clipboard-list" size={14} className="mr-1.5" />
            Download Template
          </Button>
        </div>

        <div className="rounded-2xl border-2 border-dashed border-brand-gold-stroke bg-brand-cream/40 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 text-xs">
            <p className="font-semibold text-brand-plum">
              Pilih File Excel (`.xlsx`, `.xls`) atau `.csv` Pesanan Shopee / TikTok
            </p>
            <p className="text-[11px] text-neutral-500">
              Sistem otomatis mendeteksi Shopee vs TikTok, mengelompokkan total qty per varian, &amp; mengingat pasangan produk untuk upload berikutnya.
            </p>
          </div>
          <label className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-brand-gold text-brand-plum font-bold text-xs border border-brand-gold-stroke shadow-xs hover:bg-brand-gold/85 transition cursor-pointer shrink-0">
            <HandDrawnIcon name="plus" size={14} className="mr-1.5" />
            Pilih File Excel / CSV
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>
        </div>
      </section>

      {/* PREVIEW & MAPPING TABLE */}
      {rawWorkbook && (
        <section className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-4">
          {/* Top summary bar */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
            <div className="rounded-xl bg-brand-cream/60 border border-brand-plum/10 p-3">
              <p className="text-[10px] uppercase text-neutral-500">File &amp; Channel</p>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value as MarketplaceImportChannel)}
                className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-2 py-1 text-xs font-bold text-brand-plum"
              >
                <option value="shopee_manual">Shopee</option>
                <option value="tiktok_manual">TikTok Shop</option>
              </select>
            </div>
            <div className="rounded-xl bg-brand-cream/60 border border-brand-plum/10 p-3">
              <p className="text-[10px] uppercase text-neutral-500">Tanggal Potong Stok</p>
              <input
                type="date"
                value={saleDate}
                onChange={(e) => setSaleDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-2 py-1 text-xs font-semibold text-brand-plum"
              />
            </div>
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
              <p className="text-[10px] uppercase text-emerald-700">Siap Potong Stok</p>
              <p className="text-base font-bold text-emerald-800 mt-0.5">
                {summary.totalPcsReady} pcs
              </p>
              <p className="text-[10px] text-emerald-700">
                {summary.readyCount} varian • {summary.totalOrdersReady} pesanan
              </p>
            </div>
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3">
              <p className="text-[10px] uppercase text-amber-800">Perlu Pilih Varian</p>
              <p className="text-base font-bold text-amber-900 mt-0.5">
                {summary.unmatchedCount} baris
              </p>
              <p className="text-[10px] text-amber-800">Pilih 1x, otomatis diingat</p>
            </div>
            <div className="rounded-xl bg-neutral-50 border border-neutral-200 p-3 col-span-2 lg:col-span-1">
              <p className="text-[10px] uppercase text-neutral-500">Otomatis Dilewati</p>
              <p className="text-xs font-semibold text-neutral-700 mt-1">
                Batal/Unpaid: <strong>{rawWorkbook.skippedCancelledCount}</strong>
              </p>
              <p className="text-xs font-semibold text-neutral-700">
                Duplikat: <strong>{duplicateOrderCount}</strong>
              </p>
            </div>
          </div>

          {/* Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-3">
              <AdminSearchInput
                value={searchQuery}
                onChange={(val) => {
                  setSearchQuery(val)
                  pagination.setPage(1)
                }}
                placeholder="Cari nama produk / variasi di file..."
                className="w-full sm:w-64"
              />
              <label className="inline-flex items-center gap-1.5 text-xs text-neutral-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyUnmatched}
                  onChange={(e) => {
                    setOnlyUnmatched(e.target.checked)
                    pagination.setPage(1)
                  }}
                />
                <span>Hanya yang belum cocok ({summary.unmatchedCount})</span>
              </label>
              <label className="inline-flex items-center gap-1.5 text-xs text-neutral-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={skipDuplicates}
                  onChange={(e) => handleToggleSkipDuplicates(e.target.checked)}
                />
                <span>Lewati pesanan yang sudah pernah di-import</span>
              </label>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Catatan batch (opsional)"
                className="rounded-xl border border-neutral-300 px-3 py-1.5 text-xs w-48"
              />
              <Button
                size="sm"
                variant="cta"
                disabled={summary.totalPcsReady === 0}
                isLoading={importBatch.isPending}
                onClick={handleConfirmImport}
              >
                Potong Stok Massal ({summary.totalPcsReady} pcs)
              </Button>
            </div>
          </div>

          {rows.length === 0 ? (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-6 text-center text-xs text-amber-900">
              Semua pesanan di file ini sudah batal/belum bayar atau sudah pernah dipotong stoknya sebelumnya.
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-neutral-200 text-[10px] uppercase tracking-wider text-neutral-500">
                      <th className="py-2.5 pr-2 w-8">Pilih</th>
                      <th className="py-2.5 pr-3">Produk &amp; Variasi di Excel</th>
                      <th className="py-2.5 pr-3 w-20 text-center">Qty</th>
                      <th className="py-2.5 pr-3 min-w-[280px]">Cocokkan ke Varian Gudang Benangbaju</th>
                      <th className="py-2.5 text-right whitespace-nowrap">Stok Gudang</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {pagination.paginatedItems.map((row) => {
                      const matchedVariant = variantMap.get(row.variantId)
                      const nextStock = matchedVariant ? matchedVariant.stock - row.qty : null
                      return (
                        <tr
                          key={row.item.groupKey}
                          className={!row.included ? 'opacity-45 bg-neutral-50' : 'hover:bg-neutral-50/70'}
                        >
                          <td className="py-3 pr-2 align-top">
                            <input
                              type="checkbox"
                              checked={row.included}
                              onChange={(e) =>
                                setRows((prev) =>
                                  prev.map((x) =>
                                    x.item.groupKey === row.item.groupKey
                                      ? { ...x, included: e.target.checked }
                                      : x
                                  )
                                )
                              }
                              className="mt-1 cursor-pointer"
                            />
                          </td>
                          <td className="py-3 pr-3 align-top max-w-xs">
                            <p className="font-semibold text-brand-plum line-clamp-2">
                              {row.item.productName}
                            </p>
                            <div className="flex flex-wrap items-center gap-1.5 mt-1">
                              {row.item.variation && (
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-brand-cream text-brand-plum">
                                  {row.item.variation}
                                </span>
                              )}
                              {row.item.sellerSku && (
                                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-neutral-100 text-neutral-600">
                                  SKU: {row.item.sellerSku}
                                </span>
                              )}
                              <span className="text-[10px] text-neutral-400">
                                {row.item.orderCount} order • Est. {formatIdr(row.item.avgUnitPrice)}/pcs
                              </span>
                            </div>
                          </td>
                          <td className="py-3 pr-3 align-top">
                            <input
                              type="number"
                              min={1}
                              value={row.qty}
                              onChange={(e) => {
                                const nextQty = Math.max(1, Math.round(Number(e.target.value) || 1))
                                setRows((prev) =>
                                  prev.map((x) =>
                                    x.item.groupKey === row.item.groupKey ? { ...x, qty: nextQty } : x
                                  )
                                )
                              }}
                              className="w-16 text-center rounded-lg border border-neutral-300 px-2 py-1.5 text-xs font-bold text-brand-plum bg-white"
                            />
                          </td>
                          <td className="py-3 pr-3 align-top">
                            <div className="space-y-1">
                              <ErpVariantCombobox
                                variants={variants}
                                value={row.variantId}
                                stockBucket="grade_a"
                                onChange={(val) => handleVariantChange(row.item.groupKey, val)}
                                placeholder="Cari & pilih varian gudang..."
                              />
                              <span
                                className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                                  row.confidence === 'alias' || row.confidence === 'sku' || row.confidence === 'high'
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : row.confidence === 'low'
                                      ? 'bg-amber-50 text-amber-800'
                                      : 'bg-red-50 text-red-700'
                                }`}
                              >
                                {row.confidence === 'alias'
                                  ? '✓ Cocok (Diingat)'
                                  : row.confidence === 'sku'
                                    ? '✓ Cocok SKU'
                                    : row.confidence === 'high'
                                      ? '✓ Cocok Otomatis'
                                      : row.confidence === 'low'
                                        ? '⚠ Cek Ulang Varian'
                                        : '✕ Belum Cocok — Pilih Varian'}
                              </span>
                            </div>
                          </td>
                          <td className="py-3 align-top text-right whitespace-nowrap">
                            {matchedVariant ? (
                              <div>
                                <p className="font-semibold text-brand-plum">
                                  {matchedVariant.stock} →{' '}
                                  <span className={nextStock != null && nextStock < 0 ? 'text-red-600' : 'text-emerald-700'}>
                                    {Math.max(0, nextStock ?? 0)}
                                  </span>
                                </p>
                                {nextStock != null && nextStock < 0 && (
                                  <p className="text-[10px] text-red-600">
                                    Stok sistem kurang {Math.abs(nextStock)}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <span className="text-neutral-400">-</span>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              <Pagination
                currentPage={pagination.page}
                totalPages={pagination.totalPages}
                onPageChange={pagination.setPage}
                totalItems={pagination.totalItems}
                itemsPerPage={pagination.pageSize}
              />
            </>
          )}
        </section>
      )}
    </div>
  )
}
