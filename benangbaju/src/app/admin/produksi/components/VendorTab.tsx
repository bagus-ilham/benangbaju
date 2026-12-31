'use client'

import React, { useState } from 'react'
import toast from 'react-hot-toast'
import { Button } from '@/shared/components/Button'
import { useCreateTailorVendor } from '@/modules/erp/hooks'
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

  const [vendorName, setVendorName] = useState('')
  const [vendorPhone, setVendorPhone] = useState('')
  const [vendorAddress, setVendorAddress] = useState('')
  const [vendorDeposit, setVendorDeposit] = useState('1000000')
  const [vendorFee, setVendorFee] = useState('30000')
  const [vendorWalletId, setVendorWalletId] = useState('')
  const [vendorRecordDepositCf, setVendorRecordDepositCf] = useState(true)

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
                    {v.phone || 'Tanpa nomor'} • Patokan awal: {formatIdr(v.default_fee_per_pcs)}/pcs (fleksibel per model)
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
  )
}
