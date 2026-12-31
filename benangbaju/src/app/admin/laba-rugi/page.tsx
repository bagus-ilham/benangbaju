'use client'

import React, { useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts'
import { AdminPageHeader } from '@/shared/components/AdminPageHeader'
import { Button } from '@/shared/components/Button'
import { HandDrawnIcon } from '@/shared/components/HandDrawnIcon'
import {
  usePnlDashboard,
  useUpsertChannelMonthlyPnl,
  useUpsertMonthlyAdsOpex,
  useImportMetaCsvMonths,
  useUpdateDmMonthlyActuals,
  useCreateReturnLossLog,
  useUpdateReturnLossStatus,
  useDeleteReturnLossLog,
} from '@/modules/erp/pnl-hooks'
import {
  parseShopeeIncomeWorkbook,
  parseTikTokIncomeWorkbook,
  parseMetaInvoiceCsv,
  type ParsedShopeeIncome,
  type ParsedTikTokIncome,
  type ParsedMetaCsvResult,
} from '@/modules/erp/parsers'
import { formatIdr } from '@/modules/erp/utils'
import type {
  ReturnClaimStatus,
  ReturnLossChannel,
  ReturnLossType,
} from '@/modules/erp/types'

type PnlTab = 'dashboard' | 'upload' | 'kpi' | 'returns'

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

function formatYm(ym: string): string {
  const [y, m] = ym.split('-')
  const idx = Number(m) - 1
  return `${MONTH_NAMES[idx] || m} ${y?.slice(-2) || ''}`
}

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

const TODAY = () => new Date().toISOString().slice(0, 10)

export default function LabaRugiPage(): React.JSX.Element {
  const { data, isLoading, error, refetch } = usePnlDashboard()
  const upsertPnl = useUpsertChannelMonthlyPnl()
  const upsertAdsOpex = useUpsertMonthlyAdsOpex()
  const importMeta = useImportMetaCsvMonths()
  const updateDmActuals = useUpdateDmMonthlyActuals()
  const createReturnLog = useCreateReturnLossLog()
  const updateReturnStatus = useUpdateReturnLossStatus()
  const deleteReturnLog = useDeleteReturnLossLog()

  const [activeTab, setActiveTab] = useState<PnlTab>('dashboard')
  const [selectedYear, setSelectedYear] = useState<'all' | '2027' | '2026' | '2025'>('2027')

  // --- UPLOADER PREVIEWS ---
  const [shopeePreview, setShopeePreview] = useState<ParsedShopeeIncome | null>(null)
  const [tiktokPreview, setTiktokPreview] = useState<ParsedTikTokIncome | null>(null)
  const [metaPreview, setMetaPreview] = useState<ParsedMetaCsvResult | null>(null)

  // --- MANUAL ADS & OPEX FORM ---
  const [editYm, setEditYm] = useState('2027-01')
  const [fShopeeAds, setFShopeeAds] = useState('')
  const [fMetaReg, setFMetaReg] = useState('')
  const [fMetaCpas, setFMetaCpas] = useState('')
  const [fTiktokAds, setFTiktokAds] = useState('')
  const [fSampleCost, setFSampleCost] = useState('')
  const [fSalaries, setFSalaries] = useState('2500000')
  const [fUtilities, setFUtilities] = useState('280000')
  const [fEventTrans, setFEventTrans] = useState('600000')
  const [fContentSoft, setFContentSoft] = useState('0')

  // --- DM KPI INLINE EDITOR ---
  const [editingKpiYm, setEditingKpiYm] = useState<string | null>(null)
  const [kpiVideo, setKpiVideo] = useState('')
  const [kpiLive, setKpiLive] = useState('')
  const [kpiIg, setKpiIg] = useState('')
  const [kpiAff, setKpiAff] = useState('')
  const [kpiNotes, setKpiNotes] = useState('')

  // --- RETURN / LOSS LOG FORM ---
  const [retDate, setRetDate] = useState(TODAY)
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

  const monthlyRows = useMemo(() => data?.monthlyRows ?? [], [data])
  const yearlySummaries = useMemo(() => data?.yearlySummaries ?? [], [data])
  const dmTargets = useMemo(() => data?.dmTargets ?? [], [data])
  const returnLogs = useMemo(() => data?.returnLogs ?? [], [data])

  const filteredMonthlyRows = useMemo(() => {
    if (selectedYear === 'all') return monthlyRows
    const yr = Number(selectedYear)
    return monthlyRows.filter((r) => r.year === yr)
  }, [monthlyRows, selectedYear])

  // Monthly comparison chart data (Jan..Dec comparing 2025 vs 2026 vs 2027)
  const chartData = useMemo(() => {
    return MONTH_NAMES.map((label, idx) => {
      const m = idx + 1
      const mStr = String(m).padStart(2, '0')
      const r25 = monthlyRows.find((r) => r.period_ym === `2025-${mStr}`)
      const r26 = monthlyRows.find((r) => r.period_ym === `2026-${mStr}`)
      const r27 = monthlyRows.find((r) => r.period_ym === `2027-${mStr}`)
      return {
        bulan: label,
        omzet2025: Math.round((r25?.gross_revenue || 0) / 1000000),
        omzet2026: Math.round((r26?.gross_revenue || 0) / 1000000),
        omzet2027: Math.round((r27?.gross_revenue || 0) / 1000000),
      }
    })
  }, [monthlyRows])

  // Populate Ads/Opex editor when selecting a month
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

  // --- FILE HANDLERS ---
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
      toast.success(`${res.importedCount} bulan Meta Ads (${metaPreview.accountType.toUpperCase()}) tersimpan!`)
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

  const handleSaveKpi = async (ym: string) => {
    try {
      await updateDmActuals.mutateAsync({
        period_ym: ym,
        actual_video_count: Math.max(0, Math.round(Number(kpiVideo) || 0)),
        actual_live_hours: Math.max(0, Math.round(Number(kpiLive) || 0)),
        actual_ig_posts: Math.max(0, Math.round(Number(kpiIg) || 0)),
        actual_affiliates_active: Math.max(0, Math.round(Number(kpiAff) || 0)),
        notes: kpiNotes.trim() || null,
      })
      toast.success(`Pencapaian KPI DM ${ym} diperbarui`)
      setEditingKpiYm(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memperbarui KPI DM')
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
        order_number: retOrderNo || null,
        tracking_number: retTracking || null,
        sku: retSku || null,
        product_name: retProduct,
        qty: Math.max(1, Math.round(Number(retQty) || 1)),
        hpp_loss: Math.max(0, Math.round(Number(retHpp) || 0)),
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

  const handleExportPnlCsv = () => {
    const rows: string[][] = [
      [
        'Periode',
        'Qty Selesai',
        'Refund',
        'Omzet Kotor',
        'Potongan MP',
        'Take Rate %',
        'Dana Cair',
        'HPP',
        'Profit Produk',
        'Total Iklan',
        'Blended ROAS',
        'Total Opex',
        'Rugi Hilang/Retur',
        'Laba Bersih Riil',
      ],
      ...filteredMonthlyRows.map((r) => [
        r.period_ym,
        String(r.qty_sold),
        String(r.qty_refund),
        String(r.gross_revenue),
        String(r.marketplace_fee),
        `${r.take_rate_pct}%`,
        String(r.net_payout),
        String(r.hpp_total),
        String(r.product_profit),
        String(r.total_ads),
        `${r.blended_roas}x`,
        String(r.total_opex),
        String(r.shrinkage_loss),
        String(r.real_net_profit),
      ]),
    ]
    const csv = rows.map((r) => r.map((c) => `"${c}"`).join(',')).join('\n')
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `Laba_Rugi_Benangbaju_${selectedYear}_${TODAY()}.csv`
    a.click()
    URL.revokeObjectURL(url)
    toast.success('CSV Laba Rugi berhasil diunduh')
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <AdminPageHeader title="Laba Rugi & KPI 2025–2027" subtitle="Memuat P&L 3 tahun, target DM 2027, dan log retur..." />
        <div className="h-44 rounded-2xl bg-neutral-100 animate-pulse" />
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="space-y-4">
        <AdminPageHeader title="Laba Rugi & KPI 2025–2027" subtitle="P&L Multi-Tahun, Upload 1-Klik Shopee/TikTok/Meta & KPI Tim DM" />
        <div className="p-6 rounded-2xl border border-amber-200 bg-amber-50 text-amber-900 space-y-3">
          <p className="text-sm font-semibold">Database Fase 2 Belum Siap</p>
          <p className="text-xs">{error instanceof Error ? error.message : 'Gagal memuat data Laba Rugi.'}</p>
          <Button size="sm" variant="outline" onClick={() => refetch()}>
            Muat Ulang
          </Button>
        </div>
      </div>
    )
  }

  const totalOpenShrinkage = returnLogs
    .filter((l) => l.claim_status !== 'reimbursed')
    .reduce((a, l) => a + l.hpp_loss, 0)

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Laba Rugi & KPI (2025–2027)"
        subtitle="P&L Multi-Tahun (Auto Web + Auto Offline + Upload 1-Klik Shopee/TikTok/Meta), Roadmap KPI DM 2027 & Log Retur/Hilang"
      >
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => refetch()}>
            <HandDrawnIcon name="refresh" size={14} className="mr-1.5" />
            Refresh
          </Button>
          <Button size="sm" variant="secondary" onClick={handleExportPnlCsv}>
            <HandDrawnIcon name="clipboard-list" size={14} className="mr-1.5" />
            Export P&L (CSV)
          </Button>
        </div>
      </AdminPageHeader>

      {/* TABS */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {(
          [
            { id: 'dashboard', label: '1. P&L 2025–2027' },
            { id: 'upload', label: '2. Upload 1-Klik & Iklan/Opex' },
            { id: 'kpi', label: '3. Target & KPI Tim DM 2027' },
            { id: 'returns', label: `4. Log Retur & Hilang (${returnLogs.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'bg-brand-gold text-brand-plum border-brand-gold-stroke shadow-xs'
                : 'bg-white text-neutral-600 border-neutral-200 hover:bg-brand-cream/60'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ================================================================== */}
      {/* TAB 1: DASHBOARD P&L 2025–2027 */}
      {/* ================================================================== */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          {/* 3-YEAR EXECUTIVE CARDS */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {yearlySummaries.map((ys) => {
              const is2027 = ys.year === 2027
              const profitPos = ys.real_net_profit >= 0
              return (
                <div
                  key={ys.year}
                  className={`rounded-2xl p-5 border shadow-xs space-y-3 ${
                    is2027
                      ? 'bg-gradient-to-br from-brand-gold/70 via-brand-cream to-brand-blue-soft/75 text-brand-plum border-brand-gold-stroke'
                      : 'bg-white text-brand-plum border-neutral-200'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-[10px] font-bold uppercase tracking-widest px-2.5 py-0.5 rounded-full ${
                        is2027
                          ? 'bg-white/85 border border-brand-plum/15 text-brand-plum'
                          : 'bg-brand-cream text-brand-plum'
                      }`}
                    >
                      {is2027 ? '2027 (LIVE + TARGET RP1,18 M)' : `AUDIT ${ys.year}`}
                    </span>
                    <span className="text-[11px] text-neutral-600">{ys.qty_sold.toLocaleString('id-ID')} pcs</span>
                  </div>

                  <div>
                    <p className="text-[11px] text-neutral-600">Omzet Kotor</p>
                    <p className="text-xl font-heading font-bold">{formatIdr(ys.gross_revenue)}</p>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px] pt-2 border-t border-brand-plum/10">
                    <div>
                      <span className="text-neutral-500 block">Take Rate MP</span>
                      <strong>{ys.take_rate_pct}%</strong>
                    </div>
                    <div>
                      <span className="text-neutral-500 block">Blended ROAS</span>
                      <strong>{ys.blended_roas}x</strong>
                    </div>
                    <div>
                      <span className="text-neutral-500 block">Total Iklan</span>
                      <strong>{formatIdr(ys.total_ads)}</strong>
                    </div>
                    <div>
                      <span className="text-neutral-500 block">Laba Bersih Riil</span>
                      <strong className={profitPos ? 'text-emerald-700' : 'text-red-600'}>
                        {formatIdr(ys.real_net_profit)}
                      </strong>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>

          {/* 3-YEAR REVENUE COMPARISON CHART */}
          <section className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-3">
            <div>
              <h3 className="text-sm font-heading uppercase tracking-wider font-semibold text-brand-plum">
                Grafik Tren Omzet Bulanan: 2025 vs 2026 vs 2027 (dalam Juta Rp)
              </h3>
              <p className="text-xs text-neutral-500">
                Puncak historis Ramadan/Lebaran ada di bulan Maret (~Rp195–200 jt). Data 2027 otomatis menggabungkan Order Web + Penjualan Offline + Upload Shopee/TikTok.
              </p>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eee" />
                  <XAxis dataKey="bulan" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} unit="jt" />
                  <Tooltip formatter={(val) => [`Rp${Number(val)} jt`, '']} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="omzet2025" name="2025" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="omzet2026" name="2026" fill="#E8DCAA" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="omzet2027" name="2027 (Live)" fill="#567A83" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* MONTHLY P&L TABLE */}
          <section className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-heading uppercase tracking-wider font-semibold text-brand-plum">
                Rincian Laba Rugi Bulanan
              </h3>
              <div className="flex gap-1.5">
                {(['2027', '2026', '2025', 'all'] as const).map((yr) => (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => setSelectedYear(yr)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                      selectedYear === yr
                        ? 'bg-brand-gold text-brand-plum border-brand-gold-stroke'
                        : 'bg-neutral-50 text-neutral-600 border-neutral-200'
                    }`}
                  >
                    {yr === 'all' ? 'Semua (36 Bln)' : yr}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-neutral-200 text-[10px] uppercase tracking-wider text-neutral-500">
                    <th className="py-2.5 pr-3">Bulan</th>
                    <th className="py-2.5 pr-3 text-right">Qty</th>
                    <th className="py-2.5 pr-3 text-right">Omzet Kotor</th>
                    <th className="py-2.5 pr-3 text-right">Take Rate</th>
                    <th className="py-2.5 pr-3 text-right">Dana Cair</th>
                    <th className="py-2.5 pr-3 text-right">HPP</th>
                    <th className="py-2.5 pr-3 text-right">Iklan (ROAS)</th>
                    <th className="py-2.5 pr-3 text-right">Opex</th>
                    <th className="py-2.5 pr-3 text-right">Retur/Hilang</th>
                    <th className="py-2.5 text-right">Laba Bersih Riil</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {filteredMonthlyRows.map((r) => (
                    <tr key={r.period_ym} className="hover:bg-neutral-50">
                      <td className="py-2.5 pr-3 font-semibold text-brand-plum whitespace-nowrap">
                        {formatYm(r.period_ym)}
                      </td>
                      <td className="py-2.5 pr-3 text-right text-neutral-600">{r.qty_sold}</td>
                      <td className="py-2.5 pr-3 text-right font-medium">{formatIdr(r.gross_revenue)}</td>
                      <td className="py-2.5 pr-3 text-right text-amber-700">{r.take_rate_pct}%</td>
                      <td className="py-2.5 pr-3 text-right">{formatIdr(r.net_payout)}</td>
                      <td className="py-2.5 pr-3 text-right text-neutral-600">{formatIdr(r.hpp_total)}</td>
                      <td className="py-2.5 pr-3 text-right whitespace-nowrap">
                        {formatIdr(r.total_ads)}{' '}
                        <span className="text-[10px] text-neutral-400">({r.blended_roas}x)</span>
                      </td>
                      <td className="py-2.5 pr-3 text-right text-neutral-600">{formatIdr(r.total_opex)}</td>
                      <td className="py-2.5 pr-3 text-right text-red-500">
                        {r.shrinkage_loss > 0 ? `-${formatIdr(r.shrinkage_loss)}` : 'Rp0'}
                      </td>
                      <td
                        className={`py-2.5 text-right font-bold whitespace-nowrap ${
                          r.real_net_profit >= 0 ? 'text-emerald-700' : 'text-red-600'
                        }`}
                      >
                        {formatIdr(r.real_net_profit)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* ================================================================== */}
      {/* TAB 2: UPLOAD 1-KLIK (SHOPEE, TIKTOK, META) + INPUT IKLAN/OPEX */}
      {/* ================================================================== */}
      {activeTab === 'upload' && (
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
                      onChange={(e) =>
                        setShopeePreview({ ...shopeePreview, periodYm: e.target.value })
                      }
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
                    Simpan Shopee ke P&L
                  </Button>
                </div>
              )}
            </div>

            {/* TIKTOK UPLOADER */}
            <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-3">
              <div>
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-neutral-900 text-white">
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
                      onChange={(e) =>
                        setTiktokPreview({ ...tiktokPreview, periodYm: e.target.value })
                      }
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
                    Import {metaPreview.months.length} Bulan ke P&L
                  </Button>
                </div>
              )}
            </div>
          </div>

          {/* MANUAL MONTHLY ADS & OPEX FORM */}
          <section className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h3 className="text-sm font-heading uppercase tracking-wider font-semibold text-brand-plum">
                  Input / Edit Iklan &amp; Opex Bulanan
                </h3>
                <p className="text-xs text-neutral-500">
                  Masukkan Shopee Ads, Sample Affiliate, Gaji Tim, Listrik/Internet, atau Transport bulanan.
                </p>
              </div>
              <input
                type="month"
                value={editYm}
                onChange={(e) => handleSelectEditYm(e.target.value)}
                className="rounded-xl border border-neutral-300 px-3 py-2 text-xs font-semibold text-brand-plum"
              />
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
                    placeholder="300000"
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
                    placeholder="700000"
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
        </div>
      )}

      {/* ================================================================== */}
      {/* TAB 3: TARGET & KPI TIM DIGITAL MARKETING 2027 */}
      {/* ================================================================== */}
      {activeTab === 'kpi' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-gradient-to-br from-brand-gold/65 via-brand-cream to-brand-blue-soft/75 border border-brand-gold-stroke text-brand-plum p-5 shadow-xs grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl bg-white/80 border border-brand-plum/10 p-3">
              <p className="text-[10px] uppercase tracking-wider text-brand-blue-text font-semibold">Target Omzet 2027</p>
              <p className="text-lg font-heading font-bold">Rp1.180.000.000</p>
              <p className="text-[11px] text-neutral-600">Jan 27: Rp55 jt (Total) / Rp36,75 jt (Ads)</p>
            </div>
            <div className="rounded-xl bg-white/80 border border-brand-plum/10 p-3">
              <p className="text-[10px] uppercase tracking-wider text-brand-blue-text font-semibold">Budget Ads 2027</p>
              <p className="text-lg font-heading font-bold">Rp90.750.000</p>
              <p className="text-[11px] text-neutral-600">50% Shopee • 28% TikTok • 22% Meta</p>
            </div>
            <div className="rounded-xl bg-white/80 border border-brand-plum/10 p-3">
              <p className="text-[10px] uppercase tracking-wider text-brand-blue-text font-semibold">Target Video &amp; Live</p>
              <p className="text-lg font-heading font-bold">420 Vid / 1.380 Jam</p>
              <p className="text-[11px] text-neutral-600">Wajib jalan bareng iklan berbayar</p>
            </div>
            <div className="rounded-xl bg-white/80 border border-brand-plum/10 p-3">
              <p className="text-[10px] uppercase tracking-wider text-brand-blue-text font-semibold">Proyeksi Laba 2027</p>
              <p className="text-lg font-heading font-bold text-emerald-700">+Rp154.959.972</p>
              <p className="text-[11px] text-neutral-600">Rebound dari -Rp36,66 jt (2026)</p>
            </div>
          </div>

          <div className="space-y-3">
            {dmTargets.map((t) => {
              const actualRow = monthlyRows.find((r) => r.period_ym === t.period_ym)
              const actualOmzet = actualRow?.gross_revenue || 0
              const actualAds = actualRow?.total_ads || 0
              const omzetPct =
                t.target_omzet_total > 0
                  ? Math.min(100, Math.round((actualOmzet / t.target_omzet_total) * 100))
                  : 0
              const isEditing = editingKpiYm === t.period_ym

              return (
                <div
                  key={t.id}
                  className="rounded-2xl border border-neutral-200 bg-white p-4 md:p-5 shadow-xs space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-brand-plum">{formatYm(t.period_ym)}</span>
                        <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-brand-cream text-brand-plum font-medium">
                          {t.phase_label}
                        </span>
                      </div>
                      <p className="text-[11px] text-neutral-500 mt-0.5">
                        Target Keseluruhan: <strong>{formatIdr(t.target_omzet_total)}</strong> • Khusus Dashboard Iklan:{' '}
                        <strong>{formatIdr(t.target_omzet_ads_only)}</strong> • Budget Ads:{' '}
                        <strong>{formatIdr(t.budget_ads_total)}</strong>
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        if (isEditing) {
                          setEditingKpiYm(null)
                        } else {
                          setEditingKpiYm(t.period_ym)
                          setKpiVideo(String(t.actual_video_count))
                          setKpiLive(String(t.actual_live_hours))
                          setKpiIg(String(t.actual_ig_posts))
                          setKpiAff(String(t.actual_affiliates_active))
                          setKpiNotes(t.notes || '')
                        }
                      }}
                    >
                      {isEditing ? 'Tutup' : 'Update Aktual KPI'}
                    </Button>
                  </div>

                  {/* Omzet Progress Bar */}
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-neutral-600">
                        Realisasi Omzet: <strong className="text-brand-plum">{formatIdr(actualOmzet)}</strong> ({omzetPct}%)
                      </span>
                      <span className="text-neutral-500">
                        Aktual Ads: {formatIdr(actualAds)} / {formatIdr(t.budget_ads_total)}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-neutral-100 overflow-hidden">
                      <div className="h-full bg-brand-blue-text transition-all" style={{ width: `${omzetPct}%` }} />
                    </div>
                  </div>

                  {/* 4 Non-Ad KPI Pills */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    {[
                      { label: 'Video TikTok/Reels', act: t.actual_video_count, tgt: t.target_video_count, unit: 'vid' },
                      { label: 'Jam Live', act: t.actual_live_hours, tgt: t.target_live_hours, unit: 'jam' },
                      { label: 'Post IG Feed/Carousel', act: t.actual_ig_posts, tgt: t.target_ig_posts, unit: 'post' },
                      { label: 'Affiliate Aktif', act: t.actual_affiliates_active, tgt: t.target_affiliates_active, unit: 'org' },
                    ].map((k) => {
                      const pct = k.tgt > 0 ? Math.round((k.act / k.tgt) * 100) : 0
                      return (
                        <div key={k.label} className="rounded-xl bg-neutral-50 border border-neutral-100 p-2.5">
                          <p className="text-[10px] text-neutral-500">{k.label}</p>
                          <p className="font-bold text-brand-plum mt-0.5">
                            {k.act} / {k.tgt} {k.unit}{' '}
                            <span
                              className={`text-[10px] ${
                                pct >= 80 ? 'text-emerald-600' : pct >= 40 ? 'text-amber-600' : 'text-neutral-400'
                              }`}
                            >
                              ({pct}%)
                            </span>
                          </p>
                        </div>
                      )
                    })}
                  </div>

                  {isEditing && (
                    <div className="pt-3 border-t border-neutral-200 space-y-3">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <div>
                          <label className="block text-[10px] text-neutral-600">Aktual Video</label>
                          <input
                            type="number"
                            min={0}
                            value={kpiVideo}
                            onChange={(e) => setKpiVideo(e.target.value)}
                            className="w-full rounded-lg border border-neutral-300 px-2.5 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-neutral-600">Aktual Jam Live</label>
                          <input
                            type="number"
                            min={0}
                            value={kpiLive}
                            onChange={(e) => setKpiLive(e.target.value)}
                            className="w-full rounded-lg border border-neutral-300 px-2.5 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-neutral-600">Aktual Post IG</label>
                          <input
                            type="number"
                            min={0}
                            value={kpiIg}
                            onChange={(e) => setKpiIg(e.target.value)}
                            className="w-full rounded-lg border border-neutral-300 px-2.5 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-neutral-600">Affiliate Aktif</label>
                          <input
                            type="number"
                            min={0}
                            value={kpiAff}
                            onChange={(e) => setKpiAff(e.target.value)}
                            className="w-full rounded-lg border border-neutral-300 px-2.5 py-1.5 text-xs"
                          />
                        </div>
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={kpiNotes}
                          onChange={(e) => setKpiNotes(e.target.value)}
                          placeholder="Catatan evaluasi tim DM bulan ini..."
                          className="flex-1 rounded-lg border border-neutral-300 px-3 py-1.5 text-xs"
                        />
                        <Button
                          size="sm"
                          variant="cta"
                          isLoading={updateDmActuals.isPending}
                          onClick={() => handleSaveKpi(t.period_ym)}
                        >
                          Simpan KPI
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* TAB 4: LOG PAKET HILANG & RETUR BARANG ANEH */}
      {/* ================================================================== */}
      {activeTab === 'returns' && (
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
                        <p className="font-bold text-red-600">{formatIdr(log.hpp_loss)}</p>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm('Hapus log ini?')) deleteReturnLog.mutate(log.id)
                          }}
                          className="text-[10px] text-neutral-400 hover:text-red-600 mt-1 cursor-pointer"
                        >
                          Hapus
                        </button>
                      </div>
                    </div>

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
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  )
}
