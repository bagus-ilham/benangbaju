'use client'

import React, { useState } from 'react'
import toast from 'react-hot-toast'
import { Button } from '@/shared/components/Button'
import {
  useCreateReturnLossLog,
  useDeleteReturnLossLog,
  useUpdateReturnLossStatus,
} from '@/modules/erp/pnl-hooks'
import { formatIdr, getTodayWib } from '@/modules/erp/utils'
import type {
  ReturnClaimStatus,
  ReturnLossChannel,
  ReturnLossLog,
  ReturnLossType,
} from '@/modules/erp/types'

const LOSS_TYPE_LABELS: Record<ReturnLossType, string> = {
  good_restock: 'Barang Asli Bagus (Restock Grade A)',
  damaged_return: 'Retur Cacat / Noda (Masuk Reject B)',
  swapped_return: 'Isi Sampah / Barang Bekas (Bukan Benangbaju)',
  lost_in_transit: 'Paket Hilang di Ekspedisi',
  rts_overdue: 'RTS >14 Hari Belum Kembali',
}

const CLAIM_STATUS_LABELS: Record<ReturnClaimStatus, string> = {
  open: 'Belum Klaim',
  claimed: 'Sedang Diklaim',
  reimbursed: 'Diganti Ekspedisi',
  written_off: 'Hangus / Rugi',
}

interface ReturnLogsTabProps {
  returnLogs: ReturnLossLog[]
}

