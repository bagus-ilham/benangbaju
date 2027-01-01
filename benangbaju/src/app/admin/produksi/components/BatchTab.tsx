'use client'

import React, { useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { AdminSearchInput } from '@/shared/components/AdminSearchInput'
import { Button } from '@/shared/components/Button'
import { ErpVariantCombobox } from '@/shared/components/ErpVariantCombobox'
import { HandDrawnIcon } from '@/shared/components/HandDrawnIcon'
import { Pagination } from '@/shared/components/Pagination'
import { SearchableSelect, type SearchableOption } from '@/shared/components/SearchableSelect'
import { useClientPagination } from '@/shared/hooks/useClientPagination'
import {
  useCreateProductionBatch,
  useDeleteProductionBatch,
  useUpdateProductionBatch,
} from '@/modules/erp/hooks'
import { calculateExpectedPcs, formatIdr, getTodayWib } from '@/modules/erp/utils'
import type {
  ErpVariantOption,
  FabricRoll,
  InvestorLoan,
  ProductionBatch,
  TailorVendor,
} from '@/modules/erp/types'

interface DraftBatchFabric {
  fabric_roll_id: string
  meters_used: string
}

interface DraftBatchItem {
  id?: string
  variant_id: string
  consumption_m_per_pcs: string
  qty_target: string
  unit_tailoring_fee: string
}

interface BatchTabProps {
  fabrics: FabricRoll[]
  vendors: TailorVendor[]
  variants: ErpVariantOption[]
  batches: ProductionBatch[]
  primaryLoan: InvestorLoan | null
  onOpenReceiveModal: (batch: ProductionBatch) => void
}

export function BatchTab({
  fabrics,
  vendors,
  variants,
  batches,
  primaryLoan,
  onOpenReceiveModal,
}: BatchTabProps): React.JSX.Element {
  const createBatch = useCreateProductionBatch()
  const updateBatch = useUpdateProductionBatch()
  const deleteBatch = useDeleteProductionBatch()

  const activeVendors = useMemo(() => vendors.filter((v) => v.is_active), [vendors])

  const [batchVendorId, setBatchVendorId] = useState('')
  const [batchSentAt, setBatchSentAt] = useState(getTodayWib)
  const [batchExpectedDone, setBatchExpectedDone] = useState('')
  const [batchLinkLoan, setBatchLinkLoan] = useState(true)
  const [batchNotes, setBatchNotes] = useState('')
  const [batchFabrics, setBatchFabrics] = useState<DraftBatchFabric[]>([
    { fabric_roll_id: '', meters_used: '' },
  ])

  const selectedVendor = useMemo(
    () => activeVendors.find((v) => v.id === (batchVendorId || activeVendors[0]?.id)),
    [activeVendors, batchVendorId]
  )
  const vendorDefaultFee = selectedVendor?.default_fee_per_pcs || 30000

  const [batchItems, setBatchItems] = useState<DraftBatchItem[]>([
    {
      variant_id: '',
      consumption_m_per_pcs: '1.5',
      qty_target: '',
      unit_tailoring_fee: String(vendorDefaultFee),
    },
  ])

  // Search & Filter for Batch List
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'in_progress' | 'completed'>('all')

  // Edit Batch Modal state
  const [editingBatch, setEditingBatch] = useState<ProductionBatch | null>(null)
  const [editVendorId, setEditVendorId] = useState('')
  const [editSentAt, setEditSentAt] = useState('')
  const [editExpectedDone, setEditExpectedDone] = useState('')
  const [editNotes, setEditNotes] = useState('')
  const [editFabrics, setEditFabrics] = useState<DraftBatchFabric[]>([])
  const [editItems, setEditItems] = useState<DraftBatchItem[]>([])

  const availableFabricOptions = useMemo<SearchableOption[]>(
    () =>
      fabrics
        .filter((f) => f.remaining_meters > 0)
        .map((f) => ({
          value: f.id,
          label: `${f.fabric_type} (${f.color_name})`,
          sublabel: `${f.roll_code} • ${f.supplier_name} • ${formatIdr(f.cost_per_meter)}/m`,
          badge: `Sisa ${f.remaining_meters}m`,
          keywords: `${f.roll_code} ${f.fabric_type} ${f.color_name} ${f.supplier_name}`,
        })),
    [fabrics]
  )

  const allFabricOptions = useMemo<SearchableOption[]>(
    () =>
      fabrics.map((f) => ({
        value: f.id,
        label: `${f.fabric_type} (${f.color_name})`,
        sublabel: `${f.roll_code} • ${f.supplier_name}`,
        badge: `Sisa ${f.remaining_meters}m`,
        keywords: `${f.roll_code} ${f.fabric_type} ${f.color_name} ${f.supplier_name}`,
      })),
    [fabrics]
  )

  const filteredBatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return batches.filter((b) => {
      if (statusFilter === 'completed' && b.status !== 'completed') return false
      if (statusFilter === 'in_progress' && b.status === 'completed') return false
      if (q) {
        const itemText = b.items.map((i) => `${i.sku || ''} ${i.product_name || ''} ${i.variant_name || ''}`).join(' ')
        const hay = `${b.batch_code} ${b.vendor_name || ''} ${b.sent_at} ${b.notes || ''} ${itemText}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [batches, searchQuery, statusFilter])

  const pagination = useClientPagination(filteredBatches, { initialPageSize: 10 })

  const batchTotalMetersSelected = batchFabrics.reduce(
    (acc, bf) => acc + (Number(bf.meters_used) || 0),
    0
  )
  const batchTotalMetersPlanned = batchItems.reduce(
    (acc, bi) => acc + (Number(bi.consumption_m_per_pcs) || 0) * (Number(bi.qty_target) || 0),
    0
  )
  const batchMetersRemaining = Number((batchTotalMetersSelected - batchTotalMetersPlanned).toFixed(2))
  const batchEstimatedTailorTotal = batchItems.reduce(
    (acc, bi) =>
      acc +
      Math.max(0, Math.round(Number(bi.qty_target) || 0)) *
        Math.max(0, Math.round(Number(bi.unit_tailoring_fee) || 0)),
    0
  )

  const handleVendorChange = (nextVendorId: string) => {
    setBatchVendorId(nextVendorId)
    const nextVendor = vendors.find((v) => v.id === nextVendorId)
    const nextDefaultFee = nextVendor?.default_fee_per_pcs || 30000
    setBatchItems((prev) =>
      prev.map((row) => {
        const v = variants.find((x) => x.id === row.variant_id)
        if (v && v.tailoring_cost > 0) return row
        return { ...row, unit_tailoring_fee: String(nextDefaultFee) }
      })
    )
  }

  const openEditBatchModal = (b: ProductionBatch) => {
    setEditingBatch(b)
    setEditVendorId(b.vendor_id)
    setEditSentAt(b.sent_at)
    setEditExpectedDone(b.expected_done_at || '')
    setEditNotes(b.notes || '')
    setEditFabrics(
      b.fabrics.length > 0
        ? b.fabrics.map((f) => ({ fabric_roll_id: f.fabric_roll_id, meters_used: String(f.meters_used) }))
        : [{ fabric_roll_id: '', meters_used: '' }]
    )
    setEditItems(
      b.items.map((it) => ({
        id: it.id,
        variant_id: it.variant_id,
        consumption_m_per_pcs: String(it.consumption_m_per_pcs),
        qty_target: String(it.qty_target),
        unit_tailoring_fee: String(it.unit_tailoring_fee),
      }))
    )
  }

  const handleSaveEditBatch = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingBatch) return
    const validFabrics = editFabrics
      .filter((f) => f.fabric_roll_id && Number(f.meters_used) > 0)
      .map((f) => ({ fabric_roll_id: f.fabric_roll_id, meters_used: Number(f.meters_used) }))
    const validItems = editItems
      .filter((i) => i.variant_id && Number(i.qty_target) > 0 && Number(i.consumption_m_per_pcs) > 0)
      .map((i) => ({
        ...(i.id ? { id: i.id } : {}),
        variant_id: i.variant_id,
        consumption_m_per_pcs: Number(i.consumption_m_per_pcs),
        qty_target: Math.round(Number(i.qty_target)),
        unit_tailoring_fee: Math.max(0, Math.round(Number(i.unit_tailoring_fee) || 0)),
      }))
    if (validFabrics.length === 0 || validItems.length === 0) {
      toast.error('Pastikan minimal 1 roll kain dan 1 varian target terisi')
      return
    }
    try {
      await updateBatch.mutateAsync({
        id: editingBatch.id,
        vendor_id: editVendorId,
        sent_at: editSentAt,
        expected_done_at: editExpectedDone || null,
        loan_id: editingBatch.loan_id,
        notes: editNotes || null,
        fabrics: validFabrics,
        items: validItems,
      })
      toast.success(`Batch ${editingBatch.batch_code} berhasil diperbarui`)
      setEditingBatch(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memperbarui batch produksi')
    }
  }

  const handleDeleteBatch = async (b: ProductionBatch) => {
    if (
      !window.confirm(
        `Hapus & batalkan batch ${b.batch_code}? Meter kain (${b.total_fabric_meters}m) akan dikembalikan ke stok roll kain, stok hasil QC yang sudah masuk akan dikurangi kembali, dan catatan kas pelunasan makloon (jika ada) akan dihapus.`
      )
    ) {
      return
    }
    try {
      await deleteBatch.mutateAsync(b.id)
      toast.success(`Batch ${b.batch_code} dibatalkan & seluruh stok/kain dikembalikan`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menghapus batch produksi')
    }
  }

  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault()
    const vId = batchVendorId || activeVendors[0]?.id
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
        unit_tailoring_fee: Math.max(0, Math.round(Number(i.unit_tailoring_fee) || 0)),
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
      setBatchItems([
        {
          variant_id: '',
          consumption_m_per_pcs: '1.5',
          qty_target: '',
          unit_tailoring_fee: String(vendorDefaultFee),
        },
      ])
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal membuat batch produksi')
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Create Batch Form */}
      <section className="lg:col-span-5 rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-4">
        <div>
          <h3 className="text-sm font-heading uppercase tracking-wider font-semibold text-brand-plum">
            Buat Batch Makloon Baru
          </h3>
          <p className="text-xs text-neutral-500">
            1 roll kain bisa dibagi ke beberapa model sekaligus dengan <strong>ongkos jahit berbeda per model</strong>.
          </p>
        </div>

        <form onSubmit={handleCreateBatch} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                Vendor Makloon
              </label>
              <select
                value={batchVendorId || activeVendors[0]?.id || ''}
                onChange={(e) => handleVendorChange(e.target.value)}
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs bg-white"
              >
                {activeVendors.length === 0 ? (
                  <option value="">-- Tambah vendor dulu di Tab 3 --</option>
                ) : (
                  activeVendors.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} (Default {formatIdr(v.default_fee_per_pcs)}/pcs • Deposit: {formatIdr(v.deposit_balance)})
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
                <div className="col-span-7">
                  <SearchableSelect
                    options={availableFabricOptions}
                    value={bf.fabric_roll_id}
                    onChange={(val) => {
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
                    placeholder="Cari roll kain..."
                    searchPlaceholder="Ketik jenis kain / warna / kode..."
                  />
                </div>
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

          {/* Multi-SKU Target Items with Variable Unit Tailoring Fee */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-brand-plum">
                B. Bagi ke Varian &amp; Ongkos Jahit / Model
              </span>
              <button
                type="button"
                onClick={() =>
                  setBatchItems((prev) => [
                    ...prev,
                    {
                      variant_id: '',
                      consumption_m_per_pcs: '1.5',
                      qty_target: '',
                      unit_tailoring_fee: String(vendorDefaultFee),
                    },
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
                  <div className="flex-1 min-w-0">
                    <ErpVariantCombobox
                      variants={variants}
                      value={bi.variant_id}
                      onChange={(val, v) => {
                        setBatchItems((prev) =>
                          prev.map((row, i) =>
                            i === idx
                              ? {
                                  ...row,
                                  variant_id: val,
                                  consumption_m_per_pcs: v
                                    ? String(v.fabric_consumption_m)
                                    : row.consumption_m_per_pcs,
                                  unit_tailoring_fee:
                                    v && v.tailoring_cost > 0
                                      ? String(v.tailoring_cost)
                                      : String(vendorDefaultFee),
                                }
                              : row
                          )
                        )
                      }}
                      placeholder="Cari SKU, nama baju, warna, ukuran..."
                    />
                  </div>
                  {batchItems.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setBatchItems((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-neutral-400 hover:text-red-600 cursor-pointer shrink-0"
                    >
                      <HandDrawnIcon name="trash" size={14} />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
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
                              Math.max(
                                0,
                                batchMetersRemaining +
                                  (Number(bi.qty_target) || 0) * Number(bi.consumption_m_per_pcs)
                              ),
                              Number(bi.consumption_m_per_pcs)
                            )
                            setBatchItems((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, qty_target: String(est) } : row))
                            )
                          }}
                          className="text-brand-plum underline ml-1 cursor-pointer"
                        >
                          (Auto)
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
                  <div>
                    <label className="block text-[10px] font-semibold text-brand-plum">
                      Ongkos Jahit/Pcs (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={500}
                      value={bi.unit_tailoring_fee}
                      onChange={(e) =>
                        setBatchItems((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, unit_tailoring_fee: e.target.value } : row
                          )
                        )
                      }
                      className="w-full rounded-lg border border-brand-gold-stroke bg-brand-cream/40 px-2 py-1.5 text-xs font-semibold text-brand-plum"
                    />
                  </div>
                </div>
              </div>
            ))}

            {/* Live meter & tailoring budget readout */}
            <div
              className={`rounded-xl p-3 text-xs border space-y-1 ${
                batchMetersRemaining < 0
                  ? 'bg-red-50 border-red-200 text-red-700'
                  : 'bg-brand-cream/60 border-brand-plum/15 text-brand-plum'
              }`}
            >
              <div className="flex justify-between">
                <span>
                  Kain dipilih: <strong>{batchTotalMetersSelected.toFixed(2)} m</strong>
                </span>
                <span>
                  Kebutuhan target: <strong>{batchTotalMetersPlanned.toFixed(2)} m</strong>
                </span>
              </div>
              <div className="flex justify-between pt-1 border-t border-brand-plum/10">
                <span>Est. Total Ongkos Jahit:</span>
                <strong>{formatIdr(batchEstimatedTailorTotal)}</strong>
              </div>
              <p className="text-[11px]">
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
            Kirim Kain &amp; Buat Batch Makloon
          </Button>
        </form>
      </section>

      {/* Batch List */}
      <section className="lg:col-span-7 space-y-3">
        <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <h3 className="text-sm font-heading uppercase tracking-wider font-semibold text-brand-plum">
            Daftar Batch Makloon ({filteredBatches.length})
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <AdminSearchInput
              value={searchQuery}
              onChange={(val) => {
                setSearchQuery(val)
                pagination.setPage(1)
              }}
              placeholder="Cari kode PO, vendor, SKU..."
              className="w-full sm:w-52"
            />
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'all' | 'in_progress' | 'completed')
                pagination.setPage(1)
              }}
              className="rounded-lg border border-neutral-300 px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="all">Semua Status</option>
              <option value="in_progress">Dalam Proses</option>
              <option value="completed">Selesai</option>
            </select>
          </div>
        </div>

        {filteredBatches.length === 0 ? (
          <div className="rounded-2xl border border-neutral-200 bg-white p-8 text-center text-xs text-neutral-500">
            Belum ada batch produksi yang cocok dengan filter.
          </div>
        ) : (
          <>
            {pagination.paginatedItems.map((b) => {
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
                    <div className="flex items-center gap-1.5">
                      <Button size="sm" variant="secondary" onClick={() => onOpenReceiveModal(b)}>
                        Terima Hasil / QC
                      </Button>
                      <button
                        type="button"
                        onClick={() => openEditBatchModal(b)}
                        className="p-2 rounded-lg border border-neutral-200 text-neutral-600 hover:text-brand-plum hover:bg-brand-cream/60 cursor-pointer"
                        title="Edit Batch"
                      >
                        <HandDrawnIcon name="edit" size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteBatch(b)}
                        className="p-2 rounded-lg border border-neutral-200 text-neutral-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                        title="Batalkan / Hapus Batch"
                      >
                        <HandDrawnIcon name="trash" size={14} />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs bg-neutral-50 rounded-xl p-3">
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
                      <div
                        key={it.id}
                        className="py-1.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1"
                      >
                        <span className="text-neutral-700">
                          <strong className="text-brand-plum">[{it.sku}]</strong> {it.product_name} — {it.variant_name}
                        </span>
                        <span className="text-[11px] text-neutral-600">
                          Jahit {formatIdr(it.unit_tailoring_fee || 0)}/pcs • Target {it.qty_target} • Jadi {it.qty_good}
                          {it.hpp_actual_per_pcs > 0 ? ` • HPP ${formatIdr(it.hpp_actual_per_pcs)}` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )
            })}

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

      {/* MODAL EDIT BATCH PRODUKSI */}
      {editingBatch && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-5 shadow-xl border border-neutral-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-heading uppercase tracking-wider font-bold text-brand-plum">
                Edit Batch Produksi — {editingBatch.batch_code}
              </h3>
              <button
                type="button"
                onClick={() => setEditingBatch(null)}
                className="text-neutral-400 hover:text-brand-plum cursor-pointer"
              >
                <HandDrawnIcon name="close" size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveEditBatch} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Vendor</label>
                  <select
                    value={editVendorId}
                    onChange={(e) => setEditVendorId(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2 bg-white"
                  >
                    {vendors.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Tgl Kirim</label>
                  <input
                    type="date"
                    value={editSentAt}
                    onChange={(e) => setEditSentAt(e.target.value)}
                    required
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Target Selesai</label>
                  <input
                    type="date"
                    value={editExpectedDone}
                    onChange={(e) => setEditExpectedDone(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase text-brand-plum">Roll Kain Terpakai</span>
                  <button
                    type="button"
                    onClick={() =>
                      setEditFabrics((prev) => [...prev, { fabric_roll_id: '', meters_used: '' }])
                    }
                    className="text-[11px] font-semibold text-brand-plum hover:underline cursor-pointer"
                  >
                    + Tambah Roll
                  </button>
                </div>
                {editFabrics.map((bf, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <div className="col-span-8">
                      <SearchableSelect
                        options={allFabricOptions}
                        value={bf.fabric_roll_id}
                        onChange={(val) =>
                          setEditFabrics((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, fabric_roll_id: val } : row))
                          )
                        }
                        placeholder="Pilih roll kain..."
                      />
                    </div>
                    <input
                      type="number"
                      step="0.1"
                      min={0.1}
                      value={bf.meters_used}
                      onChange={(e) =>
                        setEditFabrics((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, meters_used: e.target.value } : row))
                        )
                      }
                      className="col-span-3 rounded-lg border border-neutral-300 px-2 py-2"
                    />
                    {editFabrics.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setEditFabrics((prev) => prev.filter((_, i) => i !== idx))}
                        className="col-span-1 text-neutral-400 hover:text-red-600 cursor-pointer"
                      >
                        <HandDrawnIcon name="close" size={14} />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase text-brand-plum">Target Varian Produk</span>
                  <button
                    type="button"
                    onClick={() =>
                      setEditItems((prev) => [
                        ...prev,
                        {
                          variant_id: '',
                          consumption_m_per_pcs: '1.5',
                          qty_target: '',
                          unit_tailoring_fee: String(vendorDefaultFee),
                        },
                      ])
                    }
                    className="text-[11px] font-semibold text-brand-plum hover:underline cursor-pointer"
                  >
                    + Tambah Varian
                  </button>
                </div>
                {editItems.map((bi, idx) => (
                  <div key={idx} className="rounded-xl bg-neutral-50 border border-neutral-200 p-2.5 space-y-2">
                    <div className="flex items-center gap-2">
                      <div className="flex-1 min-w-0">
                        <ErpVariantCombobox
                          variants={variants}
                          value={bi.variant_id}
                          onChange={(val) =>
                            setEditItems((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, variant_id: val } : row))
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
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[10px] text-neutral-500">m/pcs</label>
                        <input
                          type="number"
                          step="0.05"
                          min={0.1}
                          value={bi.consumption_m_per_pcs}
                          onChange={(e) =>
                            setEditItems((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, consumption_m_per_pcs: e.target.value } : row
                              )
                            )
                          }
                          className="w-full rounded-lg border border-neutral-300 px-2 py-1.5 bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-neutral-500">Target Pcs</label>
                        <input
                          type="number"
                          min={1}
                          value={bi.qty_target}
                          onChange={(e) =>
                            setEditItems((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, qty_target: e.target.value } : row))
                            )
                          }
                          className="w-full rounded-lg border border-neutral-300 px-2 py-1.5 bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-neutral-500">Ongkos Jahit/Pcs</label>
                        <input
                          type="number"
                          min={0}
                          value={bi.unit_tailoring_fee}
                          onChange={(e) =>
                            setEditItems((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, unit_tailoring_fee: e.target.value } : row
                              )
                            )
                          }
                          className="w-full rounded-lg border border-neutral-300 px-2 py-1.5 bg-white"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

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
                <Button type="button" variant="outline" size="sm" onClick={() => setEditingBatch(null)}>
                  Batal
                </Button>
                <Button type="submit" variant="cta" size="sm" isLoading={updateBatch.isPending}>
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
