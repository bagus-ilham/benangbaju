'use client'

import React, { useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { Button } from '@/shared/components/Button'
import {
  useCreateReturnLossLog,
  useDeleteReturnLossLog,
  useUpdateReturnLossStatus,
} from '@/modules/erp/pnl-hooks'
import { formatIdr, getTodayWib } from '@/modules/erp/utils'
import type {
  ErpVariantOption,
  ReturnClaimStatus,
  ReturnLossChannel,
  ReturnLossLog,
  ReturnLossType,
} from '@/modules/erp/types'

export const RETURN_TYPE_META: Record<
  ReturnLossType,
  { label: string; hint: string; badgeClass: string }
> = {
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

interface ReturnsTabProps {
  variants: ErpVariantOption[]
  returnLogs: ReturnLossLog[]
  onRefresh: () => void
}

export function ReturnsTab({
  variants,
  returnLogs,
  onRefresh,
}: ReturnsTabProps): React.JSX.Element {
  const createReturnLog = useCreateReturnLossLog()
  const updateReturnStatus = useUpdateReturnLossStatus()
  const deleteReturnLog = useDeleteReturnLossLog()

  const [retDate, setRetDate] = useState(getTodayWib)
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

  const variantMap = useMemo(() => new Map(variants.map((v) => [v.id, v])), [variants])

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
      onRefresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mencatat retur barang')
    }
  }

  return (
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
          Riwayat Retur Shopee / TikTok / Website &amp; Barang Sampah ({returnLogs.length})
        </h3>
        {returnLogs.length === 0 ? (
          <p className="text-xs text-neutral-500 py-10 text-center">
            Belum ada retur masuk tercatat. Gunakan form di kiri setiap kali paket retur tiba di gudang.
          </p>
        ) : (
          <div className="space-y-2.5 max-h-[680px] overflow-y-auto pr-1">
            {returnLogs.map((log) => {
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
                      <span
                        className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full border ${meta.badgeClass}`}
                      >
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
                          if (window.confirm('Hapus catatan retur ini? Stok yang sempat direstock akan otomatis dikembalikan.')) {
                            deleteReturnLog.mutate(log.id)
                          }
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
  )
}
