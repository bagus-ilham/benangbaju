'use client'

import React, { useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { AdminSearchInput } from '@/shared/components/AdminSearchInput'
import { Button } from '@/shared/components/Button'
import { HandDrawnIcon } from '@/shared/components/HandDrawnIcon'
import { Pagination } from '@/shared/components/Pagination'
import { useClientPagination } from '@/shared/hooks/useClientPagination'
import {
  useDeleteChannelMonthlyPnl,
  useImportMetaCsvMonths,
  useSyncCashflowOpexToPnl,
  useUpsertChannelMonthlyPnl,
  useUpsertMonthlyAdsOpex,
} from '@/modules/erp/pnl-hooks'
import {
  parseMetaInvoiceCsv,
  parseShopeeIncomeWorkbook,
  parseTikTokIncomeWorkbook,
  type ParsedMetaCsvResult,
  type ParsedShopeeIncome,
  type ParsedTikTokIncome,
} from '@/modules/erp/parsers'
import { formatIdr } from '@/modules/erp/utils'
import type { ConsolidatedMonthlyPnl, MonthlyPnlChannelRecord } from '@/modules/erp/types'

interface PnlUploadOpexTabProps {
  monthlyRows: ConsolidatedMonthlyPnl[]
  channelRecords: MonthlyPnlChannelRecord[]
}

export function PnlUploadOpexTab({
  monthlyRows,
  channelRecords,
}: PnlUploadOpexTabProps): React.JSX.Element {
  const upsertPnl = useUpsertChannelMonthlyPnl()
  const deleteChannelPnl = useDeleteChannelMonthlyPnl()
  const upsertAdsOpex = useUpsertMonthlyAdsOpex()
  const syncCfOpex = useSyncCashflowOpexToPnl()
  const importMeta = useImportMetaCsvMonths()

  const [recSearch, setRecSearch] = useState('')
  const [editingRec, setEditingRec] = useState<MonthlyPnlChannelRecord | null>(null)
  const [eQtySold, setEQtySold] = useState('0')
  const [eQtyRefund, setEQtyRefund] = useState('0')
  const [eGross, setEGross] = useState('0')
  const [eFee, setEFee] = useState('0')
  const [eNet, setENet] = useState('0')
  const [eHpp, setEHpp] = useState('0')

  const editableRecords = useMemo(() => {
    const q = recSearch.trim().toLowerCase()
    return channelRecords
      .filter((r) => r.channel !== 'historical_combined')
      .filter((r) => {
        if (!q) return true
        return `${r.period_ym} ${r.channel} ${r.file_name || ''} ${r.notes || ''}`
          .toLowerCase()
          .includes(q)
      })
      .sort((a, b) => b.period_ym.localeCompare(a.period_ym))
  }, [channelRecords, recSearch])

  const recPagination = useClientPagination(editableRecords, { initialPageSize: 10 })

  const openEditRec = (r: MonthlyPnlChannelRecord) => {
    setEditingRec(r)
    setEQtySold(String(r.qty_sold))
    setEQtyRefund(String(r.qty_refund))
    setEGross(String(r.gross_revenue))
    setEFee(String(r.marketplace_fee))
    setENet(String(r.net_payout))
    setEHpp(String(r.hpp_total))
  }

  const handleSaveEditRec = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingRec || editingRec.channel === 'historical_combined') return
    try {
      await upsertPnl.mutateAsync({
        period_ym: editingRec.period_ym,
        channel: editingRec.channel,
        qty_sold: Math.max(0, Math.round(Number(eQtySold) || 0)),
        qty_refund: Math.max(0, Math.round(Number(eQtyRefund) || 0)),
        gross_revenue: Math.max(0, Math.round(Number(eGross) || 0)),
        marketplace_fee: Math.max(0, Math.round(Number(eFee) || 0)),
        net_payout: Math.max(0, Math.round(Number(eNet) || 0)),
        hpp_total: Math.max(0, Math.round(Number(eHpp) || 0)),
        source: 'manual',
        file_name: editingRec.file_name,
      })
      toast.success(`Rekap ${editingRec.channel.toUpperCase()} (${editingRec.period_ym}) diperbarui`)
      setEditingRec(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memperbarui rekap channel')
    }
  }

  const [shopeePreview, setShopeePreview] = useState<ParsedShopeeIncome | null>(null)
  const [tiktokPreview, setTiktokPreview] = useState<ParsedTikTokIncome | null>(null)
  const [metaPreview, setMetaPreview] = useState<ParsedMetaCsvResult | null>(null)

  const initialYm = '2027-01'
  const initialRow = monthlyRows.find((r) => r.period_ym === initialYm)?.ads_opex

  const [editYm, setEditYm] = useState(initialYm)
  const [fShopeeAds, setFShopeeAds] = useState(String(initialRow?.shopee_ads ?? 0))
  const [fMetaReg, setFMetaReg] = useState(String(initialRow?.meta_ads_regular ?? 0))
  const [fMetaCpas, setFMetaCpas] = useState(String(initialRow?.meta_ads_cpas ?? 0))
  const [fTiktokAds, setFTiktokAds] = useState(String(initialRow?.tiktok_gmv_ads ?? 0))
  const [fSampleCost, setFSampleCost] = useState(String(initialRow?.sample_affiliate_cost ?? 0))
  const [fSalaries, setFSalaries] = useState(String(initialRow?.salaries_bonus ?? 2500000))
  const [fUtilities, setFUtilities] = useState(String(initialRow?.utilities_internet ?? 280000))
  const [fEventTrans, setFEventTrans] = useState(String(initialRow?.event_transport ?? 600000))
  const [fContentSoft, setFContentSoft] = useState(String(initialRow?.content_software ?? 0))

  const handleSelectEditYm = (ym: string) => {
    setEditYm(ym)
    const row = monthlyRows.find((r) => r.period_ym === ym)?.ads_opex
    if (row) {
      setFShopeeAds(String(row.shopee_ads))
      setFMetaReg(String(row.meta_ads_regular))
      setFMetaCpas(String(row.meta_ads_cpas))
      setFTiktokAds(String(row.tiktok_gmv_ads))
      setFSampleCost(String(row.sample_affiliate_cost))
      setFSalaries(String(row.salaries_bonus))
      setFUtilities(String(row.utilities_internet))
      setFEventTrans(String(row.event_transport))
      setFContentSoft(String(row.content_software))
    } else {
      setFShopeeAds('0')
      setFMetaReg('0')
      setFMetaCpas('0')
      setFTiktokAds('0')
      setFSampleCost('0')
      setFSalaries('2500000')
      setFUtilities('280000')
      setFEventTrans('600000')
      setFContentSoft('0')
    }
  }

  const handleSyncFromCashflow = async () => {
    try {
      const res = await syncCfOpex.mutateAsync(editYm)
      if (res.salaries_bonus > 0) setFSalaries(String(res.salaries_bonus))
      if (res.utilities_internet > 0) setFUtilities(String(res.utilities_internet))
      if (res.content_software > 0) setFContentSoft(String(res.content_software))
      if (res.event_transport > 0) setFEventTrans(String(res.event_transport))
      if (res.sample_affiliate_cost > 0) setFSampleCost(String(res.sample_affiliate_cost))
      const totalPulled =
        res.salaries_bonus +
        res.utilities_internet +
        res.content_software +
        res.event_transport +
        res.sample_affiliate_cost
      if (totalPulled === 0) {
        toast('Belum ada pengeluaran Opex/Sample di Cashflow bulan ini', { icon: 'ℹ️' })
      } else {
        toast.success(`Opex Cashflow ${editYm} berhasil ditarik ke P&L (${formatIdr(totalPulled)})!`)
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menarik Opex dari Cashflow')
    }
  }

  const handleShopeeFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const buf = await file.arrayBuffer()
      const parsed = parseShopeeIncomeWorkbook(buf, file.name)
      setShopeePreview(parsed)
      toast.success(`Shopee terbaca (${parsed.periodYm}): Omzet ${formatIdr(parsed.grossRevenue)}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal membaca file Excel Shopee')
    }
  }

  const handleSaveShopee = async () => {
    if (!shopeePreview) return
    try {
      await upsertPnl.mutateAsync({
        period_ym: shopeePreview.periodYm,
        channel: 'shopee',
        qty_sold: shopeePreview.qtySold,
        qty_refund: shopeePreview.qtyRefund,
        gross_revenue: shopeePreview.grossRevenue,
        marketplace_fee: shopeePreview.marketplaceFee,
        net_payout: shopeePreview.netPayout,
        hpp_total: shopeePreview.estimatedHpp,
        source: 'csv_import',
        file_name: shopeePreview.fileName,
      })
      toast.success(`Data Shopee ${shopeePreview.periodYm} tersimpan ke P&L!`)
      setShopeePreview(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan data Shopee')
    }
  }

  const handleTikTokFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const buf = await file.arrayBuffer()
      const parsed = parseTikTokIncomeWorkbook(buf, file.name)
      setTiktokPreview(parsed)
      toast.success(
        `TikTok terbaca (${parsed.periodYm}): Omzet ${formatIdr(parsed.grossRevenue)}, GMV Max ${formatIdr(parsed.tiktokGmvAds)}`
      )
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal membaca file Excel TikTok')
    }
  }

  const handleSaveTikTok = async () => {
    if (!tiktokPreview) return
    try {
      await upsertPnl.mutateAsync({
        period_ym: tiktokPreview.periodYm,
        channel: 'tiktok',
        qty_sold: tiktokPreview.qtySold,
        qty_refund: tiktokPreview.qtyRefund,
        gross_revenue: tiktokPreview.grossRevenue,
        marketplace_fee: tiktokPreview.marketplaceFee,
        net_payout: tiktokPreview.netPayoutBeforeAds,
        hpp_total: tiktokPreview.estimatedHpp,
        tiktok_gmv_ads: tiktokPreview.tiktokGmvAds,
        source: 'csv_import',
        file_name: tiktokPreview.fileName,
      })
      toast.success(`Data TikTok & GMV Max Ads ${tiktokPreview.periodYm} tersimpan!`)
      setTiktokPreview(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan data TikTok')
    }
  }

  const handleMetaFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      const parsed = parseMetaInvoiceCsv(text, file.name)
      setMetaPreview(parsed)
      toast.success(
        `Meta ${parsed.accountType.toUpperCase()} terbaca: ${parsed.months.length} bulan (${parsed.skippedTopups} top-up otomatis dilewati)`
      )
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal membaca CSV Meta Ads')
    }
  }

  const handleSaveMeta = async () => {
    if (!metaPreview || metaPreview.months.length === 0) return
    try {
      const res = await importMeta.mutateAsync({
        account_type: metaPreview.accountType,
        months: metaPreview.months.map((m) => ({
          period_ym: m.periodYm,
          amount_billed: m.amountBilled,
        })),
      })
      toast.success(
        `${res.importedCount} bulan Meta Ads (${metaPreview.accountType.toUpperCase()}) tersimpan!`
      )
      setMetaPreview(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan data Meta Ads')
    }
  }

  const handleSaveAdsOpex = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await upsertAdsOpex.mutateAsync({
        period_ym: editYm,
        shopee_ads: Number(fShopeeAds) || 0,
        meta_ads_regular: Number(fMetaReg) || 0,
        meta_ads_cpas: Number(fMetaCpas) || 0,
        tiktok_gmv_ads: Number(fTiktokAds) || 0,
        sample_affiliate_cost: Number(fSampleCost) || 0,
        salaries_bonus: Number(fSalaries) || 0,
        utilities_internet: Number(fUtilities) || 0,
        event_transport: Number(fEventTrans) || 0,
        content_software: Number(fContentSoft) || 0,
      })
      toast.success(`Iklan & Opex bulan ${editYm} berhasil disimpan`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan iklan & opex')
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* SHOPEE UPLOADER */}
        <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-3">
          <div>
            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-orange-50 text-orange-700">
              Shopee Seller Center
            </span>
            <h3 className="text-sm font-semibold text-brand-plum mt-2">
              Upload Excel Penghasilan Shopee
            </h3>
            <p className="text-[11px] text-neutral-500">
              Pilih file <code>Income.sudah dilepas...xlsx</code> (memiliki sheet Summary &amp; Penghasilan).
            </p>
          </div>
          <input
            type="file"
            accept=".xlsx,.xls"
            onChange={handleShopeeFile}
            className="block w-full text-xs text-neutral-600 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-brand-cream file:text-brand-plum hover:file:bg-brand-gold/40 cursor-pointer"
          />
          {shopeePreview && (
            <div className="rounded-xl bg-neutral-50 border border-neutral-200 p-3 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span>Periode (editable):</span>
                <input
                  type="month"
                  value={shopeePreview.periodYm}
                  onChange={(e) => setShopeePreview({ ...shopeePreview, periodYm: e.target.value })}
                  className="rounded border border-neutral-300 px-1.5 py-0.5 text-xs bg-white"
                />
              </div>
              <div className="flex justify-between">
                <span>Omzet Kotor:</span>
                <strong>{formatIdr(shopeePreview.grossRevenue)}</strong>
              </div>
              <div className="flex justify-between">
                <span>Potongan MP:</span>
                <strong className="text-red-600">-{formatIdr(shopeePreview.marketplaceFee)}</strong>
              </div>
              <div className="flex justify-between">
                <span>Dana Dilepas:</span>
                <strong className="text-emerald-700">{formatIdr(shopeePreview.netPayout)}</strong>
              </div>
              <div className="flex justify-between">
                <span>Qty / Est. HPP:</span>
                <strong>
                  {shopeePreview.qtySold} pcs / {formatIdr(shopeePreview.estimatedHpp)}
                </strong>
              </div>
              <Button
                size="sm"
                variant="cta"
                className="w-full mt-2"
                isLoading={upsertPnl.isPending}
                onClick={handleSaveShopee}
              >
                Simpan Shopee ke P&amp;L
              </Button>
            </div>
          )}
        </div>

        {/* TIKTOK UPLOADER */}
        <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-3">
          <div>
            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-brand-blue-soft text-brand-plum border border-brand-blue-stroke">
              TikTok Shop Seller Center
            </span>
            <h3 className="text-sm font-semibold text-brand-plum mt-2">
              Upload Excel Income TikTok Shop
            </h3>
            <p className="text-[11px] text-neutral-500">
              Otomatis memisahkan <strong>Potongan MP</strong> dan <strong>Iklan TikTok GMV Max</strong> dari sheet Laporan.
            </p>
          </div>
          <input
            type="file"
            accept=".xlsx,.xls"
            onChange={handleTikTokFile}
            className="block w-full text-xs text-neutral-600 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-brand-cream file:text-brand-plum hover:file:bg-brand-gold/40 cursor-pointer"
          />
          {tiktokPreview && (
            <div className="rounded-xl bg-neutral-50 border border-neutral-200 p-3 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span>Periode (editable):</span>
                <input
                  type="month"
                  value={tiktokPreview.periodYm}
                  onChange={(e) => setTiktokPreview({ ...tiktokPreview, periodYm: e.target.value })}
                  className="rounded border border-neutral-300 px-1.5 py-0.5 text-xs bg-white"
                />
              </div>
              <div className="flex justify-between">
                <span>Omzet Kotor:</span>
                <strong>{formatIdr(tiktokPreview.grossRevenue)}</strong>
              </div>
              <div className="flex justify-between">
                <span>Potongan MP:</span>
                <strong className="text-red-600">-{formatIdr(tiktokPreview.marketplaceFee)}</strong>
              </div>
              <div className="flex justify-between">
                <span>Iklan GMV Max (Auto):</span>
                <strong className="text-amber-700">{formatIdr(tiktokPreview.tiktokGmvAds)}</strong>
              </div>
              <div className="flex justify-between">
                <span>Dana Cair (Sblm Iklan):</span>
                <strong className="text-emerald-700">{formatIdr(tiktokPreview.netPayoutBeforeAds)}</strong>
              </div>
              <div className="flex justify-between">
                <span>Qty / Est. HPP:</span>
                <strong>
                  {tiktokPreview.qtySold} pcs / {formatIdr(tiktokPreview.estimatedHpp)}
                </strong>
              </div>
              <Button
                size="sm"
                variant="cta"
                className="w-full mt-2"
                isLoading={upsertPnl.isPending}
                onClick={handleSaveTikTok}
              >
                Simpan TikTok + GMV Max Ads
              </Button>
            </div>
          )}
        </div>

        {/* META ADS CSV UPLOADER */}
        <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-3">
          <div>
            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-sky-50 text-sky-700">
              Meta Ads (Reguler &amp; CPAS)
            </span>
            <h3 className="text-sm font-semibold text-brand-plum mt-2">
              Upload CSV Invoice Summary Meta
            </h3>
            <p className="text-[11px] text-neutral-500">
              Deteksi otomatis akun Reguler vs CPAS (<code>1380120483436828</code>) &amp; buang baris top-up <em>Funds Added</em>.
            </p>
          </div>
          <input
            type="file"
            accept=".csv"
            onChange={handleMetaFile}
            className="block w-full text-xs text-neutral-600 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-brand-cream file:text-brand-plum hover:file:bg-brand-gold/40 cursor-pointer"
          />
          {metaPreview && (
            <div className="rounded-xl bg-neutral-50 border border-neutral-200 p-3 text-xs space-y-2">
              <div className="flex justify-between">
                <span>Akun Terdeteksi:</span>
                <strong className="uppercase">
                  {metaPreview.accountType} ({metaPreview.accountId || '-'})
                </strong>
              </div>
              <div className="flex justify-between">
                <span>Total Billed ({metaPreview.months.length} bln):</span>
                <strong>{formatIdr(metaPreview.totalBilled)}</strong>
              </div>
              <div className="max-h-28 overflow-y-auto divide-y divide-neutral-200 text-[11px]">
                {metaPreview.months.map((m) => (
                  <div key={m.periodYm} className="py-1 flex justify-between">
                    <span>{m.periodYm}</span>
                    <strong>{formatIdr(m.amountBilled)}</strong>
                  </div>
                ))}
              </div>
              <Button
                size="sm"
                variant="cta"
                className="w-full"
                isLoading={importMeta.isPending}
                onClick={handleSaveMeta}
              >
                Import {metaPreview.months.length} Bulan ke P&amp;L
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* MANUAL MONTHLY ADS & OPEX FORM + 1-CLICK CASHFLOW SYNC */}
      <section className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h3 className="text-sm font-heading uppercase tracking-wider font-semibold text-brand-plum">
              Input / Edit Iklan &amp; Opex Bulanan
            </h3>
            <p className="text-xs text-neutral-500">
              Masukkan manual atau klik <strong>Tarik Opex dari Cashflow</strong> agar Gaji, Listrik/Internet, Konten, &amp; Transport tidak perlu diketik ulang.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              isLoading={syncCfOpex.isPending}
              onClick={handleSyncFromCashflow}
            >
              <HandDrawnIcon name="refresh" size={13} className="mr-1.5" />
              Tarik Opex dari Cashflow ({editYm})
            </Button>
            <input
              type="month"
              value={editYm}
              onChange={(e) => handleSelectEditYm(e.target.value)}
              className="rounded-xl border border-neutral-300 px-3 py-1.5 text-xs font-semibold text-brand-plum"
            />
          </div>
        </div>

        <form onSubmit={handleSaveAdsOpex} className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Shopee Ads (Rp)</label>
              <input
                type="number"
                min={0}
                value={fShopeeAds}
                onChange={(e) => setFShopeeAds(e.target.value)}
                placeholder="2250000"
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Meta Reguler (Rp)</label>
              <input
                type="number"
                min={0}
                value={fMetaReg}
                onChange={(e) => setFMetaReg(e.target.value)}
                placeholder="0 (Postponed)"
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Meta CPAS (Rp)</label>
              <input
                type="number"
                min={0}
                value={fMetaCpas}
                onChange={(e) => setFMetaCpas(e.target.value)}
                placeholder="1000000"
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-neutral-600 mb-1">TikTok GMV Max (Rp)</label>
              <input
                type="number"
                min={0}
                value={fTiktokAds}
                onChange={(e) => setFTiktokAds(e.target.value)}
                placeholder="1250000"
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Sample Affiliate (Rp)</label>
              <input
                type="number"
                min={0}
                value={fSampleCost}
                onChange={(e) => setFSampleCost(e.target.value)}
                placeholder="500000"
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-neutral-100">
            <div>
              <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Gaji &amp; Bonus Tim</label>
              <input
                type="number"
                min={0}
                value={fSalaries}
                onChange={(e) => setFSalaries(e.target.value)}
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Listrik, Air, Internet</label>
              <input
                type="number"
                min={0}
                value={fUtilities}
                onChange={(e) => setFUtilities(e.target.value)}
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Event &amp; Transport</label>
              <input
                type="number"
                min={0}
                value={fEventTrans}
                onChange={(e) => setFEventTrans(e.target.value)}
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Konten / Software</label>
              <input
                type="number"
                min={0}
                value={fContentSoft}
                onChange={(e) => setFContentSoft(e.target.value)}
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="submit" variant="cta" size="sm" isLoading={upsertAdsOpex.isPending}>
              Simpan Iklan &amp; Opex ({editYm})
            </Button>
          </div>
        </form>
      </section>

      {/* REKAP UPLOAD CHANNEL BULANAN (EDIT / HAPUS) */}
      <section className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h3 className="text-sm font-heading uppercase tracking-wider font-semibold text-brand-plum">
              Riwayat Upload / Rekap Channel Bulanan ({editableRecords.length})
            </h3>
            <p className="text-xs text-neutral-500">
              Edit angka manual atau hapus jika pernah salah upload Excel bulanan Shopee / TikTok.
            </p>
          </div>
          <AdminSearchInput
            value={recSearch}
            onChange={(val) => {
              setRecSearch(val)
              recPagination.setPage(1)
            }}
            placeholder="Cari bulan (2027-01), channel..."
            className="w-full sm:w-56"
          />
        </div>

        {editableRecords.length === 0 ? (
          <p className="text-xs text-neutral-500 py-6 text-center">Belum ada rekap channel bulanan yang diupload.</p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-neutral-200 text-[10px] uppercase text-neutral-500">
                    <th className="py-2 pr-3">Periode</th>
                    <th className="py-2 pr-3">Channel</th>
                    <th className="py-2 pr-3 text-right">Qty</th>
                    <th className="py-2 pr-3 text-right">Omzet Gross</th>
                    <th className="py-2 pr-3 text-right">Potongan MP</th>
                    <th className="py-2 pr-3 text-right">Dana Cair</th>
                    <th className="py-2 pr-3 text-right">HPP</th>
                    <th className="py-2 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {recPagination.paginatedItems.map((r) => (
                    <tr key={r.id} className="hover:bg-neutral-50">
                      <td className="py-2.5 pr-3 font-semibold text-brand-plum">{r.period_ym}</td>
                      <td className="py-2.5 pr-3 uppercase font-semibold">{r.channel}</td>
                      <td className="py-2.5 pr-3 text-right">{r.qty_sold}</td>
                      <td className="py-2.5 pr-3 text-right">{formatIdr(r.gross_revenue)}</td>
                      <td className="py-2.5 pr-3 text-right text-red-600">-{formatIdr(r.marketplace_fee)}</td>
                      <td className="py-2.5 pr-3 text-right font-semibold text-emerald-700">
                        {formatIdr(r.net_payout)}
                      </td>
                      <td className="py-2.5 pr-3 text-right">{formatIdr(r.hpp_total)}</td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEditRec(r)}
                          className="p-1 text-neutral-500 hover:text-brand-plum mr-1 cursor-pointer"
                          title="Edit Rekap"
                        >
                          <HandDrawnIcon name="edit" size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (
                              window.confirm(
                                `Hapus/reset data rekap ${r.channel.toUpperCase()} bulan ${r.period_ym}?`
                              )
                            ) {
                              deleteChannelPnl.mutate(
                                { periodYm: r.period_ym, channel: r.channel },
                                {
                                  onSuccess: () => toast.success('Rekap channel dihapus'),
                                  onError: (err) =>
                                    toast.error(err instanceof Error ? err.message : 'Gagal menghapus'),
                                }
                              )
                            }
                          }}
                          className="p-1 text-neutral-400 hover:text-red-600 cursor-pointer"
                          title="Hapus / Reset Rekap"
                        >
                          <HandDrawnIcon name="trash" size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <Pagination
              currentPage={recPagination.page}
              totalPages={recPagination.totalPages}
              onPageChange={recPagination.setPage}
              totalItems={recPagination.totalItems}
              itemsPerPage={recPagination.pageSize}
            />
          </>
        )}
      </section>

      {editingRec && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-xl border border-neutral-200 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-heading uppercase tracking-wider font-bold text-brand-plum">
                Edit Rekap {editingRec.channel.toUpperCase()} ({editingRec.period_ym})
              </h3>
              <button
                type="button"
                onClick={() => setEditingRec(null)}
                className="text-neutral-400 hover:text-brand-plum cursor-pointer"
              >
                <HandDrawnIcon name="close" size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveEditRec} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Qty Selesai</label>
                  <input
                    type="number"
                    min={0}
                    value={eQtySold}
                    onChange={(e) => setEQtySold(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Qty Refund</label>
                  <input
                    type="number"
                    min={0}
                    value={eQtyRefund}
                    onChange={(e) => setEQtyRefund(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Omzet Gross (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    value={eGross}
                    onChange={(e) => setEGross(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Potongan MP (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    value={eFee}
                    onChange={(e) => setEFee(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Dana Cair (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    value={eNet}
                    onChange={(e) => setENet(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Total HPP (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    value={eHpp}
                    onChange={(e) => setEHpp(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setEditingRec(null)}>
                  Batal
                </Button>
                <Button type="submit" variant="cta" size="sm" isLoading={upsertPnl.isPending}>
                  Simpan Rekap
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
