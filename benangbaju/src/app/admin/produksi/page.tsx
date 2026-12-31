'use client'

import React, { useMemo, useState } from 'react'
import { AdminPageHeader } from '@/shared/components/AdminPageHeader'
import { Button } from '@/shared/components/Button'
import { HandDrawnIcon } from '@/shared/components/HandDrawnIcon'
import { useProductionOverview } from '@/modules/erp/hooks'
import { formatIdr } from '@/modules/erp/utils'
import type { ProductionBatch } from '@/modules/erp/types'
import { BatchTab } from './components/BatchTab'
import { FabricTab } from './components/FabricTab'
import { VendorTab } from './components/VendorTab'
import { ReceiveQcModal } from './components/ReceiveQcModal'

type ProdTab = 'batches' | 'fabrics' | 'vendors'

export default function ProduksiPage(): React.JSX.Element {
  const { data, isLoading, error, refetch } = useProductionOverview()
  const [activeTab, setActiveTab] = useState<ProdTab>('batches')
  const [receivingBatch, setReceivingBatch] = useState<ProductionBatch | null>(null)

  const wallets = useMemo(() => data?.wallets ?? [], [data])
  const loans = useMemo(() => data?.loans ?? [], [data])
  const fabrics = useMemo(() => data?.fabrics ?? [], [data])
  const vendors = useMemo(() => data?.vendors ?? [], [data])
  const variants = useMemo(() => data?.variants ?? [], [data])
  const batches = useMemo(() => data?.batches ?? [], [data])

  const primaryLoan = loans[0] ?? null
  const defaultWalletId = wallets.find((w) => w.code === 'bca')?.id || wallets[0]?.id || ''

  if (isLoading) {
    return (
      <div className="space-y-4">
        <AdminPageHeader
          title="Produksi & Kain"
          subtitle="Memuat gudang kain, vendor makloon, dan batch produksi..."
        />
        <div className="h-40 rounded-2xl bg-neutral-100 animate-pulse" />
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="space-y-4">
        <AdminPageHeader
          title="Produksi & Kain"
          subtitle="Kain (Meter/Yard/Kg) → Makloon Multi-SKU → Baju Jadi"
        />
        <div className="p-6 rounded-2xl border border-amber-200 bg-amber-50 text-amber-900 space-y-3">
          <p className="text-sm font-semibold">Database Mini-ERP Belum Siap</p>
          <p className="text-xs">{error instanceof Error ? error.message : 'Gagal memuat data produksi.'}</p>
          <Button size="sm" variant="outline" onClick={() => refetch()}>
            Muat Ulang
          </Button>
        </div>
      </div>
    )
  }

  const totalFabricMetersAvailable = fabrics.reduce((a, f) => a + f.remaining_meters, 0)
  const totalFabricValue = fabrics.reduce(
    (a, f) => a + Math.round(f.remaining_meters * f.cost_per_meter),
    0
  )
  const totalVendorDeposit = vendors.reduce((a, v) => a + v.deposit_balance, 0)

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Produksi & Kain"
        subtitle="Konversi Meter/Yard/Kg otomatis, 1 roll kain → multi model (ongkos jahit fleksibel per model), HPP per model & deposit Rp1 jt mengendap"
      >
        <Button size="sm" variant="outline" onClick={() => refetch()}>
          <HandDrawnIcon name="refresh" size={14} className="mr-1.5" />
          Refresh
        </Button>
      </AdminPageHeader>

      {/* SUMMARY KPI CARDS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-neutral-200 bg-white p-4">
          <p className="text-[10px] uppercase tracking-wider text-neutral-500">Sisa Stok Kain</p>
          <p className="text-lg font-heading font-bold text-brand-plum mt-1">
            {totalFabricMetersAvailable.toFixed(1)} m
          </p>
          <p className="text-[11px] text-neutral-500">{formatIdr(totalFabricValue)}</p>
        </div>
        <div className="rounded-2xl border border-neutral-200 bg-white p-4">
          <p className="text-[10px] uppercase tracking-wider text-neutral-500">Batch Aktif</p>
          <p className="text-lg font-heading font-bold text-brand-plum mt-1">
            {batches.filter((b) => b.status !== 'completed' && b.status !== 'cancelled').length}
          </p>
          <p className="text-[11px] text-neutral-500">Total {batches.length} batch</p>
        </div>
        <div className="rounded-2xl border border-neutral-200 bg-white p-4">
          <p className="text-[10px] uppercase tracking-wider text-neutral-500">Deposit Makloon</p>
          <p className="text-lg font-heading font-bold text-brand-plum mt-1">
            {formatIdr(totalVendorDeposit)}
          </p>
          <p className="text-[11px] text-neutral-500">{vendors.length} vendor aktif</p>
        </div>
        <div className="rounded-2xl border border-neutral-200 bg-white p-4">
          <p className="text-[10px] uppercase tracking-wider text-neutral-500">Varian Siap Produksi</p>
          <p className="text-lg font-heading font-bold text-brand-plum mt-1">{variants.length}</p>
          <p className="text-[11px] text-neutral-500">Sync ke Katalog Website</p>
        </div>
      </div>

      {/* TABS */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {(
          [
            { id: 'batches', label: '1. Batch Makloon (Multi-SKU)' },
            { id: 'fabrics', label: '2. Gudang Kain (Meter/Yard/Kg)' },
            { id: 'vendors', label: '3. Vendor & Deposit Rp1 Jt' },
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

      {activeTab === 'batches' && (
        <BatchTab
          fabrics={fabrics}
          vendors={vendors}
          variants={variants}
          batches={batches}
          primaryLoan={primaryLoan}
          onOpenReceiveModal={setReceivingBatch}
        />
      )}

      {activeTab === 'fabrics' && (
        <FabricTab
          fabrics={fabrics}
          wallets={wallets}
          defaultWalletId={defaultWalletId}
          primaryLoan={primaryLoan}
        />
      )}

      {activeTab === 'vendors' && (
        <VendorTab
          vendors={vendors}
          wallets={wallets}
          defaultWalletId={defaultWalletId}
          primaryLoan={primaryLoan}
        />
      )}

      <ReceiveQcModal
        batch={receivingBatch}
        vendors={vendors}
        wallets={wallets}
        defaultWalletId={defaultWalletId}
        onClose={() => setReceivingBatch(null)}
      />
    </div>
  )
}
