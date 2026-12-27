import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  getWorkTrackerBoardAction,
  upsertWorkTrackerLogAction,
  createWorkTrackerTemplateAction,
  archiveWorkTrackerTemplateAction,
} from './tracker-actions'
import type { TrackerCadence } from './tracker-utils'

export function useWorkTrackerBoard(cadence: TrackerCadence, periodKey: string) {
  return useQuery({
    queryKey: ['admin', 'erp', 'tracker', cadence, periodKey],
    queryFn: () => getWorkTrackerBoardAction(cadence, periodKey),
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

export function useArchiveWorkTrackerTemplate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: archiveWorkTrackerTemplateAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp', 'tracker'] })
    },
  })
}
