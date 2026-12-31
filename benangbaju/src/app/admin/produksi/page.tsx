'use client'

import React, { useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { AdminPageHeader } from '@/shared/components/AdminPageHeader'
import { Button } from '@/shared/components/Button'
import { HandDrawnIcon } from '@/shared/components/HandDrawnIcon'
import {
  useProductionOverview,
  useCreateFabricRoll,
  useCreateTailorVendor,
  useCreateProductionBatch,
  useReceiveProductionBatch,
} from '@/modules/erp/hooks'
import {
  convertPurchaseToMeters,
  calculateExpectedPcs,
  DEFAULT_METERS_PER_KG,
  formatIdr,
} from '@/modules/erp/utils'
import type { BatchStatus, FabricPurchaseUnit, ProductionBatch } from '@/modules/erp/types'

const TODAY = () => new Date().toISOString().slice(0, 10)

type ProdTab = 'batches' | 'fabrics' | 'vendors'

interface DraftBatchFabric {
  fabric_roll_id: string
  meters_used: string
}

interface DraftBatchItem {
  variant_id: string
  consumption_m_per_pcs: string
  qty_target: string
}

export default function ProduksiPage(): React.JSX.Element {
  const { data, isLoading, error, refetch } = useProductionOverview()
  const createFabric = useCreateFabricRoll()
  const createVendor = useCreateTailorVendor()
  const createBatch = useCreateProductionBatch()
  const receiveBatch = useReceiveProductionBatch()

  const [activeTab, setActiveTab] = useState<ProdTab>('batches')

  // --- FABRIC FORM STATE ---
  const [supplierName, setSupplierName] = useState('')
  const [fabricType, setFabricType] = useState('')
  const [colorName, setColorName] = useState('')
  const [purchaseUnit, setPurchaseUnit] = useState<FabricPurchaseUnit>('yard')
  const [purchaseQty, setPurchaseQty] = useState('')
  const [metersPerKg, setMetersPerKg] = useState(String(DEFAULT_METERS_PER_KG))
  const [fabricCost, setFabricCost] = useState('')
  const [fabricWalletId, setFabricWalletId] = useState('')
  const [fabricLinkLoan, setFabricLinkLoan] = useState(true)
  const [fabricRecordCf, setFabricRecordCf] = useState(true)
  const [purchasedAt, setPurchasedAt] = useState(TODAY)

  // --- VENDOR FORM STATE ---
  const [vendorName, setVendorName] = useState('')
  const [vendorPhone, setVendorPhone] = useState('')
  const [vendorAddress, setVendorAddress] = useState('')
  const [vendorDeposit, setVendorDeposit] = useState('1000000')
  const [vendorFee, setVendorFee] = useState('30000')
  const [vendorWalletId, setVendorWalletId] = useState('')
  const [vendorRecordDepositCf, setVendorRecordDepositCf] = useState(true)

  // --- BATCH FORM STATE (1 Roll -> Multi SKU) ---
  const [batchVendorId, setBatchVendorId] = useState('')
  const [batchSentAt, setBatchSentAt] = useState(TODAY)
  const [batchExpectedDone, setBatchExpectedDone] = useState('')
  const [batchLinkLoan, setBatchLinkLoan] = useState(true)
  const [batchNotes, setBatchNotes] = useState('')
  const [batchFabrics, setBatchFabrics] = useState<DraftBatchFabric[]>([
    { fabric_roll_id: '', meters_used: '' },
  ])
  const [batchItems, setBatchItems] = useState<DraftBatchItem[]>([
    { variant_id: '', consumption_m_per_pcs: '1.5', qty_target: '' },
  ])

  // --- RECEIVE / QC MODAL STATE ---
  const [receivingBatch, setReceivingBatch] = useState<ProductionBatch | null>(null)
  const [receiveStatus, setReceiveStatus] = useState<Exclude<BatchStatus, 'planned' | 'cancelled'>>('completed')
  const [receiveTailorFee, setReceiveTailorFee] = useState('')
  const [receiveAccFee, setReceiveAccFee] = useState('0')
  const [receiveSyncStock, setReceiveSyncStock] = useState(true)
  const [receivePayCf, setReceivePayCf] = useState(true)
  const [receiveWalletId, setReceiveWalletId] = useState('')
  const [receiveItems, setReceiveItems] = useState<
    Array<{ id: string; variant_id: string; label: string; target: number; synced: number; qty_good: string; qty_reject: string }>
  >([])

  const wallets = useMemo(() => data?.wallets ?? [], [data])
  const loans = useMemo(() => data?.loans ?? [], [data])
  const fabrics = useMemo(() => data?.fabrics ?? [], [data])
  const vendors = useMemo(() => data?.vendors ?? [], [data])
  const variants = useMemo(() => data?.variants ?? [], [data])
  const batches = useMemo(() => data?.batches ?? [], [data])

  const primaryLoan = loans[0] ?? null
  const defaultWalletId = wallets.find((w) => w.code === 'bca')?.id || wallets[0]?.id || ''

  // Live preview for fabric conversion
  const previewMeters = convertPurchaseToMeters(
    purchaseUnit,
    Number(purchaseQty) || 0,
    Number(metersPerKg) || DEFAULT_METERS_PER_KG
  )
  const previewCostPerM =
    previewMeters > 0 ? Math.round((Number(fabricCost) || 0) / previewMeters) : 0

  // Live meter budget for batch creation
  const batchTotalMetersSelected = batchFabrics.reduce(
    (acc, bf) => acc + (Number(bf.meters_used) || 0),
    0
  )
  const batchTotalMetersPlanned = batchItems.reduce(
    (acc, bi) => acc + (Number(bi.consumption_m_per_pcs) || 0) * (Number(bi.qty_target) || 0),
    0
  )
  const batchMetersRemaining = Number((batchTotalMetersSelected - batchTotalMetersPlanned).toFixed(2))

  const handleCreateFabric = async (e: React.FormEvent) => {
    e.preventDefault()
    const qty = Number(purchaseQty)
    const cost = Number(fabricCost)
    if (!qty || qty <= 0) {
      toast.error('Masukkan jumlah pembelian kain')
      return
    }
    try {
      const res = await createFabric.mutateAsync({
        supplier_name: supplierName,
        fabric_type: fabricType,
        color_name: colorName,
        purchase_unit: purchaseUnit,
        purchase_qty: qty,
        meters_per_kg: purchaseUnit === 'kg' ? Number(metersPerKg) || DEFAULT_METERS_PER_KG : null,
        total_cost: cost || 0,
        wallet_id: fabricRecordCf ? fabricWalletId || defaultWalletId : null,
        loan_id: fabricLinkLoan && primaryLoan ? primaryLoan.id : null,
        purchased_at: purchasedAt,
        record_cashflow: fabricRecordCf,
      })
      toast.success(`Kain tersimpan (${res.roll_code}) — ${previewMeters} m`)
      setSupplierName('')
      setFabricType('')
      setColorName('')
      setPurchaseQty('')
      setFabricCost('')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan kain')
    }
  }

  const handleCreateVendor = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!vendorName.trim()) {
      toast.error('Nama vendor makloon wajib diisi')
      return
    }
    try {
      await createVendor.mutateAsync({
        name: vendorName.trim(),
        phone: vendorPhone.trim() || null,
        address: vendorAddress.trim() || null,
        deposit_balance: Number(vendorDeposit) || 0,
        default_fee_per_pcs: Number(vendorFee) || 30000,
        deposit_wallet_id: vendorRecordDepositCf ? vendorWalletId || defaultWalletId : null,
        loan_id: primaryLoan ? primaryLoan.id : null,
        record_deposit_cashflow: vendorRecordDepositCf,
      })
      toast.success('Vendor makloon & deposit tersimpan')
      setVendorName('')
      setVendorPhone('')
      setVendorAddress('')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan vendor')
    }
  }

  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault()
    const vId = batchVendorId || vendors[0]?.id
    if (!vId) {
      toast.error('Tambahkan vendor makloon terlebih dahulu di tab Vendor')
      return
    }
    const validFabrics = batchFabrics
      .filter((f) => f.fabric_roll_id && Number(f.meters_used) > 0)
      .map((f) => ({ fabric_roll_id: f.fabric_roll_id, meters_used: Number(f.meters_used) }))
    const validItems = batchItems
      .filter((i) => i.variant_id && Number(i.qty_target) > 0 && Number(i.consumption_m_per_pcs) > 0)
      .map((i) => ({
        variant_id: i.variant_id,
        consumption_m_per_pcs: Number(i.consumption_m_per_pcs),
        qty_target: Math.round(Number(i.qty_target)),
      }))

    if (validFabrics.length === 0) {
      toast.error('Pilih minimal 1 roll kain & meter yang dipakai')
      return
    }
    if (validItems.length === 0) {
      toast.error('Tambahkan minimal 1 varian produk (SKU + Warna + Ukuran) dan target pcs')
      return
    }

    try {
      const res = await createBatch.mutateAsync({
        vendor_id: vId,
        sent_at: batchSentAt,
        expected_done_at: batchExpectedDone || null,
        loan_id: batchLinkLoan && primaryLoan ? primaryLoan.id : null,
        notes: batchNotes || null,
        fabrics: validFabrics,
        items: validItems,
      })
      toast.success(`Batch Makloon ${res.batch_code} dibuat! Stok kain otomatis terpotong.`)
      setBatchNotes('')
      setBatchFabrics([{ fabric_roll_id: '', meters_used: '' }])
      setBatchItems([{ variant_id: '', consumption_m_per_pcs: '1.5', qty_target: '' }])
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal membuat batch produksi')
    }
  }

  const openReceiveModal = (batch: ProductionBatch) => {
    setReceivingBatch(batch)
    setReceiveStatus(batch.status === 'completed' ? 'completed' : 'completed')
    const vendor = vendors.find((v) => v.id === batch.vendor_id)
    const defaultFee = vendor?.default_fee_per_pcs || 30000
    const totalTarget = batch.items.reduce((a, i) => a + i.qty_target, 0)
    setReceiveTailorFee(
      batch.tailoring_fee_total > 0 ? String(batch.tailoring_fee_total) : String(totalTarget * defaultFee)
    )
    setReceiveAccFee(String(batch.accessories_fee_total || 0))
    setReceiveSyncStock(true)
    setReceivePayCf(!batch.is_paid)
    setReceiveWalletId(batch.payment_wallet_id || defaultWalletId)
    setReceiveItems(
      batch.items.map((it) => ({
        id: it.id,
        variant_id: it.variant_id,
        label: `${it.sku || '-'} • ${it.product_name || ''} (${it.variant_name || ''})`,
        target: it.qty_target,
        synced: it.qty_synced_to_stock,
        qty_good: String(it.qty_good || it.qty_target),
        qty_reject: String(it.qty_reject || 0),
      }))
    )
  }

  const handleSubmitReceive = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!receivingBatch) return
    try {
      const res = await receiveBatch.mutateAsync({
        batch_id: receivingBatch.id,
        status: receiveStatus,
        tailoring_fee_total: Number(receiveTailorFee) || 0,
        accessories_fee_total: Number(receiveAccFee) || 0,
        sync_good_to_stock: receiveSyncStock,
        record_payment_cashflow: receivePayCf,
        payment_wallet_id: receivePayCf ? receiveWalletId || defaultWalletId : null,
        paid_at: TODAY(),
        items: receiveItems.map((it) => ({
          id: it.id,
          variant_id: it.variant_id,
          qty_good: Math.max(0, Math.round(Number(it.qty_good) || 0)),
          qty_reject: Math.max(0, Math.round(Number(it.qty_reject) || 0)),
        })),
      })
      toast.success(
        `QC tersimpan! +${res.syncedPcs} pcs Grade A${res.syncedRejectPcs > 0 ? ` & +${res.syncedRejectPcs} pcs Reject (Grade B)` : ''}. HPP Grade A: ${formatIdr(res.hppPerPcs)}/pcs`
      )
      setReceivingBatch(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan penerimaan batch')
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <AdminPageHeader title="Produksi & Kain" subtitle="Memuat gudang kain, vendor makloon, dan batch produksi..." />
        <div className="h-40 rounded-2xl bg-neutral-100 animate-pulse" />
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="space-y-4">
        <AdminPageHeader title="Produksi & Kain" subtitle="Kain (Meter/Yard/Kg) → Makloon Multi-SKU → Baju Jadi" />
        <div className="p-6 rounded-2xl border border-amber-200 bg-amber-50 text-amber-900 space-y-3">
          <p className="text-sm font-semibold">Database Mini-ERP Belum Siap</p>
          <p className="text-xs">{error instanceof Error ? error.message : 'Gagal memuat data produksi.'}</p>
          <Button size="sm" variant="outline" onClick={() => refetch()}>
            Muat Ulang
          </Button>
        </div>
      </div>
    )
  }

  const totalFabricMetersAvailable = fabrics.reduce((a, f) => a + f.remaining_meters, 0)
  const totalFabricValue = fabrics.reduce((a, f) => a + Math.round(f.remaining_meters * f.cost_per_meter), 0)
  const totalVendorDeposit = vendors.reduce((a, v) => a + v.deposit_balance, 0)

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Produksi & Kain"
        subtitle="Konversi Meter/Yard/Kg otomatis, 1 roll kain → multi varian (SKU+Warna+Ukuran), pelunasan langsung & deposit Rp1 jt mengendap"
      >
        <Button size="sm" variant="outline" onClick={() => refetch()}>
          <HandDrawnIcon name="refresh" size={14} className="mr-1.5" />
          Refresh
        </Button>
      </AdminPageHeader>

      {/* SUMMARY KPI CARDS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-neutral-200 bg-white p-4">
          <p className="text-[10px] uppercase tracking-wider text-neutral-500">Sisa Stok Kain</p>
          <p className="text-lg font-heading font-bold text-brand-plum mt-1">
            {totalFabricMetersAvailable.toFixed(1)} m
          </p>
          <p className="text-[11px] text-neutral-500">{formatIdr(totalFabricValue)}</p>
        </div>
        <div className="rounded-2xl border border-neutral-200 bg-white p-4">
          <p className="text-[10px] uppercase tracking-wider text-neutral-500">Batch Aktif</p>
          <p className="text-lg font-heading font-bold text-brand-plum mt-1">
            {batches.filter((b) => b.status !== 'completed' && b.status !== 'cancelled').length}
          </p>
          <p className="text-[11px] text-neutral-500">Total {batches.length} batch</p>
        </div>
        <div className="rounded-2xl border border-neutral-200 bg-white p-4">
          <p className="text-[10px] uppercase tracking-wider text-neutral-500">Deposit Makloon</p>
          <p className="text-lg font-heading font-bold text-brand-plum mt-1">
            {formatIdr(totalVendorDeposit)}
          </p>
          <p className="text-[11px] text-neutral-500">{vendors.length} vendor aktif</p>
        </div>
        <div className="rounded-2xl border border-neutral-200 bg-white p-4">
          <p className="text-[10px] uppercase tracking-wider text-neutral-500">Varian Siap Produksi</p>
          <p className="text-lg font-heading font-bold text-brand-plum mt-1">{variants.length}</p>
          <p className="text-[11px] text-neutral-500">Sync ke Katalog Website</p>
        </div>
      </div>

      {/* TABS */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {(
          [
            { id: 'batches', label: '1. Batch Makloon (Multi-SKU)' },
            { id: 'fabrics', label: '2. Gudang Kain (Meter/Yard/Kg)' },
            { id: 'vendors', label: '3. Vendor & Deposit Rp1 Jt' },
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

      {/* TAB 1: BATCH MAKLOON */}
      {activeTab === 'batches' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Create Batch Form */}
          <section className="lg:col-span-5 rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-4">
            <div>
              <h3 className="text-sm font-heading uppercase tracking-wider font-semibold text-brand-plum">
                Buat Batch Makloon Baru
              </h3>
              <p className="text-xs text-neutral-500">
                1 roll kain bisa dibagi menjadi beberapa produk, warna, dan ukuran sekaligus.
              </p>
            </div>

            <form onSubmit={handleCreateBatch} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                    Vendor Makloon
                  </label>
                  <select
                    value={batchVendorId || vendors[0]?.id || ''}
                    onChange={(e) => setBatchVendorId(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs bg-white"
                  >
                    {vendors.length === 0 ? (
                      <option value="">-- Tambah vendor dulu di Tab 3 --</option>
                    ) : (
                      vendors.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name} (Deposit: {formatIdr(v.deposit_balance)})
                        </option>
                      ))
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Tgl Kirim Kain</label>
                  <input
                    type="date"
                    value={batchSentAt}
                    onChange={(e) => setBatchSentAt(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Target Selesai</label>
                  <input
                    type="date"
                    value={batchExpectedDone}
                    onChange={(e) => setBatchExpectedDone(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              {/* Roll Kain yang Dipakai */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-brand-plum">
                    A. Pilih Roll Kain
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setBatchFabrics((prev) => [...prev, { fabric_roll_id: '', meters_used: '' }])
                    }
                    className="text-[11px] font-semibold text-brand-plum hover:underline cursor-pointer"
                  >
                    + Tambah Roll
                  </button>
                </div>
                {batchFabrics.map((bf, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <select
                      value={bf.fabric_roll_id}
                      onChange={(e) => {
                        const val = e.target.value
                        const found = fabrics.find((f) => f.id === val)
                        setBatchFabrics((prev) =>
                          prev.map((row, i) =>
                            i === idx
                              ? {
                                  ...row,
                                  fabric_roll_id: val,
                                  meters_used: row.meters_used || (found ? String(found.remaining_meters) : ''),
                                }
                              : row
                          )
                        )
                      }}
                      className="col-span-7 rounded-lg border border-neutral-300 px-2 py-2 text-xs bg-white"
                    >
                      <option value="">-- Pilih Roll Kain --</option>
                      {fabrics
                        .filter((f) => f.remaining_meters > 0)
                        .map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.fabric_type} {f.color_name} (Sisa {f.remaining_meters}m)
                          </option>
                        ))}
                    </select>
                    <input
                      type="number"
                      step="0.1"
                      min={0}
                      placeholder="Meter"
                      value={bf.meters_used}
                      onChange={(e) =>
                        setBatchFabrics((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, meters_used: e.target.value } : row))
                        )
                      }
                      className="col-span-4 rounded-lg border border-neutral-300 px-2 py-2 text-xs"
                    />
                    {batchFabrics.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setBatchFabrics((prev) => prev.filter((_, i) => i !== idx))}
                        className="col-span-1 text-neutral-400 hover:text-red-600 cursor-pointer"
                      >
                        <HandDrawnIcon name="close" size={14} />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {/* Multi-SKU Target Items */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-brand-plum">
                    B. Bagi ke Varian Baju (Multi-SKU)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setBatchItems((prev) => [
                        ...prev,
                        { variant_id: '', consumption_m_per_pcs: '1.5', qty_target: '' },
                      ])
                    }
                    className="text-[11px] font-semibold text-brand-plum hover:underline cursor-pointer"
                  >
                    + Tambah Varian
                  </button>
                </div>

                {batchItems.map((bi, idx) => (
                  <div key={idx} className="rounded-xl bg-neutral-50 border border-neutral-200 p-2.5 space-y-2">
                    <div className="flex items-center gap-2">
                      <select
                        value={bi.variant_id}
                        onChange={(e) => {
                          const val = e.target.value
                          const v = variants.find((x) => x.id === val)
                          setBatchItems((prev) =>
                            prev.map((row, i) =>
                              i === idx
                                ? {
                                    ...row,
                                    variant_id: val,
                                    consumption_m_per_pcs: v ? String(v.fabric_consumption_m) : row.consumption_m_per_pcs,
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
                            [{v.sku}] {v.product_name} — {v.variant_name} (Stok: {v.stock})
                          </option>
                        ))}
                      </select>
                      {batchItems.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setBatchItems((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-neutral-400 hover:text-red-600 cursor-pointer"
                        >
                          <HandDrawnIcon name="trash" size={14} />
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] text-neutral-500">Konsumsi (m/pcs)</label>
                        <input
                          type="number"
                          step="0.05"
                          min={0.1}
                          value={bi.consumption_m_per_pcs}
                          onChange={(e) =>
                            setBatchItems((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, consumption_m_per_pcs: e.target.value } : row
                              )
                            )
                          }
                          className="w-full rounded-lg border border-neutral-300 px-2 py-1.5 text-xs bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-neutral-500">
                          Target Pcs{' '}
                          {batchMetersRemaining > 0 && Number(bi.consumption_m_per_pcs) > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                const est = calculateExpectedPcs(
                                  Math.max(0, batchMetersRemaining + (Number(bi.qty_target) || 0) * Number(bi.consumption_m_per_pcs)),
                                  Number(bi.consumption_m_per_pcs)
                                )
                                setBatchItems((prev) =>
                                  prev.map((row, i) => (i === idx ? { ...row, qty_target: String(est) } : row))
                                )
                              }}
                              className="text-brand-plum underline ml-1 cursor-pointer"
                            >
                              (Auto isi)
                            </button>
                          )}
                        </label>
                        <input
                          type="number"
                          min={1}
                          placeholder="cth: 30"
                          value={bi.qty_target}
                          onChange={(e) =>
                            setBatchItems((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, qty_target: e.target.value } : row))
                            )
                          }
                          className="w-full rounded-lg border border-neutral-300 px-2 py-1.5 text-xs bg-white"
                        />
                      </div>
                    </div>
                  </div>
                ))}

                {/* Live meter budget readout */}
                <div
                  className={`rounded-xl p-3 text-xs border ${
                    batchMetersRemaining < 0
                      ? 'bg-red-50 border-red-200 text-red-700'
                      : 'bg-brand-cream/60 border-brand-plum/15 text-brand-plum'
                  }`}
                >
                  <div className="flex justify-between">
                    <span>Kain dipilih: <strong>{batchTotalMetersSelected.toFixed(2)} m</strong></span>
                    <span>Kebutuhan target: <strong>{batchTotalMetersPlanned.toFixed(2)} m</strong></span>
                  </div>
                  <p className="text-[11px] mt-1">
                    {batchMetersRemaining < 0
                      ? `Perhatian: Kebutuhan kain melebihi roll dipilih sebesar ${Math.abs(batchMetersRemaining)} m.`
                      : `Estimasi sisa / buffer kain: ${batchMetersRemaining} m.`}
                  </p>
                </div>
              </div>

              {primaryLoan && (
                <label className="flex items-center gap-2 text-xs text-brand-plum cursor-pointer">
                  <input
                    type="checkbox"
                    checked={batchLinkLoan}
                    onChange={(e) => setBatchLinkLoan(e.target.checked)}
                  />
                  <span>Tautkan biaya makloon batch ini ke pos Modal Ayah</span>
                </label>
              )}

              <input
                type="text"
                value={batchNotes}
                onChange={(e) => setBatchNotes(e.target.value)}
                placeholder="Catatan pola / jahitan (opsional)"
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
              />

              <Button type="submit" variant="cta" className="w-full" isLoading={createBatch.isPending}>
                Kirim Kain & Buat Batch Makloon
              </Button>
            </form>
          </section>

          {/* Batch List */}
          <section className="lg:col-span-7 space-y-3">
            {batches.length === 0 ? (
              <div className="rounded-2xl border border-neutral-200 bg-white p-8 text-center text-xs text-neutral-500">
                Belum ada batch produksi. Tambahkan roll kain (Tab 2) dan vendor (Tab 3), lalu buat batch di sebelah kiri.
              </div>
            ) : (
              batches.map((b) => {
                const totalTarget = b.items.reduce((a, i) => a + i.qty_target, 0)
                const totalGood = b.items.reduce((a, i) => a + i.qty_good, 0)
                const totalReject = b.items.reduce((a, i) => a + i.qty_reject, 0)
                const missing = totalTarget - (totalGood + totalReject)
                const hasWarning = b.status === 'completed' && missing > 0
                return (
                  <div
                    key={b.id}
                    className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-brand-plum">{b.batch_code}</span>
                          <span
                            className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full ${
                              b.status === 'completed'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {b.status}
                          </span>
                          {b.is_paid && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-sky-50 text-sky-700">
                              Lunas
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-neutral-600 mt-0.5">
                          Vendor: <strong>{b.vendor_name}</strong> • Kirim: {b.sent_at}
                        </p>
                      </div>
                      <Button size="sm" variant="secondary" onClick={() => openReceiveModal(b)}>
                        Terima Hasil / QC
                      </Button>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs bg-neutral-50 rounded-xl p-3">
                      <div>
                        <p className="text-[10px] text-neutral-500">Kain Terpakai</p>
                        <p className="font-semibold text-brand-plum">
                          {b.total_fabric_meters} m ({formatIdr(b.total_fabric_cost)})
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-neutral-500">Target vs Hasil</p>
                        <p className="font-semibold text-brand-plum">
                          {totalGood} Bagus / {totalReject} Rijek (Target {totalTarget})
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-neutral-500">Ongkos Makloon</p>
                        <p className="font-semibold text-brand-plum">{formatIdr(b.tailoring_fee_total)}</p>
                      </div>
                    </div>

                    {hasWarning && (
                      <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-900 flex items-center gap-2">
                        <HandDrawnIcon name="alert-triangle" size={14} />
                        <span>
                          Selisih {missing} pcs lebih sedikit dari target ({totalTarget} pcs). Cek sisa potongan kain dengan vendor.
                        </span>
                      </div>
                    )}

                    <div className="divide-y divide-neutral-100 text-xs">
                      {b.items.map((it) => (
                        <div key={it.id} className="py-1.5 flex items-center justify-between gap-2">
                          <span className="text-neutral-700">
                            <strong className="text-brand-plum">[{it.sku}]</strong> {it.product_name} — {it.variant_name}
                          </span>
                          <span className="text-[11px] text-neutral-600 whitespace-nowrap">
                            Target {it.qty_target} • Jadi {it.qty_good}
                            {it.hpp_actual_per_pcs > 0 ? ` • HPP ${formatIdr(it.hpp_actual_per_pcs)}` : ''}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )
              })
            )}
          </section>
        </div>
      )}

      {/* TAB 2: GUDANG KAIN */}
      {activeTab === 'fabrics' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-5 rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-4">
            <div>
              <h3 className="text-sm font-heading uppercase tracking-wider font-semibold text-brand-plum">
                Beli Kain (Satuan Campuran)
              </h3>
              <p className="text-xs text-neutral-500">
                Mendukung Meter, Yard (otomatis × 0,9144), dan Kg (konversi ke meter sesuai jenis kain).
              </p>
            </div>
            <form onSubmit={handleCreateFabric} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Tanggal Beli</label>
                  <input
                    type="date"
                    value={purchasedAt}
                    onChange={(e) => setPurchasedAt(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Supplier</label>
                  <input
                    type="text"
                    required
                    value={supplierName}
                    onChange={(e) => setSupplierName(e.target.value)}
                    placeholder="cth: Toko Kain Tamim"
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Jenis Kain</label>
                  <input
                    type="text"
                    required
                    value={fabricType}
                    onChange={(e) => setFabricType(e.target.value)}
                    placeholder="cth: Cotton Toyobo / Linen"
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Warna</label>
                  <input
                    type="text"
                    required
                    value={colorName}
                    onChange={(e) => setColorName(e.target.value)}
                    placeholder="cth: Milky Choco"
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Satuan Beli</label>
                  <select
                    value={purchaseUnit}
                    onChange={(e) => setPurchaseUnit(e.target.value as FabricPurchaseUnit)}
                    className="w-full rounded-xl border border-neutral-300 px-2.5 py-2 text-xs bg-white"
                  >
                    <option value="yard">Yard</option>
                    <option value="meter">Meter</option>
                    <option value="kg">Kilogram (Kg)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Jumlah</label>
                  <input
                    type="number"
                    step="0.1"
                    min={0.1}
                    required
                    value={purchaseQty}
                    onChange={(e) => setPurchaseQty(e.target.value)}
                    placeholder="cth: 100"
                    className="w-full rounded-xl border border-neutral-300 px-2.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Total Harga (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={fabricCost}
                    onChange={(e) => setFabricCost(e.target.value)}
                    placeholder="3500000"
                    className="w-full rounded-xl border border-neutral-300 px-2.5 py-2 text-xs"
                  />
                </div>
              </div>

              {purchaseUnit === 'kg' && (
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                    Rasio Meter per Kg (default 4.5 m/kg)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min={0.5}
                    value={metersPerKg}
                    onChange={(e) => setMetersPerKg(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
                  />
                </div>
              )}

              <div className="rounded-xl bg-brand-cream/70 border border-brand-plum/15 p-3 text-xs flex justify-between">
                <span>Hasil Konversi: <strong>{previewMeters} meter</strong></span>
                <span>Harga/meter: <strong>{formatIdr(previewCostPerM)}</strong></span>
              </div>

              <div className="space-y-2">
                <label className="flex items-center gap-2 text-xs text-brand-plum cursor-pointer">
                  <input
                    type="checkbox"
                    checked={fabricRecordCf}
                    onChange={(e) => setFabricRecordCf(e.target.checked)}
                  />
                  <span>Otomatis potong saldo dompet (Cashflow Keluar)</span>
                </label>
                {fabricRecordCf && (
                  <select
                    value={fabricWalletId || defaultWalletId}
                    onChange={(e) => setFabricWalletId(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs bg-white"
                  >
                    {wallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        Bayar dari: {w.name}
                      </option>
                    ))}
                  </select>
                )}
                {primaryLoan && (
                  <label className="flex items-center gap-2 text-xs text-brand-plum cursor-pointer">
                    <input
                      type="checkbox"
                      checked={fabricLinkLoan}
                      onChange={(e) => setFabricLinkLoan(e.target.checked)}
                    />
                    <span>Hitung sebagai serapan pos Kain Modal Ayah (Rp45 jt)</span>
                  </label>
                )}
              </div>

              <Button type="submit" variant="cta" className="w-full" isLoading={createFabric.isPending}>
                Simpan Stok Kain
              </Button>
            </form>
          </section>

          <section className="lg:col-span-7 rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-3">
            <h3 className="text-sm font-heading uppercase tracking-wider font-semibold text-brand-plum">
              Daftar Roll Kain ({fabrics.length})
            </h3>
            {fabrics.length === 0 ? (
              <p className="text-xs text-neutral-500 py-8 text-center">Belum ada stok kain tercatat.</p>
            ) : (
              <div className="space-y-2.5">
                {fabrics.map((f) => (
                  <div
                    key={f.id}
                    className="rounded-xl border border-neutral-200 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                  >
                    <div>
                      <p className="text-xs font-bold text-brand-plum">
                        {f.roll_code} — {f.fabric_type} ({f.color_name})
                      </p>
                      <p className="text-[11px] text-neutral-500">
                        {f.supplier_name} • Beli {f.purchase_qty} {f.purchase_unit} → {f.total_meters} m •{' '}
                        {formatIdr(f.cost_per_meter)}/m
                      </p>
                    </div>
                    <div className="text-left sm:text-right">
                      <span
                        className={`inline-block text-xs font-bold px-2.5 py-1 rounded-full ${
                          f.remaining_meters > 0
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-neutral-100 text-neutral-500'
                        }`}
                      >
                        Sisa {f.remaining_meters} m
                      </span>
                      <p className="text-[10px] text-neutral-500 mt-0.5">
                        Nilai sisa: {formatIdr(Math.round(f.remaining_meters * f.cost_per_meter))}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: VENDOR MAKLOON */}
      {activeTab === 'vendors' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-5 rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-4">
            <div>
              <h3 className="text-sm font-heading uppercase tracking-wider font-semibold text-brand-plum">
                Tambah Vendor Makloon
              </h3>
              <p className="text-xs text-neutral-500">
                Catat deposit mengendap (default Rp1.000.000) sebagai aset & tarif jahit rata-rata per pcs.
              </p>
            </div>
            <form onSubmit={handleCreateVendor} className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Nama Vendor / Konveksi</label>
                <input
                  type="text"
                  required
                  value={vendorName}
                  onChange={(e) => setVendorName(e.target.value)}
                  placeholder="cth: Makloon Bu Sari Bandung"
                  className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">No. WA / Telp</label>
                  <input
                    type="text"
                    value={vendorPhone}
                    onChange={(e) => setVendorPhone(e.target.value)}
                    placeholder="08..."
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Tarif Jahit/Pcs (Rp)</label>
                  <input
                    type="number"
                    value={vendorFee}
                    onChange={(e) => setVendorFee(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                  Deposit Mengendap (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  value={vendorDeposit}
                  onChange={(e) => setVendorDeposit(e.target.value)}
                  className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Alamat</label>
                <input
                  type="text"
                  value={vendorAddress}
                  onChange={(e) => setVendorAddress(e.target.value)}
                  placeholder="Alamat konveksi (opsional)"
                  className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-brand-plum cursor-pointer">
                <input
                  type="checkbox"
                  checked={vendorRecordDepositCf}
                  onChange={(e) => setVendorRecordDepositCf(e.target.checked)}
                />
                <span>Catat deposit ini keluar dari kas (pos Deposit Makloon Modal Ayah)</span>
              </label>
              {vendorRecordDepositCf && (
                <select
                  value={vendorWalletId || defaultWalletId}
                  onChange={(e) => setVendorWalletId(e.target.value)}
                  className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs bg-white"
                >
                  {wallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      Bayar deposit dari: {w.name}
                    </option>
                  ))}
                </select>
              )}
              <Button type="submit" variant="cta" className="w-full" isLoading={createVendor.isPending}>
                Simpan Vendor Makloon
              </Button>
            </form>
          </section>

          <section className="lg:col-span-7 rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-3">
            <h3 className="text-sm font-heading uppercase tracking-wider font-semibold text-brand-plum">
              Daftar Vendor Makloon ({vendors.length})
            </h3>
            {vendors.length === 0 ? (
              <p className="text-xs text-neutral-500 py-8 text-center">Belum ada vendor makloon terdaftar.</p>
            ) : (
              <div className="space-y-2.5">
                {vendors.map((v) => (
                  <div
                    key={v.id}
                    className="rounded-xl border border-neutral-200 p-4 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-xs font-bold text-brand-plum">{v.name}</p>
                      <p className="text-[11px] text-neutral-500">
                        {v.phone || 'Tanpa nomor'} • Default ongkos: {formatIdr(v.default_fee_per_pcs)}/pcs
                      </p>
                      {v.address && <p className="text-[11px] text-neutral-400 mt-0.5">{v.address}</p>}
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[10px] uppercase tracking-wider text-neutral-500">Deposit Mengendap</p>
                      <p className="text-sm font-bold text-emerald-700">{formatIdr(v.deposit_balance)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* MODAL TERIMA HASIL JADI & QC */}
      {receivingBatch && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-xl rounded-2xl bg-white p-5 md:p-6 shadow-xl space-y-4 my-auto max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-heading font-semibold text-brand-plum">
                  Terima Hasil Jadi & QC — {receivingBatch.batch_code}
                </h3>
                <p className="text-xs text-neutral-500">
                  Vendor: {receivingBatch.vendor_name} • Nilai Kain: {formatIdr(receivingBatch.total_fabric_cost)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReceivingBatch(null)}
                className="text-neutral-400 hover:text-brand-plum p-1 cursor-pointer"
              >
                <HandDrawnIcon name="close" size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmitReceive} className="space-y-4">
              <div className="space-y-2.5">
                {receiveItems.map((it, idx) => (
                  <div key={it.id} className="rounded-xl border border-neutral-200 p-3 space-y-2">
                    <p className="text-xs font-semibold text-brand-plum">{it.label}</p>
                    <p className="text-[11px] text-neutral-500">
                      Target: {it.target} pcs • Sudah masuk stok: {it.synced} pcs
                    </p>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[10px] text-neutral-600">Qty Bagus (Total Kumulatif)</label>
                        <input
                          type="number"
                          min={0}
                          value={it.qty_good}
                          onChange={(e) =>
                            setReceiveItems((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, qty_good: e.target.value } : row))
                            )
                          }
                          className="w-full rounded-lg border border-neutral-300 px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-neutral-600">Qty Rijek</label>
                        <input
                          type="number"
                          min={0}
                          value={it.qty_reject}
                          onChange={(e) =>
                            setReceiveItems((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, qty_reject: e.target.value } : row))
                            )
                          }
                          className="w-full rounded-lg border border-neutral-300 px-2.5 py-1.5 text-xs"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Status Batch</label>
                  <select
                    value={receiveStatus}
                    onChange={(e) =>
                      setReceiveStatus(e.target.value as Exclude<BatchStatus, 'planned' | 'cancelled'>)
                    }
                    className="w-full rounded-xl border border-neutral-300 px-2.5 py-2 text-xs bg-white"
                  >
                    <option value="sewing">Sewing (Parsial)</option>
                    <option value="qc">QC</option>
                    <option value="completed">Selesai (Completed)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                    Total Ongkos Makloon (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={receiveTailorFee}
                    onChange={(e) => setReceiveTailorFee(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-2.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                    Est. Aksesoris/Packing (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={receiveAccFee}
                    onChange={(e) => setReceiveAccFee(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-2.5 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="rounded-xl bg-brand-cream/60 border border-brand-plum/15 p-3 space-y-2 text-xs">
                <label className="flex items-center gap-2 text-brand-plum cursor-pointer">
                  <input
                    type="checkbox"
                    checked={receiveSyncStock}
                    onChange={(e) => setReceiveSyncStock(e.target.checked)}
                  />
                  <span>
                    Otomatis masukkan <strong>Qty Bagus → Stok Jualan (Grade A)</strong> &amp;{' '}
                    <strong>Qty Rijek → Stok Reject (Grade B)</strong>
                  </span>
                </label>
                {!receivingBatch.is_paid && (
                  <>
                    <label className="flex items-center gap-2 text-brand-plum cursor-pointer">
                      <input
                        type="checkbox"
                        checked={receivePayCf}
                        onChange={(e) => setReceivePayCf(e.target.checked)}
                      />
                      <span>Bayar lunas makloon sekarang (deposit Rp1 jt tetap mengendap)</span>
                    </label>
                    {receivePayCf && (
                      <select
                        value={receiveWalletId || defaultWalletId}
                        onChange={(e) => setReceiveWalletId(e.target.value)}
                        className="w-full rounded-lg border border-neutral-300 px-2.5 py-1.5 text-xs bg-white"
                      >
                        {wallets.map((w) => (
                          <option key={w.id} value={w.id}>
                            Bayar dari: {w.name}
                          </option>
                        ))}
                      </select>
                    )}
                  </>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setReceivingBatch(null)}>
                  Batal
                </Button>
                <Button type="submit" variant="cta" size="sm" isLoading={receiveBatch.isPending}>
                  Simpan QC & Update Stok
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
