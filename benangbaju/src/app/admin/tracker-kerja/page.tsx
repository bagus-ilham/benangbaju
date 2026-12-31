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
  useUpdateWorkTrackerTemplate,
  useArchiveWorkTrackerTemplate,
  useCreateCalendarEvent,
  useUpdateCalendarEvent,
  useToggleCalendarEventDone,
  useDeleteCalendarEvent,
} from '@/modules/erp/tracker-hooks'
import {
  buildMonthCalendarGrid,
  CADENCE_META,
  CALENDAR_CATEGORY_META,
  CATEGORY_META,
  computeTrackerProgress,
  formatPeriodLabel,
  getPeriodKey,
  shiftPeriodKey,
  type CalendarCategory,
  type CalendarEventItem,
  type TrackerCadence,
  type TrackerCategory,
  type TrackerPriority,
  type WorkTrackerItem,
} from '@/modules/erp/tracker-utils'
import { formatIdr } from '@/modules/erp/utils'
import { AdsTargetPanel } from './AdsTargetPanel'

const CADENCES: TrackerCadence[] = ['daily', 'weekly', 'monthly', 'yearly']
const CATEGORIES = Object.keys(CATEGORY_META) as TrackerCategory[]
const CAL_CATEGORIES = Object.keys(CALENDAR_CATEGORY_META) as CalendarCategory[]
const WEEKDAY_HEADERS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']

type ViewMode = 'calendar' | 'ads' | 'tasks'

