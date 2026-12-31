'use client'

import React, { useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { Button } from '@/shared/components/Button'
import { HandDrawnIcon } from '@/shared/components/HandDrawnIcon'
import { useUpsertWorkTrackerLog } from '@/modules/erp/tracker-hooks'
import {
  CADENCE_META,
  CALENDAR_CATEGORY_META,
  CATEGORY_META,
  computeTrackerProgress,
  formatPeriodLabel,
  getPeriodKey,
  shiftPeriodKey,
  type CalendarEventItem,
  type TrackerCadence,
  type TrackerCategory,
  type WorkTrackerItem,
} from '@/modules/erp/tracker-utils'

const CATEGORIES = Object.keys(CATEGORY_META) as TrackerCategory[]

interface RoutineTasksSectionProps {
  cadence: TrackerCadence
  periodKey: string
  items: WorkTrackerItem[]
  todayEvents: CalendarEventItem[]
  filterCat: 'all' | TrackerCategory
  hideDone: boolean
  onChangeFilterCat: (cat: 'all' | TrackerCategory) => void
  onChangeHideDone: (hide: boolean) => void
  onShiftPeriod: (nextKey: string) => void
  onSwitchToCalendar: () => void
  onToggleCalEvent: (ev: CalendarEventItem) => void
  onEditCalEvent: (ev: CalendarEventItem) => void
  onDeleteCalEvent: (ev: CalendarEventItem) => void
  onEditTask: (item: WorkTrackerItem) => void
  onArchiveTask: (item: WorkTrackerItem) => void
}

export function RoutineTasksSection({
  cadence,
  periodKey,
  items,
  todayEvents,
  filterCat,
  hideDone,
  onChangeFilterCat,
  onChangeHideDone,
  onShiftPeriod,
  onSwitchToCalendar,
  onToggleCalEvent,
  onEditCalEvent,
  onDeleteCalEvent,
  onEditTask,
  onArchiveTask,
}: RoutineTasksSectionProps): React.JSX.Element {
  const upsertLog = useUpsertWorkTrackerLog()

  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [noteDraftMap, setNoteDraftMap] = useState<Record<string, string>>({})
  const [actualDraftMap, setActualDraftMap] = useState<Record<string, string>>({})

  const todayKey = getPeriodKey(cadence)
  const isCurrentPeriod = periodKey === todayKey
  const progress = useMemo(() => computeTrackerProgress(items), [items])

  const filteredItems = useMemo(() => {
    return items.filter((it) => {
      if (filterCat !== 'all' && it.category !== filterCat) return false
      if (hideDone && it.is_done) return false
      return true
    })
  }, [items, filterCat, hideDone])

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

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-neutral-200 bg-white p-4 md:p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <p className="text-[10px] uppercase tracking-widest text-brand-blue-text font-semibold">
              Checklist {CADENCE_META[cadence].label}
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
              onClick={() => onShiftPeriod(shiftPeriodKey(cadence, periodKey, -1))}
            >
              ← Sblm
            </Button>
            {!isCurrentPeriod && (
              <Button size="sm" variant="secondary" onClick={() => onShiftPeriod(todayKey)}>
                {CADENCE_META[cadence].short}
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={() => onShiftPeriod(shiftPeriodKey(cadence, periodKey, 1))}
            >
              Lanjut →
            </Button>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-brand-plum">
              Progres {CADENCE_META[cadence].label}: {progress.doneCount} dari {progress.total} tugas rutin
            </span>
            <span className="font-bold text-brand-blue-text">{progress.pct}%</span>
          </div>
          <div className="h-3 w-full rounded-full bg-neutral-100 overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                progress.pct === 100 ? 'bg-emerald-600' : 'bg-brand-blue-text'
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
              onClick={() => onChangeFilterCat('all')}
              className={`px-3 py-1.5 rounded-full text-[11px] font-semibold border whitespace-nowrap cursor-pointer ${
                filterCat === 'all'
                  ? 'bg-brand-gold text-brand-plum border-brand-gold-stroke'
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
                  onClick={() => onChangeFilterCat(cat)}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-semibold border whitespace-nowrap cursor-pointer ${
                    filterCat === cat
                      ? 'bg-brand-gold text-brand-plum border-brand-gold-stroke'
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
              onChange={(e) => onChangeHideDone(e.target.checked)}
            />
            <span>Sembunyikan yang selesai</span>
          </label>
        </div>
      </section>

      {/* AUTO-SYNCED CALENDAR EVENTS FOR THIS DAY (When in Daily View) */}
      {cadence === 'daily' && todayEvents.length > 0 && (
        <section className="rounded-2xl bg-brand-blue-soft/60 border border-brand-blue-stroke p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-heading font-bold uppercase tracking-wider text-brand-plum">
              Jadwal Khusus Tanggal Ini (Otomatis dari Kalender — {todayEvents.length})
            </span>
            <button
              type="button"
              onClick={onSwitchToCalendar}
              className="text-[11px] font-semibold text-brand-blue-text underline cursor-pointer"
            >
              Lihat Kalender →
            </button>
          </div>
          <div className="space-y-2">
            {todayEvents.map((ev) => (
              <div
                key={ev.id}
                className={`rounded-xl border p-3 bg-white flex items-start gap-3 ${
                  ev.is_done ? 'border-emerald-200 bg-emerald-50/40' : 'border-brand-blue-stroke'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onToggleCalEvent(ev)}
                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 cursor-pointer ${
                    ev.is_done
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'border-brand-blue-text bg-white'
                  }`}
                >
                  {ev.is_done && <HandDrawnIcon name="check" size={12} />}
                </button>
                <div className="flex-1 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${CALENDAR_CATEGORY_META[ev.category].chipClass}`}
                    >
                      {CALENDAR_CATEGORY_META[ev.category].label}
                    </span>
                    <span className="text-[10px] text-neutral-500">PIC: {ev.pic_role}</span>
                  </div>
                  <p
                    className={`text-sm font-semibold mt-1 ${
                      ev.is_done ? 'line-through text-neutral-400' : 'text-brand-plum'
                    }`}
                  >
                    {ev.title}
                  </p>
                  {ev.notes && <p className="text-neutral-600 mt-0.5">{ev.notes}</p>}
                  <div className="flex items-center gap-3 mt-1.5">
                    <button
                      type="button"
                      onClick={() => onEditCalEvent(ev)}
                      className="text-[11px] font-semibold text-brand-blue-text hover:underline cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCalEvent(ev)}
                      className="text-[11px] font-semibold text-red-600 hover:underline cursor-pointer"
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ROUTINE TASK CARDS */}
      <div className="space-y-3">
        {filteredItems.length === 0 ? (
          <div className="rounded-2xl border border-neutral-200 bg-white p-10 text-center space-y-2">
            <p className="text-sm font-semibold text-brand-plum">
              {hideDone && items.length > 0
                ? 'Mantap! Semua tugas di filter ini sudah selesai!'
                : 'Belum ada tugas di kategori ini.'}
            </p>
            {hideDone && (
              <Button size="sm" variant="outline" onClick={() => onChangeHideDone(false)}>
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
            const step =
              item.target_value % 1 !== 0
                ? 0.5
                : item.target_value >= 100
                  ? 10
                  : item.target_value >= 20
                    ? 5
                    : 1

            return (
              <div
                key={item.id}
                className={`rounded-2xl border p-4 shadow-xs transition-all ${
                  item.is_done ? 'bg-emerald-50/40 border-emerald-200' : 'bg-white border-neutral-200'
                }`}
              >
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => handleToggleDone(item)}
                    aria-label={item.is_done ? 'Tandai belum selesai' : 'Tandai selesai'}
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 transition-colors cursor-pointer ${
                      item.is_done
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'border-neutral-300 bg-white hover:border-brand-blue-text'
                    }`}
                  >
                    {item.is_done && <HandDrawnIcon name="check" size={14} />}
                  </button>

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
                              value={actualDraftMap[item.id] ?? String(item.actual_value)}
                              onChange={(e) =>
                                setActualDraftMap((prev) => ({ ...prev, [item.id]: e.target.value }))
                              }
                              onBlur={() => {
                                const raw = actualDraftMap[item.id]
                                if (raw === undefined) return
                                const v = Number(raw)
                                setActualDraftMap((prev) => {
                                  const next = { ...prev }
                                  delete next[item.id]
                                  return next
                                })
                                if (!Number.isNaN(v) && v !== item.actual_value) {
                                  handleAdjustActual(item, v)
                                }
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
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

                    {item.target_value > 1 && (
                      <div className="h-1.5 w-full rounded-full bg-neutral-100 overflow-hidden">
                        <div
                          className={`h-full transition-all ${
                            item.is_done ? 'bg-emerald-600' : 'bg-brand-blue-text'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      {item.guide && (
                        <p className="text-xs text-neutral-600 leading-relaxed flex-1">{item.guide}</p>
                      )}
                      <div className="flex items-center gap-3 shrink-0">
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : item.id)}
                          className="text-[11px] font-semibold text-brand-blue-text hover:underline cursor-pointer"
                        >
                          {isExpanded ? 'Tutup Catatan' : item.notes ? 'Catatan' : '+ Catatan'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditTask(item)}
                          className="text-[11px] font-semibold text-brand-plum hover:underline cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => onArchiveTask(item)}
                          className="text-[11px] font-semibold text-red-600 hover:underline cursor-pointer"
                        >
                          Hapus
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
    </div>
  )
}
