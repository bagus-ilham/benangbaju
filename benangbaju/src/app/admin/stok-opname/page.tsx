'use client'

import React, { useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { AdminPageHeader } from '@/shared/components/AdminPageHeader'
import { Button } from '@/shared/components/Button'
import { HandDrawnIcon } from '@/shared/components/HandDrawnIcon'
import { Modal } from '@/shared/components/Modal'
import {
  useStockOpnameData,
  useFinalizeStockOpname,
  useTransferStockBucket,
} from '@/modules/erp/hooks'
import { formatIdr, getTodayWib, STOCK_BUCKET_LABELS } from '@/modules/erp/utils'
import type { StockBucket } from '@/modules/erp/types'

const BUCKETS: StockBucket[] = ['grade_a', 'reject', 'sample', 'display']

export default function StockOpnamePage(): React.JSX.Element {
  const { data, isLoading, error, refetch } = useStockOpnameData()
  const finalizeSo = useFinalizeStockOpname()
  const transferBucket = useTransferStockBucket()

  const [search, setSearch] = useState('')
  const [countedAt, setCountedAt] = useState(getTodayWib)
  const [notes, setNotes] = useState('')
  const [onlyChanged, setOnlyChanged] = useState(false)

  // Local edits maps keyed by variant_id (falls back to server values when untouched)
  const [physicalMap, setPhysicalMap] = useState<Record<string, string>>({})
  const [rejectMap, setRejectMap] = useState<Record<string, string>>({})
  const [sampleMap, setSampleMap] = useState<Record<string, string>>({})
  const [displayMap, setDisplayMap] = useState<Record<string, string>>({})
  const [hppMap, setHppMap] = useState<Record<string, string>>({})
  const [excludeMap, setExcludeMap] = useState<Record<string, boolean>>({})

  // Transfer Bucket Modal state
  const [showTransferModal, setShowTransferModal] = useState(false)
  const [tfVariantId, setTfVariantId] = useState('')
  const [tfFrom, setTfFrom] = useState<StockBucket>('grade_a')
  const [tfTo, setTfTo] = useState<StockBucket>('display')
  const [tfQty, setTfQty] = useState('1')
  const [tfNotes, setTfNotes] = useState('')

  const variants = useMemo(() => data?.variants ?? [], [data])
  const history = useMemo(() => data?.history ?? [], [data])

  const computedRows = useMemo(() => {
    return variants.map((v) => {
      const physical =
        physicalMap[v.id] !== undefined ? Math.max(0, Math.round(Number(physicalMap[v.id]) || 0)) : v.stock
      const physicalReject =
        rejectMap[v.id] !== undefined ? Math.max(0, Math.round(Number(rejectMap[v.id]) || 0)) : v.stock_reject
      const physicalSample =
        sampleMap[v.id] !== undefined ? Math.max(0, Math.round(Number(sampleMap[v.id]) || 0)) : v.stock_sample
      const physicalDisplay =
        displayMap[v.id] !== undefined ? Math.max(0, Math.round(Number(displayMap[v.id]) || 0)) : v.stock_display
      const hpp =
        hppMap[v.id] !== undefined ? Math.max(0, Math.round(Number(hppMap[v.id]) || 0)) : v.hpp_cost
      const isExcluded = excludeMap[v.id] !== undefined ? excludeMap[v.id] : v.exclude_from_asset
      const diff = physical - v.stock
      const anyBucketChanged =
        diff !== 0 ||
        physicalReject !== v.stock_reject ||
        physicalSample !== v.stock_sample ||
        physicalDisplay !== v.stock_display ||
        hppMap[v.id] !== undefined ||
        isExcluded !== v.exclude_from_asset

      return {
        ...v,
        physical,
        physicalReject,
        physicalSample,
        physicalDisplay,
        hpp,
        isExcluded,
        diff,
        anyBucketChanged,
        // Balance Sheet ONLY values physical Grade A stock (virtual add-ons/PO slots & Reject/Sample/Display = Rp0)
        assetValue: isExcluded ? 0 : physical * hpp,
      }
    })
  }, [variants, physicalMap, rejectMap, sampleMap, displayMap, hppMap, excludeMap])

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return computedRows.filter((r) => {
      if (onlyChanged && !r.anyBucketChanged) return false
      if (!q) return true
      return (
        r.sku.toLowerCase().includes(q) ||
        r.product_name.toLowerCase().includes(q) ||
        r.variant_name.toLowerCase().includes(q)
      )
    })
  }, [computedRows, search, onlyChanged])

  const totals = useMemo(() => {
    return computedRows.reduce(
      (acc, r) => ({
        gradeAQty: acc.gradeAQty + (r.isExcluded ? 0 : r.physical),
        excludedQty: acc.excludedQty + (r.isExcluded ? r.physical : 0),
        myQty: acc.myQty + (r.stock_my || 0),
        rejectQty: acc.rejectQty + r.physicalReject,
        sampleQty: acc.sampleQty + r.physicalSample,
        displayQty: acc.displayQty + r.physicalDisplay,
        diffQty: acc.diffQty + (r.isExcluded ? 0 : r.diff),
        assetValue: acc.assetValue + r.assetValue,
        diffValue: acc.diffValue + (r.isExcluded ? 0 : r.diff * r.hpp),
      }),
      {
        gradeAQty: 0,
        excludedQty: 0,
        myQty: 0,
        rejectQty: 0,
        sampleQty: 0,
        displayQty: 0,
        diffQty: 0,
        assetValue: 0,
        diffValue: 0,
      }
    )
  }, [computedRows])

  const handleFinalize = async () => {
    if (computedRows.length === 0) {
      toast.error('Tidak ada varian produk untuk di-opname')
      return
    }
    const ok = window.confirm(
      `Finalisasi Stock Opname untuk ${computedRows.length} varian?\n- Grade A: ${totals.gradeAQty} pcs (selisih ${totals.diffQty >= 0 ? '+' : ''}${totals.diffQty})\n- Reject (B): ${totals.rejectQty} pcs | Sample: ${totals.sampleQty} pcs | Display: ${totals.displayQty} pcs`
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
          physical_reject: r.physicalReject,
          physical_sample: r.physicalSample,
          physical_display: r.physicalDisplay,
          unit_hpp: r.hpp,
          exclude_from_asset: r.isExcluded,
        })),
      })
      toast.success(
        `SO ${res.opname_code} selesai! Nilai aset Grade A: ${formatIdr(res.total_asset_value)}`
      )
      setPhysicalMap({})
      setRejectMap({})
      setSampleMap({})
      setDisplayMap({})
      setHppMap({})
      setExcludeMap({})
      setNotes('')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan Stock Opname')
    }
  }

  const handleTransferSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!tfVariantId) {
      toast.error('Pilih varian produk')
      return
    }
    if (tfFrom === tfTo) {
      toast.error('Ember asal dan tujuan harus berbeda')
      return
    }
    const q = Math.round(Number(tfQty) || 0)
    if (q <= 0) {
      toast.error('Qty minimal 1 pcs')
      return
    }
    try {
      await transferBucket.mutateAsync({
        variant_id: tfVariantId,
        from_bucket: tfFrom,
        to_bucket: tfTo,
        qty: q,
        notes: tfNotes.trim() || null,
      })
      toast.success(
        `Berhasil memindahkan ${q} pcs dari ${STOCK_BUCKET_LABELS[tfFrom]} → ${STOCK_BUCKET_LABELS[tfTo]}`
      )
      setTfQty('1')
      setTfNotes('')
      setShowTransferModal(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memindahkan stok')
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
        subtitle="Catat fisik 4 ember stok (Grade A, Reject, Sample, Display) — hanya Grade A yang tampil di Website & masuk Neraca Aset"
      >
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => setShowTransferModal(true)}>
            <HandDrawnIcon name="refresh" size={14} className="mr-1.5" />
            Pindah Ember Stok
          </Button>
          <Button size="sm" variant="cta" isLoading={finalizeSo.isPending} onClick={handleFinalize}>
            <HandDrawnIcon name="check-circle" size={14} className="mr-1.5" />
            Finalisasi Stock Opname
          </Button>
        </div>
      </AdminPageHeader>

      {/* SUMMARY KPI */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-neutral-200 bg-white p-4">
          <p className="text-[10px] uppercase tracking-wider text-neutral-500">Stok Jualan (Grade A)</p>
          <p className="text-lg font-heading font-bold text-brand-plum mt-1">
            {totals.gradeAQty.toLocaleString('id-ID')} pcs
          </p>
          <p className="text-[11px] text-neutral-500">
            Fisik Gudang • Tampil di Web
            {totals.myQty > 0 ? ` • MY: ${totals.myQty}` : ''}
            {totals.excludedQty > 0 ? ` • ${totals.excludedQty} slot non-fisik dikecualikan` : ''}
          </p>
        </div>
        <div className="rounded-2xl border border-neutral-200 bg-white p-4">
          <p className="text-[10px] uppercase tracking-wider text-neutral-500">Selisih Grade A</p>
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
        <div className="rounded-2xl border border-neutral-200 bg-white p-4 space-y-1">
          <p className="text-[10px] uppercase tracking-wider text-neutral-500">Stok Non-Aset (Rp0)</p>
          <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
            <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800">
              Reject: {totals.rejectQty}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-sky-50 text-sky-800">
              Sample: {totals.sampleQty}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-pink-50 text-pink-800">
              Display: {totals.displayQty}
            </span>
          </div>
          <p className="text-[10px] text-neutral-400">Terpisah dari stok website</p>
        </div>
        <div className="rounded-2xl bg-gradient-to-br from-brand-gold/75 to-brand-cream border border-brand-gold-stroke text-brand-plum p-4">
          <p className="text-[10px] uppercase tracking-wider text-brand-blue-text font-semibold">Nilai Aset Grade A</p>
          <p className="text-lg font-heading font-bold mt-1">{formatIdr(totals.assetValue)}</p>
          <p className="text-[11px] text-neutral-600">Σ (Grade A × HPP)</p>
        </div>
      </div>

      {/* CONTROLS */}
      <section className="rounded-2xl border border-neutral-200 bg-white p-4 md:p-5 shadow-xs space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5">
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

        {/* MOBILE CARDS */}
        <div className="space-y-2.5 md:hidden">
          {filteredRows.map((r) => (
            <div key={r.id} className="rounded-xl border border-neutral-200 p-3 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-brand-cream text-brand-plum">
                    {r.sku || '-'}
                  </span>
                  <p className="text-xs font-semibold text-brand-plum mt-1">{r.product_name}</p>
                  <p className="text-[11px] text-neutral-500">
                    {r.variant_name} • Sistem Grade A: {r.stock}
                    {r.stock_my > 0 ? ` • MY: ${r.stock_my}` : ''}
                  </p>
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
              <div className="grid grid-cols-4 gap-1.5 text-xs">
                <div>
                  <label className="block text-[10px] font-semibold text-brand-plum">Grade A</label>
                  <input
                    type="number"
                    min={0}
                    value={physicalMap[r.id] ?? String(r.stock)}
                    onChange={(e) => setPhysicalMap((prev) => ({ ...prev, [r.id]: e.target.value }))}
                    className="w-full rounded-lg border border-neutral-300 px-2 py-1 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-amber-700">Reject (B)</label>
                  <input
                    type="number"
                    min={0}
                    value={rejectMap[r.id] ?? String(r.stock_reject)}
                    onChange={(e) => setRejectMap((prev) => ({ ...prev, [r.id]: e.target.value }))}
                    className="w-full rounded-lg border border-amber-200 bg-amber-50/40 px-2 py-1 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-sky-700">Sample</label>
                  <input
                    type="number"
                    min={0}
                    value={sampleMap[r.id] ?? String(r.stock_sample)}
                    onChange={(e) => setSampleMap((prev) => ({ ...prev, [r.id]: e.target.value }))}
                    className="w-full rounded-lg border border-sky-200 bg-sky-50/40 px-2 py-1 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-pink-700">Display</label>
                  <input
                    type="number"
                    min={0}
                    value={displayMap[r.id] ?? String(r.stock_display)}
                    onChange={(e) => setDisplayMap((prev) => ({ ...prev, [r.id]: e.target.value }))}
                    className="w-full rounded-lg border border-pink-200 bg-pink-50/40 px-2 py-1 text-xs"
                  />
                </div>
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex-1">
                  <label className="block text-[10px] text-neutral-500">HPP / Pcs (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    value={hppMap[r.id] ?? String(r.hpp_cost)}
                    onChange={(e) => setHppMap((prev) => ({ ...prev, [r.id]: e.target.value }))}
                    className="w-full rounded-lg border border-neutral-300 px-2 py-1 text-xs"
                  />
                </div>
                <label className="inline-flex items-center gap-1.5 text-[10px] text-neutral-600 pt-4 cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={r.isExcluded}
                    onChange={(e) =>
                      setExcludeMap((prev) => ({ ...prev, [r.id]: e.target.checked }))
                    }
                  />
                  <span>Non-Fisik / PO (Rp0)</span>
                </label>
              </div>
            </div>
          ))}
        </div>

        {/* DESKTOP TABLE */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-neutral-200 text-[10px] uppercase tracking-wider text-neutral-500">
                <th className="py-2.5 pr-3">SKU &amp; Produk</th>
                <th className="py-2.5 pr-3">Varian</th>
                <th className="py-2.5 pr-2 text-right">Sis. A</th>
                <th className="py-2.5 pr-2 w-20">Fisik A</th>
                <th className="py-2.5 pr-2 text-right">Selisih</th>
                <th className="py-2.5 pr-2 w-20 text-amber-700">Reject B</th>
                <th className="py-2.5 pr-2 w-20 text-sky-700">Sample</th>
                <th className="py-2.5 pr-2 w-20 text-pink-700">Display</th>
                <th className="py-2.5 pr-2 w-28">HPP / Pcs</th>
                <th className="py-2.5 pr-2 text-center" title="Kecualikan slot jasa/kuota PO dari hitungan fisik gudang & Neraca Aset">
                  Non-Fisik
                </th>
                <th className="py-2.5 text-right">Aset Grade A</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {filteredRows.map((r) => (
                <tr key={r.id} className={`hover:bg-neutral-50 ${r.isExcluded ? 'opacity-60 bg-neutral-50/60' : ''}`}>
                  <td className="py-2.5 pr-3">
                    <span className="font-mono text-[11px] font-semibold text-brand-plum">{r.sku}</span>
                    <p className="text-neutral-700">{r.product_name}</p>
                  </td>
                  <td className="py-2.5 pr-3 text-neutral-600">
                    {r.variant_name}
                    {r.stock_my > 0 && (
                      <span className="ml-1.5 inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded bg-brand-blue-soft text-brand-blue-text">
                        MY: {r.stock_my}
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 pr-2 text-right text-neutral-600">{r.stock}</td>
                  <td className="py-2.5 pr-2">
                    <input
                      type="number"
                      min={0}
                      value={physicalMap[r.id] ?? String(r.stock)}
                      onChange={(e) => setPhysicalMap((prev) => ({ ...prev, [r.id]: e.target.value }))}
                      className="w-full rounded-lg border border-neutral-300 px-2 py-1 text-xs font-semibold text-brand-plum"
                    />
                  </td>
                  <td
                    className={`py-2.5 pr-2 text-right font-semibold ${
                      r.diff === 0 ? 'text-neutral-400' : r.diff > 0 ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    {r.diff > 0 ? '+' : ''}
                    {r.diff}
                  </td>
                  <td className="py-2.5 pr-2">
                    <input
                      type="number"
                      min={0}
                      value={rejectMap[r.id] ?? String(r.stock_reject)}
                      onChange={(e) => setRejectMap((prev) => ({ ...prev, [r.id]: e.target.value }))}
                      className="w-full rounded-lg border border-amber-200 bg-amber-50/40 px-2 py-1 text-xs"
                    />
                  </td>
                  <td className="py-2.5 pr-2">
                    <input
                      type="number"
                      min={0}
                      value={sampleMap[r.id] ?? String(r.stock_sample)}
                      onChange={(e) => setSampleMap((prev) => ({ ...prev, [r.id]: e.target.value }))}
                      className="w-full rounded-lg border border-sky-200 bg-sky-50/40 px-2 py-1 text-xs"
                    />
                  </td>
                  <td className="py-2.5 pr-2">
                    <input
                      type="number"
                      min={0}
                      value={displayMap[r.id] ?? String(r.stock_display)}
                      onChange={(e) => setDisplayMap((prev) => ({ ...prev, [r.id]: e.target.value }))}
                      className="w-full rounded-lg border border-pink-200 bg-pink-50/40 px-2 py-1 text-xs"
                    />
                  </td>
                  <td className="py-2.5 pr-2">
                    <input
                      type="number"
                      min={0}
                      value={hppMap[r.id] ?? String(r.hpp_cost)}
                      onChange={(e) => setHppMap((prev) => ({ ...prev, [r.id]: e.target.value }))}
                      className="w-full rounded-lg border border-neutral-300 px-2 py-1 text-xs"
                    />
                  </td>
                  <td className="py-2.5 pr-2 text-center">
                    <input
                      type="checkbox"
                      checked={r.isExcluded}
                      onChange={(e) =>
                        setExcludeMap((prev) => ({ ...prev, [r.id]: e.target.checked }))
                      }
                      title="Centang jika ini jasa Custom Size / promo Rp1 / slot kuota PO (bukan barang fisik di rak)"
                      className="cursor-pointer"
                    />
                  </td>
                  <td className="py-2.5 text-right font-medium text-brand-plum">
                    {r.isExcluded ? (
                      <span className="text-[10px] text-neutral-400">Non-Fisik (Rp0)</span>
                    ) : (
                      formatIdr(r.assetValue)
                    )}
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
                  <span>Grade A: <strong>{h.total_physical_qty} pcs</strong></span>
                  <span>
                    Selisih:{' '}
                    <strong className={h.total_diff_qty < 0 ? 'text-red-600' : 'text-emerald-700'}>
                      {h.total_diff_qty > 0 ? '+' : ''}
                      {h.total_diff_qty} pcs
                    </strong>
                  </span>
                  <span>Aset Grade A: <strong className="text-brand-plum">{formatIdr(h.total_asset_value)}</strong></span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* MODAL PINDAH EMBER STOK */}
      <Modal
        isOpen={showTransferModal}
        onClose={() => setShowTransferModal(false)}
        title="Pindah Ember Stok"
        size="md"
      >
        <div className="space-y-4">
          <p className="text-xs text-neutral-500">
            cth: Grade A → Display (buat bazar/live), Display → Grade A (pulang event), atau Grade A → Reject (kena noda).
          </p>

          <form onSubmit={handleTransferSubmit} className="space-y-3">
            <div>
              <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                Pilih Varian (SKU + Warna + Ukuran)
              </label>
              <select
                required
                value={tfVariantId}
                onChange={(e) => setTfVariantId(e.target.value)}
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs bg-white"
              >
                <option value="">-- Pilih Varian --</option>
                {variants.map((v) => (
                  <option key={v.id} value={v.id}>
                    [{v.sku}] {v.product_name} ({v.variant_name}) — A:{v.stock} | R:{v.stock_reject} | S:{v.stock_sample} | D:{v.stock_display}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Dari Ember</label>
                <select
                  value={tfFrom}
                  onChange={(e) => setTfFrom(e.target.value as StockBucket)}
                  className="w-full rounded-xl border border-neutral-300 px-2.5 py-2 text-xs bg-white"
                >
                  {BUCKETS.map((b) => (
                    <option key={b} value={b}>
                      {STOCK_BUCKET_LABELS[b]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Ke Ember</label>
                <select
                  value={tfTo}
                  onChange={(e) => setTfTo(e.target.value as StockBucket)}
                  className="w-full rounded-xl border border-neutral-300 px-2.5 py-2 text-xs bg-white"
                >
                  {BUCKETS.map((b) => (
                    <option key={b} value={b}>
                      {STOCK_BUCKET_LABELS[b]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Jumlah (Pcs)</label>
              <input
                type="number"
                min={1}
                required
                value={tfQty}
                onChange={(e) => setTfQty(e.target.value)}
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Keterangan</label>
              <input
                type="text"
                value={tfNotes}
                onChange={(e) => setTfNotes(e.target.value)}
                placeholder="cth: Bawa ke bazar PVJ / Noda lipstik saat fitting"
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setShowTransferModal(false)}>
                Batal
              </Button>
              <Button type="submit" variant="cta" size="sm" isLoading={transferBucket.isPending}>
                Pindahkan Stok
              </Button>
            </div>
          </form>
        </div>
      </Modal>
    </div>
  )
}
