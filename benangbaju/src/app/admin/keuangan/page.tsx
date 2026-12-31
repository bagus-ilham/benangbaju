'use client'

import React, { useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { AdminPageHeader } from '@/shared/components/AdminPageHeader'
import { Button } from '@/shared/components/Button'
import { HandDrawnIcon } from '@/shared/components/HandDrawnIcon'
import {
  useFinanceOverview,
  useCreateCashflowEntry,
  useDeleteCashflowEntry,
  useUpdateWalletInitialBalance,
} from '@/modules/erp/hooks'
import {
  CASHFLOW_CATEGORIES,
  LOAN_BUCKETS,
  downloadCsvFile,
  formatIdr,
  getTodayWib,
} from '@/modules/erp/utils'
import type { CashflowEntryType } from '@/modules/erp/types'

export default function KeuanganPage(): React.JSX.Element {
  const { data, isLoading, error, refetch } = useFinanceOverview()
  const createEntry = useCreateCashflowEntry()
  const deleteEntry = useDeleteCashflowEntry()
  const updateInitialBal = useUpdateWalletInitialBalance()

  // Form state for quick cashflow entry
  const [entryType, setEntryType] = useState<CashflowEntryType>('out')
  const [entryDate, setEntryDate] = useState<string>(getTodayWib)
  const [walletId, setWalletId] = useState<string>('')
  const [targetWalletId, setTargetWalletId] = useState<string>('')
  const [category, setCategory] = useState<string>(CASHFLOW_CATEGORIES.out[0])
  const [amount, setAmount] = useState<string>('')
  const [description, setDescription] = useState<string>('')
  const [linkLoan, setLinkLoan] = useState<boolean>(false)
  const [loanBucket, setLoanBucket] = useState<string>(LOAN_BUCKETS[0].key)

  // Filter state for ledger
  const [filterType, setFilterType] = useState<'all' | CashflowEntryType>('all')
  const [filterWalletId, setFilterWalletId] = useState<string>('all')

  // Inline wallet initial balance editor
  const [editingWalletId, setEditingWalletId] = useState<string | null>(null)
  const [editInitialValue, setEditInitialValue] = useState<string>('')

  const wallets = useMemo(() => data?.wallets ?? [], [data])
  const loans = useMemo(() => data?.loans ?? [], [data])
  const primaryLoan = loans[0] ?? null

  const effectiveWalletId = walletId || wallets[0]?.id || ''
  const effectiveTargetWalletId =
    targetWalletId || wallets.find((w) => w.id !== effectiveWalletId)?.id || ''

  const filteredEntries = useMemo(() => {
    const list = data?.entries ?? []
    return list.filter((e) => {
      if (filterType !== 'all' && e.entry_type !== filterType) return false
      if (filterWalletId !== 'all' && e.wallet_id !== filterWalletId && e.target_wallet_id !== filterWalletId) {
        return false
      }
      return true
    })
  }, [data, filterType, filterWalletId])

  const handleTypeChange = (next: CashflowEntryType) => {
    setEntryType(next)
    setCategory(CASHFLOW_CATEGORIES[next][0])
    if (next !== 'out') setLinkLoan(false)
  }

  const handleSubmitEntry = async (e: React.FormEvent) => {
    e.preventDefault()
    const numAmount = Number(amount.replace(/[^\d]/g, ''))
    if (!effectiveWalletId) {
      toast.error('Pilih dompet terlebih dahulu')
      return
    }
    if (!numAmount || numAmount <= 0) {
      toast.error('Masukkan nominal lebih dari Rp0')
      return
    }
    if (!description.trim()) {
      toast.error('Isi keterangan transaksi')
      return
    }
    try {
      const isRepayment = entryType === 'out' && category === 'Pelunasan Pinjaman Ayah'
      const isDisbursement = entryType === 'in' && category === 'Modal Pinjaman Ayah'
      await createEntry.mutateAsync({
        entry_date: entryDate,
        entry_type: entryType,
        wallet_id: effectiveWalletId,
        target_wallet_id: entryType === 'transfer' ? effectiveTargetWalletId : null,
        category,
        amount: numAmount,
        loan_id: (linkLoan || isRepayment || isDisbursement) && primaryLoan ? primaryLoan.id : null,
        loan_bucket: linkLoan && !isRepayment && entryType === 'out' ? loanBucket : null,
        description: description.trim(),
      })
      toast.success('Transaksi kas berhasil dicatat')
      setAmount('')
      setDescription('')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan transaksi')
    }
  }

  const handleSaveInitialBalance = async (wId: string) => {
    const val = Number(editInitialValue.replace(/[^\d-]/g, ''))
    if (Number.isNaN(val)) {
      toast.error('Nominal saldo awal tidak valid')
      return
    }
    try {
      await updateInitialBal.mutateAsync({ walletId: wId, initialBalance: val })
      toast.success('Saldo awal dompet diperbarui')
      setEditingWalletId(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memperbarui saldo awal')
    }
  }

  const handleDeleteEntry = async (id: string) => {
    if (!window.confirm('Hapus catatan mutasi kas ini? Saldo dompet akan otomatis dihitung ulang.')) {
      return
    }
    try {
      await deleteEntry.mutateAsync(id)
      toast.success('Mutasi kas dihapus')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menghapus mutasi')
    }
  }

  const handleExportAyahCsv = () => {
    if (!data) return
    const todayWib = getTodayWib()
    const rows: string[][] = [
      ['LAPORAN MODAL & ASET BENANGBAJU', todayWib],
      [],
      ['NERACA RINGKAS', 'NOMINAL (RP)'],
      ['Total Kas (3 Dompet)', String(data.balanceSheet.total_cash)],
      ['Nilai Stok Kain', String(data.balanceSheet.total_fabric_value)],
      ['Nilai Stok Baju Jadi (Grade A Saja)', String(data.balanceSheet.total_finished_goods_value)],
      ['Deposit Makloon Mengendap', String(data.balanceSheet.total_vendor_deposits)],
      ['Deposit Event Ditahan', String(data.balanceSheet.total_event_deposits)],
      ['TOTAL ASET', String(data.balanceSheet.total_assets)],
      ['Sisa Kewajiban Pinjaman Cair (0% Bunga)', String(data.balanceSheet.total_loan_remaining)],
      ['Plafon Rencana Pinjaman Ayah', String(data.balanceSheet.total_loan_plafon)],
      ['EKUITAS BERSIH', String(data.balanceSheet.net_equity)],
      [],
      ['INFO JUMLAH PCS STOK (NON-ASET DINILAI RP0)', 'QTY (PCS)'],
      ['Stok Fisik Jualan Grade A (Masuk Neraca)', String(data.balanceSheet.total_grade_a_pcs)],
      ['Kuota Non-Fisik / Jasa Web (Dikecualikan dari Neraca)', String(data.balanceSheet.total_excluded_virtual_pcs)],
      ['Stok Reject / Grade B (Nilai Buku Rp0)', String(data.balanceSheet.total_reject_pcs)],
      ['Stok Sample / Foto (Nilai Buku Rp0)', String(data.balanceSheet.total_sample_pcs)],
      ['Stok Display / Live (Nilai Buku Rp0)', String(data.balanceSheet.total_display_pcs)],
      [],
    ]
    if (primaryLoan) {
      rows.push(['ALOKASI MODAL AYAH', 'ANGGARAN (RP)', 'TERPAKAI (RP)', 'SISA (RP)'])
      for (const alloc of primaryLoan.allocations) {
        const used = data.loanBucketUsage[alloc.key] || 0
        rows.push([alloc.label, String(alloc.budget), String(used), String(alloc.budget - used)])
      }
      rows.push([])
    }
    rows.push(['RIWAYAT MUTASI KAS'])
    rows.push(['Tanggal', 'Tipe', 'Dompet', 'Tujuan', 'Kategori', 'Pos Modal', 'Nominal', 'Keterangan'])
    for (const e of data.entries) {
      rows.push([
        e.entry_date,
        e.entry_type.toUpperCase(),
        e.wallet_name || '-',
        e.target_wallet_name || '-',
        e.category,
        e.loan_bucket || '-',
        String(e.amount),
        e.description,
      ])
    }
    downloadCsvFile(`Laporan_Modal_Ayah_Benangbaju_${todayWib}.csv`, rows)
    toast.success('CSV Laporan Ayah berhasil diunduh')
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <AdminPageHeader title="Cashflow & Modal" subtitle="Memuat dompet, neraca aset, dan tracker modal..." />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-32 rounded-2xl bg-neutral-100 animate-pulse" />
          ))}
        </div>
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="space-y-4">
        <AdminPageHeader title="Cashflow & Modal" subtitle="Manajemen 3 Dompet & Modal Pinjaman Ayah Rp100 Jt" />
        <div className="p-6 rounded-2xl border border-amber-200 bg-amber-50 text-amber-900 space-y-3">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <HandDrawnIcon name="alert-triangle" size={18} />
            <span>Database Mini-ERP Belum Siap</span>
          </div>
          <p className="text-xs leading-relaxed">
            {error instanceof Error ? error.message : 'Gagal memuat data keuangan.'}
          </p>
          <Button size="sm" variant="outline" onClick={() => refetch()}>
            Coba Muat Ulang
          </Button>
        </div>
      </div>
    )
  }

  const bs = data.balanceSheet
  const activeLoanLiabilityBase =
    primaryLoan && primaryLoan.disbursed_amount > 0
      ? primaryLoan.disbursed_amount
      : primaryLoan?.principal_amount || 0
  const repaidPct =
    primaryLoan && activeLoanLiabilityBase > 0
      ? Math.min(100, Math.round((primaryLoan.repaid_amount / activeLoanLiabilityBase) * 100))
      : 0

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Cashflow & Modal"
        subtitle="3 Dompet (blu, BCA, ShopeePay), Neraca Aset Owner & Tracker Pinjaman Ayah Rp100 Jt (0% Bunga)"
      >
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => refetch()}>
            <HandDrawnIcon name="refresh" size={14} className="mr-1.5" />
            Refresh
          </Button>
          <Button size="sm" variant="secondary" onClick={handleExportAyahCsv}>
            <HandDrawnIcon name="clipboard-list" size={14} className="mr-1.5" />
            Export Laporan Ayah (CSV)
          </Button>
        </div>
      </AdminPageHeader>

      {/* NERACA ASET RINGKAS */}
      <section className="rounded-2xl bg-gradient-to-br from-brand-gold/65 via-brand-cream to-brand-blue-soft/75 border border-brand-gold-stroke text-brand-plum p-5 md:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
          <div>
            <p className="text-[10px] uppercase tracking-[0.2em] text-brand-blue-text font-semibold">
              Neraca Aset Real-Time
            </p>
            <p className="text-2xl md:text-3xl font-heading font-bold text-brand-plum mt-1">
              {formatIdr(bs.total_assets)}
            </p>
            <p className="text-xs text-neutral-700 mt-0.5">
              Ekuitas Bersih (Aset − Sisa Pinjaman Ayah):{' '}
              <span className="font-bold text-emerald-700">{formatIdr(bs.net_equity)}</span>
            </p>
          </div>
          <div className="text-left sm:text-right">
            <span className="inline-block text-[11px] font-semibold px-3 py-1 rounded-full bg-white/85 border border-brand-plum/15 text-brand-plum shadow-2xs">
              Sisa Pinjaman Cair: {formatIdr(bs.total_loan_remaining)}
              {bs.total_loan_plafon > bs.total_loan_remaining
                ? ` (Plafon ${formatIdr(bs.total_loan_plafon)})`
                : ''}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 pt-3 border-t border-brand-plum/10">
          <div className="rounded-xl bg-white/85 border border-brand-plum/10 p-3">
            <p className="text-[10px] uppercase tracking-wider text-brand-blue-text font-semibold">Total Kas 3 Dompet</p>
            <p className="text-sm font-bold text-brand-plum mt-1">{formatIdr(bs.total_cash)}</p>
          </div>
          <div className="rounded-xl bg-white/85 border border-brand-plum/10 p-3">
            <p className="text-[10px] uppercase tracking-wider text-brand-blue-text font-semibold">Stok Kain</p>
            <p className="text-sm font-bold text-brand-plum mt-1">{formatIdr(bs.total_fabric_value)}</p>
          </div>
          <div className="rounded-xl bg-white/85 border border-brand-plum/10 p-3">
            <p className="text-[10px] uppercase tracking-wider text-brand-blue-text font-semibold">Stok Baju (Grade A)</p>
            <p className="text-sm font-bold text-brand-plum mt-1">{formatIdr(bs.total_finished_goods_value)}</p>
          </div>
          <div className="rounded-xl bg-white/85 border border-brand-plum/10 p-3">
            <p className="text-[10px] uppercase tracking-wider text-brand-blue-text font-semibold">Deposit Makloon</p>
            <p className="text-sm font-bold text-brand-plum mt-1">{formatIdr(bs.total_vendor_deposits)}</p>
          </div>
          <div className="rounded-xl bg-white/85 border border-brand-plum/10 p-3 col-span-2 sm:col-span-1">
            <p className="text-[10px] uppercase tracking-wider text-brand-blue-text font-semibold">Deposit Event</p>
            <p className="text-sm font-bold text-brand-plum mt-1">{formatIdr(bs.total_event_deposits)}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-brand-plum/10 text-[11px] text-neutral-700">
          <span className="text-neutral-600">Info Pcs Gudang (Non-Grade A dinilai Rp0 di Neraca):</span>
          <div className="flex flex-wrap gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-white/85 border border-brand-plum/10 text-brand-plum">
              Grade A Fisik: <strong>{bs.total_grade_a_pcs} pcs</strong>
            </span>
            {bs.total_excluded_virtual_pcs > 0 && (
              <span className="px-2.5 py-0.5 rounded-full bg-neutral-100 border border-neutral-200 text-neutral-600">
                Non-Fisik/Jasa: <strong>{bs.total_excluded_virtual_pcs} slot (Rp0)</strong>
              </span>
            )}
            <span className="px-2.5 py-0.5 rounded-full bg-amber-100/80 border border-amber-200 text-amber-900">
              Reject (B): <strong>{bs.total_reject_pcs} pcs</strong>
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-sky-100/80 border border-sky-200 text-sky-900">
              Sample: <strong>{bs.total_sample_pcs} pcs</strong>
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-pink-100/80 border border-pink-200 text-pink-900">
              Display: <strong>{bs.total_display_pcs} pcs</strong>
            </span>
          </div>
        </div>
      </section>

      {/* 3 WALLET CARDS */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {wallets.map((w) => {
          const isEditing = editingWalletId === w.id
          return (
            <div
              key={w.id}
              className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-brand-cream text-brand-plum">
                    {w.wallet_type === 'reserve' ? 'Dana Besar / Cadangan' : 'Dana Operasional'}
                  </span>
                  <h3 className="text-sm font-semibold text-brand-plum mt-2">{w.name}</h3>
                  {w.description && (
                    <p className="text-[11px] text-neutral-500 mt-0.5">{w.description}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (isEditing) {
                      setEditingWalletId(null)
                    } else {
                      setEditingWalletId(w.id)
                      setEditInitialValue(String(w.initial_balance))
                    }
                  }}
                  className="text-[11px] text-neutral-500 hover:text-brand-plum underline cursor-pointer shrink-0"
                >
                  {isEditing ? 'Batal' : 'Set Saldo Awal'}
                </button>
              </div>

              <div>
                <p className="text-xl font-heading font-bold text-brand-plum">
                  {formatIdr(w.current_balance)}
                </p>
                <p className="text-[11px] text-neutral-500 mt-0.5">
                  Saldo Awal: {formatIdr(w.initial_balance)}
                </p>
              </div>

              {isEditing && (
                <div className="pt-2 border-t border-neutral-100 flex items-center gap-2">
                  <input
                    type="number"
                    value={editInitialValue}
                    onChange={(e) => setEditInitialValue(e.target.value)}
                    placeholder="Saldo awal (Rp)"
                    className="w-full rounded-lg border border-neutral-300 px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-brand-plum/30"
                  />
                  <Button
                    size="sm"
                    variant="cta"
                    isLoading={updateInitialBal.isPending}
                    onClick={() => handleSaveInitialBalance(w.id)}
                  >
                    Simpan
                  </Button>
                </div>
              )}
            </div>
          )
        })}
      </section>

      {/* FORM CATAT MUTASI + TRACKER MODAL AYAH */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Quick Cashflow Form */}
        <section className="lg:col-span-5 rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-4">
          <h3 className="text-sm font-heading uppercase tracking-wider font-semibold text-brand-plum">
            Catat Mutasi Kas Cepat
          </h3>

          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'out', label: 'Kas Keluar' },
                { id: 'in', label: 'Kas Masuk' },
                { id: 'transfer', label: 'Transfer' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => handleTypeChange(t.id)}
                className={`py-2 px-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  entryType === t.id
                    ? 'bg-brand-gold text-brand-plum border-brand-gold-stroke shadow-xs'
                    : 'bg-neutral-50 text-neutral-600 border-neutral-200 hover:bg-brand-cream/60'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmitEntry} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Tanggal</label>
                <input
                  type="date"
                  value={entryDate}
                  onChange={(e) => setEntryDate(e.target.value)}
                  required
                  className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-brand-plum/30"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Nominal (Rp)</label>
                <input
                  type="number"
                  min={1}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="cth: 1500000"
                  required
                  className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-brand-plum/30"
                />
              </div>
            </div>

            <div className={entryType === 'transfer' ? 'grid grid-cols-2 gap-3' : ''}>
              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                  {entryType === 'transfer' ? 'Dari Dompet' : 'Dompet'}
                </label>
                <select
                  value={effectiveWalletId}
                  onChange={(e) => setWalletId(e.target.value)}
                  className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-brand-plum/30"
                >
                  {wallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>
              {entryType === 'transfer' && (
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Ke Dompet</label>
                  <select
                    value={effectiveTargetWalletId}
                    onChange={(e) => setTargetWalletId(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-brand-plum/30"
                  >
                    {wallets
                      .filter((w) => w.id !== effectiveWalletId)
                      .map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name}
                        </option>
                      ))}
                  </select>
                </div>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Kategori</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-brand-plum/30"
              >
                {CASHFLOW_CATEGORIES[entryType].map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Keterangan</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="cth: Top-up Shopee Ads Jan / Transfer blu ke BCA"
                required
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-brand-plum/30"
              />
            </div>

            {entryType === 'out' && primaryLoan && category !== 'Pelunasan Pinjaman Ayah' && (
              <div className="rounded-xl bg-brand-cream/60 border border-brand-plum/15 p-3 space-y-2">
                <label className="flex items-center gap-2 text-xs font-medium text-brand-plum cursor-pointer">
                  <input
                    type="checkbox"
                    checked={linkLoan}
                    onChange={(e) => setLinkLoan(e.target.checked)}
                    className="rounded border-neutral-300"
                  />
                  <span>Potong dari Alokasi Modal Ayah (Rp100 Jt)</span>
                </label>
                {linkLoan && (
                  <select
                    value={loanBucket}
                    onChange={(e) => setLoanBucket(e.target.value)}
                    className="w-full rounded-lg border border-neutral-300 px-2.5 py-1.5 text-xs bg-white"
                  >
                    {LOAN_BUCKETS.map((b) => (
                      <option key={b.key} value={b.key}>
                        {b.label}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            <Button type="submit" variant="cta" className="w-full" isLoading={createEntry.isPending}>
              Simpan Transaksi Kas
            </Button>
          </form>
        </section>

        {/* Tracker Pinjaman Modal Ayah */}
        <section className="lg:col-span-7 rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h3 className="text-sm font-heading uppercase tracking-wider font-semibold text-brand-plum">
                Tracker Pinjaman Modal Ayah (0% Bunga)
              </h3>
              <p className="text-xs text-neutral-500">
                Balik utuh 100% — Pantau serapan 7 pos alokasi & progres pengembalian modal.
              </p>
            </div>
            {primaryLoan && (
              <span className="text-xs font-semibold px-3 py-1 rounded-full bg-brand-gold/40 text-brand-plum self-start">
                {primaryLoan.code}
              </span>
            )}
          </div>

          {primaryLoan ? (
            <>
              <div className="rounded-xl bg-neutral-50 border border-neutral-200 p-4 space-y-2">
                <div className="flex flex-wrap justify-between gap-2 text-xs">
                  <span className="text-neutral-600">
                    Dana Cair Masuk Kas:{' '}
                    <strong className="text-brand-plum">
                      {formatIdr(primaryLoan.disbursed_amount)}
                    </strong>{' '}
                    / Plafon {formatIdr(primaryLoan.principal_amount)}
                  </span>
                  <span className="font-semibold text-emerald-700">
                    Sudah Dilunasi: {formatIdr(primaryLoan.repaid_amount)} ({repaidPct}%)
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-neutral-200 overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 transition-all"
                    style={{ width: `${repaidPct}%` }}
                  />
                </div>
                <p className="text-[11px] text-neutral-500">
                  Tip: Catat <strong>Kas Masuk → Modal Pinjaman Ayah</strong> saat dana dari Ayah cair ke rekening (otomatis menambah kewajiban Neraca sesuai nominal yang benar-benar masuk), dan <strong>Kas Keluar → Pelunasan Pinjaman Ayah</strong> saat mengembalikan modal.
                </p>
              </div>

              <div className="space-y-3">
                {primaryLoan.allocations.map((alloc) => {
                  const used = data.loanBucketUsage[alloc.key] || 0
                  const pct = alloc.budget > 0 ? Math.min(100, Math.round((used / alloc.budget) * 100)) : 0
                  const over = used > alloc.budget
                  return (
                    <div key={alloc.key} className="space-y-1">
                      <div className="flex justify-between text-xs gap-2">
                        <span className="font-medium text-brand-plum truncate">{alloc.label}</span>
                        <span className={`shrink-0 ${over ? 'text-red-600 font-semibold' : 'text-neutral-600'}`}>
                          {formatIdr(used)} / {formatIdr(alloc.budget)}
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-neutral-100 overflow-hidden">
                        <div
                          className={`h-full transition-all ${over ? 'bg-red-500' : 'bg-brand-blue-text'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            </>
          ) : (
            <p className="text-xs text-neutral-500">Belum ada data pinjaman modal.</p>
          )}
        </section>
      </div>

      {/* RIWAYAT MUTASI KAS */}
      <section className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-sm font-heading uppercase tracking-wider font-semibold text-brand-plum">
              Buku Mutasi Kas ({filteredEntries.length})
            </h3>
            <p className="text-xs text-neutral-500">
              Total Masuk: <strong className="text-emerald-700">{formatIdr(data.monthlyTotals.totalIn)}</strong> •
              Total Keluar: <strong className="text-red-600">{formatIdr(data.monthlyTotals.totalOut)}</strong>
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value as 'all' | CashflowEntryType)}
              className="rounded-lg border border-neutral-300 px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="all">Semua Tipe</option>
              <option value="in">Kas Masuk</option>
              <option value="out">Kas Keluar</option>
              <option value="transfer">Transfer</option>
            </select>
            <select
              value={filterWalletId}
              onChange={(e) => setFilterWalletId(e.target.value)}
              className="rounded-lg border border-neutral-300 px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="all">Semua Dompet</option>
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredEntries.length === 0 ? (
          <div className="text-center py-10 text-xs text-neutral-500">
            Belum ada catatan mutasi kas. Mulai catat dari form di atas atau atur saldo awal 3 dompet Anda.
          </div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="space-y-2.5 md:hidden">
              {filteredEntries.map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-xl border border-neutral-200 bg-brand-cream/25 p-3 space-y-2 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                          entry.entry_type === 'in'
                            ? 'bg-emerald-50 text-emerald-700'
                            : entry.entry_type === 'out'
                              ? 'bg-red-50 text-red-700'
                              : 'bg-sky-50 text-sky-700'
                        }`}
                      >
                        {entry.category}
                      </span>
                      {entry.loan_bucket && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-brand-gold/60 text-brand-plum">
                          Modal: {entry.loan_bucket}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteEntry(entry.id)}
                      className="text-neutral-400 hover:text-red-600 p-1 cursor-pointer shrink-0"
                      title="Hapus transaksi"
                    >
                      <HandDrawnIcon name="trash" size={14} />
                    </button>
                  </div>
                  <p className="text-neutral-800 font-medium leading-snug">{entry.description}</p>
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-neutral-200/70 text-[11px]">
                    <span className="text-neutral-500">
                      {entry.entry_date} • <strong className="text-brand-plum">{entry.wallet_name}</strong>
                      {entry.entry_type === 'transfer' && entry.target_wallet_name
                        ? ` → ${entry.target_wallet_name}`
                        : ''}
                    </span>
                    <span
                      className={`font-bold whitespace-nowrap ${
                        entry.entry_type === 'in'
                          ? 'text-emerald-700'
                          : entry.entry_type === 'out'
                            ? 'text-red-600'
                            : 'text-sky-700'
                      }`}
                    >
                      {entry.entry_type === 'in' ? '+' : entry.entry_type === 'out' ? '-' : ''}
                      {formatIdr(entry.amount)}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-neutral-200 text-[10px] uppercase tracking-wider text-neutral-500">
                  <th className="py-2.5 pr-3">Tanggal</th>
                  <th className="py-2.5 pr-3">Dompet</th>
                  <th className="py-2.5 pr-3">Kategori & Keterangan</th>
                  <th className="py-2.5 pr-3 text-right">Nominal</th>
                  <th className="py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {filteredEntries.map((entry) => (
                  <tr key={entry.id} className="hover:bg-neutral-50">
                    <td className="py-3 pr-3 whitespace-nowrap text-neutral-600">{entry.entry_date}</td>
                    <td className="py-3 pr-3 whitespace-nowrap">
                      <span className="font-medium text-brand-plum">{entry.wallet_name}</span>
                      {entry.entry_type === 'transfer' && entry.target_wallet_name && (
                        <span className="text-neutral-500"> → {entry.target_wallet_name}</span>
                      )}
                    </td>
                    <td className="py-3 pr-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                            entry.entry_type === 'in'
                              ? 'bg-emerald-50 text-emerald-700'
                              : entry.entry_type === 'out'
                                ? 'bg-red-50 text-red-700'
                                : 'bg-sky-50 text-sky-700'
                          }`}
                        >
                          {entry.category}
                        </span>
                        {entry.loan_bucket && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-brand-gold/40 text-brand-plum">
                            Modal: {entry.loan_bucket}
                          </span>
                        )}
                      </div>
                      <p className="text-neutral-700 mt-1">{entry.description}</p>
                    </td>
                    <td
                      className={`py-3 pr-3 text-right whitespace-nowrap font-semibold ${
                        entry.entry_type === 'in'
                          ? 'text-emerald-700'
                          : entry.entry_type === 'out'
                            ? 'text-red-600'
                            : 'text-sky-700'
                      }`}
                    >
                      {entry.entry_type === 'in' ? '+' : entry.entry_type === 'out' ? '-' : ''}
                      {formatIdr(entry.amount)}
                    </td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteEntry(entry.id)}
                        className="text-neutral-400 hover:text-red-600 p-1 cursor-pointer"
                        title="Hapus transaksi"
                      >
                        <HandDrawnIcon name="trash" size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </section>
    </div>
  )
}
