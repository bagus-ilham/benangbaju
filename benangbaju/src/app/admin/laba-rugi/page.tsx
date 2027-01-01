'use client'

import React, { useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { AdminPageHeader } from '@/shared/components/AdminPageHeader'
import { Button } from '@/shared/components/Button'
import { HandDrawnIcon } from '@/shared/components/HandDrawnIcon'
import { usePnlDashboard } from '@/modules/erp/pnl-hooks'
import { downloadCsvFile, getTodayWib } from '@/modules/erp/utils'
import { PnlOverviewTab } from './components/PnlOverviewTab'
import { PnlUploadOpexTab } from './components/PnlUploadOpexTab'
import { DmKpiTab } from './components/DmKpiTab'
import { ReturnLogsTab } from './components/ReturnLogsTab'

type PnlTab = 'dashboard' | 'upload' | 'kpi' | 'returns'

export default function LabaRugiPage(): React.JSX.Element {
  const { data, isLoading, error, refetch } = usePnlDashboard()
  const [activeTab, setActiveTab] = useState<PnlTab>('dashboard')
  const [selectedYear, setSelectedYear] = useState<'all' | '2027' | '2026' | '2025'>('2027')

  const monthlyRows = useMemo(() => data?.monthlyRows ?? [], [data])
  const yearlySummaries = useMemo(() => data?.yearlySummaries ?? [], [data])
  const dmTargets = useMemo(() => data?.dmTargets ?? [], [data])
  const returnLogs = useMemo(() => data?.returnLogs ?? [], [data])

  const filteredMonthlyRows = useMemo(() => {
    if (selectedYear === 'all') return monthlyRows
    const yr = Number(selectedYear)
    return monthlyRows.filter((r) => r.year === yr)
  }, [monthlyRows, selectedYear])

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
    downloadCsvFile(`Laba_Rugi_Benangbaju_${selectedYear}_${getTodayWib()}.csv`, rows)
    toast.success('CSV Laba Rugi berhasil diunduh')
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <AdminPageHeader
          title="Laba Rugi & KPI 2025–2027"
          subtitle="Memuat P&L 3 tahun, target DM 2027, dan log retur..."
        />
        <div className="h-44 rounded-2xl bg-neutral-100 animate-pulse" />
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="space-y-4">
        <AdminPageHeader
          title="Laba Rugi & KPI 2025–2027"
          subtitle="P&L Multi-Tahun, Upload 1-Klik Shopee/TikTok/Meta & KPI Tim DM"
        />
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

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Laba Rugi & KPI (2025–2027)"
        subtitle="P&L Multi-Tahun (Auto Web + Auto Penjualan/Event + Upload 1-Klik Shopee/TikTok/Meta), Sync Opex Cashflow & Log Retur"
      >
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => refetch()}>
            <HandDrawnIcon name="refresh" size={14} className="mr-1.5" />
            Refresh
          </Button>
          <Button size="sm" variant="secondary" onClick={handleExportPnlCsv}>
            <HandDrawnIcon name="clipboard-list" size={14} className="mr-1.5" />
            Export P&amp;L (CSV)
          </Button>
        </div>
      </AdminPageHeader>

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

      {activeTab === 'dashboard' && (
        <PnlOverviewTab
          monthlyRows={monthlyRows}
          filteredMonthlyRows={filteredMonthlyRows}
          yearlySummaries={yearlySummaries}
          selectedYear={selectedYear}
          onSelectYear={setSelectedYear}
        />
      )}

      {activeTab === 'upload' && (
        <PnlUploadOpexTab monthlyRows={monthlyRows} channelRecords={data.channelRecords} />
      )}

      {activeTab === 'kpi' && <DmKpiTab dmTargets={dmTargets} monthlyRows={monthlyRows} />}

      {activeTab === 'returns' && <ReturnLogsTab returnLogs={returnLogs} />}
    </div>
  )
}
