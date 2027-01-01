'use client'

import React, { useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { AdminSearchInput } from '@/shared/components/AdminSearchInput'
import { Button } from '@/shared/components/Button'
import { ErpVariantCombobox } from '@/shared/components/ErpVariantCombobox'
import { HandDrawnIcon } from '@/shared/components/HandDrawnIcon'
import { Pagination } from '@/shared/components/Pagination'
import { useClientPagination } from '@/shared/hooks/useClientPagination'
import { useStockOpnameData } from '@/modules/erp/hooks'
import {
  useCreateReturnLossLog,
  useDeleteReturnLossLog,
  useUpdateReturnLossLog,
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
  const { data: soData } = useStockOpnameData()
  const variants = useMemo(() => soData?.variants ?? [], [soData])
  const createReturnLog = useCreateReturnLossLog()
  const updateReturnLog = useUpdateReturnLossLog()
  const updateReturnStatus = useUpdateReturnLossStatus()
  const deleteReturnLog = useDeleteReturnLossLog()

  // Create form
  const [retDate, setRetDate] = useState(getTodayWib)
  const [retChannel, setRetChannel] = useState<ReturnLossChannel>('tiktok')
  const [retType, setRetType] = useState<ReturnLossType>('swapped_return')
  const [retVariantId, setRetVariantId] = useState('')
  const [retOrderNo, setRetOrderNo] = useState('')
  const [retTracking, setRetTracking] = useState('')
  const [retSku, setRetSku] = useState('')
  const [retProduct, setRetProduct] = useState('')
  const [retQty, setRetQty] = useState('1')
  const [retHpp, setRetHpp] = useState('95417')
  const [retEvidence, setRetEvidence] = useState('')
  const [retNotes, setRetNotes] = useState('')

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState('')
  const [filterChannel, setFilterChannel] = useState<'all' | ReturnLossChannel>('all')
  const [filterClaim, setFilterClaim] = useState<'all' | ReturnClaimStatus>('all')

  // Edit Modal
  const [editingLog, setEditingLog] = useState<ReturnLossLog | null>(null)
  const [editDate, setEditDate] = useState('')
  const [editChannel, setEditChannel] = useState<ReturnLossChannel>('tiktok')
  const [editType, setEditType] = useState<ReturnLossType>('swapped_return')
  const [editVariantId, setEditVariantId] = useState('')
  const [editOrderNo, setEditOrderNo] = useState('')
  const [editTracking, setEditTracking] = useState('')
  const [editSku, setEditSku] = useState('')
  const [editProduct, setEditProduct] = useState('')
  const [editQty, setEditQty] = useState('1')
  const [editHpp, setEditHpp] = useState('0')
  const [editEvidence, setEditEvidence] = useState('')
  const [editNotes, setEditNotes] = useState('')

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return returnLogs.filter((log) => {
      if (filterChannel !== 'all' && log.channel !== filterChannel) return false
      if (filterClaim !== 'all' && log.claim_status !== filterClaim) return false
      if (q) {
        const hay = `${log.product_name} ${log.sku || ''} ${log.order_number || ''} ${log.tracking_number || ''} ${log.notes || ''} ${log.log_date}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [returnLogs, searchQuery, filterChannel, filterClaim])

  const pagination = useClientPagination(filteredLogs, { initialPageSize: 15 })

  const totalOpenShrinkage = returnLogs
    .filter((l) => l.claim_status !== 'reimbursed')
    .reduce((a, l) => a + l.hpp_loss, 0)

  const openEditModal = (log: ReturnLossLog) => {
    setEditingLog(log)
    setEditDate(log.log_date)
    setEditChannel(log.channel)
    setEditType(log.loss_type)
    setEditVariantId(log.variant_id || '')
    setEditOrderNo(log.order_number || '')
    setEditTracking(log.tracking_number || '')
    setEditSku(log.sku || '')
    setEditProduct(log.product_name)
    setEditQty(String(log.qty))
    setEditHpp(String(log.hpp_loss))
    setEditEvidence(log.evidence_url || '')
    setEditNotes(log.notes || '')
  }

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingLog) return
    try {
      await updateReturnLog.mutateAsync({
        id: editingLog.id,
        log_date: editDate,
        channel: editChannel,
        loss_type: editType,
        variant_id: editVariantId || null,
        order_number: editOrderNo || null,
        tracking_number: editTracking || null,
        sku: editSku || null,
        product_name: editProduct.trim(),
        qty: Math.max(1, Math.round(Number(editQty) || 1)),
        hpp_loss: editType === 'good_restock' ? 0 : Math.max(0, Math.round(Number(editHpp) || 0)),
        evidence_url: editEvidence || null,
        notes: editNotes || null,
      })
      toast.success('Log retur berhasil diperbarui')
      setEditingLog(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memperbarui log retur')
    }
  }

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
        variant_id: retVariantId || null,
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
      setRetVariantId('')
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
            Langsung memotong Laba Bersih Riil bulan berjalan &amp; memantau status klaim ekspedisi (batas 40 hari).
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
          {variants.length > 0 && (
            <div>
              <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                Pilih Varian Produk (opsional — auto isi SKU &amp; HPP)
              </label>
              <ErpVariantCombobox
                variants={variants}
                value={retVariantId}
                showAllBuckets
                onChange={(id, v) => {
                  setRetVariantId(id)
                  if (v) {
                    setRetProduct(`${v.product_name} — ${v.variant_name}`)
                    setRetSku(v.sku)
                    if (retType !== 'good_restock') {
                      setRetHpp(String(v.hpp_cost * Math.max(1, Number(retQty) || 1)))
                    }
                  }
                }}
                placeholder="Cari SKU, nama baju, warna..."
              />
            </div>
          )}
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

      <section className="lg:col-span-7 rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-4">
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-heading uppercase tracking-wider font-semibold text-brand-plum">
              Daftar Log Paket Hilang &amp; Retur ({filteredLogs.length})
            </h3>
            <span className="text-xs font-bold text-red-600">
              Rugi Belum Diganti: {formatIdr(totalOpenShrinkage)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <AdminSearchInput
              value={searchQuery}
              onChange={(val) => {
                setSearchQuery(val)
                pagination.setPage(1)
              }}
              placeholder="Cari produk, resi, no. order..."
              className="flex-1 min-w-[180px]"
            />
            <select
              value={filterChannel}
              onChange={(e) => {
                setFilterChannel(e.target.value as 'all' | ReturnLossChannel)
                pagination.setPage(1)
              }}
              className="rounded-lg border border-neutral-300 px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="all">Semua Channel</option>
              <option value="shopee">Shopee</option>
              <option value="tiktok">TikTok</option>
              <option value="website">Website</option>
              <option value="offline">Offline</option>
            </select>
            <select
              value={filterClaim}
              onChange={(e) => {
                setFilterClaim(e.target.value as 'all' | ReturnClaimStatus)
                pagination.setPage(1)
              }}
              className="rounded-lg border border-neutral-300 px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="all">Semua Klaim</option>
              {(Object.keys(CLAIM_STATUS_LABELS) as ReturnClaimStatus[]).map((st) => (
                <option key={st} value={st}>
                  {CLAIM_STATUS_LABELS[st]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <p className="text-xs text-neutral-500 py-10 text-center">
            Belum ada catatan paket hilang / retur yang cocok dengan filter.
          </p>
        ) : (
          <>
            <div className="space-y-2.5">
              {pagination.paginatedItems.map((log) => (
                <div key={log.id} className="rounded-xl border border-neutral-200 p-3.5 text-xs space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-bold text-brand-plum">{log.product_name}</span>
                      <span className="ml-2 text-[10px] uppercase px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-700 font-semibold">
                        {log.channel} • {log.qty} pcs
                      </span>
                      <p className="text-[11px] text-neutral-500 mt-0.5">
                        {log.log_date} • {LOSS_TYPE_LABELS[log.loss_type]}
                        {log.tracking_number ? ` • Resi: ${log.tracking_number}` : ''}
                      </p>
                      {log.notes && <p className="text-[11px] text-neutral-600 mt-0.5">{log.notes}</p>}
                    </div>
                    <div className="text-right shrink-0 space-y-1">
                      <p className={`font-bold ${log.hpp_loss === 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                        {log.hpp_loss === 0 ? 'Restock A' : formatIdr(log.hpp_loss)}
                      </p>
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(log)}
                          className="p-1 rounded-lg border border-neutral-200 text-neutral-500 hover:text-brand-plum cursor-pointer"
                          title="Edit Log Retur"
                        >
                          <HandDrawnIcon name="edit" size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm('Hapus log ini? Stok yang sempat direstock akan otomatis dikembalikan.')) {
                              deleteReturnLog.mutate(log.id)
                            }
                          }}
                          className="p-1 rounded-lg border border-neutral-200 text-neutral-400 hover:text-red-600 cursor-pointer"
                          title="Hapus Log Retur"
                        >
                          <HandDrawnIcon name="trash" size={13} />
                        </button>
                      </div>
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

      {/* MODAL EDIT LOG RETUR */}
      {editingLog && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-xl border border-neutral-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-heading uppercase tracking-wider font-bold text-brand-plum">
                Edit Log Retur / Barang Hilang
              </h3>
              <button
                type="button"
                onClick={() => setEditingLog(null)}
                className="text-neutral-400 hover:text-brand-plum cursor-pointer"
              >
                <HandDrawnIcon name="close" size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Tanggal</label>
                  <input
                    type="date"
                    required
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Channel</label>
                  <select
                    value={editChannel}
                    onChange={(e) => setEditChannel(e.target.value as ReturnLossChannel)}
                    className="w-full rounded-xl border border-neutral-300 px-2.5 py-2 bg-white"
                  >
                    <option value="shopee">Shopee</option>
                    <option value="tiktok">TikTok Shop</option>
                    <option value="website">Website</option>
                    <option value="offline">Offline</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Jenis Kejadian</label>
                <select
                  value={editType}
                  onChange={(e) => setEditType(e.target.value as ReturnLossType)}
                  className="w-full rounded-xl border border-neutral-300 px-2.5 py-2 bg-white"
                >
                  {(Object.keys(LOSS_TYPE_LABELS) as ReturnLossType[]).map((k) => (
                    <option key={k} value={k}>
                      {LOSS_TYPE_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>
              {variants.length > 0 && (
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Varian Produk</label>
                  <ErpVariantCombobox
                    variants={variants}
                    value={editVariantId}
                    showAllBuckets
                    onChange={(id, v) => {
                      setEditVariantId(id)
                      if (v) {
                        setEditProduct(`${v.product_name} — ${v.variant_name}`)
                        setEditSku(v.sku)
                      }
                    }}
                  />
                </div>
              )}
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Nama Produk</label>
                  <input
                    type="text"
                    required
                    value={editProduct}
                    onChange={(e) => setEditProduct(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Qty</label>
                  <input
                    type="number"
                    min={1}
                    value={editQty}
                    onChange={(e) => setEditQty(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-2.5 py-2"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">No. Pesanan</label>
                  <input
                    type="text"
                    value={editOrderNo}
                    onChange={(e) => setEditOrderNo(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">No. Resi</label>
                  <input
                    type="text"
                    value={editTracking}
                    onChange={(e) => setEditTracking(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2"
                  />
                </div>
              </div>
              {editType !== 'good_restock' && (
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Rugi HPP (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    value={editHpp}
                    onChange={(e) => setEditHpp(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2"
                  />
                </div>
              )}
              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Link Bukti</label>
                <input
                  type="url"
                  value={editEvidence}
                  onChange={(e) => setEditEvidence(e.target.value)}
                  className="w-full rounded-xl border border-neutral-300 px-3 py-2"
                />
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
                <Button type="button" variant="outline" size="sm" onClick={() => setEditingLog(null)}>
                  Batal
                </Button>
                <Button type="submit" variant="cta" size="sm" isLoading={updateReturnLog.isPending}>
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
