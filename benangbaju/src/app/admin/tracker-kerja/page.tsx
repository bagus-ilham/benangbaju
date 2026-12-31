'use client'

import React, { useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { AdminPageHeader } from '@/shared/components/AdminPageHeader'
import { Button } from '@/shared/components/Button'
import { HandDrawnIcon } from '@/shared/components/HandDrawnIcon'
import {
  useWorkTrackerBoard,
  useCreateWorkTrackerTemplate,
  useUpdateWorkTrackerTemplate,
  useArchiveWorkTrackerTemplate,
  useCreateCalendarEvent,
  useUpdateCalendarEvent,
  useToggleCalendarEventDone,
  useDeleteCalendarEvent,
} from '@/modules/erp/tracker-hooks'
import {
  CADENCE_META,
  formatPeriodLabel,
  getPeriodKey,
  type CalendarCategory,
  type CalendarEventItem,
  type TrackerCadence,
  type TrackerCategory,
  type TrackerPriority,
  type WorkTrackerItem,
} from '@/modules/erp/tracker-utils'
import { formatIdr } from '@/modules/erp/utils'
import { AdsTargetPanel } from './AdsTargetPanel'
import { CalendarSection } from './components/CalendarSection'
import { RoutineTasksSection } from './components/RoutineTasksSection'
import { CalendarEventModal, RoutineTaskModal } from './components/TrackerModals'

const CADENCES: TrackerCadence[] = ['daily', 'weekly', 'monthly', 'yearly']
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

  // Add/Edit calendar event modal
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
  const createTemplate = useCreateWorkTrackerTemplate()
  const updateTemplate = useUpdateWorkTrackerTemplate()
  const archiveTemplate = useArchiveWorkTrackerTemplate()
  const createCalEvent = useCreateCalendarEvent()
  const updateCalEvent = useUpdateCalendarEvent()
  const toggleCalEvent = useToggleCalendarEventDone()
  const deleteCalEvent = useDeleteCalendarEvent()

  const items = useMemo(() => data?.itemsByCadence?.[cadence] ?? [], [data, cadence])
  const monthEvents = useMemo(() => data?.monthEvents ?? [], [data])
  const todayEvents = useMemo(
    () => monthEvents.filter((ev) => ev.event_date === periodKeys.daily),
    [monthEvents, periodKeys.daily]
  )
  const monthlyTarget = data?.monthlyTarget ?? null
  const dailyDoneByDate = useMemo(() => data?.dailyDoneByDate ?? {}, [data])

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
          <p className="text-xs">{error instanceof Error ? error.message : 'Gagal memuat data tracker.'}</p>
          <Button size="sm" variant="outline" onClick={() => refetch()}>
            Muat Ulang
          </Button>
        </div>
      </div>
    )
  }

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
          <p className="text-[10px] text-neutral-600 mt-2 truncate">Harian / Mingguan / Bln</p>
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
                    pct === 100 ? 'bg-emerald-100 text-emerald-800' : 'bg-brand-cream text-brand-plum'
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

      {/* TARGET BULAN AKTIF BANNER */}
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

      {viewMode === 'calendar' && (
        <CalendarSection
          calendarMonthYm={calendarMonthYm}
          selectedCalDate={selectedCalDate}
          todayStr={todayStr}
          monthEvents={monthEvents}
          dailyDoneByDate={dailyDoneByDate}
          onChangeMonthYm={setCalendarMonthYm}
          onSelectCalDate={setSelectedCalDate}
          onOpenCreateEvent={openCreateEventModal}
          onOpenEditEvent={openEditEventModal}
          onToggleEventDone={handleToggleCalEvent}
          onDeleteEvent={handleDeleteCalEvent}
          onOpenDailyChecklist={handleOpenDailyForDate}
        />
      )}

      {viewMode === 'ads' && (
        <AdsTargetPanel
          monthYm={calendarMonthYm}
          onChangeMonthYm={(ym) => setCalendarMonthYm(ym)}
          monthlyTarget={monthlyTarget}
          monthAdsLogs={data.monthAdsLogs}
        />
      )}

      {viewMode === 'tasks' && (
        <RoutineTasksSection
          cadence={cadence}
          periodKey={periodKey}
          items={items}
          todayEvents={todayEvents}
          filterCat={filterCat}
          hideDone={hideDone}
          onChangeFilterCat={setFilterCat}
          onChangeHideDone={setHideDone}
          onShiftPeriod={(nextKey) => {
            setPeriodKeys((prev) => ({ ...prev, [cadence]: nextKey }))
            if (cadence === 'daily' || cadence === 'monthly') {
              setCalendarMonthYm(nextKey.slice(0, 7))
            }
          }}
          onSwitchToCalendar={() => setViewMode('calendar')}
          onToggleCalEvent={handleToggleCalEvent}
          onEditCalEvent={openEditEventModal}
          onDeleteCalEvent={handleDeleteCalEvent}
          onEditTask={openEditTaskModal}
          onArchiveTask={handleArchiveTask}
        />
      )}

      <CalendarEventModal
        isOpen={showAddEventModal}
        editingEventId={editingEventId}
        evDate={evDate}
        evEndDate={evEndDate}
        evTitle={evTitle}
        evCategory={evCategory}
        evPic={evPic}
        evNotes={evNotes}
        isPending={createCalEvent.isPending || updateCalEvent.isPending}
        onChangeDate={setEvDate}
        onChangeEndDate={setEvEndDate}
        onChangeTitle={setEvTitle}
        onChangeCategory={setEvCategory}
        onChangePic={setEvPic}
        onChangeNotes={setEvNotes}
        onClose={() => {
          setEditingEventId(null)
          setShowAddEventModal(false)
        }}
        onSubmit={handleCreateCalEvent}
      />

      <RoutineTaskModal
        isOpen={showAddTaskModal}
        editingTaskId={editingTaskId}
        newCadence={newCadence}
        newCategory={newCategory}
        newTitle={newTitle}
        newGuide={newGuide}
        newPic={newPic}
        newTarget={newTarget}
        newUnit={newUnit}
        newPriority={newPriority}
        isPending={createTemplate.isPending || updateTemplate.isPending}
        onChangeCadence={setNewCadence}
        onChangeCategory={setNewCategory}
        onChangeTitle={setNewTitle}
        onChangeGuide={setNewGuide}
        onChangePic={setNewPic}
        onChangeTarget={setNewTarget}
        onChangeUnit={setNewUnit}
        onChangePriority={setNewPriority}
        onClose={() => {
          setEditingTaskId(null)
          setShowAddTaskModal(false)
        }}
        onSubmit={handleCreateTask}
      />
    </div>
  )
}