export function ReturnLogsTab({ returnLogs }: ReturnLogsTabProps): React.JSX.Element {
  const createReturnLog = useCreateReturnLossLog()
  const updateReturnStatus = useUpdateReturnLossStatus()
  const deleteReturnLog = useDeleteReturnLossLog()

  const [retDate, setRetDate] = useState(getTodayWib)
  const [retChannel, setRetChannel] = useState<ReturnLossChannel>('tiktok')
  const [retType, setRetType] = useState<ReturnLossType>('swapped_return')
  const [retOrderNo, setRetOrderNo] = useState('')
  const [retTracking, setRetTracking] = useState('')
  const [retSku, setRetSku] = useState('')
  const [retProduct, setRetProduct] = useState('')
  const [retQty, setRetQty] = useState('1')
  const [retHpp, setRetHpp] = useState('95417')
  const [retEvidence, setRetEvidence] = useState('')
  const [retNotes, setRetNotes] = useState('')

  const totalOpenShrinkage = returnLogs
    .filter((l) => l.claim_status !== 'reimbursed')
    .reduce((a, l) => a + l.hpp_loss, 0)

  const handleCreateReturnLog = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!retProduct.trim()) {
      toast.error('Nama produk wajib diisi')
      return
    }
    try {
      await createReturnLog.mutateAsync({
        log_date: retDate,
        channel: retChannel,
        loss_type: retType,
        order_number: retOrderNo || null,
        tracking_number: retTracking || null,
        sku: retSku || null,
        product_name: retProduct,
        qty: Math.max(1, Math.round(Number(retQty) || 1)),
        hpp_loss: retType === 'good_restock' ? 0 : Math.max(0, Math.round(Number(retHpp) || 0)),
        evidence_url: retEvidence || null,
        notes: retNotes || null,
      })
      toast.success('Log paket hilang / retur aneh dicatat')
      setRetOrderNo('')
      setRetTracking('')
      setRetSku('')
      setRetProduct('')
      setRetEvidence('')
      setRetNotes('')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mencatat log retur')
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <section className="lg:col-span-5 rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-4">
        <div>
          <h3 className="text-sm font-heading uppercase tracking-wider font-semibold text-brand-plum">
            Catat Paket Hilang / Retur Aneh
          </h3>
          <p className="text-xs text-neutral-500">
            Langsung memotong Laba Bersih Riil bulan berjalan &amp; memantau status klaim ekspedisi (batas 40 hari). Untuk restock cepat per varian, Anda juga bisa memakai menu <strong>Penjualan &amp; Retur</strong>.
          </p>
        </div>
        <form onSubmit={handleCreateReturnLog} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Tanggal</label>
              <input
                type="date"
                value={retDate}
                onChange={(e) => setRetDate(e.target.value)}
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Channel</label>
              <select
                value={retChannel}
                onChange={(e) => setRetChannel(e.target.value as ReturnLossChannel)}
                className="w-full rounded-xl border border-neutral-300 px-2.5 py-2 text-xs bg-white"
              >
                <option value="tiktok">TikTok Shop</option>
                <option value="shopee">Shopee</option>
                <option value="website">Website</option>
                <option value="offline">Offline</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Jenis Kejadian</label>
            <select
              value={retType}
              onChange={(e) => setRetType(e.target.value as ReturnLossType)}
              className="w-full rounded-xl border border-neutral-300 px-2.5 py-2 text-xs bg-white"
            >
              {(Object.keys(LOSS_TYPE_LABELS) as ReturnLossType[]).map((k) => (
                <option key={k} value={k}>
                  {LOSS_TYPE_LABELS[k]}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-neutral-600 mb-1">No. Pesanan</label>
              <input
                type="text"
                value={retOrderNo}
                onChange={(e) => setRetOrderNo(e.target.value)}
                placeholder="Opsional"
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-neutral-600 mb-1">No. Resi</label>
              <input
                type="text"
                value={retTracking}
                onChange={(e) => setRetTracking(e.target.value)}
                placeholder="JX... / SPX..."
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
              />
            </div>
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
                onChange={(e) => setRetQty(e.target.value)}
                className="w-full rounded-xl border border-neutral-300 px-2.5 py-2 text-xs"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-neutral-600 mb-1">SKU</label>
              <input
                type="text"
                value={retSku}
                onChange={(e) => setRetSku(e.target.value)}
                placeholder="Opsional"
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Nilai Rugi HPP (Rp)</label>
              <input
                type="number"
                min={0}
                value={retHpp}
                onChange={(e) => setRetHpp(e.target.value)}
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
              />
            </div>
          </div>
          <input
            type="url"
            value={retEvidence}
            onChange={(e) => setRetEvidence(e.target.value)}
            placeholder="Link foto/video unboxing bukti (opsional)"
            className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
          />
          <input
            type="text"
            value={retNotes}
            onChange={(e) => setRetNotes(e.target.value)}
            placeholder="Kronologi (cth: isi paket diganti baju bekas)"
            className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
          />
          <Button type="submit" variant="cta" className="w-full" isLoading={createReturnLog.isPending}>
            Simpan Log Kerugian
          </Button>
        </form>
      </section>

      <section className="lg:col-span-7 rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-heading uppercase tracking-wider font-semibold text-brand-plum">
            Daftar Log Paket Hilang &amp; Retur ({returnLogs.length})
          </h3>
          <span className="text-xs font-bold text-red-600">
            Rugi Belum Diganti: {formatIdr(totalOpenShrinkage)}
          </span>
        </div>

        {returnLogs.length === 0 ? (
          <p className="text-xs text-neutral-500 py-10 text-center">
            Belum ada catatan paket hilang / retur barang aneh untuk periode baru.
          </p>
        ) : (
          <div className="space-y-2.5">
            {returnLogs.map((log) => (
              <div key={log.id} className="rounded-xl border border-neutral-200 p-3.5 text-xs space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-bold text-brand-plum">{log.product_name}</span>
                    <span className="ml-2 text-[10px] uppercase px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-700 font-semibold">
                      {log.channel}
                    </span>
                    <p className="text-[11px] text-neutral-500 mt-0.5">
                      {log.log_date} • {LOSS_TYPE_LABELS[log.loss_type]}
                      {log.tracking_number ? ` • Resi: ${log.tracking_number}` : ''}
                    </p>
                    {log.notes && <p className="text-[11px] text-neutral-600 mt-0.5">{log.notes}</p>}
                  </div>
                  <div className="text-right shrink-0">
                    <p className={`font-bold ${log.hpp_loss === 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                      {log.hpp_loss === 0 ? 'Restock A' : formatIdr(log.hpp_loss)}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm('Hapus log ini? Stok yang sempat direstock akan otomatis dikembalikan.')) {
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
                        toast.success(`Status klaim diubah menjadi ${CLAIM_STATUS_LABELS[next]}`)
                      }}
                      className="rounded-lg border border-neutral-300 px-2 py-1 text-[11px] bg-white"
                    >
                      {(Object.keys(CLAIM_STATUS_LABELS) as ReturnClaimStatus[]).map((st) => (
                        <option key={st} value={st}>
                          {CLAIM_STATUS_LABELS[st]}
                        </option>
                      ))}
                    </select>
                    {log.evidence_url && (
                      <a
                        href={log.evidence_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] text-brand-plum underline"
                      >
                        Lihat Foto Bukti →
                      </a>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
