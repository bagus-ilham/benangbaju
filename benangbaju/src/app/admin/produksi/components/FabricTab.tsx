'use client'

import React, { useState } from 'react'
import toast from 'react-hot-toast'
import { Button } from '@/shared/components/Button'
import { useCreateFabricRoll } from '@/modules/erp/hooks'
import {
  convertPurchaseToMeters,
  DEFAULT_METERS_PER_KG,
  formatIdr,
  getTodayWib,
} from '@/modules/erp/utils'
import type { CashWallet, FabricPurchaseUnit, FabricRoll, InvestorLoan } from '@/modules/erp/types'

interface FabricTabProps {
  fabrics: FabricRoll[]
  wallets: CashWallet[]
  defaultWalletId: string
  primaryLoan: InvestorLoan | null
}

export function FabricTab({
  fabrics,
  wallets,
  defaultWalletId,
  primaryLoan,
}: FabricTabProps): React.JSX.Element {
  const createFabric = useCreateFabricRoll()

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
  const [purchasedAt, setPurchasedAt] = useState(getTodayWib)

  const previewMeters = convertPurchaseToMeters(
    purchaseUnit,
    Number(purchaseQty) || 0,
    Number(metersPerKg) || DEFAULT_METERS_PER_KG
  )
  const previewCostPerM =
    previewMeters > 0 ? Math.round((Number(fabricCost) || 0) / previewMeters) : 0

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

  return (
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
            <span>
              Hasil Konversi: <strong>{previewMeters} meter</strong>
            </span>
            <span>
              Harga/meter: <strong>{formatIdr(previewCostPerM)}</strong>
            </span>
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
  )
}
