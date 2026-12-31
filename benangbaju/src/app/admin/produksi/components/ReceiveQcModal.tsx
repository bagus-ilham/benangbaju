'use client'

import React, { useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { Button } from '@/shared/components/Button'
import { Modal } from '@/shared/components/Modal'
import { useReceiveProductionBatch } from '@/modules/erp/hooks'
import { calculateBatchItemHpps, formatIdr, getTodayWib } from '@/modules/erp/utils'
import type { BatchStatus, CashWallet, ProductionBatch, TailorVendor } from '@/modules/erp/types'

interface ReceiveItemDraft {
  id: string
  variant_id: string
  label: string
  target: number
  synced: number
  consumption_m_per_pcs: number
  qty_good: string
  qty_reject: string
  unit_tailoring_fee: string
}

interface ReceiveQcModalProps {
  batch: ProductionBatch | null
  vendors: TailorVendor[]
  wallets: CashWallet[]
  defaultWalletId: string
  onClose: () => void
}

export function ReceiveQcModal({
  batch,
  vendors,
  wallets,
  defaultWalletId,
  onClose,
}: ReceiveQcModalProps): React.JSX.Element {
  const receiveBatch = useReceiveProductionBatch()

  const [receiveStatus, setReceiveStatus] =
    useState<Exclude<BatchStatus, 'planned' | 'cancelled'>>('completed')
  const [receiveTailorFee, setReceiveTailorFee] = useState('')
  const [manualTailorOverride, setManualTailorOverride] = useState(false)
  const [receiveAccFee, setReceiveAccFee] = useState('0')
  const [receiveSyncStock, setReceiveSyncStock] = useState(true)
  const [receivePayCf, setReceivePayCf] = useState(true)
  const [receiveWalletId, setReceiveWalletId] = useState('')
  const [receiveItems, setReceiveItems] = useState<ReceiveItemDraft[]>([])

  useEffect(() => {
    if (!batch) return
    const vendor = vendors.find((v) => v.id === batch.vendor_id)
    const fallbackFee = vendor?.default_fee_per_pcs || 30000
    const drafts: ReceiveItemDraft[] = batch.items.map((it) => ({
      id: it.id,
      variant_id: it.variant_id,
      label: `${it.sku || '-'} • ${it.product_name || ''} (${it.variant_name || ''})`,
      target: it.qty_target,
      synced: it.qty_synced_to_stock,
      consumption_m_per_pcs: it.consumption_m_per_pcs || 1.5,
      qty_good: String(it.qty_good || it.qty_target),
      qty_reject: String(it.qty_reject || 0),
      unit_tailoring_fee: String(it.unit_tailoring_fee > 0 ? it.unit_tailoring_fee : fallbackFee),
    }))
    const computedSum = drafts.reduce(
      (acc, d) => acc + Math.max(0, Math.round(Number(d.qty_good) || 0)) * Math.max(0, Math.round(Number(d.unit_tailoring_fee) || 0)),
      0
    )
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setReceiveItems(drafts)
    setReceiveStatus('completed')
    setManualTailorOverride(false)
    setReceiveTailorFee(String(computedSum))
    setReceiveAccFee(String(batch.accessories_fee_total || 0))
    setReceiveSyncStock(true)
    setReceivePayCf(!batch.is_paid)
    setReceiveWalletId(batch.payment_wallet_id || defaultWalletId)
  }, [batch, vendors, defaultWalletId])

  const autoTailoringTotal = useMemo(
    () =>
      receiveItems.reduce(
        (acc, it) =>
          acc +
          Math.max(0, Math.round(Number(it.qty_good) || 0)) *
            Math.max(0, Math.round(Number(it.unit_tailoring_fee) || 0)),
        0
      ),
    [receiveItems]
  )

  const effectiveTailorTotal = manualTailorOverride ? Number(receiveTailorFee) || 0 : autoTailoringTotal

  const liveHpps = useMemo(() => {
    if (!batch) return {} as Record<string, number>
    return calculateBatchItemHpps({
      totalFabricCost: batch.total_fabric_cost,
      accessoriesFeeTotal: Math.max(0, Math.round(Number(receiveAccFee) || 0)),
      items: receiveItems.map((it) => ({
        id: it.id,
        qty_good: Math.max(0, Math.round(Number(it.qty_good) || 0)),
        consumption_m_per_pcs: it.consumption_m_per_pcs,
        unit_tailoring_fee: Math.max(0, Math.round(Number(it.unit_tailoring_fee) || 0)),
      })),
    })
  }, [batch, receiveAccFee, receiveItems])

  const handleSubmitReceive = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!batch) return
    try {
      const res = await receiveBatch.mutateAsync({
        batch_id: batch.id,
        status: receiveStatus,
        tailoring_fee_total: Math.max(0, Math.round(effectiveTailorTotal)),
        accessories_fee_total: Math.max(0, Math.round(Number(receiveAccFee) || 0)),
        sync_good_to_stock: receiveSyncStock,
        record_payment_cashflow: receivePayCf,
        payment_wallet_id: receivePayCf ? receiveWalletId || defaultWalletId : null,
        paid_at: getTodayWib(),
        items: receiveItems.map((it) => ({
          id: it.id,
          variant_id: it.variant_id,
          qty_good: Math.max(0, Math.round(Number(it.qty_good) || 0)),
          qty_reject: Math.max(0, Math.round(Number(it.qty_reject) || 0)),
          unit_tailoring_fee: Math.max(0, Math.round(Number(it.unit_tailoring_fee) || 0)),
        })),
      })
      toast.success(
        `QC tersimpan! +${res.syncedPcs} pcs Grade A${res.syncedRejectPcs > 0 ? ` & +${res.syncedRejectPcs} pcs Reject (Grade B)` : ''}. Rata-rata HPP: ${formatIdr(res.hppPerPcs)}/pcs`
      )
      onClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan penerimaan batch')
    }
  }

  return (
    <Modal
      isOpen={Boolean(batch)}
      onClose={onClose}
      title={batch ? `Terima Hasil Jadi & QC — ${batch.batch_code}` : 'Terima Hasil Jadi & QC'}
      size="lg"
    >
      {batch && (
        <form onSubmit={handleSubmitReceive} className="space-y-4">
          <p className="text-xs text-neutral-500">
            Vendor: <strong className="text-brand-plum">{batch.vendor_name}</strong> • Nilai Kain:{' '}
            <strong className="text-brand-plum">{formatIdr(batch.total_fabric_cost)}</strong>
          </p>

          <div className="space-y-2.5">
            {receiveItems.map((it, idx) => (
              <div key={it.id} className="rounded-xl border border-neutral-200 p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <p className="text-xs font-semibold text-brand-plum">{it.label}</p>
                  {liveHpps[it.id] > 0 && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-brand-gold/65 text-brand-plum">
                      Est. HPP Model: {formatIdr(liveHpps[it.id])}/pcs
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-neutral-500">
                  Target: {it.target} pcs • Konsumsi: {it.consumption_m_per_pcs} m/pcs • Sudah masuk stok:{' '}
                  {it.synced} pcs
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[10px] text-neutral-600">Qty Bagus (Kumulatif)</label>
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
                  <div>
                    <label className="block text-[10px] font-semibold text-brand-plum">
                      Ongkos Jahit / Pcs (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={500}
                      value={it.unit_tailoring_fee}
                      onChange={(e) =>
                        setReceiveItems((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, unit_tailoring_fee: e.target.value } : row
                          )
                        )
                      }
                      className="w-full rounded-lg border border-brand-gold-stroke bg-brand-cream/40 px-2.5 py-1.5 text-xs font-semibold text-brand-plum"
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
                value={manualTailorOverride ? receiveTailorFee : String(autoTailoringTotal)}
                onChange={(e) => {
                  setManualTailorOverride(true)
                  setReceiveTailorFee(e.target.value)
                }}
                className="w-full rounded-xl border border-neutral-300 px-2.5 py-2 text-xs"
              />
              {manualTailorOverride && (
                <button
                  type="button"
                  onClick={() => setManualTailorOverride(false)}
                  className="text-[10px] text-brand-plum underline mt-0.5 cursor-pointer"
                >
                  Hitung otomatis ({formatIdr(autoTailoringTotal)})
                </button>
              )}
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
            {!batch.is_paid && (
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
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" variant="cta" size="sm" isLoading={receiveBatch.isPending}>
              Simpan QC &amp; Update Stok
            </Button>
          </div>
        </form>
      )}
    </Modal>
  )
}
