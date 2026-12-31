import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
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
} from './tracker-actions'
import type { TrackerCadence } from './tracker-utils'

export function useWorkTrackerBoard(
  cadence: TrackerCadence,
  periodKey: string,
  calendarMonthYm?: string
) {
  return useQuery({
    queryKey: ['admin', 'erp', 'tracker', cadence, periodKey, calendarMonthYm ?? 'auto'],
    queryFn: () => getWorkTrackerBoardAction(cadence, periodKey, calendarMonthYm),
  })
}

export function useUpsertWorkTrackerLog() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: upsertWorkTrackerLogAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp', 'tracker'] })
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

export function useToggleCalendarEventDone() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ eventId, isDone }: { eventId: string; isDone: boolean }) =>
      toggleCalendarEventDoneAction(eventId, isDone),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp', 'tracker'] })
    },
  })
}

export function useDeleteCalendarEvent() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: deleteCalendarEventAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp', 'tracker'] })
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
