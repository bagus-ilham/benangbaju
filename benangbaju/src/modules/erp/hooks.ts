import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  getFinanceOverviewAction,
  createCashflowEntryAction,
  updateCashflowEntryAction,
  deleteCashflowEntryAction,
  updateWalletInitialBalanceAction,
  updateInvestorLoanAllocationsAction,
  getProductionOverviewAction,
  createFabricRollAction,
  restockFabricRollAction,
  deleteFabricRestockLogAction,
  updateFabricRollAction,
  deleteFabricRollAction,
  createTailorVendorAction,
  updateTailorVendorAction,
  deleteTailorVendorAction,
  createProductionBatchAction,
  updateProductionBatchAction,
  deleteProductionBatchAction,
  receiveProductionBatchAction,
  getStockOpnameDataAction,
  finalizeStockOpnameAction,
  transferStockBucketAction,
  getStockOpnameItemsAction,
  updateStockOpnameAction,
  deleteStockOpnameAction,
  getOfflineOverviewAction,
  createOfflineEventAction,
  updateOfflineEventAction,
  deleteOfflineEventAction,
  returnEventDepositAction,
  createOfflineSaleAction,
  updateOfflineSaleAction,
  deleteOfflineSaleAction,
  importMarketplaceSalesBatchAction,
} from './actions'

const ERP_STALE_TIME = 5 * 60 * 1000 // 5 minutes for snappy ERP tab/page switching

export function useFinanceOverview() {
  return useQuery({
    queryKey: ['admin', 'erp', 'finance'],
    queryFn: () => getFinanceOverviewAction(),
    staleTime: ERP_STALE_TIME,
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
    staleTime: ERP_STALE_TIME,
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

export function useRestockFabricRoll() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: restockFabricRollAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp'] })
    },
  })
}

export function useDeleteFabricRestockLog() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: deleteFabricRestockLogAction,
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
    staleTime: ERP_STALE_TIME,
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
    staleTime: ERP_STALE_TIME,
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

export function useUpdateCashflowEntry() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: updateCashflowEntryAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp'] })
    },
  })
}

export function useUpdateInvestorLoanAllocations() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: updateInvestorLoanAllocationsAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp'] })
    },
  })
}

export function useUpdateFabricRoll() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: updateFabricRollAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp'] })
    },
  })
}

export function useDeleteFabricRoll() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: deleteFabricRollAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp'] })
    },
  })
}

export function useUpdateTailorVendor() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: updateTailorVendorAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp'] })
    },
  })
}

export function useDeleteTailorVendor() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: deleteTailorVendorAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp'] })
    },
  })
}

export function useUpdateProductionBatch() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: updateProductionBatchAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp'] })
    },
  })
}

export function useDeleteProductionBatch() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: deleteProductionBatchAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp'] })
      qc.invalidateQueries({ queryKey: ['admin', 'variants'] })
      qc.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
    },
  })
}

export function useStockOpnameItems(opnameId: string | null) {
  return useQuery({
    queryKey: ['admin', 'erp', 'stock-opname-items', opnameId],
    queryFn: () => (opnameId ? getStockOpnameItemsAction(opnameId) : Promise.resolve([])),
    enabled: Boolean(opnameId),
  })
}

export function useUpdateStockOpname() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: updateStockOpnameAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp', 'stock-opname'] })
    },
  })
}

export function useDeleteStockOpname() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: deleteStockOpnameAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp', 'stock-opname'] })
    },
  })
}

export function useUpdateOfflineEvent() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: updateOfflineEventAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp'] })
    },
  })
}

export function useDeleteOfflineEvent() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: deleteOfflineEventAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp'] })
    },
  })
}

export function useUpdateOfflineSale() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: updateOfflineSaleAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp'] })
      qc.invalidateQueries({ queryKey: ['admin', 'variants'] })
      qc.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
    },
  })
}

export function useDeleteOfflineSale() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: deleteOfflineSaleAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp'] })
      qc.invalidateQueries({ queryKey: ['admin', 'variants'] })
      qc.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
    },
  })
}

export function useImportMarketplaceSalesBatch() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: importMarketplaceSalesBatchAction,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'erp'] })
      qc.invalidateQueries({ queryKey: ['admin', 'variants'] })
      qc.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
    },
  })
}
