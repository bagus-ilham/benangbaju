import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query'
import {
  getWorkTrackerBoardAction,
  upsertWorkTrackerLogAction,
  createWorkTrackerTemplateAction,
  updateWorkTrackerTemplateAction,
  archiveWorkTrackerTemplateAction,
  createCalendarEventAction,
  updateCalendarEventAction,
  toggleCalendarEventDoneAction,
  deleteCalendarEventAction,
  upsertDailyAdsLogAction,
  deleteDailyAdsLogAction,
  syncMonthAdsLogsToPnlAction,
  type TrackerBoardData,
} from './tracker-actions'
import type { TrackerCadence } from './tracker-utils'

export function useWorkTrackerBoard(params: {
  dailyKey: string
  weeklyKey: string
  monthlyKey: string
  yearlyKey: string
  calendarMonthYm: string
}) {
  return useQuery({
    queryKey: [
      'admin',
      'erp',
      'tracker',
      params.dailyKey,
      params.weeklyKey,
      params.monthlyKey,
      params.yearlyKey,
      params.calendarMonthYm,
    ],
    queryFn: () => getWorkTrackerBoardAction(params),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  })
}

/**
 * Optimistic 0ms update for routine task check / stepper / notes — never blocks UI!
 */
export function useUpsertWorkTrackerLog() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: upsertWorkTrackerLogAction,
    onMutate: async (vars) => {
      await qc.cancelQueries({ queryKey: ['admin', 'erp', 'tracker'] })
      const snapshots = qc.getQueriesData<TrackerBoardData>({
        queryKey: ['admin', 'erp', 'tracker'],
      })

      qc.setQueriesData<TrackerBoardData>(
        { queryKey: ['admin', 'erp', 'tracker'] },
        (old) => {
          if (!old) return old
          const nextByCadence = { ...old.itemsByCadence }
          const nextSummary = { ...old.cadenceSummary }
          const nextDailyDone = { ...old.dailyDoneByDate }

          for (const c of ['daily', 'weekly', 'monthly', 'yearly'] as TrackerCadence[]) {
            const list = nextByCadence[c]
            const idx = list.findIndex(
              (it) => it.id === vars.template_id && it.period_key === vars.period_key
            )
            if (idx !== -1) {
              const prev = list[idx]
              const updatedList = [...list]
              updatedList[idx] = {
                ...prev,
                actual_value: vars.actual_value,
                is_done: vars.is_done,
                notes: vars.notes !== undefined ? vars.notes : prev.notes,
              }
              nextByCadence[c] = updatedList
              const delta = (vars.is_done ? 1 : 0) - (prev.is_done ? 1 : 0)
              nextSummary[c] = {
                ...nextSummary[c],
                done: Math.max(0, nextSummary[c].done + delta),
              }
              if (c === 'daily') {
                const cur = nextDailyDone[vars.period_key] || {
                  done: 0,
                  total: nextSummary.daily.total,
                }
                nextDailyDone[vars.period_key] = {
                  ...cur,
                  done: Math.max(0, cur.done + delta),
                }
              }
            }
          }

          return {
            ...old,
            itemsByCadence: nextByCadence,
            cadenceSummary: nextSummary,
            dailyDoneByDate: nextDailyDone,
          }
        }
      )

      return { snapshots }
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.snapshots) {
        for (const [key, data] of ctx.snapshots) {
          qc.setQueryData(key, data)
        }
      }
    },
  })
}

export function useCreateWorkTrackerTemplate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: createWorkTrackerTemplateAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp', 'tracker'] })
    },
  })
}

export function useUpdateWorkTrackerTemplate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: updateWorkTrackerTemplateAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp', 'tracker'] })
    },
  })
}

export function useArchiveWorkTrackerTemplate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: archiveWorkTrackerTemplateAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp', 'tracker'] })
    },
  })
}

export function useCreateCalendarEvent() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: createCalendarEventAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp', 'tracker'] })
    },
  })
}

export function useUpdateCalendarEvent() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: updateCalendarEventAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp', 'tracker'] })
    },
  })
}

/**
 * Optimistic 0ms toggle for calendar event checkbox!
 */
export function useToggleCalendarEventDone() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ eventId, isDone }: { eventId: string; isDone: boolean }) =>
      toggleCalendarEventDoneAction(eventId, isDone),
    onMutate: async ({ eventId, isDone }) => {
      await qc.cancelQueries({ queryKey: ['admin', 'erp', 'tracker'] })
      const snapshots = qc.getQueriesData<TrackerBoardData>({
        queryKey: ['admin', 'erp', 'tracker'],
      })
      qc.setQueriesData<TrackerBoardData>(
        { queryKey: ['admin', 'erp', 'tracker'] },
        (old) => {
          if (!old) return old
          return {
            ...old,
            monthEvents: old.monthEvents.map((ev) =>
              ev.id === eventId ? { ...ev, is_done: isDone } : ev
            ),
          }
        }
      )
      return { snapshots }
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.snapshots) {
        for (const [key, data] of ctx.snapshots) {
          qc.setQueryData(key, data)
        }
      }
    },
  })
}

export function useDeleteCalendarEvent() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: deleteCalendarEventAction,
    onMutate: async (eventId) => {
      await qc.cancelQueries({ queryKey: ['admin', 'erp', 'tracker'] })
      const snapshots = qc.getQueriesData<TrackerBoardData>({
        queryKey: ['admin', 'erp', 'tracker'],
      })
      qc.setQueriesData<TrackerBoardData>(
        { queryKey: ['admin', 'erp', 'tracker'] },
        (old) => {
          if (!old) return old
          return {
            ...old,
            monthEvents: old.monthEvents.filter((ev) => ev.id !== eventId),
          }
        }
      )
      return { snapshots }
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.snapshots) {
        for (const [key, data] of ctx.snapshots) {
          qc.setQueryData(key, data)
        }
      }
    },
  })
}

export function useUpsertDailyAdsLog() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: upsertDailyAdsLogAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp', 'tracker'] })
    },
  })
}

export function useDeleteDailyAdsLog() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: deleteDailyAdsLogAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp', 'tracker'] })
    },
  })
}

export function useSyncMonthAdsLogsToPnl() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: syncMonthAdsLogsToPnlAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp'] })
    },
  })
}
