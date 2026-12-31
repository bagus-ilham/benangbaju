'use client'

import React, { useMemo } from 'react'
import { Button } from '@/shared/components/Button'
import { HandDrawnIcon } from '@/shared/components/HandDrawnIcon'
import {
  buildMonthCalendarGrid,
  CALENDAR_CATEGORY_META,
  formatPeriodLabel,
  shiftPeriodKey,
  type CalendarCategory,
  type CalendarEventItem,
} from '@/modules/erp/tracker-utils'

const CAL_CATEGORIES = Object.keys(CALENDAR_CATEGORY_META) as CalendarCategory[]
const WEEKDAY_HEADERS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']

interface CalendarSectionProps {
  calendarMonthYm: string
  selectedCalDate: string
  todayStr: string
  monthEvents: CalendarEventItem[]
  dailyDoneByDate: Record<string, { done: number; total: number }>
  onChangeMonthYm: (updater: (prev: string) => string) => void
  onSelectCalDate: (dateStr: string) => void
  onOpenCreateEvent: (dateStr: string) => void
  onOpenEditEvent: (ev: CalendarEventItem) => void
  onToggleEventDone: (ev: CalendarEventItem) => void
  onDeleteEvent: (ev: CalendarEventItem) => void
  onOpenDailyChecklist: (dateStr: string) => void
}

export function CalendarSection({
  calendarMonthYm,
  selectedCalDate,
  todayStr,
  monthEvents,
  dailyDoneByDate,
  onChangeMonthYm,
  onSelectCalDate,
  onOpenCreateEvent,
  onOpenEditEvent,
  onToggleEventDone,
  onDeleteEvent,
  onOpenDailyChecklist,
}: CalendarSectionProps): React.JSX.Element {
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

  return (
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
              onClick={() => onChangeMonthYm((ym) => shiftPeriodKey('monthly', ym, -1))}
            >
              ← Sblm
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                onChangeMonthYm(() => '2027-01')
                onSelectCalDate('2027-01-03')
              }}
            >
              Jan 2027
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => onChangeMonthYm((ym) => shiftPeriodKey('monthly', ym, 1))}
            >
              Lanjut →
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

        {/* Days Grid — Compact category dots on mobile (< sm), full event chips on sm+ */}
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
                onClick={() => onSelectCalDate(cell.dateStr)}
                className={`min-h-[54px] sm:min-h-[92px] p-1 sm:p-1.5 rounded-xl border text-left flex flex-col justify-between transition-all cursor-pointer ${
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
                      className={`hidden sm:inline-block text-[9px] font-bold px-1 rounded ${
                        doneStat.done >= doneStat.total
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-brand-blue-soft text-brand-blue-text'
                      }`}
                    >
                      {doneStat.done}/{doneStat.total}
                    </span>
                  )}
                </div>

                {/* Mobile Dots (< sm) */}
                {dayEvents.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1 mt-1 sm:hidden">
                    {dayEvents.slice(0, 4).map((ev) => (
                      <span
                        key={ev.id}
                        className={`h-1.5 w-1.5 rounded-full ${
                          ev.is_done
                            ? 'bg-emerald-600'
                            : CALENDAR_CATEGORY_META[ev.category]?.dotClass || 'bg-brand-plum'
                        }`}
                      />
                    ))}
                    {dayEvents.length > 4 && (
                      <span className="text-[8px] font-bold text-neutral-500">+{dayEvents.length - 4}</span>
                    )}
                  </div>
                )}

                {/* Desktop/Tablet Event Chips (sm+) */}
                <div className="hidden sm:block space-y-0.5 mt-1 w-full">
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
          <Button size="sm" variant="secondary" onClick={() => onOpenCreateEvent(selectedCalDate)}>
            + Tambah Jadwal
          </Button>
          <Button size="sm" variant="outline" onClick={() => onOpenDailyChecklist(selectedCalDate)}>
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
                    onClick={() => onToggleEventDone(ev)}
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
                        onClick={() => onOpenEditEvent(ev)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-blue-text hover:underline cursor-pointer"
                      >
                        <HandDrawnIcon name="edit" size={12} />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteEvent(ev)}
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

        {/* All Events in Month */}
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
                  onClick={() => onSelectCalDate(ev.event_date)}
                  className="min-w-0 flex-1 text-left cursor-pointer truncate"
                >
                  <span className="text-[10px] font-bold text-brand-blue-text mr-2">
                    {ev.event_date.slice(8, 10)}/{ev.event_date.slice(5, 7)}
                  </span>
                  <span
                    className={`font-medium ${ev.is_done ? 'line-through text-neutral-400' : 'text-brand-plum'}`}
                  >
                    {ev.title}
                  </span>
                </button>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenEditEvent(ev)}
                    className="text-[10px] font-semibold text-brand-blue-text hover:underline px-1 cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteEvent(ev)}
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
  )
}
