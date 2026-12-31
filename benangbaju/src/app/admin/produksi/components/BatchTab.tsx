'use client'

import React, { useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { Button } from '@/shared/components/Button'
import { HandDrawnIcon } from '@/shared/components/HandDrawnIcon'
import { useCreateProductionBatch } from '@/modules/erp/hooks'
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

  const [batchVendorId, setBatchVendorId] = useState('')
  const [batchSentAt, setBatchSentAt] = useState(getTodayWib)
  const [batchExpectedDone, setBatchExpectedDone] = useState('')
  const [batchLinkLoan, setBatchLinkLoan] = useState(true)
  const [batchNotes, setBatchNotes] = useState('')
  const [batchFabrics, setBatchFabrics] = useState<DraftBatchFabric[]>([
    { fabric_roll_id: '', meters_used: '' },
  ])

  const selectedVendor = useMemo(
    () => vendors.find((v) => v.id === (batchVendorId || vendors[0]?.id)),
    [vendors, batchVendorId]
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
      acc + Math.max(0, Math.round(Number(bi.qty_target) || 0)) * Math.max(0, Math.round(Number(bi.unit_tailoring_fee) || 0)),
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
                value={batchVendorId || vendors[0]?.id || ''}
                onChange={(e) => handleVendorChange(e.target.value)}
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs bg-white"
              >
                {vendors.length === 0 ? (
                  <option value="">-- Tambah vendor dulu di Tab 3 --</option>
                ) : (
                  vendors.map((v) => (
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
                  <Button size="sm" variant="secondary" onClick={() => onOpenReceiveModal(b)}>
                    Terima Hasil / QC
                  </Button>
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
          })
        )}
      </section>
    </div>
  )
}
