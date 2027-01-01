'use client'

import React, { useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { AdminSearchInput } from '@/shared/components/AdminSearchInput'
import { Button } from '@/shared/components/Button'
import { HandDrawnIcon } from '@/shared/components/HandDrawnIcon'
import { Pagination } from '@/shared/components/Pagination'
import { useClientPagination } from '@/shared/hooks/useClientPagination'
import {
  useCreateTailorVendor,
  useDeleteTailorVendor,
  useUpdateTailorVendor,
} from '@/modules/erp/hooks'
import { formatIdr } from '@/modules/erp/utils'
import type { CashWallet, InvestorLoan, TailorVendor } from '@/modules/erp/types'

interface VendorTabProps {
  vendors: TailorVendor[]
  wallets: CashWallet[]
  defaultWalletId: string
  primaryLoan: InvestorLoan | null
}

export function VendorTab({
  vendors,
  wallets,
  defaultWalletId,
  primaryLoan,
}: VendorTabProps): React.JSX.Element {
  const createVendor = useCreateTailorVendor()
  const updateVendor = useUpdateTailorVendor()
  const deleteVendor = useDeleteTailorVendor()

  // Create form
  const [vendorName, setVendorName] = useState('')
  const [vendorPhone, setVendorPhone] = useState('')
  const [vendorAddress, setVendorAddress] = useState('')
  const [vendorDeposit, setVendorDeposit] = useState('1000000')
  const [vendorFee, setVendorFee] = useState('30000')
  const [vendorWalletId, setVendorWalletId] = useState('')
  const [vendorRecordDepositCf, setVendorRecordDepositCf] = useState(true)

  // Search
  const [searchQuery, setSearchQuery] = useState('')

  // Edit Modal
  const [editingVendor, setEditingVendor] = useState<TailorVendor | null>(null)
  const [editName, setEditName] = useState('')
  const [editPhone, setEditPhone] = useState('')
  const [editAddress, setEditAddress] = useState('')
  const [editFee, setEditFee] = useState('30000')
  const [editDeposit, setEditDeposit] = useState('0')
  const [editActive, setEditActive] = useState(true)
  const [editRecordDiffCf, setEditRecordDiffCf] = useState(false)
  const [editWalletId, setEditWalletId] = useState('')
  const [editNotes, setEditNotes] = useState('')

  const filteredVendors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return vendors.filter((v) => {
      if (!q) return true
      return `${v.name} ${v.phone || ''} ${v.address || ''}`.toLowerCase().includes(q)
    })
  }, [vendors, searchQuery])

  const pagination = useClientPagination(filteredVendors, { initialPageSize: 15 })

  const openEditModal = (v: TailorVendor) => {
    setEditingVendor(v)
    setEditName(v.name)
    setEditPhone(v.phone || '')
    setEditAddress(v.address || '')
    setEditFee(String(v.default_fee_per_pcs))
    setEditDeposit(String(v.deposit_balance))
    setEditActive(v.is_active)
    setEditRecordDiffCf(false)
    setEditWalletId(defaultWalletId)
    setEditNotes(v.notes || '')
  }

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingVendor) return
    try {
      await updateVendor.mutateAsync({
        id: editingVendor.id,
        name: editName.trim(),
        phone: editPhone.trim() || null,
        address: editAddress.trim() || null,
        default_fee_per_pcs: Number(editFee) || 0,
        deposit_balance: Number(editDeposit) || 0,
        is_active: editActive,
        record_deposit_diff_cashflow: editRecordDiffCf,
        deposit_wallet_id: editRecordDiffCf ? editWalletId || defaultWalletId : null,
        loan_id: primaryLoan ? primaryLoan.id : null,
        notes: editNotes.trim() || null,
      })
      toast.success('Data vendor makloon diperbarui')
      setEditingVendor(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memperbarui vendor')
    }
  }

  const handleDeleteVendor = async (v: TailorVendor) => {
    if (
      !window.confirm(
        `Hapus vendor "${v.name}"? Jika vendor ini sudah memiliki riwayat batch produksi, statusnya akan otomatis di-nonaktifkan agar riwayat tetap aman.`
      )
    ) {
      return
    }
    try {
      const res = await deleteVendor.mutateAsync(v.id)
      toast.success(
        res.archived
          ? `Vendor "${v.name}" dinonaktifkan karena sudah memiliki riwayat batch`
          : `Vendor "${v.name}" berhasil dihapus`
      )
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menghapus vendor')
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

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <section className="lg:col-span-5 rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-4">
        <div>
          <h3 className="text-sm font-heading uppercase tracking-wider font-semibold text-brand-plum">
            Tambah Vendor Makloon
          </h3>
          <p className="text-xs text-neutral-500">
            Catat deposit mengendap (default Rp1.000.000) &amp; tarif jahit patokan awal (bisa diubah beda-beda per model saat buat Batch).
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
              <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                Tarif Patokan Awal/Pcs (Rp)
              </label>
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

      <section className="lg:col-span-7 rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <h3 className="text-sm font-heading uppercase tracking-wider font-semibold text-brand-plum">
            Daftar Vendor Makloon ({filteredVendors.length})
          </h3>
          <AdminSearchInput
            value={searchQuery}
            onChange={(val) => {
              setSearchQuery(val)
              pagination.setPage(1)
            }}
            placeholder="Cari nama vendor, telepon, alamat..."
            className="w-full sm:w-60"
          />
        </div>

        {filteredVendors.length === 0 ? (
          <p className="text-xs text-neutral-500 py-8 text-center">Belum ada vendor makloon terdaftar.</p>
        ) : (
          <>
            <div className="space-y-2.5">
              {pagination.paginatedItems.map((v) => (
                <div
                  key={v.id}
                  className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    v.is_active ? 'border-neutral-200 bg-white' : 'border-neutral-200 bg-neutral-50 opacity-70'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-xs font-bold text-brand-plum">{v.name}</p>
                      {!v.is_active && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-neutral-200 text-neutral-600">
                          Nonaktif
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-neutral-500">
                      {v.phone || 'Tanpa nomor'} • Patokan awal: {formatIdr(v.default_fee_per_pcs)}/pcs
                    </p>
                    {v.address && <p className="text-[11px] text-neutral-400 mt-0.5">{v.address}</p>}
                  </div>
                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <div className="text-left sm:text-right">
                      <p className="text-[10px] uppercase tracking-wider text-neutral-500">Deposit Mengendap</p>
                      <p className="text-sm font-bold text-emerald-700">{formatIdr(v.deposit_balance)}</p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(v)}
                        className="p-1.5 rounded-lg border border-neutral-200 text-neutral-600 hover:text-brand-plum hover:bg-brand-cream/60 cursor-pointer"
                        title="Edit Vendor"
                      >
                        <HandDrawnIcon name="edit" size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteVendor(v)}
                        className="p-1.5 rounded-lg border border-neutral-200 text-neutral-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                        title="Hapus / Nonaktifkan Vendor"
                      >
                        <HandDrawnIcon name="trash" size={14} />
                      </button>
                    </div>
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

      {/* MODAL EDIT VENDOR */}
      {editingVendor && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-xl border border-neutral-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-heading uppercase tracking-wider font-bold text-brand-plum">
                Edit Vendor Makloon
              </h3>
              <button
                type="button"
                onClick={() => setEditingVendor(null)}
                className="text-neutral-400 hover:text-brand-plum cursor-pointer"
              >
                <HandDrawnIcon name="close" size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Nama Vendor</label>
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
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">No. WA / Telp</label>
                  <input
                    type="text"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                    Tarif Patokan/Pcs (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editFee}
                    onChange={(e) => setEditFee(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2"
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
                  value={editDeposit}
                  onChange={(e) => setEditDeposit(e.target.value)}
                  className="w-full rounded-xl border border-neutral-300 px-3 py-2"
                />
              </div>
              {Number(editDeposit || 0) !== editingVendor.deposit_balance && (
                <div className="rounded-xl bg-brand-cream/60 border border-brand-plum/15 p-3 space-y-2">
                  <label className="flex items-center gap-2 text-brand-plum cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editRecordDiffCf}
                      onChange={(e) => setEditRecordDiffCf(e.target.checked)}
                    />
                    <span>
                      Catat selisih deposit ({formatIdr(Number(editDeposit || 0) - editingVendor.deposit_balance)}) ke Mutasi Kas
                    </span>
                  </label>
                  {editRecordDiffCf && (
                    <select
                      value={editWalletId}
                      onChange={(e) => setEditWalletId(e.target.value)}
                      className="w-full rounded-lg border border-neutral-300 px-2.5 py-1.5 bg-white"
                    >
                      {wallets.map((w) => (
                        <option key={w.id} value={w.id}>
                          Dompet: {w.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}
              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Alamat</label>
                <input
                  type="text"
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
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
              <label className="flex items-center gap-2 text-brand-plum cursor-pointer">
                <input
                  type="checkbox"
                  checked={editActive}
                  onChange={(e) => setEditActive(e.target.checked)}
                />
                <span>Vendor Aktif</span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setEditingVendor(null)}>
                  Batal
                </Button>
                <Button type="submit" variant="cta" size="sm" isLoading={updateVendor.isPending}>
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
