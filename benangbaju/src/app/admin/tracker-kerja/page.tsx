'use client'

import React, { useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { AdminPageHeader } from '@/shared/components/AdminPageHeader'
import { Button } from '@/shared/components/Button'
import { HandDrawnIcon } from '@/shared/components/HandDrawnIcon'
import {
  useWorkTrackerBoard,
  useUpsertWorkTrackerLog,
  useCreateWorkTrackerTemplate,
  useArchiveWorkTrackerTemplate,
} from '@/modules/erp/tracker-hooks'
import {
  CADENCE_META,
  CATEGORY_META,
  computeTrackerProgress,
  formatPeriodLabel,
  getPeriodKey,
  shiftPeriodKey,
  type TrackerCadence,
  type TrackerCategory,
  type TrackerPriority,
  type WorkTrackerItem,
} from '@/modules/erp/tracker-utils'

const CADENCES: TrackerCadence[] = ['daily', 'weekly', 'monthly', 'yearly']
const CATEGORIES = Object.keys(CATEGORY_META) as TrackerCategory[]

export default function TrackerKerjaPage(): React.JSX.Element {
  const [cadence, setCadence] = useState<TrackerCadence>('daily')
  const [periodKey, setPeriodKey] = useState<string>(() => getPeriodKey('daily'))
  const [filterCat, setFilterCat] = useState<'all' | TrackerCategory>('all')
  const [hideDone, setHideDone] = useState<boolean>(false)

  // Expanded guide/notes per item
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [noteDraftMap, setNoteDraftMap] = useState<Record<string, string>>({})

  // Add new custom task modal
  const [showAddModal, setShowAddModal] = useState(false)
  const [newCadence, setNewCadence] = useState<TrackerCadence>('daily')
  const [newCategory, setNewCategory] = useState<TrackerCategory>('konten')
  const [newTitle, setNewTitle] = useState('')
  const [newGuide, setNewGuide] = useState('')
  const [newPic, setNewPic] = useState('Tim DM')
  const [newTarget, setNewTarget] = useState('1')
  const [newUnit, setNewUnit] = useState('tugas')
  const [newPriority, setNewPriority] = useState<TrackerPriority>('high')

  const { data, isLoading, error, refetch } = useWorkTrackerBoard(cadence, periodKey)
  const upsertLog = useUpsertWorkTrackerLog()
  const createTemplate = useCreateWorkTrackerTemplate()
  const archiveTemplate = useArchiveWorkTrackerTemplate()

  const items = useMemo(() => data?.items ?? [], [data])
  const progress = useMemo(() => computeTrackerProgress(items), [items])

  const filteredItems = useMemo(() => {
    return items.filter((it) => {
      if (filterCat !== 'all' && it.category !== filterCat) return false
      if (hideDone && it.is_done) return false
      return true
    })
  }, [items, filterCat, hideDone])

  const handleSelectCadence = (next: TrackerCadence) => {
    setCadence(next)
    setPeriodKey(getPeriodKey(next))
    setFilterCat('all')
  }

  const handleToggleDone = async (item: WorkTrackerItem) => {
    const nextDone = !item.is_done
    const nextActual = nextDone
      ? Math.max(item.actual_value, item.target_value)
      : item.actual_value >= item.target_value
        ? 0
        : item.actual_value

    try {
      await upsertLog.mutateAsync({
        template_id: item.id,
        period_key: periodKey,
        actual_value: nextActual,
        is_done: nextDone,
        notes: item.notes,
      })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memperbarui status tugas')
    }
  }

  const handleAdjustActual = async (item: WorkTrackerItem, nextVal: number) => {
    const safeVal = Math.max(0, Number(nextVal.toFixed(2)))
    const nextDone = safeVal >= item.target_value
    try {
      await upsertLog.mutateAsync({
        template_id: item.id,
        period_key: periodKey,
        actual_value: safeVal,
        is_done: nextDone,
        notes: item.notes,
      })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memperbarui capaian')
    }
  }

  const handleSaveNote = async (item: WorkTrackerItem) => {
    const note = noteDraftMap[item.id] ?? item.notes ?? ''
    try {
      await upsertLog.mutateAsync({
        template_id: item.id,
        period_key: periodKey,
        actual_value: item.actual_value,
        is_done: item.is_done,
        notes: note,
      })
      toast.success('Catatan tugas tersimpan')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan catatan')
    }
  }

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newTitle.trim()) {
      toast.error('Judul tugas wajib diisi')
      return
    }
    try {
      await createTemplate.mutateAsync({
        cadence: newCadence,
        category: newCategory,
        title: newTitle.trim(),
        guide: newGuide.trim() || null,
        pic_role: newPic.trim() || 'Tim DM',
        target_value: Math.max(0.5, Number(newTarget) || 1),
        unit: newUnit.trim() || 'tugas',
        priority: newPriority,
      })
      toast.success('Tugas rutin baru berhasil ditambahkan!')
      setNewTitle('')
      setNewGuide('')
      setShowAddModal(false)
      if (newCadence !== cadence) {
        handleSelectCadence(newCadence)
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menambahkan tugas')
    }
  }

  const handleArchiveTask = async (item: WorkTrackerItem) => {
    if (!window.confirm(`Arsipkan/hapus tugas "${item.title}" dari daftar rutin?`)) return
    try {
      await archiveTemplate.mutateAsync(item.id)
      toast.success('Tugas diarsipkan')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengarsipkan tugas')
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <AdminPageHeader
          title="Tracker Kerja & KPI"
          subtitle="Memuat checklist harian, mingguan, bulanan & tahunan..."
        />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-24 rounded-2xl bg-neutral-100 animate-pulse" />
          ))}
        </div>
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="space-y-4">
        <AdminPageHeader
          title="Tracker Kerja & KPI"
          subtitle="Checklist Harian, Mingguan, Bulanan & Tahunan (Digital Marketing, Konten, Ads, Ops & Keuangan)"
        />
        <div className="p-6 rounded-2xl border border-amber-200 bg-amber-50 text-amber-900 space-y-3">
          <p className="text-sm font-semibold">Database Tracker Kerja Belum Siap</p>
          <p className="text-xs">
            {error instanceof Error ? error.message : 'Gagal memuat data tracker.'}
          </p>
          <Button size="sm" variant="outline" onClick={() => refetch()}>
            Muat Ulang
          </Button>
        </div>
      </div>
    )
  }

  const todayKey = getPeriodKey(cadence)
  const isCurrentPeriod = periodKey === todayKey

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Tracker Kerja & KPI"
        subtitle="Checklist eksekusi Harian, Mingguan, Bulanan & Tahunan — Ads, Konten, Live, Affiliate, Web/CRM, Ops & Keuangan"
      >
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="cta"
            onClick={() => {
              setNewCadence(cadence)
              setShowAddModal(true)
            }}
          >
            <HandDrawnIcon name="plus" size={14} className="mr-1.5" />
            Tambah Tugas
          </Button>
        </div>
      </AdminPageHeader>

      {/* 4 CADENCE SWITCHER CARDS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {CADENCES.map((c) => {
          const sum = data.cadenceSummary[c]
          const pct = sum.total > 0 ? Math.round((sum.done / sum.total) * 100) : 0
          const active = cadence === c
          return (
            <button
              key={c}
              type="button"
              onClick={() => handleSelectCadence(c)}
              className={`text-left rounded-2xl p-4 border transition-all cursor-pointer ${
                active
                  ? 'bg-brand-plum text-brand-cream border-brand-plum shadow-md'
                  : 'bg-white text-brand-plum border-neutral-200 hover:border-brand-plum/40'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-heading font-bold uppercase tracking-wider">
                  {CADENCE_META[c].label}
                </span>
                <span
                  className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                    active
                      ? 'bg-white/15 text-brand-gold'
                      : pct === 100
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-brand-cream text-brand-plum'
                  }`}
                >
                  {sum.done}/{sum.total}
                </span>
              </div>
              <div className="mt-2.5 h-1.5 w-full rounded-full bg-current/15 overflow-hidden">
                <div
                  className={`h-full transition-all ${active ? 'bg-brand-gold' : 'bg-brand-plum'}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
              <p className={`text-[10px] mt-1.5 ${active ? 'text-brand-cream/75' : 'text-neutral-500'}`}>
                {pct}% selesai • {CADENCE_META[c].short}
              </p>
            </button>
          )
        })}
      </div>

      {/* PERIOD NAVIGATOR + OVERALL PROGRESS */}
      <section className="rounded-2xl border border-neutral-200 bg-white p-4 md:p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <p className="text-[10px] uppercase tracking-widest text-neutral-500 font-semibold">
              Periode {CADENCE_META[cadence].label}
            </p>
            <h3 className="text-base md:text-lg font-heading font-bold text-brand-plum">
              {formatPeriodLabel(cadence, periodKey)}
            </h3>
            <p className="text-xs text-neutral-500">{CADENCE_META[cadence].desc}</p>
          </div>

          <div className="flex items-center gap-1.5 self-start sm:self-center">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setPeriodKey((k) => shiftPeriodKey(cadence, k, -1))}
            >
              ← Sblm
            </Button>
            {!isCurrentPeriod && (
              <Button size="sm" variant="secondary" onClick={() => setPeriodKey(todayKey)}>
                {CADENCE_META[cadence].short}
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={() => setPeriodKey((k) => shiftPeriodKey(cadence, k, 1))}
            >
              Lanjut →
            </Button>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-brand-plum">
              Progres {CADENCE_META[cadence].label}: {progress.doneCount} dari {progress.total} tugas
            </span>
            <span className="font-bold text-brand-plum">{progress.pct}%</span>
          </div>
          <div className="h-3 w-full rounded-full bg-neutral-100 overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                progress.pct === 100 ? 'bg-emerald-600' : 'bg-brand-plum'
              }`}
              style={{ width: `${progress.pct}%` }}
            />
          </div>
        </div>

        {/* Category Filters */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setFilterCat('all')}
              className={`px-3 py-1.5 rounded-full text-[11px] font-semibold border whitespace-nowrap cursor-pointer ${
                filterCat === 'all'
                  ? 'bg-brand-plum text-brand-cream border-brand-plum'
                  : 'bg-neutral-50 text-neutral-600 border-neutral-200'
              }`}
            >
              Semua ({items.length})
            </button>
            {CATEGORIES.map((cat) => {
              const stat = progress.byCategory[cat]
              if (!stat) return null
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFilterCat(cat)}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-semibold border whitespace-nowrap cursor-pointer ${
                    filterCat === cat
                      ? 'bg-brand-plum text-brand-cream border-brand-plum'
                      : 'bg-neutral-50 text-neutral-600 border-neutral-200'
                  }`}
                >
                  {CATEGORY_META[cat].label} ({stat.done}/{stat.total})
                </button>
              )
            })}
          </div>

          <label className="inline-flex items-center gap-1.5 text-xs text-neutral-600 cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={hideDone}
              onChange={(e) => setHideDone(e.target.checked)}
            />
            <span>Sembunyikan yang selesai</span>
          </label>
        </div>
      </section>

      {/* TASK LIST CARDS */}
      <div className="space-y-3">
        {filteredItems.length === 0 ? (
          <div className="rounded-2xl border border-neutral-200 bg-white p-10 text-center space-y-2">
            <p className="text-sm font-semibold text-brand-plum">
              {hideDone && items.length > 0
                ? 'Mantap! Semua tugas di filter ini sudah selesai!'
                : 'Belum ada tugas di kategori ini.'}
            </p>
            {hideDone && (
              <Button size="sm" variant="outline" onClick={() => setHideDone(false)}>
                Tampilkan Semua Tugas
              </Button>
            )}
          </div>
        ) : (
          filteredItems.map((item) => {
            const catMeta = CATEGORY_META[item.category]
            const pct =
              item.target_value > 0
                ? Math.min(100, Math.round((item.actual_value / item.target_value) * 100))
                : item.is_done
                  ? 100
                  : 0
            const isExpanded = expandedId === item.id
            const step = item.target_value % 1 !== 0 ? 0.5 : item.target_value >= 100 ? 10 : item.target_value >= 20 ? 5 : 1

            return (
              <div
                key={item.id}
                className={`rounded-2xl border p-4 shadow-xs transition-all ${
                  item.is_done
                    ? 'bg-emerald-50/40 border-emerald-200'
                    : 'bg-white border-neutral-200'
                }`}
              >
                <div className="flex items-start gap-3">
                  {/* Thumb-friendly check circle */}
                  <button
                    type="button"
                    onClick={() => handleToggleDone(item)}
                    disabled={upsertLog.isPending}
                    aria-label={item.is_done ? 'Tandai belum selesai' : 'Tandai selesai'}
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 transition-colors cursor-pointer ${
                      item.is_done
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'border-neutral-300 bg-white hover:border-brand-plum'
                    }`}
                  >
                    {item.is_done && <HandDrawnIcon name="check" size={14} />}
                  </button>

                  {/* Content */}
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${catMeta.badgeClass}`}
                      >
                        {catMeta.label}
                      </span>
                      {item.priority === 'critical' && (
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200">
                          Wajib
                        </span>
                      )}
                      <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-600">
                        PIC: {item.pic_role}
                      </span>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <h4
                        className={`text-sm font-semibold ${
                          item.is_done ? 'line-through text-neutral-500' : 'text-brand-plum'
                        }`}
                      >
                        {item.title}
                      </h4>

                      {/* Quantitative Stepper for multi-unit targets */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        {item.target_value > 1 && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleAdjustActual(item, item.actual_value - step)}
                              className="h-7 w-7 rounded-lg border border-neutral-300 bg-white text-brand-plum font-bold text-xs hover:bg-neutral-100 cursor-pointer"
                            >
                              -
                            </button>
                            <input
                              type="number"
                              step="any"
                              min={0}
                              value={item.actual_value}
                              onChange={(e) => {
                                const v = Number(e.target.value)
                                if (!Number.isNaN(v)) handleAdjustActual(item, v)
                              }}
                              className="w-16 rounded-lg border border-neutral-300 px-2 py-1 text-center text-xs font-bold text-brand-plum bg-white"
                            />
                            <button
                              type="button"
                              onClick={() => handleAdjustActual(item, item.actual_value + step)}
                              className="h-7 w-7 rounded-lg border border-neutral-300 bg-white text-brand-plum font-bold text-xs hover:bg-neutral-100 cursor-pointer"
                            >
                              +
                            </button>
                          </>
                        )}
                        <span className="text-xs font-semibold text-neutral-600 whitespace-nowrap ml-1">
                          {item.target_value > 1
                            ? `/ ${item.target_value} ${item.unit}`
                            : `Target: ${item.target_value} ${item.unit}`}
                        </span>
                      </div>
                    </div>

                    {/* Mini progress bar for multi-unit targets */}
                    {item.target_value > 1 && (
                      <div className="h-1.5 w-full rounded-full bg-neutral-100 overflow-hidden">
                        <div
                          className={`h-full transition-all ${
                            item.is_done ? 'bg-emerald-600' : 'bg-brand-gold'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    )}

                    {/* Guide preview + Expand button */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      {item.guide && (
                        <p className="text-xs text-neutral-600 leading-relaxed flex-1">
                          {item.guide}
                        </p>
                      )}
                      <div className="flex items-center gap-3 shrink-0">
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : item.id)}
                          className="text-[11px] font-semibold text-brand-plum hover:underline cursor-pointer"
                        >
                          {isExpanded ? 'Tutup Catatan' : item.notes ? 'Lihat/Edit Catatan' : '+ Catatan'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleArchiveTask(item)}
                          className="text-neutral-400 hover:text-red-600 cursor-pointer"
                          title="Arsipkan tugas"
                        >
                          <HandDrawnIcon name="trash" size={13} />
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="pt-2 border-t border-neutral-200/70 flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={noteDraftMap[item.id] ?? item.notes ?? ''}
                          onChange={(e) =>
                            setNoteDraftMap((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                          placeholder="Tulis hasil, kendala, atau link konten/bukti..."
                          className="flex-1 rounded-xl border border-neutral-300 px-3 py-1.5 text-xs bg-white"
                        />
                        <Button
                          size="sm"
                          variant="secondary"
                          isLoading={upsertLog.isPending}
                          onClick={() => handleSaveNote(item)}
                        >
                          Simpan Catatan
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )
          })
        )}
      </div>

      {/* MODAL TAMBAH TUGAS RUTIN */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-2xl bg-white p-5 md:p-6 shadow-xl space-y-4 my-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-heading font-semibold text-brand-plum">
                Tambah Tugas Rutin / Target Baru
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="text-neutral-400 hover:text-brand-plum p-1 cursor-pointer"
              >
                <HandDrawnIcon name="close" size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateTask} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Periode Rutin</label>
                  <select
                    value={newCadence}
                    onChange={(e) => setNewCadence(e.target.value as TrackerCadence)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs bg-white"
                  >
                    {CADENCES.map((c) => (
                      <option key={c} value={c}>
                        {CADENCE_META[c].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Kategori</label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as TrackerCategory)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs bg-white"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {CATEGORY_META[cat].label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Nama Tugas / KPI</label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="cth: Shoot 10 Foto Lookbook Koleksi Ramadan"
                  className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                  Panduan Eksekusi / Standar Kualitas
                </label>
                <textarea
                  rows={2}
                  value={newGuide}
                  onChange={(e) => setNewGuide(e.target.value)}
                  placeholder="Jelaskan detail singkat cara eksekusi atau batas target..."
                  className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Target Angka</label>
                  <input
                    type="number"
                    step="0.5"
                    min={0.5}
                    value={newTarget}
                    onChange={(e) => setNewTarget(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Satuan</label>
                  <input
                    type="text"
                    value={newUnit}
                    onChange={(e) => setNewUnit(e.target.value)}
                    placeholder="Video / Jam / SKU"
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Prioritas</label>
                  <select
                    value={newPriority}
                    onChange={(e) => setNewPriority(e.target.value as TrackerPriority)}
                    className="w-full rounded-xl border border-neutral-300 px-2.5 py-2 text-xs bg-white"
                  >
                    <option value="critical">Wajib (Kritis)</option>
                    <option value="high">Tinggi</option>
                    <option value="normal">Normal</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 mb-1">PIC / Penanggung Jawab</label>
                <input
                  type="text"
                  value={newPic}
                  onChange={(e) => setNewPic(e.target.value)}
                  placeholder="cth: Tim Konten / Host Live / Owner"
                  className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setShowAddModal(false)}>
                  Batal
                </Button>
                <Button type="submit" variant="cta" size="sm" isLoading={createTemplate.isPending}>
                  Simpan Tugas Rutin
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
