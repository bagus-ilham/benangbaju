'use client'

import React, { useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { AdminSearchInput } from '@/shared/components/AdminSearchInput'
import { Button } from '@/shared/components/Button'
import { ErpVariantCombobox } from '@/shared/components/ErpVariantCombobox'
import { HandDrawnIcon } from '@/shared/components/HandDrawnIcon'
import { Pagination } from '@/shared/components/Pagination'
import { useClientPagination } from '@/shared/hooks/useClientPagination'
import {
  useCreateOfflineSale,
  useDeleteOfflineSale,
  useUpdateOfflineSale,
} from '@/modules/erp/hooks'
import {
  calculateOfflineSaleBreakdown,
  formatIdr,
  getDefaultStockBucketForChannel,
  getTodayWib,
  isMarketplaceEscrowChannel,
  STOCK_BUCKET_LABELS,
} from '@/modules/erp/utils'
import type {
  CashWallet,
  ErpVariantOption,
  OfflineChannel,
  OfflineEvent,
  OfflineSale,
  StockBucket,
} from '@/modules/erp/types'

interface DraftSaleItem {
  variant_id: string
  qty: string
  unit_price: string
}

export const CHANNEL_LABELS: Record<OfflineChannel, string> = {
  shopee_manual: 'Shopee (Potong Stok Gudang)',
  tiktok_manual: 'TikTok Shop (Potong Stok Gudang)',
  event: 'Event / Bazar Pop-Up',
  whatsapp: 'WhatsApp Manual',
  reject_sale: 'Flash Sale Rijek (Grade B)',
  display_sale: 'Jual Ex-Display / Preloved Live',
  offline_direct: 'Offline Langsung / Walk-in',
  sample: 'Sample Gratis / Affiliate (Rp0)',
}

interface SalesTabProps {
  events: OfflineEvent[]
  sales: OfflineSale[]
  variants: ErpVariantOption[]
  wallets: CashWallet[]
  defaultWalletId: string
}

export function SalesTab({
  events,
  sales,
  variants,
  wallets,
  defaultWalletId,
}: SalesTabProps): React.JSX.Element {
  const createSale = useCreateOfflineSale()
  const updateSale = useUpdateOfflineSale()
  const deleteSale = useDeleteOfflineSale()

  // Create form state
  const [saleDate, setSaleDate] = useState(getTodayWib)
  const [channel, setChannel] = useState<OfflineChannel>('shopee_manual')
  const [stockBucket, setStockBucket] = useState<StockBucket>('grade_a')
  const [recordCashflow, setRecordCashflow] = useState<boolean>(false)
  const [eventId, setEventId] = useState('')
  const [saleWalletId, setSaleWalletId] = useState('')
  const [customerName, setCustomerName] = useState('')
  const [discountAmount, setDiscountAmount] = useState('0')
  const [sharingFeePct, setSharingFeePct] = useState('0')
  const [qrisFeePct, setQrisFeePct] = useState('0')
  const [saleNotes, setSaleNotes] = useState('')
  const [saleItems, setSaleItems] = useState<DraftSaleItem[]>([
    { variant_id: '', qty: '1', unit_price: '' },
  ])

  // Search & Filter state for Sales History
  const [searchQuery, setSearchQuery] = useState('')
  const [filterChannel, setFilterChannel] = useState<'all' | OfflineChannel>('all')

  // Edit Sale Modal state
  const [editingSale, setEditingSale] = useState<OfflineSale | null>(null)
  const [editDate, setEditDate] = useState('')
  const [editChannel, setEditChannel] = useState<OfflineChannel>('shopee_manual')
  const [editBucket, setEditBucket] = useState<StockBucket>('grade_a')
  const [editRecordCf, setEditRecordCf] = useState<boolean>(false)
  const [editEventId, setEditEventId] = useState('')
  const [editWalletId, setEditWalletId] = useState('')
  const [editCustomer, setEditCustomer] = useState('')
  const [editDiscount, setEditDiscount] = useState('0')
  const [editSharing, setEditSharing] = useState('0')
  const [editQris, setEditQris] = useState('0')
  const [editNotes, setEditNotes] = useState('')
  const [editItems, setEditItems] = useState<DraftSaleItem[]>([])

  const variantMap = useMemo(() => new Map(variants.map((v) => [v.id, v])), [variants])
  const isEscrowChannel = isMarketplaceEscrowChannel(channel)
  const isZeroHppRecovery = stockBucket !== 'grade_a'

  const filteredSales = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return sales.filter((s) => {
      if (filterChannel !== 'all' && s.channel !== filterChannel) return false
      if (q) {
        const itemsText = s.items.map((it) => `${it.sku} ${it.product_name} ${it.variant_name}`).join(' ')
        const hay = `${s.sale_code} ${s.sale_date} ${s.customer_name || ''} ${s.event_name || ''} ${s.notes || ''} ${itemsText}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [sales, searchQuery, filterChannel])

  const pagination = useClientPagination(filteredSales, { initialPageSize: 15 })

  const handleChannelChange = (next: OfflineChannel) => {
    setChannel(next)
    setStockBucket(getDefaultStockBucketForChannel(next))
    const nextEscrow = isMarketplaceEscrowChannel(next)
    setRecordCashflow(next === 'sample' ? false : !nextEscrow)
    if (next !== 'event') {
      setSharingFeePct('0')
      setQrisFeePct(next === 'offline_direct' ? '0.7' : '0')
    } else if (eventId) {
      const found = events.find((ev) => ev.id === eventId)
      if (found) {
        setSharingFeePct(String(found.sharing_revenue_pct))
        setQrisFeePct(String(found.qris_fee_pct))
      }
    }
  }

  const handleSelectEvent = (id: string) => {
    setEventId(id)
    const found = events.find((ev) => ev.id === id)
    if (found) {
      setSharingFeePct(String(found.sharing_revenue_pct))
      setQrisFeePct(String(found.qris_fee_pct))
    }
  }

  const salePreview = useMemo(() => {
    let gross = 0
    let totalHpp = 0
    for (const it of saleItems) {
      const v = variantMap.get(it.variant_id)
      const q = Math.max(0, Math.round(Number(it.qty) || 0))
      const price = Math.max(0, Math.round(Number(it.unit_price) || 0))
      gross += q * price
      totalHpp += isZeroHppRecovery ? 0 : q * (v?.hpp_cost || 0)
    }
    return calculateOfflineSaleBreakdown({
      grossAmount: channel === 'sample' ? 0 : gross,
      discountAmount: channel === 'sample' ? 0 : Number(discountAmount) || 0,
      sharingFeePct: channel === 'sample' ? 0 : Number(sharingFeePct) || 0,
      qrisFeePct: channel === 'sample' ? 0 : Number(qrisFeePct) || 0,
      totalHpp,
    })
  }, [saleItems, variantMap, channel, discountAmount, sharingFeePct, qrisFeePct, isZeroHppRecovery])

  const openEditSaleModal = (s: OfflineSale) => {
    setEditingSale(s)
    setEditDate(s.sale_date)
    setEditChannel(s.channel)
    setEditBucket(s.stock_bucket || getDefaultStockBucketForChannel(s.channel))
    setEditRecordCf(s.record_cashflow !== false)
    setEditEventId(s.event_id || '')
    setEditWalletId(s.wallet_id || defaultWalletId)
    setEditCustomer(s.customer_name || '')
    setEditDiscount(String(s.discount_amount || 0))
    setEditSharing(String(s.sharing_fee_pct || 0))
    setEditQris(String(s.qris_fee_pct || 0))
    setEditNotes(s.notes || '')
    setEditItems(
      s.items.map((it) => ({
        variant_id: it.variant_id,
        qty: String(it.qty),
        unit_price: String(it.unit_price),
      }))
    )
  }

  const handleSaveEditSale = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingSale) return
    const validItems = editItems
      .filter((it) => it.variant_id && Number(it.qty) > 0)
      .map((it) => {
        const v = variantMap.get(it.variant_id)!
        return {
          variant_id: v.id,
          sku: v.sku,
          product_name: v.product_name,
          variant_name: v.variant_name,
          qty: Math.round(Number(it.qty)),
          unit_price: editChannel === 'sample' ? 0 : Math.max(0, Math.round(Number(it.unit_price) || 0)),
          unit_hpp: v.hpp_cost,
        }
      })
    if (validItems.length === 0) {
      toast.error('Tambahkan minimal 1 item produk')
      return
    }
    try {
      const shouldCf = editChannel === 'sample' ? false : editRecordCf
      await updateSale.mutateAsync({
        id: editingSale.id,
        sale_date: editDate,
        channel: editChannel,
        stock_bucket: editBucket,
        record_cashflow: shouldCf,
        event_id: editChannel === 'event' ? editEventId || null : null,
        wallet_id: shouldCf ? editWalletId || defaultWalletId : null,
        customer_name: editCustomer.trim() || null,
        discount_amount: editChannel === 'sample' ? 0 : Number(editDiscount) || 0,
        sharing_fee_pct: editChannel === 'sample' ? 0 : Number(editSharing) || 0,
        qris_fee_pct: editChannel === 'sample' ? 0 : Number(editQris) || 0,
        notes: editNotes.trim() || null,
        items: validItems,
      })
      toast.success(`Transaksi ${editingSale.sale_code} diperbarui & stok/kas disinkronkan`)
      setEditingSale(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memperbarui penjualan')
    }
  }

  const handleDeleteSale = async (s: OfflineSale) => {
    if (
      !window.confirm(
        `Void / Hapus transaksi ${s.sale_code}? Stok seluruh item akan otomatis dikembalikan ke gudang & catatan kas (jika ada) akan dihapus.`
      )
    ) {
      return
    }
    try {
      await deleteSale.mutateAsync(s.id)
      toast.success(`Transaksi ${s.sale_code} dihapus & stok dikembalikan`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menghapus transaksi')
    }
  }

  const handleSubmitSale = async (e: React.FormEvent) => {
    e.preventDefault()
    const validItems = saleItems
      .filter((it) => it.variant_id && Number(it.qty) > 0)
      .map((it) => {
        const v = variantMap.get(it.variant_id)!
        return {
          variant_id: v.id,
          sku: v.sku,
          product_name: v.product_name,
          variant_name: v.variant_name,
          qty: Math.round(Number(it.qty)),
          unit_price: channel === 'sample' ? 0 : Math.max(0, Math.round(Number(it.unit_price) || 0)),
          unit_hpp: v.hpp_cost,
        }
      })

    if (validItems.length === 0) {
      toast.error('Tambahkan minimal 1 varian produk')
      return
    }

    try {
      const shouldRecordCf = channel === 'sample' ? false : recordCashflow
      const res = await createSale.mutateAsync({
        sale_date: saleDate,
        channel,
        stock_bucket: stockBucket,
        record_cashflow: shouldRecordCf,
        event_id: channel === 'event' ? eventId || null : null,
        wallet_id: shouldRecordCf ? saleWalletId || defaultWalletId : null,
        customer_name: customerName.trim() || null,
        discount_amount: channel === 'sample' ? 0 : Number(discountAmount) || 0,
        sharing_fee_pct: channel === 'sample' ? 0 : Number(sharingFeePct) || 0,
        qris_fee_pct: channel === 'sample' ? 0 : Number(qrisFeePct) || 0,
        notes: saleNotes.trim() || null,
        items: validItems,
      })
      toast.success(
        res.cashflow_recorded
          ? `Transaksi ${res.sale_code} tersimpan! Stok terpotong & kas masuk ${formatIdr(res.net_amount)}`
          : `Transaksi ${res.sale_code} tersimpan! Stok Gudang & Website langsung terpotong (tanpa double-count kas).`
      )
      setCustomerName('')
      setDiscountAmount('0')
      setSaleNotes('')
      setSaleItems([{ variant_id: '', qty: '1', unit_price: '' }])
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan penjualan')
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <section className="lg:col-span-6 rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-4">
        <div>
          <h3 className="text-sm font-heading uppercase tracking-wider font-semibold text-brand-plum">
            Input Penjualan &amp; Potong Stok Gudang
          </h3>
          <p className="text-xs text-neutral-500">
            Mendukung potong stok pesanan <strong>Shopee &amp; TikTok Shop</strong>, Event Bazar, WhatsApp, dan Rijek.
          </p>
        </div>

        <form onSubmit={handleSubmitSale} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Tanggal</label>
              <input
                type="date"
                value={saleDate}
                onChange={(e) => setSaleDate(e.target.value)}
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Channel Penjualan</label>
              <select
                value={channel}
                onChange={(e) => handleChannelChange(e.target.value as OfflineChannel)}
                className="w-full rounded-xl border border-neutral-300 px-2.5 py-2 text-xs bg-white font-semibold text-brand-plum"
              >
                {(Object.keys(CHANNEL_LABELS) as OfflineChannel[]).map((ch) => (
                  <option key={ch} value={ch}>
                    {CHANNEL_LABELS[ch]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {isEscrowChannel && (
            <div className="rounded-xl bg-brand-blue-soft/75 border border-brand-blue-stroke p-3 text-[11px] text-brand-plum space-y-1">
              <p className="font-semibold">
                Mode Potong Stok Marketplace ({channel === 'shopee_manual' ? 'Shopee' : 'TikTok Shop'})
              </p>
              <p className="text-neutral-700 leading-relaxed">
                Stok Jualan (Grade A) di Gudang &amp; Website langsung berkurang sekarang. Uang masuk dompet{' '}
                <strong>tidak dicatat otomatis</strong> agar tidak double-count saat Payout cair / Upload Excel bulanan.
              </p>
            </div>
          )}

          {/* Sumber Ember Stok Selector */}
          <div className="rounded-xl bg-neutral-50 border border-neutral-200 p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
            <div>
              <span className="font-semibold text-brand-plum">Potong dari Ember Stok:</span>
              {isZeroHppRecovery && channel !== 'sample' && (
                <p className="text-[11px] text-emerald-700 mt-0.5">
                  HPP dicatat Rp0 (nilai buku non-aset) → 100% dana bersih masuk jadi recovery kas!
                </p>
              )}
            </div>
            <select
              value={stockBucket}
              onChange={(e) => setStockBucket(e.target.value as StockBucket)}
              className="rounded-lg border border-neutral-300 px-2.5 py-1.5 text-xs bg-white font-semibold text-brand-plum"
            >
              {(Object.keys(STOCK_BUCKET_LABELS) as StockBucket[]).map((b) => (
                <option key={b} value={b}>
                  {STOCK_BUCKET_LABELS[b]}
                </option>
              ))}
            </select>
          </div>

          {channel === 'event' && (
            <div>
              <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                Pilih Event Pop-Up / Bazar (otomatis isi % Sharing &amp; QRIS)
              </label>
              <select
                value={eventId}
                onChange={(e) => handleSelectEvent(e.target.value)}
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs bg-white"
              >
                <option value="">-- Pilih Event (opsional) --</option>
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.name} (Sharing {ev.sharing_revenue_pct}% • QRIS {ev.qris_fee_pct}%)
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                {isEscrowChannel ? 'No. Pesanan Shopee/TikTok / Pembeli' : 'Nama Pembeli / Catatan'}
              </label>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder={isEscrowChannel ? 'cth: 270102ABCD / Username' : 'cth: Walk-in / Kak Rina WA'}
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
              />
            </div>

            {channel !== 'sample' && (
              <div className="space-y-1.5">
                <label className="flex items-center gap-2 text-[11px] font-semibold text-brand-plum cursor-pointer pt-0.5">
                  <input
                    type="checkbox"
                    checked={recordCashflow}
                    onChange={(e) => setRecordCashflow(e.target.checked)}
                  />
                  <span>Catat Uang Masuk ke Dompet Sekarang</span>
                </label>
                {recordCashflow && (
                  <select
                    value={saleWalletId || defaultWalletId}
                    onChange={(e) => setSaleWalletId(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-2.5 py-2 text-xs bg-white"
                  >
                    {wallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        Masuk: {w.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}
          </div>

          {/* Multi-item picker with Searchable Combobox */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-brand-plum">
                Item Produk
              </span>
              <button
                type="button"
                onClick={() =>
                  setSaleItems((prev) => [...prev, { variant_id: '', qty: '1', unit_price: '' }])
                }
                className="text-[11px] font-semibold text-brand-plum hover:underline cursor-pointer"
              >
                + Tambah Item
              </button>
            </div>
            {saleItems.map((it, idx) => (
              <div key={idx} className="rounded-xl bg-neutral-50 border border-neutral-200 p-2.5 space-y-2">
                <div className="flex items-center gap-2">
                  <div className="flex-1 min-w-0">
                    <ErpVariantCombobox
                      variants={variants}
                      value={it.variant_id}
                      stockBucket={stockBucket}
                      onChange={(val, v) => {
                        setSaleItems((prev) =>
                          prev.map((row, i) =>
                            i === idx
                              ? {
                                  ...row,
                                  variant_id: val,
                                  unit_price: v ? String(channel === 'sample' ? 0 : v.price) : row.unit_price,
                                }
                              : row
                          )
                        )
                      }}
                      placeholder="Cari SKU, nama baju, warna, ukuran..."
                    />
                  </div>
                  {saleItems.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setSaleItems((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-neutral-400 hover:text-red-600 cursor-pointer shrink-0"
                    >
                      <HandDrawnIcon name="trash" size={14} />
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] text-neutral-500">Qty</label>
                    <input
                      type="number"
                      min={1}
                      value={it.qty}
                      onChange={(e) =>
                        setSaleItems((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, qty: e.target.value } : row))
                        )
                      }
                      className="w-full rounded-lg border border-neutral-300 px-2 py-1.5 text-xs bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-neutral-500">Harga Jual / Pcs (Rp)</label>
                    <input
                      type="number"
                      min={0}
                      disabled={channel === 'sample'}
                      value={channel === 'sample' ? '0' : it.unit_price}
                      onChange={(e) =>
                        setSaleItems((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, unit_price: e.target.value } : row))
                        )
                      }
                      className="w-full rounded-lg border border-neutral-300 px-2 py-1.5 text-xs bg-white disabled:bg-neutral-100"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          {channel !== 'sample' && !isEscrowChannel && (
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[10px] font-semibold text-neutral-600 mb-1">Diskon (Rp)</label>
                <input
                  type="number"
                  min={0}
                  value={discountAmount}
                  onChange={(e) => setDiscountAmount(e.target.value)}
                  className="w-full rounded-xl border border-neutral-300 px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-neutral-600 mb-1">Sharing Rev (%)</label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={100}
                  value={sharingFeePct}
                  onChange={(e) => setSharingFeePct(e.target.value)}
                  className="w-full rounded-xl border border-neutral-300 px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-neutral-600 mb-1">Admin QRIS (%)</label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={100}
                  value={qrisFeePct}
                  onChange={(e) => setQrisFeePct(e.target.value)}
                  className="w-full rounded-xl border border-neutral-300 px-2.5 py-2 text-xs"
                />
              </div>
            </div>
          )}

          {/* LIVE BREAKDOWN */}
          <div className="rounded-xl bg-gradient-to-br from-brand-gold/65 via-brand-cream to-brand-blue-soft/65 border border-brand-gold-stroke text-brand-plum p-3.5 text-xs space-y-1">
            <div className="flex justify-between">
              <span className="text-neutral-600">Nilai Penjualan Gross</span>
              <span className="font-medium">{formatIdr(salePreview.grossAmount)}</span>
            </div>
            {salePreview.sharingFeeAmount > 0 && (
              <div className="flex justify-between text-amber-800">
                <span>Potongan Sharing Revenue ({sharingFeePct}%)</span>
                <span>-{formatIdr(salePreview.sharingFeeAmount)}</span>
              </div>
            )}
            {salePreview.qrisFeeAmount > 0 && (
              <div className="flex justify-between text-amber-800">
                <span>Biaya QRIS ({qrisFeePct}%)</span>
                <span>-{formatIdr(salePreview.qrisFeeAmount)}</span>
              </div>
            )}
            <div className="flex justify-between font-bold text-sm pt-1.5 border-t border-brand-plum/15">
              <span>{recordCashflow ? 'Dana Bersih Masuk Dompet' : 'Status Kas Dompet'}</span>
              <span className={recordCashflow ? 'text-emerald-700' : 'text-brand-blue-text'}>
                {recordCashflow ? formatIdr(salePreview.netAmount) : 'Potong Stok Saja (Escrow)'}
              </span>
            </div>
            <div className="flex justify-between text-[11px] text-neutral-600">
              <span>
                {isZeroHppRecovery
                  ? 'Recovery Bersih (HPP Rp0 — Non-Grade A)'
                  : `HPP Barang Keluar (${formatIdr(salePreview.totalHpp)})`}
              </span>
              <span className="font-semibold text-brand-plum">
                Est. Margin: {formatIdr(salePreview.estimatedProfit)}
              </span>
            </div>
          </div>

          <input
            type="text"
            value={saleNotes}
            onChange={(e) => setSaleNotes(e.target.value)}
            placeholder="Catatan tambahan (opsional)"
            className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
          />

          <Button type="submit" variant="cta" className="w-full" isLoading={createSale.isPending}>
            {isEscrowChannel && !recordCashflow
              ? 'Potong Stok Gudang Sekarang'
              : 'Simpan Penjualan & Potong Stok'}
          </Button>
        </form>
      </section>

      {/* Recent Sales with Search, Filter & Pagination */}
      <section className="lg:col-span-6 rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-4">
        <div className="space-y-2.5">
          <h3 className="text-sm font-heading uppercase tracking-wider font-semibold text-brand-plum">
            Riwayat Penjualan &amp; Potong Stok ({filteredSales.length})
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <AdminSearchInput
              value={searchQuery}
              onChange={(val) => {
                setSearchQuery(val)
                pagination.setPage(1)
              }}
              placeholder="Cari kode, pembeli, SKU, produk..."
              className="flex-1 min-w-[180px]"
            />
            <select
              value={filterChannel}
              onChange={(e) => {
                setFilterChannel(e.target.value as 'all' | OfflineChannel)
                pagination.setPage(1)
              }}
              className="rounded-lg border border-neutral-300 px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="all">Semua Channel</option>
              {(Object.keys(CHANNEL_LABELS) as OfflineChannel[]).map((ch) => (
                <option key={ch} value={ch}>
                  {CHANNEL_LABELS[ch]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredSales.length === 0 ? (
          <p className="text-xs text-neutral-500 py-10 text-center">
            Belum ada transaksi penjualan yang cocok dengan filter.
          </p>
        ) : (
          <>
            <div className="space-y-2.5">
              {pagination.paginatedItems.map((s) => (
                <div key={s.id} className="rounded-xl border border-neutral-200 p-3.5 space-y-1.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-bold text-brand-plum">{s.sale_code}</span>
                      <span className="ml-2 text-[10px] px-2 py-0.5 rounded-full bg-brand-cream text-brand-plum font-semibold">
                        {CHANNEL_LABELS[s.channel] || s.channel}
                      </span>
                      <p className="text-[11px] text-neutral-500 mt-0.5">
                        {s.sale_date}
                        {s.event_name ? ` • ${s.event_name}` : ''}
                        {s.customer_name ? ` • ${s.customer_name}` : ''}
                      </p>
                    </div>
                    <div className="flex items-start gap-2 shrink-0">
                      <div className="text-right">
                        <p className="font-bold text-emerald-700">{formatIdr(s.net_amount)}</p>
                        {s.record_cashflow === false && (
                          <span className="inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded bg-brand-blue-soft text-brand-blue-text">
                            Potong Stok (Escrow)
                          </span>
                        )}
                        {(s.sharing_fee_amount > 0 || s.qris_fee_amount > 0) && (
                          <p className="text-[10px] text-neutral-500">
                            Fee: {formatIdr(s.sharing_fee_amount + s.qris_fee_amount)}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditSaleModal(s)}
                          className="p-1.5 rounded-lg border border-neutral-200 text-neutral-500 hover:text-brand-plum hover:bg-brand-cream/60 cursor-pointer"
                          title="Edit Transaksi"
                        >
                          <HandDrawnIcon name="edit" size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSale(s)}
                          className="p-1.5 rounded-lg border border-neutral-200 text-neutral-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                          title="Void / Hapus Transaksi"
                        >
                          <HandDrawnIcon name="trash" size={13} />
                        </button>
                      </div>
                    </div>
                  </div>
                  <div className="text-[11px] text-neutral-600">
                    {s.items.map((it) => `${it.qty}x ${it.product_name} (${it.variant_name})`).join(', ')}
                  </div>
                </div>
              ))}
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

      {/* MODAL EDIT TRANSAKSI PENJUALAN */}
      {editingSale && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-5 shadow-xl border border-neutral-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-heading uppercase tracking-wider font-bold text-brand-plum">
                Edit Transaksi — {editingSale.sale_code}
              </h3>
              <button
                type="button"
                onClick={() => setEditingSale(null)}
                className="text-neutral-400 hover:text-brand-plum cursor-pointer"
              >
                <HandDrawnIcon name="close" size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveEditSale} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Tanggal</label>
                  <input
                    type="date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    required
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Channel</label>
                  <select
                    value={editChannel}
                    onChange={(e) => setEditChannel(e.target.value as OfflineChannel)}
                    className="w-full rounded-xl border border-neutral-300 px-2.5 py-2 bg-white"
                  >
                    {(Object.keys(CHANNEL_LABELS) as OfflineChannel[]).map((ch) => (
                      <option key={ch} value={ch}>
                        {CHANNEL_LABELS[ch]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Ember Stok</label>
                  <select
                    value={editBucket}
                    onChange={(e) => setEditBucket(e.target.value as StockBucket)}
                    className="w-full rounded-xl border border-neutral-300 px-2.5 py-2 bg-white"
                  >
                    {(Object.keys(STOCK_BUCKET_LABELS) as StockBucket[]).map((b) => (
                      <option key={b} value={b}>
                        {STOCK_BUCKET_LABELS[b]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Pembeli / No. Order</label>
                  <input
                    type="text"
                    value={editCustomer}
                    onChange={(e) => setEditCustomer(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2"
                  />
                </div>
              </div>

              {editChannel === 'event' && (
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Event Bazar</label>
                  <select
                    value={editEventId}
                    onChange={(e) => setEditEventId(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2 bg-white"
                  >
                    <option value="">-- Tanpa Event --</option>
                    {events.map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {ev.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {editChannel !== 'sample' && (
                <div className="space-y-2 rounded-xl bg-neutral-50 border border-neutral-200 p-3">
                  <label className="flex items-center gap-2 text-brand-plum font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editRecordCf}
                      onChange={(e) => setEditRecordCf(e.target.checked)}
                    />
                    <span>Catat Uang Masuk ke Dompet</span>
                  </label>
                  {editRecordCf && (
                    <select
                      value={editWalletId}
                      onChange={(e) => setEditWalletId(e.target.value)}
                      className="w-full rounded-lg border border-neutral-300 px-2.5 py-1.5 bg-white"
                    >
                      {wallets.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase text-brand-plum">Item Produk</span>
                  <button
                    type="button"
                    onClick={() =>
                      setEditItems((prev) => [...prev, { variant_id: '', qty: '1', unit_price: '' }])
                    }
                    className="text-[11px] font-semibold text-brand-plum hover:underline cursor-pointer"
                  >
                    + Tambah Item
                  </button>
                </div>
                {editItems.map((it, idx) => (
                  <div key={idx} className="rounded-xl bg-neutral-50 border border-neutral-200 p-2.5 space-y-2">
                    <div className="flex items-center gap-2">
                      <div className="flex-1 min-w-0">
                        <ErpVariantCombobox
                          variants={variants}
                          value={it.variant_id}
                          stockBucket={editBucket}
                          onChange={(val, v) =>
                            setEditItems((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? {
                                      ...row,
                                      variant_id: val,
                                      unit_price: v ? String(editChannel === 'sample' ? 0 : v.price) : row.unit_price,
                                    }
                                  : row
                              )
                            )
                          }
                        />
                      </div>
                      {editItems.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setEditItems((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-neutral-400 hover:text-red-600 cursor-pointer"
                        >
                          <HandDrawnIcon name="trash" size={14} />
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] text-neutral-500">Qty</label>
                        <input
                          type="number"
                          min={1}
                          value={it.qty}
                          onChange={(e) =>
                            setEditItems((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, qty: e.target.value } : row))
                            )
                          }
                          className="w-full rounded-lg border border-neutral-300 px-2 py-1.5 bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-neutral-500">Harga / Pcs (Rp)</label>
                        <input
                          type="number"
                          min={0}
                          disabled={editChannel === 'sample'}
                          value={editChannel === 'sample' ? '0' : it.unit_price}
                          onChange={(e) =>
                            setEditItems((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, unit_price: e.target.value } : row))
                            )
                          }
                          className="w-full rounded-lg border border-neutral-300 px-2 py-1.5 bg-white"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {editChannel !== 'sample' && (
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] font-semibold text-neutral-600 mb-1">Diskon (Rp)</label>
                    <input
                      type="number"
                      min={0}
                      value={editDiscount}
                      onChange={(e) => setEditDiscount(e.target.value)}
                      className="w-full rounded-xl border border-neutral-300 px-2.5 py-2"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-neutral-600 mb-1">Sharing (%)</label>
                    <input
                      type="number"
                      step="0.1"
                      min={0}
                      max={100}
                      value={editSharing}
                      onChange={(e) => setEditSharing(e.target.value)}
                      className="w-full rounded-xl border border-neutral-300 px-2.5 py-2"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-neutral-600 mb-1">QRIS (%)</label>
                    <input
                      type="number"
                      step="0.1"
                      min={0}
                      max={100}
                      value={editQris}
                      onChange={(e) => setEditQris(e.target.value)}
                      className="w-full rounded-xl border border-neutral-300 px-2.5 py-2"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Catatan</label>
                <input
                  type="text"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full rounded-xl border border-neutral-300 px-3 py-2"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setEditingSale(null)}>
                  Batal
                </Button>
                <Button type="submit" variant="cta" size="sm" isLoading={updateSale.isPending}>
                  Simpan Perubahan
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
