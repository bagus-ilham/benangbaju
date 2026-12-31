import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  getFinanceOverviewAction,
  createCashflowEntryAction,
  deleteCashflowEntryAction,
  updateWalletInitialBalanceAction,
  getProductionOverviewAction,
  createFabricRollAction,
  createTailorVendorAction,
  createProductionBatchAction,
  receiveProductionBatchAction,
  getStockOpnameDataAction,
  finalizeStockOpnameAction,
  transferStockBucketAction,
  getOfflineOverviewAction,
  createOfflineEventAction,
  returnEventDepositAction,
  createOfflineSaleAction,
} from './actions'

export function useFinanceOverview() {
  return useQuery({
    queryKey: ['admin', 'erp', 'finance'],
    queryFn: () => getFinanceOverviewAction(),
  })
}

export function useCreateCashflowEntry() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: createCashflowEntryAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp'] })
    },
  })
}

export function useDeleteCashflowEntry() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: deleteCashflowEntryAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp'] })
    },
  })
}

export function useUpdateWalletInitialBalance() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ walletId, initialBalance }: { walletId: string; initialBalance: number }) =>
      updateWalletInitialBalanceAction(walletId, initialBalance),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp'] })
    },
  })
}

export function useProductionOverview() {
  return useQuery({
    queryKey: ['admin', 'erp', 'production'],
    queryFn: () => getProductionOverviewAction(),
  })
}

export function useCreateFabricRoll() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: createFabricRollAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp'] })
    },
  })
}

export function useCreateTailorVendor() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: createTailorVendorAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp'] })
    },
  })
}

export function useCreateProductionBatch() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: createProductionBatchAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp'] })
    },
  })
}

export function useReceiveProductionBatch() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: receiveProductionBatchAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp'] })
      qc.invalidateQueries({ queryKey: ['admin', 'variants'] })
      qc.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
    },
  })
}

export function useStockOpnameData() {
  return useQuery({
    queryKey: ['admin', 'erp', 'stock-opname'],
    queryFn: () => getStockOpnameDataAction(),
  })
}

export function useFinalizeStockOpname() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: finalizeStockOpnameAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp'] })
      qc.invalidateQueries({ queryKey: ['admin', 'variants'] })
      qc.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
    },
  })
}

export function useTransferStockBucket() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: transferStockBucketAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp'] })
      qc.invalidateQueries({ queryKey: ['admin', 'variants'] })
      qc.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
    },
  })
}

export function useOfflineOverview() {
  return useQuery({
    queryKey: ['admin', 'erp', 'offline'],
    queryFn: () => getOfflineOverviewAction(),
  })
}

export function useCreateOfflineEvent() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: createOfflineEventAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp'] })
    },
  })
}

export function useReturnEventDeposit() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ eventId, targetWalletId }: { eventId: string; targetWalletId: string }) =>
      returnEventDepositAction(eventId, targetWalletId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp'] })
    },
  })
}

export function useCreateOfflineSale() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: createOfflineSaleAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp'] })
      qc.invalidateQueries({ queryKey: ['admin', 'variants'] })
      qc.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
    },
  })
}
