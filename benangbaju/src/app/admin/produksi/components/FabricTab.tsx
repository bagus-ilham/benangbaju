'use client'

import React, { useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { AdminSearchInput } from '@/shared/components/AdminSearchInput'
import { Button } from '@/shared/components/Button'
import { HandDrawnIcon } from '@/shared/components/HandDrawnIcon'
import { Pagination } from '@/shared/components/Pagination'
import { useClientPagination } from '@/shared/hooks/useClientPagination'
import {
  useCreateFabricRoll,
  useDeleteFabricRestockLog,
  useDeleteFabricRoll,
  useRestockFabricRoll,
  useUpdateFabricRoll,
} from '@/modules/erp/hooks'
import {
  calculateRestockWeightedAverage,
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
  const restockFabric = useRestockFabricRoll()
  const deleteRestockLog = useDeleteFabricRestockLog()
  const updateFabric = useUpdateFabricRoll()
  const deleteFabric = useDeleteFabricRoll()

  // Create form state
  const [inputMode, setInputMode] = useState<'new_purchase' | 'existing_stock'>('new_purchase')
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

  // Search, Filter & Expanded History state
  const [searchQuery, setSearchQuery] = useState('')
  const [stockFilter, setStockFilter] = useState<'all' | 'available' | 'empty'>('all')
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null)

  // Restock Modal state
  const [restockingRoll, setRestockingRoll] = useState<FabricRoll | null>(null)
  const [rsDate, setRsDate] = useState(getTodayWib)
  const [rsSupplier, setRsSupplier] = useState('')
  const [rsUnit, setRsUnit] = useState<FabricPurchaseUnit>('yard')
  const [rsQty, setRsQty] = useState('')
  const [rsMetersPerKg, setRsMetersPerKg] = useState(String(DEFAULT_METERS_PER_KG))
  const [rsCost, setRsCost] = useState('')
  const [rsRecordCf, setRsRecordCf] = useState(true)
  const [rsWalletId, setRsWalletId] = useState('')
  const [rsLinkLoan, setRsLinkLoan] = useState(true)
  const [rsNotes, setRsNotes] = useState('')

  // Edit Modal state
  const [editingRoll, setEditingRoll] = useState<FabricRoll | null>(null)
  const [editMode, setEditMode] = useState<'purchase_data' | 'remaining_only'>('purchase_data')
  const [editSupplier, setEditSupplier] = useState('')
  const [editType, setEditType] = useState('')
  const [editColor, setEditColor] = useState('')
  const [editDate, setEditDate] = useState('')
  const [editUnit, setEditUnit] = useState<FabricPurchaseUnit>('yard')
  const [editQty, setEditQty] = useState('')
  const [editMetersPerKg, setEditMetersPerKg] = useState(String(DEFAULT_METERS_PER_KG))
  const [editCost, setEditCost] = useState('')
  const [editWalletId, setEditWalletId] = useState('')
  const [editSyncCf, setEditSyncCf] = useState(true)
  const [editRemainingOverride, setEditRemainingOverride] = useState('')
  const [editNotes, setEditNotes] = useState('')

  // Autocomplete suggestion lists from existing master fabrics & restock logs
  const { supplierSuggestions, typeSuggestions, colorSuggestions } = useMemo(() => {
    const supSet = new Set<string>()
    const typeSet = new Set<string>()
    const colSet = new Set<string>()
    for (const f of fabrics) {
      if (f.supplier_name?.trim()) supSet.add(f.supplier_name.trim())
      if (f.fabric_type?.trim()) typeSet.add(f.fabric_type.trim())
      if (f.color_name?.trim()) colSet.add(f.color_name.trim())
      for (const l of f.restock_logs || []) {
        if (l.supplier_name?.trim()) supSet.add(l.supplier_name.trim())
      }
    }
    return {
      supplierSuggestions: Array.from(supSet).sort((a, b) => a.localeCompare(b)),
      typeSuggestions: Array.from(typeSet).sort((a, b) => a.localeCompare(b)),
      colorSuggestions: Array.from(colSet).sort((a, b) => a.localeCompare(b)),
    }
  }, [fabrics])

  // Detect if typed fabric_type + color_name already exists in master list
  const matchingExistingMaster = useMemo(() => {
    const nt = fabricType.trim().toLowerCase()
    const nc = colorName.trim().toLowerCase()
    if (!nt || !nc) return null
    return (
      fabrics.find(
        (f) =>
          f.fabric_type.trim().toLowerCase() === nt && f.color_name.trim().toLowerCase() === nc
      ) || null
    )
  }, [fabrics, fabricType, colorName])

  const filteredFabrics = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return fabrics.filter((f) => {
      if (stockFilter === 'available' && f.remaining_meters <= 0) return false
      if (stockFilter === 'empty' && f.remaining_meters > 0) return false
      if (q) {
        const hay = `${f.roll_code} ${f.fabric_type} ${f.color_name} ${f.supplier_name} ${f.notes || ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [fabrics, searchQuery, stockFilter])

  const pagination = useClientPagination(filteredFabrics, { initialPageSize: 15 })

  const previewMeters = convertPurchaseToMeters(
    purchaseUnit,
    Number(purchaseQty) || 0,
    Number(metersPerKg) || DEFAULT_METERS_PER_KG
  )
  const previewCostPerM =
    previewMeters > 0 ? Math.round((Number(fabricCost) || 0) / previewMeters) : 0

  const restockPreviewMeters = convertPurchaseToMeters(
    rsUnit,
    Number(rsQty) || 0,
    Number(rsMetersPerKg) || DEFAULT_METERS_PER_KG
  )
  const restockWeightedPreview = useMemo(() => {
    if (!restockingRoll) return null
    return calculateRestockWeightedAverage({
      currentRemainingMeters: restockingRoll.remaining_meters,
      currentCostPerMeter: restockingRoll.cost_per_meter,
      addedMeters: restockPreviewMeters,
      addedTotalCost: Number(rsCost) || 0,
    })
  }, [restockingRoll, restockPreviewMeters, rsCost])

  const editPreviewMeters = convertPurchaseToMeters(
    editUnit,
    Number(editQty) || 0,
    Number(editMetersPerKg) || DEFAULT_METERS_PER_KG
  )
  const editPreviewCostPerM =
    editPreviewMeters > 0 ? Math.round((Number(editCost) || 0) / editPreviewMeters) : 0

  const openRestockModal = (roll: FabricRoll) => {
    setRestockingRoll(roll)
    setRsDate(getTodayWib())
    setRsSupplier(roll.supplier_name)
    setRsUnit(roll.purchase_unit)
    setRsQty('')
    setRsMetersPerKg(String(roll.meters_per_kg ?? DEFAULT_METERS_PER_KG))
    setRsCost('')
    setRsRecordCf(true)
    setRsWalletId(roll.wallet_id || defaultWalletId)
    setRsLinkLoan(true)
    setRsNotes('')
  }

  const handleSaveRestock = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!restockingRoll) return
    const qty = Number(rsQty)
    if (!qty || qty <= 0) {
      toast.error('Masukkan jumlah restock kain (> 0)')
      return
    }
    try {
      const res = await restockFabric.mutateAsync({
        fabric_roll_id: restockingRoll.id,
        supplier_name: rsSupplier.trim() || restockingRoll.supplier_name,
        purchase_unit: rsUnit,
        purchase_qty: qty,
        meters_per_kg: rsUnit === 'kg' ? Number(rsMetersPerKg) || DEFAULT_METERS_PER_KG : null,
        total_cost: Number(rsCost) || 0,
        wallet_id: rsRecordCf ? rsWalletId || defaultWalletId : null,
        loan_id: rsLinkLoan && primaryLoan ? primaryLoan.id : null,
        purchased_at: rsDate,
        record_cashflow: rsRecordCf,
        notes: rsNotes.trim() || null,
      })
      toast.success(
        `Restock +${res.meters_added}m berhasil! Sisa ${restockingRoll.fabric_type} (${restockingRoll.color_name}) jadi ${res.next_remaining_meters}m (${formatIdr(res.next_cost_per_meter)}/m)`
      )
      setRestockingRoll(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan restock kain')
    }
  }

  const openEditModal = (roll: FabricRoll) => {
    setEditingRoll(roll)
    setEditMode('purchase_data')
    setEditSupplier(roll.supplier_name)
    setEditType(roll.fabric_type)
    setEditColor(roll.color_name)
    setEditDate(roll.purchased_at)
    setEditUnit(roll.purchase_unit)
    setEditQty(String(roll.purchase_qty))
    setEditMetersPerKg(String(roll.meters_per_kg ?? DEFAULT_METERS_PER_KG))
    setEditCost(String(roll.total_cost))
    setEditWalletId(roll.wallet_id || defaultWalletId)
    setEditSyncCf(true)
    setEditRemainingOverride(String(roll.remaining_meters))
    setEditNotes(roll.notes || '')
  }

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingRoll) return
    try {
      if (editMode === 'remaining_only') {
        const rem = Number(editRemainingOverride)
        if (Number.isNaN(rem) || rem < 0) {
          toast.error('Masukkan sisa meter fisik yang valid (>= 0)')
          return
        }
        await updateFabric.mutateAsync({
          id: editingRoll.id,
          mode: 'remaining_only',
          remaining_meters_override: rem,
          notes: editNotes || null,
        })
        toast.success(`Sisa meter ${editingRoll.roll_code} dikoreksi menjadi ${rem} m`)
      } else {
        const qty = Number(editQty)
        if (!qty || qty <= 0) {
          toast.error('Jumlah beli harus lebih dari 0')
          return
        }
        const res = await updateFabric.mutateAsync({
          id: editingRoll.id,
          mode: 'purchase_data',
          supplier_name: editSupplier.trim(),
          fabric_type: editType.trim(),
          color_name: editColor.trim(),
          purchased_at: editDate,
          purchase_unit: editUnit,
          purchase_qty: qty,
          meters_per_kg: editUnit === 'kg' ? Number(editMetersPerKg) || DEFAULT_METERS_PER_KG : null,
          total_cost: Number(editCost) || 0,
          wallet_id: editWalletId || null,
          sync_cashflow: editSyncCf,
          notes: editNotes || null,
        })
        toast.success(
          `Roll ${editingRoll.roll_code} diperbarui (${res.total_meters}m, sisa ${res.remaining_meters}m)`
        )
      }
      setEditingRoll(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memperbarui roll kain')
    }
  }

  const handleMarkEmpty = async (roll: FabricRoll) => {
    if (
      !window.confirm(
        `Tandai kain ${roll.fabric_type} (${roll.color_name}) sebagai HABIS (0 meter)? Tidak akan mengubah Mutasi Kas.`
      )
    ) {
      return
    }
    try {
      await updateFabric.mutateAsync({
        id: roll.id,
        mode: 'remaining_only',
        remaining_meters_override: 0,
        notes: roll.notes || 'Ditandai habis (0m)',
      })
      toast.success(`${roll.fabric_type} (${roll.color_name}) ditandai HABIS (0 m)`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengubah sisa meter')
    }
  }

  const handleDeleteRoll = async (roll: FabricRoll) => {
    if (
      !window.confirm(
        `Hapus master kain ${roll.fabric_type} (${roll.color_name})? Seluruh riwayat pembelian & catatan kas pembelian kain ini juga akan dihapus & saldo dompet dihitung ulang.`
      )
    ) {
      return
    }
    try {
      await deleteFabric.mutateAsync(roll.id)
      toast.success(`Kain ${roll.fabric_type} (${roll.color_name}) berhasil dihapus`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menghapus kain')
    }
  }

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
      if (res.merged) {
        toast.success(
          `Digabung sebagai Restock ke ${res.roll_code}! Sisa jadi ${res.remaining_meters}m (Rata-rata ${formatIdr(res.cost_per_meter)}/m)`
        )
      } else {
        toast.success(`Kain baru tersimpan (${res.roll_code}) — ${previewMeters} m`)
      }
      setPurchaseQty('')
      setFabricCost('')
      setColorName('')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan kain')
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Shared Datalists for Autocomplete */}
      <datalist id="fabric-supplier-suggestions">
        {supplierSuggestions.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
      <datalist id="fabric-type-suggestions">
        {typeSuggestions.map((t) => (
          <option key={t} value={t} />
        ))}
      </datalist>
      <datalist id="fabric-color-suggestions">
        {colorSuggestions.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>

      <section className="lg:col-span-5 rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-4">
        <div>
          <h3 className="text-sm font-heading uppercase tracking-wider font-semibold text-brand-plum">
            {inputMode === 'new_purchase'
              ? 'Beli Kain Baru / Repeat Order'
              : 'Input Stok Kain Lama (Sudah Ada)'}
          </h3>
          <p className="text-xs text-neutral-500">
            Supplier, Jenis Kain, &amp; Warna otomatis menyarankan nama yang pernah diinput. Jenis &amp; warna yang sama otomatis digabung sebagai <strong>Restock</strong> (1 kartu rapi).
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setInputMode('new_purchase')
              setFabricRecordCf(true)
              setFabricLinkLoan(true)
            }}
            className={`py-2 px-2.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
              inputMode === 'new_purchase'
                ? 'bg-brand-gold text-brand-plum border-brand-gold-stroke shadow-2xs'
                : 'bg-neutral-50 text-neutral-600 border-neutral-200 hover:bg-brand-cream/60'
            }`}
          >
            Beli Kain Baru
          </button>
          <button
            type="button"
            onClick={() => {
              setInputMode('existing_stock')
              setFabricRecordCf(false)
              setFabricLinkLoan(false)
            }}
            className={`py-2 px-2.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
              inputMode === 'existing_stock'
                ? 'bg-brand-gold text-brand-plum border-brand-gold-stroke shadow-2xs'
                : 'bg-neutral-50 text-neutral-600 border-neutral-200 hover:bg-brand-cream/60'
            }`}
          >
            Stok Kain Lama (Saldo Awal)
          </button>
        </div>

        {inputMode === 'existing_stock' && (
          <div className="rounded-xl bg-brand-blue-soft/60 border border-brand-blue-stroke p-2.5 text-[11px] text-brand-plum">
            Mode <strong>Stok Kain Lama</strong> tidak memotong saldo dompet maupun Modal Ayah — cocok untuk memasukkan kain yang sudah ada di gudang.
          </div>
        )}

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
                list="fabric-supplier-suggestions"
                required
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder="Pilih / ketik supplier..."
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Jenis Kain</label>
              <input
                type="text"
                list="fabric-type-suggestions"
                required
                value={fabricType}
                onChange={(e) => setFabricType(e.target.value)}
                placeholder="Pilih / ketik jenis kain..."
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Warna</label>
              <input
                type="text"
                list="fabric-color-suggestions"
                required
                value={colorName}
                onChange={(e) => setColorName(e.target.value)}
                placeholder="Pilih / ketik warna..."
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
              />
            </div>
          </div>

          {matchingExistingMaster && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-2.5 text-[11px] text-emerald-900">
              Kain <strong>{matchingExistingMaster.fabric_type} ({matchingExistingMaster.color_name})</strong> sudah ada di daftar (sisa{' '}
              <strong>{matchingExistingMaster.remaining_meters} m</strong>). Saat disimpan akan otomatis digabung sebagai{' '}
              <strong>Restock</strong> dengan harga rata-rata tertimbang!
            </div>
          )}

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
              <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                {inputMode === 'existing_stock' ? 'Est. Nilai Harga (Opsional)' : 'Total Harga (Rp)'}
              </label>
              <input
                type="number"
                min={0}
                required={inputMode === 'new_purchase'}
                value={fabricCost}
                onChange={(e) => setFabricCost(e.target.value)}
                placeholder={inputMode === 'existing_stock' ? '0 jika lupa' : '3500000'}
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
            {matchingExistingMaster ? 'Tambah sebagai Restock Kain' : 'Simpan Stok Kain'}
          </Button>
        </form>
      </section>

      <section className="lg:col-span-7 rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <h3 className="text-sm font-heading uppercase tracking-wider font-semibold text-brand-plum">
            Master Stok Kain ({filteredFabrics.length})
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <AdminSearchInput
              value={searchQuery}
              onChange={(val) => {
                setSearchQuery(val)
                pagination.setPage(1)
              }}
              placeholder="Cari jenis, warna, supplier..."
              className="w-full sm:w-56"
            />
            <select
              value={stockFilter}
              onChange={(e) => {
                setStockFilter(e.target.value as 'all' | 'available' | 'empty')
                pagination.setPage(1)
              }}
              className="rounded-lg border border-neutral-300 px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="all">Semua Stok</option>
              <option value="available">Tersedia (&gt; 0m)</option>
              <option value="empty">Habis (0m)</option>
            </select>
          </div>
        </div>

        {filteredFabrics.length === 0 ? (
          <p className="text-xs text-neutral-500 py-8 text-center">
            Tidak ada kain yang cocok dengan filter.
          </p>
        ) : (
          <>
            <div className="space-y-3">
              {pagination.paginatedItems.map((f) => {
                const logs = f.restock_logs || []
                const isExpanded = expandedHistoryId === f.id
                return (
                  <div
                    key={f.id}
                    className="rounded-xl border border-neutral-200 p-3.5 space-y-2.5"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-xs font-bold text-brand-plum">
                            {f.fabric_type} ({f.color_name})
                          </p>
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-neutral-100 text-neutral-500">
                            {f.roll_code}
                          </span>
                        </div>
                        <p className="text-[11px] text-neutral-500 mt-0.5">
                          Supplier terakhir: <strong>{f.supplier_name}</strong> • Update: {f.purchased_at} • Rata-rata{' '}
                          <strong className="text-brand-plum">{formatIdr(f.cost_per_meter)}/m</strong>
                        </p>
                        {f.notes && <p className="text-[10px] text-neutral-400 mt-0.5">Catatan: {f.notes}</p>}
                      </div>

                      <div className="text-left sm:text-right shrink-0">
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

                    {/* Action Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-100">
                      <button
                        type="button"
                        onClick={() => setExpandedHistoryId(isExpanded ? null : f.id)}
                        className="text-[11px] font-semibold text-brand-blue-text hover:underline cursor-pointer"
                      >
                        {isExpanded ? '▾ Sembunyikan Riwayat Beli' : `▸ Riwayat Beli / Restock (${logs.length})`}
                      </button>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openRestockModal(f)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 text-[11px] font-bold cursor-pointer"
                          title="Repeat Order / Tambah Stok Kain Ini"
                        >
                          <HandDrawnIcon name="plus" size={12} />
                          <span>Restock</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(f)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-brand-gold-stroke bg-brand-cream text-brand-plum hover:bg-brand-gold/50 text-[11px] font-semibold cursor-pointer"
                          title="Edit Detail / Koreksi Sisa Meter"
                        >
                          <HandDrawnIcon name="edit" size={12} />
                          <span>Edit</span>
                        </button>
                        {f.remaining_meters > 0 && (
                          <button
                            type="button"
                            onClick={() => handleMarkEmpty(f)}
                            className="px-2 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 text-[11px] font-semibold cursor-pointer"
                            title="Tandai kain ini habis (0m)"
                          >
                            Habis (0m)
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteRoll(f)}
                          className="p-1.5 rounded-lg border border-red-200 bg-red-50/60 text-red-500 hover:text-red-700 hover:bg-red-100 cursor-pointer"
                          title="Hapus Master Kain"
                        >
                          <HandDrawnIcon name="trash" size={13} />
                        </button>
                      </div>
                    </div>

                    {/* Expandable Restock History */}
                    {isExpanded && (
                      <div className="rounded-xl bg-neutral-50 border border-neutral-200 p-3 space-y-2 text-[11px]">
                        {logs.length === 0 ? (
                          <p className="text-neutral-400 italic">Belum ada riwayat pembelian tercatat.</p>
                        ) : (
                          logs.map((l) => (
                            <div
                              key={l.id}
                              className="flex items-center justify-between gap-2 pb-1.5 border-b border-neutral-200/70 last:border-0 last:pb-0"
                            >
                              <div>
                                <p className="font-semibold text-brand-plum">
                                  {l.purchased_at} • +{l.purchase_qty} {l.purchase_unit} (+{l.meters_added} m)
                                </p>
                                <p className="text-[10px] text-neutral-500">
                                  {l.supplier_name} • {formatIdr(l.total_cost)} ({formatIdr(l.cost_per_meter)}/m)
                                  {l.notes ? ` • ${l.notes}` : ''}
                                </p>
                              </div>
                              {logs.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (
                                      window.confirm(
                                        `Batalkan & hapus riwayat restock +${l.meters_added}m tanggal ${l.purchased_at}? Sisa meter akan dikurangi kembali & mutasi kas terkait akan dihapus.`
                                      )
                                    ) {
                                      deleteRestockLog.mutate(l.id, {
                                        onSuccess: () => toast.success('Riwayat restock dibatalkan'),
                                        onError: (err) =>
                                          toast.error(
                                            err instanceof Error ? err.message : 'Gagal menghapus restock'
                                          ),
                                      })
                                    }
                                  }}
                                  className="text-neutral-400 hover:text-red-600 p-1 cursor-pointer shrink-0"
                                  title="Batalkan restock ini"
                                >
                                  <HandDrawnIcon name="trash" size={12} />
                                </button>
                              )}
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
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

      {/* MODAL + RESTOCK / REPEAT ORDER KAIN */}
      {restockingRoll && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-xl border border-neutral-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-heading uppercase tracking-wider font-bold text-brand-plum">
                  Restock / Repeat Order Kain
                </h3>
                <p className="text-[11px] text-neutral-500">
                  {restockingRoll.fabric_type} ({restockingRoll.color_name}) • Sisa saat ini:{' '}
                  <strong>{restockingRoll.remaining_meters} m</strong> @{' '}
                  {formatIdr(restockingRoll.cost_per_meter)}/m
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRestockingRoll(null)}
                className="text-neutral-400 hover:text-brand-plum cursor-pointer"
              >
                <HandDrawnIcon name="close" size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveRestock} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Tanggal Beli</label>
                  <input
                    type="date"
                    required
                    value={rsDate}
                    onChange={(e) => setRsDate(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Supplier</label>
                  <input
                    type="text"
                    list="fabric-supplier-suggestions"
                    required
                    value={rsSupplier}
                    onChange={(e) => setRsSupplier(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Satuan</label>
                  <select
                    value={rsUnit}
                    onChange={(e) => setRsUnit(e.target.value as FabricPurchaseUnit)}
                    className="w-full rounded-xl border border-neutral-300 px-2.5 py-2 bg-white"
                  >
                    <option value="yard">Yard</option>
                    <option value="meter">Meter</option>
                    <option value="kg">Kg</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Jumlah Tambah</label>
                  <input
                    type="number"
                    step="0.1"
                    min={0.1}
                    required
                    value={rsQty}
                    onChange={(e) => setRsQty(e.target.value)}
                    placeholder="cth: 50"
                    className="w-full rounded-xl border border-neutral-300 px-2.5 py-2"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Total Harga (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={rsCost}
                    onChange={(e) => setRsCost(e.target.value)}
                    placeholder="1600000"
                    className="w-full rounded-xl border border-neutral-300 px-2.5 py-2"
                  />
                </div>
              </div>

              {rsUnit === 'kg' && (
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                    Rasio Meter per Kg
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min={0.5}
                    value={rsMetersPerKg}
                    onChange={(e) => setRsMetersPerKg(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2"
                  />
                </div>
              )}

              {restockWeightedPreview && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 space-y-1 text-emerald-900">
                  <div className="flex justify-between">
                    <span>Tambahan Meter:</span>
                    <strong>+{restockPreviewMeters} m ({formatIdr(restockWeightedPreview.addedCostPerMeter)}/m)</strong>
                  </div>
                  <div className="flex justify-between pt-1 border-t border-emerald-200">
                    <span>Sisa Gabungan Baru:</span>
                    <strong>{restockWeightedPreview.nextRemainingMeters} m</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Harga Rata-Rata Baru (Weighted Avg):</span>
                    <strong>{formatIdr(restockWeightedPreview.nextCostPerMeter)}/m</strong>
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <label className="flex items-center gap-2 text-brand-plum cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rsRecordCf}
                    onChange={(e) => setRsRecordCf(e.target.checked)}
                  />
                  <span>Otomatis potong saldo dompet (Cashflow Keluar)</span>
                </label>
                {rsRecordCf && (
                  <select
                    value={rsWalletId || defaultWalletId}
                    onChange={(e) => setRsWalletId(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2 bg-white"
                  >
                    {wallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        Bayar dari: {w.name}
                      </option>
                    ))}
                  </select>
                )}
                {primaryLoan && (
                  <label className="flex items-center gap-2 text-brand-plum cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rsLinkLoan}
                      onChange={(e) => setRsLinkLoan(e.target.checked)}
                    />
                    <span>Hitung sebagai serapan pos Kain Modal Ayah</span>
                  </label>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Catatan (opsional)</label>
                <input
                  type="text"
                  value={rsNotes}
                  onChange={(e) => setRsNotes(e.target.value)}
                  placeholder="cth: Repeat order batch Februari"
                  className="w-full rounded-xl border border-neutral-300 px-3 py-2"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setRestockingRoll(null)}>
                  Batal
                </Button>
                <Button type="submit" variant="cta" size="sm" isLoading={restockFabric.isPending}>
                  Simpan Restock Kain
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL EDIT ROLL KAIN (2 MODE) */}
      {editingRoll && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-xl border border-neutral-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-heading uppercase tracking-wider font-bold text-brand-plum">
                  Edit Master Kain — {editingRoll.roll_code}
                </h3>
                <p className="text-[11px] text-neutral-500">
                  Total masuk {editingRoll.total_meters}m • Sisa saat ini {editingRoll.remaining_meters}m
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingRoll(null)}
                className="text-neutral-400 hover:text-brand-plum cursor-pointer"
              >
                <HandDrawnIcon name="close" size={18} />
              </button>
            </div>

            {/* Mode switcher */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setEditMode('purchase_data')}
                className={`py-2 px-3 rounded-xl text-xs font-semibold border cursor-pointer ${
                  editMode === 'purchase_data'
                    ? 'bg-brand-gold text-brand-plum border-brand-gold-stroke'
                    : 'bg-neutral-50 text-neutral-600 border-neutral-200'
                }`}
              >
                1. Edit Data Beli Awal
              </button>
              <button
                type="button"
                onClick={() => setEditMode('remaining_only')}
                className={`py-2 px-3 rounded-xl text-xs font-semibold border cursor-pointer ${
                  editMode === 'remaining_only'
                    ? 'bg-brand-gold text-brand-plum border-brand-gold-stroke'
                    : 'bg-neutral-50 text-neutral-600 border-neutral-200'
                }`}
              >
                2. Koreksi Sisa Fisik Saja
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3 text-xs">
              {editMode === 'remaining_only' ? (
                <>
                  <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-[11px] text-amber-900">
                    Gunakan mode ini jika ada susut/kain rusak/opname fisik gudang. Tidak mengubah nominal Mutasi Kas pembelian awal.
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                      Sisa Meter Fisik Sekarang (m)
                    </label>
                    <input
                      type="number"
                      step="0.05"
                      min={0}
                      required
                      value={editRemainingOverride}
                      onChange={(e) => setEditRemainingOverride(e.target.value)}
                      className="w-full rounded-xl border border-neutral-300 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                      Catatan Koreksi
                    </label>
                    <input
                      type="text"
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                      placeholder="cth: Hasil ukur ulang gudang"
                      className="w-full rounded-xl border border-neutral-300 px-3 py-2"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                        Tanggal Beli
                      </label>
                      <input
                        type="date"
                        value={editDate}
                        onChange={(e) => setEditDate(e.target.value)}
                        required
                        className="w-full rounded-xl border border-neutral-300 px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                        Supplier
                      </label>
                      <input
                        type="text"
                        list="fabric-supplier-suggestions"
                        value={editSupplier}
                        onChange={(e) => setEditSupplier(e.target.value)}
                        required
                        className="w-full rounded-xl border border-neutral-300 px-3 py-2"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                        Jenis Kain
                      </label>
                      <input
                        type="text"
                        list="fabric-type-suggestions"
                        value={editType}
                        onChange={(e) => setEditType(e.target.value)}
                        required
                        className="w-full rounded-xl border border-neutral-300 px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Warna</label>
                      <input
                        type="text"
                        list="fabric-color-suggestions"
                        value={editColor}
                        onChange={(e) => setEditColor(e.target.value)}
                        required
                        className="w-full rounded-xl border border-neutral-300 px-3 py-2"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Satuan</label>
                      <select
                        value={editUnit}
                        onChange={(e) => setEditUnit(e.target.value as FabricPurchaseUnit)}
                        className="w-full rounded-xl border border-neutral-300 px-2.5 py-2 bg-white"
                      >
                        <option value="yard">Yard</option>
                        <option value="meter">Meter</option>
                        <option value="kg">Kg</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Jumlah</label>
                      <input
                        type="number"
                        step="0.1"
                        min={0.1}
                        required
                        value={editQty}
                        onChange={(e) => setEditQty(e.target.value)}
                        className="w-full rounded-xl border border-neutral-300 px-2.5 py-2"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                        Total Harga (Rp)
                      </label>
                      <input
                        type="number"
                        min={0}
                        required
                        value={editCost}
                        onChange={(e) => setEditCost(e.target.value)}
                        className="w-full rounded-xl border border-neutral-300 px-2.5 py-2"
                      />
                    </div>
                  </div>

                  {editUnit === 'kg' && (
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                        Rasio Meter per Kg
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        min={0.5}
                        value={editMetersPerKg}
                        onChange={(e) => setEditMetersPerKg(e.target.value)}
                        className="w-full rounded-xl border border-neutral-300 px-3 py-2"
                      />
                    </div>
                  )}

                  <div className="rounded-xl bg-brand-cream/70 border border-brand-plum/15 p-3 flex justify-between">
                    <span>
                      Total Baru: <strong>{editPreviewMeters} m</strong>
                    </span>
                    <span>
                      Harga/m: <strong>{formatIdr(editPreviewCostPerM)}</strong>
                    </span>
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
                    <span>Sinkronkan perubahan harga &amp; tanggal ke Mutasi Kas</span>
                  </label>
                  {editSyncCf && (
                    <select
                      value={editWalletId}
                      onChange={(e) => setEditWalletId(e.target.value)}
                      className="w-full rounded-xl border border-neutral-300 px-3 py-2 bg-white"
                    >
                      {wallets.map((w) => (
                        <option key={w.id} value={w.id}>
                          Dompet: {w.name}
                        </option>
                      ))}
                    </select>
                  )}
                </>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setEditingRoll(null)}>
                  Batal
                </Button>
                <Button type="submit" variant="cta" size="sm" isLoading={updateFabric.isPending}>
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
