import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  getPnlDashboardAction,
  upsertChannelMonthlyPnlAction,
  upsertMonthlyAdsOpexAction,
  syncCashflowOpexToPnlAction,
  importMetaCsvMonthsAction,
  updateDmMonthlyActualsAction,
  createReturnLossLogAction,
  updateReturnLossLogAction,
  updateReturnLossStatusAction,
  deleteReturnLossLogAction,
  deleteChannelMonthlyPnlAction,
} from './pnl-actions'

export function usePnlDashboard(enabled = true) {
  return useQuery({
    queryKey: ['admin', 'erp', 'pnl'],
    queryFn: () => getPnlDashboardAction(),
    enabled,
    staleTime: 5 * 60 * 1000,
  })
}

export function useUpsertChannelMonthlyPnl() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: upsertChannelMonthlyPnlAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp', 'pnl'] })
    },
  })
}

export function useUpsertMonthlyAdsOpex() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: upsertMonthlyAdsOpexAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp', 'pnl'] })
    },
  })
}

export function useSyncCashflowOpexToPnl() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: syncCashflowOpexToPnlAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp', 'pnl'] })
    },
  })
}

export function useImportMetaCsvMonths() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: importMetaCsvMonthsAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp', 'pnl'] })
    },
  })
}

export function useUpdateDmMonthlyActuals() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: updateDmMonthlyActualsAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp', 'pnl'] })
      qc.invalidateQueries({ queryKey: ['admin', 'erp', 'tracker'] })
    },
  })
}

export function useCreateReturnLossLog() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: createReturnLossLogAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp'] })
      qc.invalidateQueries({ queryKey: ['admin', 'variants'] })
      qc.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
    },
  })
}

export function useUpdateReturnLossStatus() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: updateReturnLossStatusAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp', 'pnl'] })
    },
  })
}

export function useDeleteReturnLossLog() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: deleteReturnLossLogAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp'] })
      qc.invalidateQueries({ queryKey: ['admin', 'variants'] })
      qc.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
    },
  })
}

export function useUpdateReturnLossLog() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: updateReturnLossLogAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp'] })
      qc.invalidateQueries({ queryKey: ['admin', 'variants'] })
      qc.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
    },
  })
}

export function useDeleteChannelMonthlyPnl() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ periodYm, channel }: { periodYm: string; channel: string }) =>
      deleteChannelMonthlyPnlAction(periodYm, channel),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp', 'pnl'] })
    },
  })
}
