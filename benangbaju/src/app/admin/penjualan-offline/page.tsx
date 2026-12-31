'use client'

import React, { useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { AdminPageHeader } from '@/shared/components/AdminPageHeader'
import { Button } from '@/shared/components/Button'
import { HandDrawnIcon } from '@/shared/components/HandDrawnIcon'
import {
  useOfflineOverview,
  useCreateOfflineEvent,
  useReturnEventDeposit,
  useCreateOfflineSale,
} from '@/modules/erp/hooks'
import {
  usePnlDashboard,
  useCreateReturnLossLog,
  useUpdateReturnLossStatus,
  useDeleteReturnLossLog,
} from '@/modules/erp/pnl-hooks'
import {
  calculateOfflineSaleBreakdown,
  formatIdr,
  getDefaultStockBucketForChannel,
  STOCK_BUCKET_LABELS,
} from '@/modules/erp/utils'
import type {
  ErpVariantOption,
  OfflineChannel,
  ReturnClaimStatus,
  ReturnLossChannel,
  ReturnLossType,
  StockBucket,
} from '@/modules/erp/types'

const TODAY = () => new Date().toISOString().slice(0, 10)

type OfflineTab = 'sales' | 'events' | 'returns'

const RETURN_TYPE_META: Record<ReturnLossType, { label: string; hint: string; badgeClass: string }> = {
  good_restock: {
    label: 'Barang Asli Bagus → Kembalikan ke Stok Grade A',
    hint: 'Stok Jualan (Grade A) otomatis bertambah +qty, Rugi HPP = Rp0.',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  damaged_return: {
    label: 'Barang Asli Cacat / Noda → Masuk Stok Reject (Grade B)',
    hint: 'Stok Reject (Grade B) otomatis bertambah +qty, bisa dijual lagi di Flash Sale Rijek.',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  swapped_return: {
    label: 'ISI SAMPAH / BARANG BEKAS (Bukan Produk Benangbaju!)',
    hint: 'Stok TIDAK ditambah. Rugi HPP langsung tercatat & bisa dilacak proses klaimnya.',
    badgeClass: 'bg-red-50 text-red-700 border-red-200',
  },
  lost_in_transit: {
    label: 'Paket Hilang di Ekspedisi',
    hint: 'Stok TIDAK ditambah. Lacak klaim ekspedisi sebelum batas 40 hari.',
    badgeClass: 'bg-red-50 text-red-700 border-red-200',
  },
  rts_overdue: {
    label: 'RTS >14 Hari Belum Kembali',
    hint: 'Pantau resi gagal kirim agar tidak hangus batas klaim.',
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-200',
  },
}

const CLAIM_LABELS: Record<ReturnClaimStatus, string> = {
  open: 'Belum Klaim',
  claimed: 'Sedang Diklaim',
  reimbursed: 'Diganti / Selesai',
  written_off: 'Hangus / Rugi',
}

interface DraftSaleItem {
  variant_id: string
  qty: string
  unit_price: string
}

const CHANNEL_LABELS: Record<OfflineChannel, string> = {
  event: 'Event / Bazar Pop-Up',
  whatsapp: 'WhatsApp Manual',
  reject_sale: 'Flash Sale Rijek (Grade B)',
  display_sale: 'Jual Ex-Display / Preloved Live',
  offline_direct: 'Offline Langsung / Walk-in',
  sample: 'Sample Gratis / Affiliate (Rp0)',
}

function getVariantBucketStock(v: ErpVariantOption, bucket: StockBucket): number {
  if (bucket === 'reject') return v.stock_reject
  if (bucket === 'sample') return v.stock_sample
  if (bucket === 'display') return v.stock_display
  return v.stock
}

export default function PenjualanOfflinePage(): React.JSX.Element {
  const { data, isLoading, error, refetch } = useOfflineOverview()
  const pnlQuery = usePnlDashboard()
  const createEvent = useCreateOfflineEvent()
  const returnDeposit = useReturnEventDeposit()
  const createSale = useCreateOfflineSale()
  const createReturnLog = useCreateReturnLossLog()
  const updateReturnStatus = useUpdateReturnLossStatus()
  const deleteReturnLog = useDeleteReturnLossLog()

  const [activeTab, setActiveTab] = useState<OfflineTab>('sales')

  // --- RETURN INTAKE FORM STATE (Shopee / TikTok / Trash / Good Restock) ---
  const [retDate, setRetDate] = useState(TODAY)
  const [retChannel, setRetChannel] = useState<ReturnLossChannel>('shopee')
  const [retType, setRetType] = useState<ReturnLossType>('swapped_return')
  const [retVariantId, setRetVariantId] = useState('')
  const [retOrderNo, setRetOrderNo] = useState('')
  const [retTracking, setRetTracking] = useState('')
  const [retProduct, setRetProduct] = useState('')
  const [retSku, setRetSku] = useState('')
  const [retQty, setRetQty] = useState('1')
  const [retHpp, setRetHpp] = useState('95417')
  const [retEvidence, setRetEvidence] = useState('')
  const [retNotes, setRetNotes] = useState('')

  // --- SALE FORM STATE ---
  const [saleDate, setSaleDate] = useState(TODAY)
  const [channel, setChannel] = useState<OfflineChannel>('event')
  const [stockBucket, setStockBucket] = useState<StockBucket>('grade_a')
  const [eventId, setEventId] = useState('')
  const [saleWalletId, setSaleWalletId] = useState('')
  const [customerName, setCustomerName] = useState('')
  const [discountAmount, setDiscountAmount] = useState('0')
  const [sharingFeePct, setSharingFeePct] = useState('0')
  const [qrisFeePct, setQrisFeePct] = useState('0.7')
  const [saleNotes, setSaleNotes] = useState('')
  const [saleItems, setSaleItems] = useState<DraftSaleItem[]>([
    { variant_id: '', qty: '1', unit_price: '' },
  ])

  // --- EVENT FORM STATE ---
  const [evName, setEvName] = useState('')
  const [evLocation, setEvLocation] = useState('')
  const [evStart, setEvStart] = useState(TODAY)
  const [evEnd, setEvEnd] = useState('')
  const [evRent, setEvRent] = useState('')
  const [evDeposit, setEvDeposit] = useState('')
  const [evSharing, setEvSharing] = useState('10')
  const [evQris, setEvQris] = useState('0.7')
  const [evOther, setEvOther] = useState('0')
  const [evWalletId, setEvWalletId] = useState('')
  const [evRecordCf, setEvRecordCf] = useState(true)
  const [evNotes, setEvNotes] = useState('')

  // Return deposit target wallet selection per event
  const [returnTargetWalletMap, setReturnTargetWalletMap] = useState<Record<string, string>>({})

  const events = useMemo(() => data?.events ?? [], [data])
  const sales = useMemo(() => data?.sales ?? [], [data])
  const variants = useMemo(() => data?.variants ?? [], [data])
  const wallets = useMemo(() => data?.wallets ?? [], [data])

  const defaultWalletId = wallets.find((w) => w.code === 'bca')?.id || wallets[0]?.id || ''
  const variantMap = useMemo(() => new Map(variants.map((v) => [v.id, v])), [variants])

  // Auto-fill sharing & QRIS % when picking an Event
  const handleSelectEvent = (id: string) => {
    setEventId(id)
    const found = events.find((ev) => ev.id === id)
    if (found) {
      setSharingFeePct(String(found.sharing_revenue_pct))
      setQrisFeePct(String(found.qris_fee_pct))
    }
  }

  // Live sale calculation
  const isZeroHppRecovery = stockBucket !== 'grade_a'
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
      const res = await createSale.mutateAsync({
        sale_date: saleDate,
        channel,
        stock_bucket: stockBucket,
        event_id: channel === 'event' ? eventId || null : null,
        wallet_id: channel === 'sample' ? null : saleWalletId || defaultWalletId,
        customer_name: customerName.trim() || null,
        discount_amount: channel === 'sample' ? 0 : Number(discountAmount) || 0,
        sharing_fee_pct: channel === 'sample' ? 0 : Number(sharingFeePct) || 0,
        qris_fee_pct: channel === 'sample' ? 0 : Number(qrisFeePct) || 0,
        notes: saleNotes.trim() || null,
        items: validItems,
      })
      toast.success(
        `Transaksi ${res.sale_code} tersimpan! Stok otomatis terpotong. Net masuk: ${formatIdr(res.net_amount)}`
      )
      setCustomerName('')
      setDiscountAmount('0')
      setSaleNotes('')
      setSaleItems([{ variant_id: '', qty: '1', unit_price: '' }])
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan penjualan offline')
    }
  }

  const handleSubmitEvent = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!evName.trim()) {
      toast.error('Nama event wajib diisi')
      return
    }
    try {
      await createEvent.mutateAsync({
        name: evName.trim(),
        location: evLocation.trim() || null,
        start_date: evStart,
        end_date: evEnd || null,
        booth_rent_cost: Number(evRent) || 0,
        deposit_amount: Number(evDeposit) || 0,
        sharing_revenue_pct: Number(evSharing) || 0,
        qris_fee_pct: Number(evQris) || 0,
        other_cost: Number(evOther) || 0,
        wallet_id: evRecordCf ? evWalletId || defaultWalletId : null,
        record_cashflow: evRecordCf,
        notes: evNotes.trim() || null,
      })
      toast.success('Event offline berhasil dibuat!')
      setEvName('')
      setEvLocation('')
      setEvRent('')
      setEvDeposit('')
      setEvOther('0')
      setEvNotes('')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal membuat event')
    }
  }

  const handleReturnDeposit = async (evId: string, name: string, amount: number) => {
    const targetWallet = returnTargetWalletMap[evId] || defaultWalletId
    if (!targetWallet) {
      toast.error('Pilih dompet tujuan pengembalian deposit')
      return
    }
    if (!window.confirm(`Konfirmasi deposit ${formatIdr(amount)} dari event "${name}" sudah kembali?`)) {
      return
    }
    try {
      await returnDeposit.mutateAsync({ eventId: evId, targetWalletId: targetWallet })
      toast.success('Deposit event berhasil dikembalikan ke dompet!')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengembalikan deposit')
    }
  }

  const handleSubmitReturn = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!retProduct.trim()) {
      toast.error('Pilih varian atau isi nama produk')
      return
    }
    const q = Math.max(1, Math.round(Number(retQty) || 1))
    try {
      const res = await createReturnLog.mutateAsync({
        log_date: retDate,
        channel: retChannel,
        loss_type: retType,
        variant_id: retVariantId || null,
        order_number: retOrderNo || null,
        tracking_number: retTracking || null,
        sku: retSku || null,
        product_name: retProduct,
        qty: q,
        hpp_loss: retType === 'good_restock' ? 0 : Math.max(0, Math.round(Number(retHpp) || 0)),
        evidence_url: retEvidence || null,
        notes: retNotes || null,
      })
      if (res.restock_bucket === 'grade_a') {
        toast.success(`Retur bagus dicatat! +${q} pcs otomatis kembali ke Stok Jualan (Grade A).`)
      } else if (res.restock_bucket === 'reject') {
        toast.success(`Retur cacat dicatat! +${q} pcs masuk ke Stok Reject (Grade B).`)
      } else {
        toast.success('Retur isi sampah / paket hilang dicatat ke Log Kerugian & P&L!')
      }
      setRetVariantId('')
      setRetOrderNo('')
      setRetTracking('')
      setRetProduct('')
      setRetSku('')
      setRetQty('1')
      setRetEvidence('')
      setRetNotes('')
      refetch()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mencatat retur barang')
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <AdminPageHeader title="Offline & Event" subtitle="Memuat data event bazar & penjualan offline..." />
        <div className="h-44 rounded-2xl bg-neutral-100 animate-pulse" />
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="space-y-4">
        <AdminPageHeader title="Offline & Event" subtitle="Catat Event Bazar, Sewa Booth, Deposit, Sharing Revenue & Jual WA/Rijek" />
        <div className="p-6 rounded-2xl border border-amber-200 bg-amber-50 text-amber-900 space-y-3">
          <p className="text-sm font-semibold">Database Mini-ERP Belum Siap</p>
          <p className="text-xs">{error instanceof Error ? error.message : 'Gagal memuat data offline.'}</p>
          <Button size="sm" variant="outline" onClick={() => refetch()}>
            Muat Ulang
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Offline & Event"
        subtitle="Kelola Event Bazar (Sewa Booth, Deposit Kembali, % Sharing Revenue, % QRIS) & Catat Jual WA / Rijek cepat dari HP"
      >
        <Button size="sm" variant="outline" onClick={() => refetch()}>
          <HandDrawnIcon name="refresh" size={14} className="mr-1.5" />
          Refresh
        </Button>
      </AdminPageHeader>

      {/* TABS */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {(
          [
            { id: 'sales', label: '1. Catat Jual Offline / WA / Event' },
            { id: 'events', label: `2. Manajemen Event (${events.length})` },
            {
              id: 'returns',
              label: `3. Retur Shopee/TikTok & Barang Sampah (${pnlQuery.data?.returnLogs.length ?? 0})`,
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'bg-brand-gold text-brand-plum border-brand-gold-stroke shadow-xs'
                : 'bg-white text-neutral-600 border-neutral-200 hover:bg-brand-cream/60'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: CATAT PENJUALAN OFFLINE */}
      {activeTab === 'sales' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-6 rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-4">
            <h3 className="text-sm font-heading uppercase tracking-wider font-semibold text-brand-plum">
              Input Penjualan Cepat
            </h3>

            <form onSubmit={handleSubmitSale} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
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
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Channel</label>
                  <select
                    value={channel}
                    onChange={(e) => {
                      const next = e.target.value as OfflineChannel
                      setChannel(next)
                      setStockBucket(getDefaultStockBucketForChannel(next))
                      if (next !== 'event') {
                        setSharingFeePct('0')
                        setQrisFeePct(next === 'offline_direct' ? '0.7' : '0')
                      }
                    }}
                    className="w-full rounded-xl border border-neutral-300 px-2.5 py-2 text-xs bg-white"
                  >
                    {(Object.keys(CHANNEL_LABELS) as OfflineChannel[]).map((ch) => (
                      <option key={ch} value={ch}>
                        {CHANNEL_LABELS[ch]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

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
                    Pilih Event Pop-Up / Bazar (otomatis isi % Sharing & QRIS)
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

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                    Nama Pembeli / Catatan
                  </label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="cth: Walk-in / Kak Rina WA"
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
                  />
                </div>
                {channel !== 'sample' && (
                  <div>
                    <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Masuk Dompet</label>
                    <select
                      value={saleWalletId || defaultWalletId}
                      onChange={(e) => setSaleWalletId(e.target.value)}
                      className="w-full rounded-xl border border-neutral-300 px-2.5 py-2 text-xs bg-white"
                    >
                      {wallets.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Multi-item picker */}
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
                      <select
                        value={it.variant_id}
                        onChange={(e) => {
                          const val = e.target.value
                          const v = variantMap.get(val)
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
                        className="w-full rounded-lg border border-neutral-300 px-2 py-1.5 text-xs bg-white"
                      >
                        <option value="">-- Pilih Varian (SKU + Warna + Ukuran) --</option>
                        {variants.map((v) => (
                          <option key={v.id} value={v.id}>
                            [{v.sku}] {v.product_name} — {v.variant_name} ({STOCK_BUCKET_LABELS[stockBucket]}: {getVariantBucketStock(v, stockBucket)})
                          </option>
                        ))}
                      </select>
                      {saleItems.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setSaleItems((prev) => prev.filter((_, i) => i !== idx))}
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

              {channel !== 'sample' && (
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
                  <span className="text-neutral-600">Omzet Gross</span>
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
                  <span>Dana Bersih Masuk Dompet</span>
                  <span className="text-emerald-700">{formatIdr(salePreview.netAmount)}</span>
                </div>
                <div className="flex justify-between text-[11px] text-neutral-600">
                  <span>
                    {isZeroHppRecovery
                      ? 'Recovery Bersih (HPP Rp0 — Non-Grade A)'
                      : `Est. Laba Kotor (stlh HPP ${formatIdr(salePreview.totalHpp)})`}
                  </span>
                  <span className="font-semibold text-brand-plum">{formatIdr(salePreview.estimatedProfit)}</span>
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
                Simpan Penjualan & Potong Stok
              </Button>
            </form>
          </section>

          {/* Recent Sales */}
          <section className="lg:col-span-6 rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-3">
            <h3 className="text-sm font-heading uppercase tracking-wider font-semibold text-brand-plum">
              Riwayat Penjualan Offline ({sales.length})
            </h3>
            {sales.length === 0 ? (
              <p className="text-xs text-neutral-500 py-10 text-center">
                Belum ada transaksi penjualan offline / WA / event.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-[680px] overflow-y-auto pr-1">
                {sales.map((s) => (
                  <div key={s.id} className="rounded-xl border border-neutral-200 p-3.5 space-y-1.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-bold text-brand-plum">{s.sale_code}</span>
                        <span className="ml-2 text-[10px] px-2 py-0.5 rounded-full bg-brand-cream text-brand-plum font-semibold">
                          {CHANNEL_LABELS[s.channel]}
                        </span>
                        <p className="text-[11px] text-neutral-500 mt-0.5">
                          {s.sale_date}
                          {s.event_name ? ` • ${s.event_name}` : ''}
                          {s.customer_name ? ` • ${s.customer_name}` : ''}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-emerald-700">{formatIdr(s.net_amount)}</p>
                        {(s.sharing_fee_amount > 0 || s.qris_fee_amount > 0) && (
                          <p className="text-[10px] text-neutral-500">
                            Fee: {formatIdr(s.sharing_fee_amount + s.qris_fee_amount)}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="text-[11px] text-neutral-600">
                      {s.items.map((it) => `${it.qty}x ${it.product_name} (${it.variant_name})`).join(', ')}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: MANAJEMEN EVENT POP-UP / BAZAR */}
      {activeTab === 'events' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-5 rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-4">
            <div>
              <h3 className="text-sm font-heading uppercase tracking-wider font-semibold text-brand-plum">
                Tambah Event Pop-Up / Bazar
              </h3>
              <p className="text-xs text-neutral-500">
                Catat biaya sewa booth, deposit awal (refundable), % sharing revenue penyelenggara, dan % QRIS.
              </p>
            </div>
            <form onSubmit={handleSubmitEvent} className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Nama Event</label>
                <input
                  type="text"
                  required
                  value={evName}
                  onChange={(e) => setEvName(e.target.value)}
                  placeholder="cth: Ramadan Pop-Up PVJ Bandung"
                  className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Lokasi / Venue</label>
                <input
                  type="text"
                  value={evLocation}
                  onChange={(e) => setEvLocation(e.target.value)}
                  placeholder="cth: Paris Van Java, Bandung"
                  className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Tgl Mulai</label>
                  <input
                    type="date"
                    value={evStart}
                    onChange={(e) => setEvStart(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Tgl Selesai</label>
                  <input
                    type="date"
                    value={evEnd}
                    onChange={(e) => setEvEnd(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Sewa Booth (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    value={evRent}
                    onChange={(e) => setEvRent(e.target.value)}
                    placeholder="cth: 5000000"
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                    Deposit Awal Event (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={evDeposit}
                    onChange={(e) => setEvDeposit(e.target.value)}
                    placeholder="cth: 1000000"
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] font-semibold text-neutral-600 mb-1">Sharing Rev (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    max={100}
                    value={evSharing}
                    onChange={(e) => setEvSharing(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-2.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-neutral-600 mb-1">QRIS (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    max={100}
                    value={evQris}
                    onChange={(e) => setEvQris(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-2.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-neutral-600 mb-1">Biaya Lain (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    value={evOther}
                    onChange={(e) => setEvOther(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-2.5 py-2 text-xs"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-brand-plum cursor-pointer">
                <input
                  type="checkbox"
                  checked={evRecordCf}
                  onChange={(e) => setEvRecordCf(e.target.checked)}
                />
                <span>Otomatis catat Sewa Booth & Deposit keluar di Cashflow</span>
              </label>
              {evRecordCf && (
                <select
                  value={evWalletId || defaultWalletId}
                  onChange={(e) => setEvWalletId(e.target.value)}
                  className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs bg-white"
                >
                  {wallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      Bayar dari: {w.name}
                    </option>
                  ))}
                </select>
              )}

              <input
                type="text"
                value={evNotes}
                onChange={(e) => setEvNotes(e.target.value)}
                placeholder="Catatan syarat event / jadwal bongkar pasang"
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
              />

              <Button type="submit" variant="cta" className="w-full" isLoading={createEvent.isPending}>
                Simpan Event Bazar
              </Button>
            </form>
          </section>

          {/* Event P&L Cards */}
          <section className="lg:col-span-7 space-y-3">
            {events.length === 0 ? (
              <div className="rounded-2xl border border-neutral-200 bg-white p-8 text-center text-xs text-neutral-500">
                Belum ada event offline. Buat event baru di sebelah kiri untuk melacak Sewa Booth, Deposit, Sharing Revenue, dan Laba Rugi per Event.
              </div>
            ) : (
              events.map((ev) => {
                const netProfit = ev.net_event_profit ?? 0
                return (
                  <div
                    key={ev.id}
                    className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-bold text-brand-plum">{ev.name}</h4>
                        <p className="text-xs text-neutral-500">
                          {ev.location || 'Lokasi belum diisi'} • {ev.start_date}
                          {ev.end_date ? ` s/d ${ev.end_date}` : ''} • Sharing {ev.sharing_revenue_pct}% • QRIS{' '}
                          {ev.qris_fee_pct}%
                        </p>
                      </div>
                      <span
                        className={`text-xs font-bold px-3 py-1 rounded-full ${
                          netProfit >= 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                        }`}
                      >
                        Laba Event: {formatIdr(netProfit)}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs bg-neutral-50 rounded-xl p-3">
                      <div>
                        <p className="text-[10px] text-neutral-500">Omzet Gross</p>
                        <p className="font-semibold text-brand-plum">{formatIdr(ev.total_gross_sales || 0)}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-neutral-500">Sharing + QRIS</p>
                        <p className="font-semibold text-amber-700">
                          -{formatIdr((ev.total_sharing_fee || 0) + (ev.total_qris_fee || 0))}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-neutral-500">Sewa & Opex</p>
                        <p className="font-semibold text-red-600">
                          -{formatIdr(ev.booth_rent_cost + ev.other_cost)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-neutral-500">Total HPP</p>
                        <p className="font-semibold text-neutral-700">-{formatIdr(ev.total_hpp || 0)}</p>
                      </div>
                    </div>

                    {ev.deposit_amount > 0 && (
                      <div className="rounded-xl border border-neutral-200 p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
                        <div>
                          <span className="font-semibold text-brand-plum">
                            Deposit Event: {formatIdr(ev.deposit_amount)}
                          </span>
                          <span
                            className={`ml-2 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                              ev.deposit_status === 'returned'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {ev.deposit_status === 'returned'
                              ? `Sudah Kembali (${ev.deposit_returned_at || ''})`
                              : 'Masih Ditahan Penyelenggara'}
                          </span>
                        </div>
                        {ev.deposit_status === 'held' && (
                          <div className="flex items-center gap-2">
                            <select
                              value={returnTargetWalletMap[ev.id] || defaultWalletId}
                              onChange={(e) =>
                                setReturnTargetWalletMap((prev) => ({ ...prev, [ev.id]: e.target.value }))
                              }
                              className="rounded-lg border border-neutral-300 px-2 py-1 text-[11px] bg-white"
                            >
                              {wallets.map((w) => (
                                <option key={w.id} value={w.id}>
                                  Masuk {w.name}
                                </option>
                              ))}
                            </select>
                            <Button
                              size="sm"
                              variant="secondary"
                              isLoading={returnDeposit.isPending}
                              onClick={() => handleReturnDeposit(ev.id, ev.name, ev.deposit_amount)}
                            >
                              Deposit Kembali
                            </Button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </section>
        </div>
      )}
      {/* TAB 3: INPUT RETUR SHOPEE/TIKTOK (BAGUS / CACAT / ISI SAMPAH / HILANG) */}
      {activeTab === 'returns' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-5 rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-4">
            <div>
              <h3 className="text-sm font-heading uppercase tracking-wider font-semibold text-brand-plum">
                Input Paket Retur Masuk (Shopee / TikTok)
              </h3>
              <p className="text-xs text-neutral-500">
                Catat barang retur layak jual (auto balik ke Grade A), cacat (auto masuk Reject B), atau paket{' '}
                <strong>isi sampah / bukan produk Benangbaju</strong> (auto potong P&amp;L + lacak klaim).
              </p>
            </div>

            <form onSubmit={handleSubmitReturn} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Tanggal Terima</label>
                  <input
                    type="date"
                    value={retDate}
                    onChange={(e) => setRetDate(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Asal Marketplace</label>
                  <select
                    value={retChannel}
                    onChange={(e) => setRetChannel(e.target.value as ReturnLossChannel)}
                    className="w-full rounded-xl border border-neutral-300 px-2.5 py-2 text-xs bg-white"
                  >
                    <option value="shopee">Shopee</option>
                    <option value="tiktok">TikTok Shop</option>
                    <option value="website">Website</option>
                    <option value="offline">Offline</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                  Hasil Cek / Kondisi Isi Paket
                </label>
                <select
                  value={retType}
                  onChange={(e) => {
                    const next = e.target.value as ReturnLossType
                    setRetType(next)
                    if (next === 'good_restock') setRetHpp('0')
                    else if (retHpp === '0') {
                      const v = variantMap.get(retVariantId)
                      setRetHpp(String((v?.hpp_cost || 95417) * Math.max(1, Number(retQty) || 1)))
                    }
                  }}
                  className="w-full rounded-xl border border-neutral-300 px-2.5 py-2 text-xs bg-white font-semibold text-brand-plum"
                >
                  {(Object.keys(RETURN_TYPE_META) as ReturnLossType[]).map((k) => (
                    <option key={k} value={k}>
                      {RETURN_TYPE_META[k].label}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-neutral-600 mt-1.5 rounded-lg bg-brand-cream px-2.5 py-1.5 border border-brand-gold-stroke">
                  {RETURN_TYPE_META[retType].hint}
                </p>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                  Pilih Varian Produk Benangbaju (untuk auto restock / HPP)
                </label>
                <select
                  value={retVariantId}
                  onChange={(e) => {
                    const id = e.target.value
                    setRetVariantId(id)
                    const v = variantMap.get(id)
                    if (v) {
                      setRetProduct(`${v.product_name} — ${v.variant_name}`)
                      setRetSku(v.sku)
                      setRetHpp(
                        retType === 'good_restock'
                          ? '0'
                          : String(v.hpp_cost * Math.max(1, Number(retQty) || 1))
                      )
                    }
                  }}
                  className="w-full rounded-xl border border-neutral-300 px-2.5 py-2 text-xs bg-white"
                >
                  <option value="">-- Pilih Varian (atau ketik manual di bawah) --</option>
                  {variants.map((v) => (
                    <option key={v.id} value={v.id}>
                      [{v.sku}] {v.product_name} — {v.variant_name} (A:{v.stock} | R:{v.stock_reject})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Nama Produk</label>
                  <input
                    type="text"
                    required
                    value={retProduct}
                    onChange={(e) => setRetProduct(e.target.value)}
                    placeholder="cth: Pleats 2in1 — Ivory"
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Qty</label>
                  <input
                    type="number"
                    min={1}
                    value={retQty}
                    onChange={(e) => {
                      setRetQty(e.target.value)
                      const v = variantMap.get(retVariantId)
                      if (v && retType !== 'good_restock') {
                        setRetHpp(String(v.hpp_cost * Math.max(1, Number(e.target.value) || 1)))
                      }
                    }}
                    className="w-full rounded-xl border border-neutral-300 px-2.5 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">No. Pesanan</label>
                  <input
                    type="text"
                    value={retOrderNo}
                    onChange={(e) => setRetOrderNo(e.target.value)}
                    placeholder="No. order Shopee/TikTok"
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">No. Resi</label>
                  <input
                    type="text"
                    value={retTracking}
                    onChange={(e) => setRetTracking(e.target.value)}
                    placeholder="SPX... / JX..."
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              {retType !== 'good_restock' && (
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                    Estimasi Kerugian HPP (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={retHpp}
                    onChange={(e) => setRetHpp(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
                  />
                </div>
              )}

              <input
                type="url"
                value={retEvidence}
                onChange={(e) => setRetEvidence(e.target.value)}
                placeholder="Link foto / video unboxing bukti (Google Drive / WA / R2)"
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={retNotes}
                onChange={(e) => setRetNotes(e.target.value)}
                placeholder="Kronologi (cth: isi paket diganti kain bekas/sampah)"
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
              />

              <Button type="submit" variant="cta" className="w-full" isLoading={createReturnLog.isPending}>
                Simpan Retur &amp; Update Stok / P&amp;L
              </Button>
            </form>
          </section>

          <section className="lg:col-span-7 rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-3">
            <h3 className="text-sm font-heading uppercase tracking-wider font-semibold text-brand-plum">
              Riwayat Retur Shopee / TikTok &amp; Barang Sampah ({pnlQuery.data?.returnLogs.length ?? 0})
            </h3>
            {(pnlQuery.data?.returnLogs.length ?? 0) === 0 ? (
              <p className="text-xs text-neutral-500 py-10 text-center">
                Belum ada retur masuk tercatat. Gunakan form di kiri setiap kali paket retur tiba di gudang.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-[680px] overflow-y-auto pr-1">
                {(pnlQuery.data?.returnLogs ?? []).map((log) => {
                  const meta = RETURN_TYPE_META[log.loss_type] || RETURN_TYPE_META.swapped_return
                  return (
                    <div key={log.id} className="rounded-xl border border-neutral-200 p-3.5 text-xs space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-brand-plum">{log.product_name}</span>
                            <span className="text-[10px] uppercase px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-700 font-semibold">
                              {log.channel} • {log.qty} pcs
                            </span>
                          </div>
                          <span className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full border ${meta.badgeClass}`}>
                            {meta.label}
                          </span>
                          <p className="text-[11px] text-neutral-500">
                            {log.log_date}
                            {log.order_number ? ` • Order: ${log.order_number}` : ''}
                            {log.tracking_number ? ` • Resi: ${log.tracking_number}` : ''}
                          </p>
                          {log.notes && <p className="text-[11px] text-neutral-600">{log.notes}</p>}
                        </div>
                        <div className="text-right shrink-0">
                          <p className={`font-bold ${log.hpp_loss === 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                            {log.hpp_loss === 0 ? 'Restock A' : `-${formatIdr(log.hpp_loss)}`}
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm('Hapus catatan retur ini?')) deleteReturnLog.mutate(log.id)
                            }}
                            className="text-[10px] text-neutral-400 hover:text-red-600 mt-1 cursor-pointer"
                          >
                            Hapus
                          </button>
                        </div>
                      </div>
                      {log.loss_type !== 'good_restock' && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-100">
                          <select
                            value={log.claim_status}
                            onChange={(e) => {
                              const next = e.target.value as ReturnClaimStatus
                              updateReturnStatus.mutate({
                                id: log.id,
                                claim_status: next,
                                reimbursed_amount: next === 'reimbursed' ? log.hpp_loss : 0,
                              })
                              toast.success(`Status klaim: ${CLAIM_LABELS[next]}`)
                            }}
                            className="rounded-lg border border-neutral-300 px-2 py-1 text-[11px] bg-white"
                          >
                            {(Object.keys(CLAIM_LABELS) as ReturnClaimStatus[]).map((st) => (
                              <option key={st} value={st}>
                                {CLAIM_LABELS[st]}
                              </option>
                            ))}
                          </select>
                          {log.evidence_url && (
                            <a
                              href={log.evidence_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[11px] text-brand-blue-text font-semibold underline"
                            >
                              Lihat Bukti Unboxing →
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  )
}
