'use client'

import React, { useMemo, useState } from 'react'
import { AdminPageHeader } from '@/shared/components/AdminPageHeader'
import { Button } from '@/shared/components/Button'
import { HandDrawnIcon } from '@/shared/components/HandDrawnIcon'
import { useOfflineOverview } from '@/modules/erp/hooks'
import { usePnlDashboard } from '@/modules/erp/pnl-hooks'
import { SalesTab } from './components/SalesTab'
import { ImportExcelTab } from './components/ImportExcelTab'
import { EventsTab } from './components/EventsTab'
import { ReturnsTab } from './components/ReturnsTab'

type OfflineTab = 'sales' | 'import_excel' | 'events' | 'returns'

export default function PenjualanOfflinePage(): React.JSX.Element {
  const { data, isLoading, error, refetch } = useOfflineOverview()
  const [activeTab, setActiveTab] = useState<OfflineTab>('sales')
  // Only load heavy 3-year P&L + returnLogs query when user opens the Returns tab!
  const pnlQuery = usePnlDashboard(activeTab === 'returns')

  const events = useMemo(() => data?.events ?? [], [data])
  const sales = useMemo(() => data?.sales ?? [], [data])
  const variants = useMemo(() => data?.variants ?? [], [data])
  const wallets = useMemo(() => data?.wallets ?? [], [data])
  const defaultWalletId = wallets.find((w) => w.code === 'bca')?.id || wallets[0]?.id || ''

  if (isLoading) {
    return (
      <div className="space-y-4">
        <AdminPageHeader
          title="Penjualan & Retur"
          subtitle="Memuat data penjualan, potong stok marketplace, event bazar & retur..."
        />
        <div className="h-44 rounded-2xl bg-neutral-100 animate-pulse" />
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="space-y-4">
        <AdminPageHeader
          title="Penjualan & Retur"
          subtitle="Potong Stok Shopee/TikTok, Penjualan Offline/WA/Bazar & Retur Barang"
        />
        <div className="p-6 rounded-2xl border border-amber-200 bg-amber-50 text-amber-900 space-y-3">
          <p className="text-sm font-semibold">Database Mini-ERP Belum Siap</p>
          <p className="text-xs">{error instanceof Error ? error.message : 'Gagal memuat data penjualan.'}</p>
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
        title="Penjualan & Retur"
        subtitle="Potong stok gudang Shopee/TikTok (tanpa double-count kas), Jual WA/Rijek, Manajemen Event Bazar & Intake Retur/Barang Sampah"
      >
        <Button size="sm" variant="outline" onClick={() => refetch()}>
          <HandDrawnIcon name="refresh" size={14} className="mr-1.5" />
          Refresh
        </Button>
      </AdminPageHeader>

      {/* TABS */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {(
          [
            { id: 'sales', label: '1. Catat Penjualan / Potong Stok' },
            { id: 'import_excel', label: '2. Import Excel Shopee / TikTok' },
            { id: 'events', label: `3. Event & Bazar (${events.length})` },
            {
              id: 'returns',
              label: `4. Retur Shopee/TikTok & Barang Sampah${pnlQuery.data ? ` (${pnlQuery.data.returnLogs.length})` : ''}`,
            },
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

      {activeTab === 'sales' && (
        <SalesTab
          events={events}
          sales={sales}
          variants={variants}
          wallets={wallets}
          defaultWalletId={defaultWalletId}
        />
      )}

      {activeTab === 'import_excel' && (
        <ImportExcelTab
          variants={variants}
          sales={sales}
          onImported={() => {
            refetch()
            setActiveTab('sales')
          }}
        />
      )}

      {activeTab === 'events' && (
        <EventsTab events={events} wallets={wallets} defaultWalletId={defaultWalletId} />
      )}

      {activeTab === 'returns' && (
        <ReturnsTab
          variants={variants}
          returnLogs={pnlQuery.data?.returnLogs ?? []}
          onRefresh={() => {
            refetch()
            pnlQuery.refetch()
          }}
        />
      )}
    </div>
  )
}
