'use client'

import React, { useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { AdminSearchInput } from '@/shared/components/AdminSearchInput'
import { Button } from '@/shared/components/Button'
import { HandDrawnIcon } from '@/shared/components/HandDrawnIcon'
import { Pagination } from '@/shared/components/Pagination'
import { useClientPagination } from '@/shared/hooks/useClientPagination'
import {
  useCreateOfflineEvent,
  useDeleteOfflineEvent,
  useReturnEventDeposit,
  useUpdateOfflineEvent,
} from '@/modules/erp/hooks'
import { formatIdr, getTodayWib } from '@/modules/erp/utils'
import type { CashWallet, OfflineEvent } from '@/modules/erp/types'

interface EventsTabProps {
  events: OfflineEvent[]
  wallets: CashWallet[]
  defaultWalletId: string
}

export function EventsTab({
  events,
  wallets,
  defaultWalletId,
}: EventsTabProps): React.JSX.Element {
  const createEvent = useCreateOfflineEvent()
  const updateEvent = useUpdateOfflineEvent()
  const deleteEvent = useDeleteOfflineEvent()
  const returnDeposit = useReturnEventDeposit()

  // Create form
  const [evName, setEvName] = useState('')
  const [evLocation, setEvLocation] = useState('')
  const [evStart, setEvStart] = useState(getTodayWib)
  const [evEnd, setEvEnd] = useState('')
  const [evRent, setEvRent] = useState('')
  const [evDeposit, setEvDeposit] = useState('')
  const [evSharing, setEvSharing] = useState('10')
  const [evQris, setEvQris] = useState('0.7')
  const [evOther, setEvOther] = useState('0')
  const [evWalletId, setEvWalletId] = useState('')
  const [evRecordCf, setEvRecordCf] = useState(true)
  const [evNotes, setEvNotes] = useState('')
  const [returnTargetWalletMap, setReturnTargetWalletMap] = useState<Record<string, string>>({})

  // Search
  const [searchQuery, setSearchQuery] = useState('')

  // Edit Modal
  const [editingEv, setEditingEv] = useState<OfflineEvent | null>(null)
  const [editName, setEditName] = useState('')
  const [editLocation, setEditLocation] = useState('')
  const [editStart, setEditStart] = useState('')
  const [editEnd, setEditEnd] = useState('')
  const [editRent, setEditRent] = useState('0')
  const [editDeposit, setEditDeposit] = useState('0')
  const [editSharing, setEditSharing] = useState('0')
  const [editQris, setEditQris] = useState('0.7')
  const [editOther, setEditOther] = useState('0')
  const [editStatus, setEditStatus] = useState<'upcoming' | 'active' | 'completed'>('active')
  const [editSyncCf, setEditSyncCf] = useState(true)
  const [editNotes, setEditNotes] = useState('')

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return events.filter((ev) => {
      if (!q) return true
      return `${ev.name} ${ev.location || ''} ${ev.start_date} ${ev.notes || ''}`
        .toLowerCase()
        .includes(q)
    })
  }, [events, searchQuery])

  const pagination = useClientPagination(filteredEvents, { initialPageSize: 10 })

  const openEditModal = (ev: OfflineEvent) => {
    setEditingEv(ev)
    setEditName(ev.name)
    setEditLocation(ev.location || '')
    setEditStart(ev.start_date)
    setEditEnd(ev.end_date || '')
    setEditRent(String(ev.booth_rent_cost))
    setEditDeposit(String(ev.deposit_amount))
    setEditSharing(String(ev.sharing_revenue_pct))
    setEditQris(String(ev.qris_fee_pct))
    setEditOther(String(ev.other_cost))
    setEditStatus(ev.status)
    setEditSyncCf(true)
    setEditNotes(ev.notes || '')
  }

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingEv) return
    try {
      await updateEvent.mutateAsync({
        id: editingEv.id,
        name: editName.trim(),
        location: editLocation.trim() || null,
        start_date: editStart,
        end_date: editEnd || null,
        booth_rent_cost: Number(editRent) || 0,
        deposit_amount: Number(editDeposit) || 0,
        sharing_revenue_pct: Number(editSharing) || 0,
        qris_fee_pct: Number(editQris) || 0,
        other_cost: Number(editOther) || 0,
        status: editStatus,
        sync_cashflow: editSyncCf,
        notes: editNotes.trim() || null,
      })
      toast.success('Event offline berhasil diperbarui')
      setEditingEv(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memperbarui event')
    }
  }

  const handleDeleteEvent = async (ev: OfflineEvent) => {
    if (
      !window.confirm(
        `Hapus event "${ev.name}"? Catatan kas biaya booth/deposit terkait event ini juga akan dihapus & saldo dompet dihitung ulang.`
      )
    ) {
      return
    }
    try {
      await deleteEvent.mutateAsync(ev.id)
      toast.success(`Event "${ev.name}" berhasil dihapus`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menghapus event')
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

  return (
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
            <span>Otomatis catat Sewa Booth &amp; Deposit keluar di Cashflow</span>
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
        <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <h3 className="text-sm font-heading uppercase tracking-wider font-semibold text-brand-plum">
            Daftar Event Pop-Up ({filteredEvents.length})
          </h3>
          <AdminSearchInput
            value={searchQuery}
            onChange={(val) => {
              setSearchQuery(val)
              pagination.setPage(1)
            }}
            placeholder="Cari nama event, venue..."
            className="w-full sm:w-60"
          />
        </div>

        {filteredEvents.length === 0 ? (
          <div className="rounded-2xl border border-neutral-200 bg-white p-8 text-center text-xs text-neutral-500">
            Belum ada event offline yang cocok dengan filter.
          </div>
        ) : (
          <>
            {pagination.paginatedItems.map((ev) => {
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
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`text-xs font-bold px-3 py-1 rounded-full ${
                          netProfit >= 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                        }`}
                      >
                        Laba Event: {formatIdr(netProfit)}
                      </span>
                      <button
                        type="button"
                        onClick={() => openEditModal(ev)}
                        className="p-1.5 rounded-lg border border-neutral-200 text-neutral-500 hover:text-brand-plum hover:bg-brand-cream/60 cursor-pointer"
                        title="Edit Event"
                      >
                        <HandDrawnIcon name="edit" size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteEvent(ev)}
                        className="p-1.5 rounded-lg border border-neutral-200 text-neutral-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                        title="Hapus Event"
                      >
                        <HandDrawnIcon name="trash" size={14} />
                      </button>
                    </div>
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
                      <p className="text-[10px] text-neutral-500">Sewa &amp; Opex</p>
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

      {/* MODAL EDIT EVENT */}
      {editingEv && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-xl border border-neutral-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-heading uppercase tracking-wider font-bold text-brand-plum">
                Edit Event Bazar
              </h3>
              <button
                type="button"
                onClick={() => setEditingEv(null)}
                className="text-neutral-400 hover:text-brand-plum cursor-pointer"
              >
                <HandDrawnIcon name="close" size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Nama Event</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded-xl border border-neutral-300 px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Lokasi</label>
                  <input
                    type="text"
                    value={editLocation}
                    onChange={(e) => setEditLocation(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Status</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as 'upcoming' | 'active' | 'completed')}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2 bg-white"
                  >
                    <option value="upcoming">Upcoming</option>
                    <option value="active">Aktif</option>
                    <option value="completed">Selesai</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Tgl Mulai</label>
                  <input
                    type="date"
                    required
                    value={editStart}
                    onChange={(e) => setEditStart(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Tgl Selesai</label>
                  <input
                    type="date"
                    value={editEnd}
                    onChange={(e) => setEditEnd(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Sewa Booth (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    value={editRent}
                    onChange={(e) => setEditRent(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Deposit Awal (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    value={editDeposit}
                    onChange={(e) => setEditDeposit(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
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
                <div>
                  <label className="block text-[10px] font-semibold text-neutral-600 mb-1">Biaya Lain (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    value={editOther}
                    onChange={(e) => setEditOther(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-2.5 py-2"
                  />
                </div>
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
              <label className="flex items-center gap-2 text-brand-plum cursor-pointer">
                <input
                  type="checkbox"
                  checked={editSyncCf}
                  onChange={(e) => setEditSyncCf(e.target.checked)}
                />
                <span>Sinkronkan perubahan biaya booth/deposit/opex ke Mutasi Kas</span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setEditingEv(null)}>
                  Batal
                </Button>
                <Button type="submit" variant="cta" size="sm" isLoading={updateEvent.isPending}>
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