export default function TrackerKerjaPage(): React.JSX.Element {
  const [viewMode, setViewMode] = useState<ViewMode>('calendar')
  const [cadence, setCadence] = useState<TrackerCadence>('daily')
  const [periodKeys, setPeriodKeys] = useState<Record<TrackerCadence, string>>(() => ({
    daily: getPeriodKey('daily'),
    weekly: getPeriodKey('weekly'),
    monthly: getPeriodKey('monthly'),
    yearly: getPeriodKey('yearly'),
  }))
  const periodKey = periodKeys[cadence]

  // Default calendar to January 2027 if we're still in Dec 2026, otherwise current month
  const [calendarMonthYm, setCalendarMonthYm] = useState<string>(() => {
    const ym = getPeriodKey('monthly')
    return ym < '2027-01' ? '2027-01' : ym
  })
  const [selectedCalDate, setSelectedCalDate] = useState<string>(() => {
    const today = getPeriodKey('daily')
    return today < '2027-01-01' ? '2027-01-03' : today
  })

  const [filterCat, setFilterCat] = useState<'all' | TrackerCategory>('all')
  const [hideDone, setHideDone] = useState<boolean>(false)

  // Expanded notes & numeric input drafts (commit on blur so typing never lags)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [noteDraftMap, setNoteDraftMap] = useState<Record<string, string>>({})
  const [actualDraftMap, setActualDraftMap] = useState<Record<string, string>>({})

  // Add/Edit routine task modal
  const [showAddTaskModal, setShowAddTaskModal] = useState(false)
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null)
  const [newCadence, setNewCadence] = useState<TrackerCadence>('daily')
  const [newCategory, setNewCategory] = useState<TrackerCategory>('konten')
  const [newTitle, setNewTitle] = useState('')
  const [newGuide, setNewGuide] = useState('')
  const [newPic, setNewPic] = useState('Tim DM')
  const [newTarget, setNewTarget] = useState('1')
  const [newUnit, setNewUnit] = useState('tugas')
  const [newPriority, setNewPriority] = useState<TrackerPriority>('high')

  // Add/Edit calendar event modal (Photoshoot, Upload Produk, Lebaran, Bazar, etc.)
  const [showAddEventModal, setShowAddEventModal] = useState(false)
  const [editingEventId, setEditingEventId] = useState<string | null>(null)
  const [evDate, setEvDate] = useState('2027-01-10')
  const [evEndDate, setEvEndDate] = useState('')
  const [evTitle, setEvTitle] = useState('')
  const [evCategory, setEvCategory] = useState<CalendarCategory>('photoshoot')
  const [evPic, setEvPic] = useState('Owner + Tim DM')
  const [evNotes, setEvNotes] = useState('')

  const { data, isLoading, isFetching, error, refetch } = useWorkTrackerBoard({
    dailyKey: periodKeys.daily,
    weeklyKey: periodKeys.weekly,
    monthlyKey: periodKeys.monthly,
    yearlyKey: periodKeys.yearly,
    calendarMonthYm,
  })
  const upsertLog = useUpsertWorkTrackerLog()
  const createTemplate = useCreateWorkTrackerTemplate()
  const updateTemplate = useUpdateWorkTrackerTemplate()
  const archiveTemplate = useArchiveWorkTrackerTemplate()
  const createCalEvent = useCreateCalendarEvent()
  const updateCalEvent = useUpdateCalendarEvent()
  const toggleCalEvent = useToggleCalendarEventDone()
  const deleteCalEvent = useDeleteCalendarEvent()

  const items = useMemo(
    () => data?.itemsByCadence?.[cadence] ?? [],
    [data, cadence]
  )
  const monthEvents = useMemo(() => data?.monthEvents ?? [], [data])
  const todayEvents = useMemo(
    () => monthEvents.filter((ev) => ev.event_date === periodKeys.daily),
    [monthEvents, periodKeys.daily]
  )
  const monthlyTarget = data?.monthlyTarget ?? null
  const dailyDoneByDate = useMemo(() => data?.dailyDoneByDate ?? {}, [data])

  const progress = useMemo(() => computeTrackerProgress(items), [items])

  const filteredItems = useMemo(() => {
    return items.filter((it) => {
      if (filterCat !== 'all' && it.category !== filterCat) return false
      if (hideDone && it.is_done) return false
      return true
    })
  }, [items, filterCat, hideDone])

  // Calendar grid & events grouped by date
  const [calYear, calMonth] = useMemo(() => {
    const [y, m] = calendarMonthYm.split('-').map(Number)
    return [y || 2027, m || 1]
  }, [calendarMonthYm])

  const calGrid = useMemo(() => buildMonthCalendarGrid(calYear, calMonth), [calYear, calMonth])

  const eventsByDate = useMemo(() => {
    const map: Record<string, CalendarEventItem[]> = {}
    for (const ev of monthEvents) {
      if (!map[ev.event_date]) map[ev.event_date] = []
      map[ev.event_date].push(ev)
    }
    return map
  }, [monthEvents])

  const selectedDateEvents = useMemo(
    () => eventsByDate[selectedCalDate] ?? [],
    [eventsByDate, selectedCalDate]
  )

  const handleSelectCadence = (next: TrackerCadence) => {
    setCadence(next)
    setFilterCat('all')
    setViewMode('tasks')
  }

  const handleOpenDailyForDate = (dateStr: string) => {
    setCadence('daily')
    setPeriodKeys((prev) => ({ ...prev, daily: dateStr }))
    setCalendarMonthYm(dateStr.slice(0, 7))
    setViewMode('tasks')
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

  const openCreateEventModal = (dateStr: string) => {
    setEditingEventId(null)
    setEvDate(dateStr)
    setEvEndDate('')
    setEvTitle('')
    setEvCategory('photoshoot')
    setEvPic('Owner + Tim DM')
    setEvNotes('')
    setShowAddEventModal(true)
  }

  const openEditEventModal = (ev: CalendarEventItem) => {
    setEditingEventId(ev.id)
    setEvDate(ev.event_date)
    setEvEndDate(ev.end_date || '')
    setEvTitle(ev.title)
    setEvCategory(ev.category)
    setEvPic(ev.pic_role)
    setEvNotes(ev.notes || '')
    setShowAddEventModal(true)
  }

  const openCreateTaskModal = (defaultCadence: TrackerCadence) => {
    setEditingTaskId(null)
    setNewCadence(defaultCadence)
    setNewCategory('konten')
    setNewTitle('')
    setNewGuide('')
    setNewPic('Tim DM')
    setNewTarget('1')
    setNewUnit('tugas')
    setNewPriority('high')
    setShowAddTaskModal(true)
  }

  const openEditTaskModal = (item: WorkTrackerItem) => {
    setEditingTaskId(item.id)
    setNewCadence(item.cadence)
    setNewCategory(item.category)
    setNewTitle(item.title)
    setNewGuide(item.guide || '')
    setNewPic(item.pic_role)
    setNewTarget(String(item.target_value))
    setNewUnit(item.unit)
    setNewPriority(item.priority)
    setShowAddTaskModal(true)
  }

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newTitle.trim()) {
      toast.error('Judul tugas wajib diisi')
      return
    }
    const payload = {
      cadence: newCadence,
      category: newCategory,
      title: newTitle.trim(),
      guide: newGuide.trim() || null,
      pic_role: newPic.trim() || 'Tim DM',
      target_value: Math.max(0.5, Number(newTarget) || 1),
      unit: newUnit.trim() || 'tugas',
      priority: newPriority,
    }
    try {
      if (editingTaskId) {
        await updateTemplate.mutateAsync({ id: editingTaskId, ...payload })
        toast.success('Tugas rutin berhasil diperbarui!')
      } else {
        await createTemplate.mutateAsync(payload)
        toast.success('Tugas rutin baru berhasil ditambahkan!')
      }
      setEditingTaskId(null)
      setNewTitle('')
      setNewGuide('')
      setShowAddTaskModal(false)
      handleSelectCadence(newCadence)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan tugas')
    }
  }

  const handleCreateCalEvent = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!evTitle.trim()) {
      toast.error('Judul jadwal wajib diisi')
      return
    }
    const payload = {
      event_date: evDate,
      end_date: evEndDate || null,
      title: evTitle.trim(),
      category: evCategory,
      pic_role: evPic.trim() || 'Owner + Tim DM',
      notes: evNotes.trim() || null,
    }
    try {
      if (editingEventId) {
        await updateCalEvent.mutateAsync({ id: editingEventId, ...payload })
        toast.success('Jadwal kalender berhasil diperbarui!')
      } else {
        await createCalEvent.mutateAsync(payload)
        toast.success('Jadwal berhasil ditambahkan ke Kalender & otomatis masuk Task Harian!')
      }
      setEditingEventId(null)
      setEvTitle('')
      setEvNotes('')
      setEvEndDate('')
      setCalendarMonthYm(evDate.slice(0, 7))
      setSelectedCalDate(evDate)
      setShowAddEventModal(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan jadwal')
    }
  }

  const handleToggleCalEvent = async (ev: CalendarEventItem) => {
    try {
      await toggleCalEvent.mutateAsync({ eventId: ev.id, isDone: !ev.is_done })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal update status jadwal')
    }
  }

  const handleDeleteCalEvent = async (ev: CalendarEventItem) => {
    if (!window.confirm(`Hapus jadwal "${ev.title}" dari kalender?`)) return
    try {
      await deleteCalEvent.mutateAsync(ev.id)
      toast.success('Jadwal dihapus')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menghapus jadwal')
    }
  }

  const handleArchiveTask = async (item: WorkTrackerItem) => {
    if (!window.confirm(`Arsipkan/hapus tugas rutin "${item.title}"?`)) return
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
          title="Kalender & Tracker Kerja"
          subtitle="Memuat kalender campaign 2027, target bulanan, dan checklist tugas..."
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
          title="Kalender & Tracker Kerja"
          subtitle="Kalender Jadwal Photoshoot, Upload Produk, Lebaran & Checklist Harian/Mingguan/Bulanan/Tahunan"
        />
        <div className="p-6 rounded-2xl border border-amber-200 bg-amber-50 text-amber-900 space-y-3">
          <p className="text-sm font-semibold">Database Kalender / Tracker Belum Siap</p>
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
  const todayStr = getPeriodKey('daily')

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Kalender & Tracker Kerja"
        subtitle="Kalender Jadwal 2027 (Photoshoot, Upload Produk, Ramadan/Lebaran) yang otomatis masuk ke Checklist Harian/Mingguan/Bulanan/Tahunan"
      >
        <div className="flex flex-wrap items-center gap-2">
          {isFetching && !isLoading && (
            <span className="text-[11px] text-brand-blue-text animate-pulse">Menyinkronkan...</span>
          )}
          <Button
            size="sm"
            variant="secondary"
            onClick={() =>
              openCreateEventModal(
                viewMode === 'calendar' ? selectedCalDate : cadence === 'daily' ? periodKey : '2027-01-10'
              )
            }
          >
            <HandDrawnIcon name="plus" size={14} className="mr-1.5" />
            Tambah Jadwal Kalender
          </Button>
          <Button size="sm" variant="outline" onClick={() => openCreateTaskModal(cadence)}>
            + Tugas Rutin
          </Button>
        </div>
      </AdminPageHeader>

      {/* TOP MODE SWITCHER + 4 CADENCE CARDS */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        <button
          type="button"
          onClick={() => setViewMode('calendar')}
          className={`text-left rounded-2xl p-3.5 border transition-all cursor-pointer ${
            viewMode === 'calendar'
              ? 'bg-brand-gold text-brand-plum border-brand-gold-stroke shadow-sm'
              : 'bg-white text-brand-plum border-neutral-200 hover:border-brand-blue-stroke'
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-heading font-bold uppercase tracking-wider">Kalender</span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/80 text-brand-plum">
              {monthEvents.length}
            </span>
          </div>
          <p className="text-[10px] text-neutral-600 mt-2 truncate">
            {formatPeriodLabel('monthly', calendarMonthYm)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setViewMode('ads')}
          className={`text-left rounded-2xl p-3.5 border transition-all cursor-pointer ${
            viewMode === 'ads'
              ? 'bg-brand-gold text-brand-plum border-brand-gold-stroke shadow-sm'
              : 'bg-white text-brand-plum border-neutral-200 hover:border-brand-blue-stroke'
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-heading font-bold uppercase tracking-wider">Target Ads</span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800">
              {data.monthAdsLogs.length} log
            </span>
          </div>
          <p className="text-[10px] text-neutral-600 mt-2 truncate">
            Harian / Mingguan / Bln
          </p>
        </button>

        {CADENCES.map((c) => {
          const sum = data.cadenceSummary[c]
          const pct = sum.total > 0 ? Math.round((sum.done / sum.total) * 100) : 0
          const active = viewMode === 'tasks' && cadence === c
          return (
            <button
              key={c}
              type="button"
              onClick={() => handleSelectCadence(c)}
              className={`text-left rounded-2xl p-3.5 border transition-all cursor-pointer ${
                active
                  ? 'bg-brand-gold text-brand-plum border-brand-gold-stroke shadow-sm'
                  : 'bg-white text-brand-plum border-neutral-200 hover:border-brand-blue-stroke'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-heading font-bold uppercase tracking-wider">
                  {CADENCE_META[c].label}
                </span>
                <span
                  className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                    pct === 100
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-brand-cream text-brand-plum'
                  }`}
                >
                  {sum.done}/{sum.total}
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full rounded-full bg-neutral-200/80 overflow-hidden">
                <div
                  className={`h-full transition-all ${
                    pct === 100 ? 'bg-emerald-600' : 'bg-brand-blue-text'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
              <p className="text-[10px] text-neutral-500 mt-1">
                {pct}% • {CADENCE_META[c].short}
              </p>
            </button>
          )
        })}
      </div>

      {/* TARGET BULAN AKTIF BANNER (Januari 2027, Feb Ramadan, Mar Lebaran, dst) */}
      {monthlyTarget && (
        <section className="rounded-2xl bg-gradient-to-br from-brand-gold/60 via-brand-cream to-brand-blue-soft/75 border border-brand-gold-stroke p-4 md:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-widest text-brand-blue-text">
                Target Bulan {formatPeriodLabel('monthly', monthlyTarget.period_ym)}
              </span>
              <h3 className="text-sm md:text-base font-heading font-bold text-brand-plum">
                {monthlyTarget.phase_label}
              </h3>
            </div>
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              <span className="px-2.5 py-1 rounded-full bg-white/85 border border-brand-plum/10 text-brand-plum font-semibold">
                {monthlyTarget.target_video_count} Video
              </span>
              <span className="px-2.5 py-1 rounded-full bg-white/85 border border-brand-plum/10 text-brand-plum font-semibold">
                {monthlyTarget.target_live_hours} Jam Live
              </span>
              <span className="px-2.5 py-1 rounded-full bg-white/85 border border-brand-plum/10 text-brand-plum font-semibold">
                {monthlyTarget.target_ig_posts} Post IG
              </span>
              <span className="px-2.5 py-1 rounded-full bg-white/85 border border-brand-plum/10 text-brand-plum font-semibold">
                {monthlyTarget.target_affiliates_active} Affiliate
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="rounded-xl bg-white/85 border border-brand-plum/10 p-3">
              <p className="text-[10px] text-brand-blue-text font-semibold uppercase">Target Omzet Total</p>
              <p className="text-sm font-bold text-brand-plum mt-0.5">
                {formatIdr(monthlyTarget.target_omzet_total)}
              </p>
              <p className="text-[10px] text-neutral-500">Iklan + Organik + Live</p>
            </div>
            <div className="rounded-xl bg-white/85 border border-brand-plum/10 p-3">
              <p className="text-[10px] text-brand-blue-text font-semibold uppercase">Khusus Dashboard Iklan</p>
              <p className="text-sm font-bold text-brand-plum mt-0.5">
                {formatIdr(monthlyTarget.target_omzet_ads_only)}
              </p>
              <p className="text-[10px] text-neutral-500">Direct Ad Revenue</p>
            </div>
            <div className="rounded-xl bg-white/85 border border-brand-plum/10 p-3">
              <p className="text-[10px] text-brand-blue-text font-semibold uppercase">Budget Ads Total</p>
              <p className="text-sm font-bold text-brand-plum mt-0.5">
                {formatIdr(monthlyTarget.budget_ads_total)}
              </p>
              <p className="text-[10px] text-neutral-500">
                SH {(monthlyTarget.budget_shopee_ads / 1e6).toFixed(2)}jt • TT{' '}
                {(monthlyTarget.budget_tiktok_ads / 1e6).toFixed(2)}jt • Meta{' '}
                {(monthlyTarget.budget_meta_ads / 1e6).toFixed(2)}jt
              </p>
            </div>
            <div className="rounded-xl bg-white/85 border border-brand-plum/10 p-3">
              <p className="text-[10px] text-brand-blue-text font-semibold uppercase">Sample Affiliate</p>
              <p className="text-sm font-bold text-brand-plum mt-0.5">
                {formatIdr(monthlyTarget.budget_sample_affiliate)}
              </p>
              <p className="text-[10px] text-neutral-500">Seeding Hero SKU</p>
            </div>
          </div>
        </section>
      )}

      {/* ================================================================== */}
      {/* VIEW 1: GOOGLE-CALENDAR-STYLE 2027 SCHEDULE */}
      {/* ================================================================== */}
      {viewMode === 'calendar' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Calendar Grid */}
          <section className="lg:col-span-8 rounded-2xl border border-neutral-200 bg-white p-4 md:p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-heading font-bold text-brand-plum">
                {formatPeriodLabel('monthly', calendarMonthYm)}
              </h3>
              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setCalendarMonthYm((ym) => shiftPeriodKey('monthly', ym, -1))
                  }
                >
                  ← Bulan Sblm
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setCalendarMonthYm('2027-01')
                    setSelectedCalDate('2027-01-03')
                  }}
                >
                  Jan 2027
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setCalendarMonthYm((ym) => shiftPeriodKey('monthly', ym, 1))
                  }
                >
                  Bulan Lanjut →
                </Button>
              </div>
            </div>

            {/* Legend */}
            <div className="flex flex-wrap gap-1.5">
              {CAL_CATEGORIES.slice(0, 6).map((cat) => (
                <span
                  key={cat}
                  className={`inline-flex items-center gap-1.5 text-[10px] font-semibold px-2 py-0.5 rounded-full border ${CALENDAR_CATEGORY_META[cat].chipClass}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${CALENDAR_CATEGORY_META[cat].dotClass}`} />
                  {CALENDAR_CATEGORY_META[cat].label}
                </span>
              ))}
            </div>

            {/* Weekday Header */}
            <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold uppercase tracking-wider text-neutral-500">
              {WEEKDAY_HEADERS.map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
            </div>

            {/* Days Grid */}
            <div className="grid grid-cols-7 gap-1">
              {calGrid.map((cell) => {
                const dayEvents = eventsByDate[cell.dateStr] ?? []
                const isSelected = selectedCalDate === cell.dateStr
                const isToday = cell.dateStr === todayStr
                const doneStat = dailyDoneByDate[cell.dateStr]

                return (
                  <button
                    key={cell.dateStr}
                    type="button"
                    onClick={() => setSelectedCalDate(cell.dateStr)}
                    className={`min-h-[76px] sm:min-h-[92px] p-1.5 rounded-xl border text-left flex flex-col justify-between transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-brand-gold/55 border-brand-plum ring-1 ring-brand-plum/40'
                        : cell.inCurrentMonth
                          ? 'bg-white border-neutral-200 hover:bg-brand-cream/70'
                          : 'bg-neutral-50/70 border-neutral-100 text-neutral-400'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span
                        className={`text-[11px] font-bold w-5 h-5 rounded-full flex items-center justify-center ${
                          isToday
                            ? 'bg-brand-blue-text text-white'
                            : cell.inCurrentMonth
                              ? 'text-brand-plum'
                              : 'text-neutral-400'
                        }`}
                      >
                        {cell.dayNum}
                      </span>
                      {doneStat && doneStat.done > 0 && (
                        <span
                          className={`text-[9px] font-bold px-1 rounded ${
                            doneStat.done >= doneStat.total
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-brand-blue-soft text-brand-blue-text'
                          }`}
                        >
                          {doneStat.done}/{doneStat.total}
                        </span>
                      )}
                    </div>

                    {/* Event Chips */}
                    <div className="space-y-0.5 mt-1 w-full">
                      {dayEvents.slice(0, 2).map((ev) => (
                        <div
                          key={ev.id}
                          className={`text-[9px] leading-tight font-semibold px-1 py-0.5 rounded border truncate ${
                            ev.is_done
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 line-through'
                              : CALENDAR_CATEGORY_META[ev.category].chipClass
                          }`}
                          title={ev.title}
                        >
                          {ev.title}
                        </div>
                      ))}
                      {dayEvents.length > 2 && (
                        <div className="text-[9px] text-neutral-500 font-semibold pl-1">
                          +{dayEvents.length - 2} lagi
                        </div>
                      )}
                    </div>
                  </button>
                )
              })}
            </div>
          </section>

          {/* Selected Date Agenda Panel */}
          <section className="lg:col-span-4 rounded-2xl border border-neutral-200 bg-white p-4 md:p-5 shadow-xs space-y-4">
            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-widest text-brand-blue-text">
                Agenda Tanggal Terpilih
              </span>
              <h3 className="text-base font-heading font-bold text-brand-plum">
                {formatPeriodLabel('daily', selectedCalDate)}
              </h3>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => openCreateEventModal(selectedCalDate)}
              >
                + Tambah Jadwal
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => handleOpenDailyForDate(selectedCalDate)}
              >
                Buka Checklist Harian →
              </Button>
            </div>

            <div className="space-y-2.5">
              {selectedDateEvents.length === 0 ? (
                <div className="rounded-xl bg-brand-cream/70 border border-brand-gold-stroke p-4 text-xs text-neutral-600">
                  Belum ada jadwal khusus di tanggal ini. Klik <strong>+ Tambah Jadwal</strong> untuk mencatat jadwal
                  Photoshoot, Upload Produk Baru, Event Bazar, atau Campaign — otomatis muncul di Task Harian!
                </div>
              ) : (
                selectedDateEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className={`rounded-xl border p-3 space-y-1.5 text-xs ${
                      ev.is_done ? 'bg-emerald-50/50 border-emerald-200' : 'bg-white border-neutral-200'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleToggleCalEvent(ev)}
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 cursor-pointer ${
                          ev.is_done
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'border-neutral-300 bg-white'
                        }`}
                      >
                        {ev.is_done && <HandDrawnIcon name="check" size={11} />}
                      </button>
                      <div className="flex-1 min-w-0">
                        <span
                          className={`inline-block text-[9px] font-bold px-2 py-0.5 rounded-full border ${CALENDAR_CATEGORY_META[ev.category].chipClass}`}
                        >
                          {CALENDAR_CATEGORY_META[ev.category].label}
                        </span>
                        <p
                          className={`font-semibold mt-1 ${
                            ev.is_done ? 'line-through text-neutral-400' : 'text-brand-plum'
                          }`}
                        >
                          {ev.title}
                        </p>
                        <p className="text-[10px] text-neutral-500 mt-0.5">PIC: {ev.pic_role}</p>
                        {ev.notes && <p className="text-[11px] text-neutral-600 mt-1">{ev.notes}</p>}
                        <div className="flex items-center gap-3 mt-2 pt-1.5 border-t border-neutral-100">
                          <button
                            type="button"
                            onClick={() => openEditEventModal(ev)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-blue-text hover:underline cursor-pointer"
                          >
                            <HandDrawnIcon name="edit" size={12} />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCalEvent(ev)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 hover:underline cursor-pointer"
                          >
                            <HandDrawnIcon name="trash" size={12} />
                            Hapus
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Upcoming Events List in This Month */}
            <div className="pt-3 border-t border-neutral-100 space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                Semua Agenda {formatPeriodLabel('monthly', calendarMonthYm)} ({monthEvents.length})
              </p>
              <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                {monthEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className={`w-full rounded-lg px-2.5 py-2 border text-xs flex items-center justify-between gap-2 ${
                      selectedCalDate === ev.event_date
                        ? 'bg-brand-gold/50 border-brand-gold-stroke'
                        : 'bg-neutral-50 border-neutral-100 hover:bg-brand-cream/70'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedCalDate(ev.event_date)}
                      className="min-w-0 flex-1 text-left cursor-pointer truncate"
                    >
                      <span className="text-[10px] font-bold text-brand-blue-text mr-2">
                        {ev.event_date.slice(8, 10)}/{ev.event_date.slice(5, 7)}
                      </span>
                      <span className={`font-medium ${ev.is_done ? 'line-through text-neutral-400' : 'text-brand-plum'}`}>
                        {ev.title}
                      </span>
                    </button>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditEventModal(ev)}
                        className="text-[10px] font-semibold text-brand-blue-text hover:underline px-1 cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCalEvent(ev)}
                        className="text-[10px] font-semibold text-red-600 hover:underline px-1 cursor-pointer"
                      >
                        Hapus
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ================================================================== */}
      {/* VIEW 1B: TARGET & LOG ADS HARIAN / MINGGUAN / BULANAN */}
      {/* ================================================================== */}
      {viewMode === 'ads' && (
        <AdsTargetPanel
          monthYm={calendarMonthYm}
          onChangeMonthYm={(ym) => setCalendarMonthYm(ym)}
          monthlyTarget={monthlyTarget}
          monthAdsLogs={data.monthAdsLogs}
        />
      )}

      {/* ================================================================== */}
      {/* VIEW 2: CHECKLIST HARIAN / MINGGUAN / BULANAN / TAHUNAN */}
      {/* ================================================================== */}
      {viewMode === 'tasks' && (
        <div className="space-y-4">
          {/* PERIOD NAVIGATOR + OVERALL PROGRESS */}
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
                  onClick={() => {
                    const nextKey = shiftPeriodKey(cadence, periodKey, -1)
                    setPeriodKeys((prev) => ({ ...prev, [cadence]: nextKey }))
                    if (cadence === 'daily' || cadence === 'monthly') {
                      setCalendarMonthYm(nextKey.slice(0, 7))
                    }
                  }}
                >
                  ← Sblm
                </Button>
                {!isCurrentPeriod && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setPeriodKeys((prev) => ({ ...prev, [cadence]: todayKey }))
                      if (cadence === 'daily' || cadence === 'monthly') {
                        setCalendarMonthYm(todayKey.slice(0, 7))
                      }
                    }}
                  >
                    {CADENCE_META[cadence].short}
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const nextKey = shiftPeriodKey(cadence, periodKey, 1)
                    setPeriodKeys((prev) => ({ ...prev, [cadence]: nextKey }))
                    if (cadence === 'daily' || cadence === 'monthly') {
                      setCalendarMonthYm(nextKey.slice(0, 7))
                    }
                  }}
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
                  onClick={() => setFilterCat('all')}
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
                      onClick={() => setFilterCat(cat)}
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
                  onChange={(e) => setHideDone(e.target.checked)}
                />
                <span>Sembunyikan yang selesai</span>
              </label>
            </div>
          </section>

          {/* AUTO-SYNCED CALENDAR EVENTS FOR THIS DAY (When in Daily View!) */}
          {cadence === 'daily' && todayEvents.length > 0 && (
            <section className="rounded-2xl bg-brand-blue-soft/60 border border-brand-blue-stroke p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-heading font-bold uppercase tracking-wider text-brand-plum">
                  Jadwal Khusus Tanggal Ini (Otomatis dari Kalender — {todayEvents.length})
                </span>
                <button
                  type="button"
                  onClick={() => setViewMode('calendar')}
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
                      onClick={() => handleToggleCalEvent(ev)}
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
                          onClick={() => openEditEventModal(ev)}
                          className="text-[11px] font-semibold text-brand-blue-text hover:underline cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCalEvent(ev)}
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
                      item.is_done
                        ? 'bg-emerald-50/40 border-emerald-200'
                        : 'bg-white border-neutral-200'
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
                            <p className="text-xs text-neutral-600 leading-relaxed flex-1">
                              {item.guide}
                            </p>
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
                              onClick={() => openEditTaskModal(item)}
                              className="text-[11px] font-semibold text-brand-plum hover:underline cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleArchiveTask(item)}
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
      )}

      {/* MODAL TAMBAH JADWAL KALENDER (Photoshoot, Upload Produk, Lebaran, Bazar) */}
      {showAddEventModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-2xl bg-white p-5 md:p-6 shadow-xl space-y-4 my-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-heading font-semibold text-brand-plum">
                  {editingEventId ? 'Edit Jadwal Kalender' : 'Tambah Jadwal Kalender 2027'}
                </h3>
                <p className="text-xs text-neutral-500">
                  Otomatis tampil di Kalender &amp; masuk ke Checklist Harian pada tanggal tersebut!
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingEventId(null)
                  setShowAddEventModal(false)
                }}
                className="text-neutral-400 hover:text-brand-plum p-1 cursor-pointer"
              >
                <HandDrawnIcon name="close" size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateCalEvent} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Tanggal</label>
                  <input
                    type="date"
                    required
                    value={evDate}
                    onChange={(e) => setEvDate(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Kategori Jadwal</label>
                  <select
                    value={evCategory}
                    onChange={(e) => setEvCategory(e.target.value as CalendarCategory)}
                    className="w-full rounded-xl border border-neutral-300 px-2.5 py-2 text-xs bg-white"
                  >
                    {CAL_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {CALENDAR_CATEGORY_META[c].label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Nama Jadwal / Agenda</label>
                <input
                  type="text"
                  required
                  value={evTitle}
                  onChange={(e) => setEvTitle(e.target.value)}
                  placeholder="cth: Photoshoot Koleksi Raya / Upload Produk Baru / Bazar PVJ"
                  className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">PIC / Tim</label>
                  <input
                    type="text"
                    value={evPic}
                    onChange={(e) => setEvPic(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                    Tgl Selesai (Opsional)
                  </label>
                  <input
                    type="date"
                    value={evEndDate}
                    onChange={(e) => setEvEndDate(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Detail / Checklist Singkat</label>
                <textarea
                  rows={2}
                  value={evNotes}
                  onChange={(e) => setEvNotes(e.target.value)}
                  placeholder="cth: Siapkan 8 SKU hero, steamer, backdrop cream, model jam 09.00..."
                  className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setEditingEventId(null)
                    setShowAddEventModal(false)
                  }}
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  variant="cta"
                  size="sm"
                  isLoading={createCalEvent.isPending || updateCalEvent.isPending}
                >
                  {editingEventId ? 'Simpan Perubahan' : 'Simpan ke Kalender'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL TAMBAH TUGAS RUTIN */}
      {showAddTaskModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-2xl bg-white p-5 md:p-6 shadow-xl space-y-4 my-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-heading font-semibold text-brand-plum">
                {editingTaskId ? 'Edit Tugas Rutin' : 'Tambah Tugas Rutin / Target Baru'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setEditingTaskId(null)
                  setShowAddTaskModal(false)
                }}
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
                  placeholder="cth: Cek Stok Warna Best Seller Tiap Senin"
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
                  className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setEditingTaskId(null)
                    setShowAddTaskModal(false)
                  }}
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  variant="cta"
                  size="sm"
                  isLoading={createTemplate.isPending || updateTemplate.isPending}
                >
                  {editingTaskId ? 'Simpan Perubahan' : 'Simpan Tugas Rutin'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
