'use client'

import React, { useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { AdminPageHeader } from '@/shared/components/AdminPageHeader'
import { Button } from '@/shared/components/Button'
import { HandDrawnIcon } from '@/shared/components/HandDrawnIcon'
import { useStockOpnameData, useFinalizeStockOpname } from '@/modules/erp/hooks'
import { formatIdr } from '@/modules/erp/utils'

const TODAY = () => new Date().toISOString().slice(0, 10)

export default function StockOpnamePage(): React.JSX.Element {
  const { data, isLoading, error, refetch } = useStockOpnameData()
  const finalizeSo = useFinalizeStockOpname()

  const [search, setSearch] = useState('')
  const [countedAt, setCountedAt] = useState(TODAY)
  const [notes, setNotes] = useState('')
  const [onlyChanged, setOnlyChanged] = useState(false)

  // Local edits map keyed by variant_id (falls back to server values when untouched)
  const [physicalMap, setPhysicalMap] = useState<Record<string, string>>({})
  const [hppMap, setHppMap] = useState<Record<string, string>>({})

  const variants = useMemo(() => data?.variants ?? [], [data])
  const history = useMemo(() => data?.history ?? [], [data])

  const computedRows = useMemo(() => {
    return variants.map((v) => {
      const physical =
        physicalMap[v.id] !== undefined ? Math.max(0, Math.round(Number(physicalMap[v.id]) || 0)) : v.stock
      const hpp =
        hppMap[v.id] !== undefined ? Math.max(0, Math.round(Number(hppMap[v.id]) || 0)) : v.hpp_cost
      const diff = physical - v.stock
      return {
        ...v,
        physical,
        hpp,
        diff,
        assetValue: physical * hpp,
      }
    })
  }, [variants, physicalMap, hppMap])

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return computedRows.filter((r) => {
      if (onlyChanged && r.diff === 0 && hppMap[r.id] === undefined) return false
      if (!q) return true
      return (
        r.sku.toLowerCase().includes(q) ||
        r.product_name.toLowerCase().includes(q) ||
        r.variant_name.toLowerCase().includes(q)
      )
    })
  }, [computedRows, search, onlyChanged, hppMap])

  const totals = useMemo(() => {
    return computedRows.reduce(
      (acc, r) => ({
        physicalQty: acc.physicalQty + r.physical,
        diffQty: acc.diffQty + r.diff,
        assetValue: acc.assetValue + r.assetValue,
        diffValue: acc.diffValue + r.diff * r.hpp,
      }),
      { physicalQty: 0, diffQty: 0, assetValue: 0, diffValue: 0 }
    )
  }, [computedRows])

  const handleFinalize = async () => {
    if (computedRows.length === 0) {
      toast.error('Tidak ada varian produk untuk di-opname')
      return
    }
    const ok = window.confirm(
      `Finalisasi Stock Opname untuk ${computedRows.length} varian? Total fisik ${totals.physicalQty} pcs (selisih ${totals.diffQty >= 0 ? '+' : ''}${totals.diffQty} pcs). Stok katalog & mutasi stok akan langsung diperbarui.`
    )
    if (!ok) return

    try {
      const res = await finalizeSo.mutateAsync({
        counted_at: countedAt,
        notes: notes.trim() || null,
        items: computedRows.map((r) => ({
          variant_id: r.id,
          sku: r.sku,
          product_name: r.product_name,
          variant_name: r.variant_name,
          system_stock: r.stock,
          physical_stock: r.physical,
          unit_hpp: r.hpp,
        })),
      })
      toast.success(
        `SO ${res.opname_code} selesai! Total nilai stok baju jadi: ${formatIdr(res.total_asset_value)}`
      )
      setPhysicalMap({})
      setHppMap({})
      setNotes('')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan Stock Opname')
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <AdminPageHeader title="Stock Opname (SO)" subtitle="Memuat seluruh varian SKU + Warna + Ukuran..." />
        <div className="h-48 rounded-2xl bg-neutral-100 animate-pulse" />
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="space-y-4">
        <AdminPageHeader title="Stock Opname (SO)" subtitle="Hitung fisik stok per SKU + Warna + Ukuran & valuasi aset" />
        <div className="p-6 rounded-2xl border border-amber-200 bg-amber-50 text-amber-900 space-y-3">
          <p className="text-sm font-semibold">Database Mini-ERP Belum Siap</p>
          <p className="text-xs">{error instanceof Error ? error.message : 'Gagal memuat data Stock Opname.'}</p>
          <Button size="sm" variant="outline" onClick={() => refetch()}>
            Muat Ulang
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Stock Opname (SO)"
        subtitle="Input jumlah fisik & HPP per varian (SKU + Warna + Ukuran) — otomatis sync ke katalog & Neraca Aset"
      >
        <Button size="sm" variant="cta" isLoading={finalizeSo.isPending} onClick={handleFinalize}>
          <HandDrawnIcon name="check-circle" size={14} className="mr-1.5" />
          Finalisasi Stock Opname
        </Button>
      </AdminPageHeader>

      {/* SUMMARY KPI */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-neutral-200 bg-white p-4">
          <p className="text-[10px] uppercase tracking-wider text-neutral-500">Total Varian</p>
          <p className="text-lg font-heading font-bold text-brand-plum mt-1">{computedRows.length}</p>
          <p className="text-[11px] text-neutral-500">SKU + Warna + Ukuran</p>
        </div>
        <div className="rounded-2xl border border-neutral-200 bg-white p-4">
          <p className="text-[10px] uppercase tracking-wider text-neutral-500">Total Stok Fisik</p>
          <p className="text-lg font-heading font-bold text-brand-plum mt-1">
            {totals.physicalQty.toLocaleString('id-ID')} pcs
          </p>
          <p className="text-[11px] text-neutral-500">Hasil hitung aktual</p>
        </div>
        <div className="rounded-2xl border border-neutral-200 bg-white p-4">
          <p className="text-[10px] uppercase tracking-wider text-neutral-500">Total Selisih</p>
          <p
            className={`text-lg font-heading font-bold mt-1 ${
              totals.diffQty === 0
                ? 'text-brand-plum'
                : totals.diffQty > 0
                  ? 'text-emerald-700'
                  : 'text-red-600'
            }`}
          >
            {totals.diffQty > 0 ? '+' : ''}
            {totals.diffQty} pcs
          </p>
          <p className="text-[11px] text-neutral-500">{formatIdr(totals.diffValue)}</p>
        </div>
        <div className="rounded-2xl bg-brand-plum text-brand-cream p-4">
          <p className="text-[10px] uppercase tracking-wider text-brand-cream/70">Nilai Aset Baju Jadi</p>
          <p className="text-lg font-heading font-bold mt-1">{formatIdr(totals.assetValue)}</p>
          <p className="text-[11px] text-brand-cream/75">Σ (Stok Fisik × HPP)</p>
        </div>
      </div>

      {/* CONTROLS */}
      <section className="rounded-2xl border border-neutral-200 bg-white p-4 md:p-5 shadow-xs space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari SKU, nama produk, warna, ukuran..."
              className="w-full rounded-xl border border-neutral-300 px-3.5 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-brand-plum/30"
            />
          </div>
          <div className="md:col-span-3">
            <input
              type="date"
              value={countedAt}
              onChange={(e) => setCountedAt(e.target.value)}
              className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
            />
          </div>
          <div className="md:col-span-4">
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Catatan SO (cth: SO Awal Tahun 2027)"
              className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
            />
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-neutral-600 cursor-pointer">
          <input
            type="checkbox"
            checked={onlyChanged}
            onChange={(e) => setOnlyChanged(e.target.checked)}
          />
          <span>Tampilkan hanya varian yang berubah / memiliki selisih</span>
        </label>

        {/* MOBILE CARDS + DESKTOP TABLE */}
        <div className="space-y-2.5 md:hidden">
          {filteredRows.map((r) => (
            <div key={r.id} className="rounded-xl border border-neutral-200 p-3 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-brand-cream text-brand-plum">
                    {r.sku || '-'}
                  </span>
                  <p className="text-xs font-semibold text-brand-plum mt-1">{r.product_name}</p>
                  <p className="text-[11px] text-neutral-500">{r.variant_name}</p>
                </div>
                <span
                  className={`text-xs font-bold ${
                    r.diff === 0 ? 'text-neutral-400' : r.diff > 0 ? 'text-emerald-700' : 'text-red-600'
                  }`}
                >
                  {r.diff > 0 ? '+' : ''}
                  {r.diff}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs">
                <div>
                  <span className="block text-[10px] text-neutral-500">Stok Sistem</span>
                  <span className="font-semibold text-neutral-700">{r.stock}</span>
                </div>
                <div>
                  <label className="block text-[10px] text-neutral-500">Stok Fisik</label>
                  <input
                    type="number"
                    min={0}
                    value={physicalMap[r.id] ?? String(r.stock)}
                    onChange={(e) => setPhysicalMap((prev) => ({ ...prev, [r.id]: e.target.value }))}
                    className="w-full rounded-lg border border-neutral-300 px-2 py-1 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-neutral-500">HPP/Pcs (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    value={hppMap[r.id] ?? String(r.hpp_cost)}
                    onChange={(e) => setHppMap((prev) => ({ ...prev, [r.id]: e.target.value }))}
                    className="w-full rounded-lg border border-neutral-300 px-2 py-1 text-xs"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-neutral-200 text-[10px] uppercase tracking-wider text-neutral-500">
                <th className="py-2.5 pr-3">SKU & Produk</th>
                <th className="py-2.5 pr-3">Varian</th>
                <th className="py-2.5 pr-3 text-right">Stok Sistem</th>
                <th className="py-2.5 pr-3 w-28">Stok Fisik</th>
                <th className="py-2.5 pr-3 text-right">Selisih</th>
                <th className="py-2.5 pr-3 w-36">HPP / Pcs (Rp)</th>
                <th className="py-2.5 text-right">Nilai Aset</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {filteredRows.map((r) => (
                <tr key={r.id} className="hover:bg-neutral-50">
                  <td className="py-2.5 pr-3">
                    <span className="font-mono text-[11px] font-semibold text-brand-plum">{r.sku}</span>
                    <p className="text-neutral-700">{r.product_name}</p>
                  </td>
                  <td className="py-2.5 pr-3 text-neutral-600">{r.variant_name}</td>
                  <td className="py-2.5 pr-3 text-right text-neutral-600">{r.stock}</td>
                  <td className="py-2.5 pr-3">
                    <input
                      type="number"
                      min={0}
                      value={physicalMap[r.id] ?? String(r.stock)}
                      onChange={(e) => setPhysicalMap((prev) => ({ ...prev, [r.id]: e.target.value }))}
                      className="w-full rounded-lg border border-neutral-300 px-2.5 py-1.5 text-xs font-semibold text-brand-plum"
                    />
                  </td>
                  <td
                    className={`py-2.5 pr-3 text-right font-semibold ${
                      r.diff === 0 ? 'text-neutral-400' : r.diff > 0 ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    {r.diff > 0 ? '+' : ''}
                    {r.diff}
                  </td>
                  <td className="py-2.5 pr-3">
                    <input
                      type="number"
                      min={0}
                      value={hppMap[r.id] ?? String(r.hpp_cost)}
                      onChange={(e) => setHppMap((prev) => ({ ...prev, [r.id]: e.target.value }))}
                      className="w-full rounded-lg border border-neutral-300 px-2.5 py-1.5 text-xs"
                    />
                  </td>
                  <td className="py-2.5 text-right font-medium text-brand-plum">
                    {formatIdr(r.assetValue)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* RIWAYAT STOCK OPNAME */}
      <section className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-3">
        <h3 className="text-sm font-heading uppercase tracking-wider font-semibold text-brand-plum">
          Riwayat Stock Opname ({history.length})
        </h3>
        {history.length === 0 ? (
          <p className="text-xs text-neutral-500 py-6 text-center">Belum ada riwayat Stock Opname.</p>
        ) : (
          <div className="divide-y divide-neutral-100 text-xs">
            {history.map((h) => (
              <div key={h.id} className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <span className="font-bold text-brand-plum">{h.opname_code}</span>
                  <span className="text-neutral-500 ml-2">{h.counted_at}</span>
                  {h.notes && <p className="text-[11px] text-neutral-500 mt-0.5">{h.notes}</p>}
                </div>
                <div className="flex flex-wrap gap-3 text-[11px]">
                  <span>Fisik: <strong>{h.total_physical_qty} pcs</strong></span>
                  <span>
                    Selisih:{' '}
                    <strong className={h.total_diff_qty < 0 ? 'text-red-600' : 'text-emerald-700'}>
                      {h.total_diff_qty > 0 ? '+' : ''}
                      {h.total_diff_qty} pcs
                    </strong>
                  </span>
                  <span>Nilai Aset: <strong className="text-brand-plum">{formatIdr(h.total_asset_value)}</strong></span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
