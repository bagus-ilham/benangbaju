import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { invalidateAdminQueries } from '@/shared/hooks/invalidation'
import {
  adminGetOrdersAction,
  adminGetReturnRequestsAction,
  adminUpdateReturnRequestAction,
  adminUpdateOrderStatusAction,
  adminUpdateTrackingNumberAction,
  adminGetOrderDetailAction,
  adminSyncPaymentStatusAction,
} from '@/modules/orders/actions'

export interface AdminUpdateOrderStatusInput {
  orderId: string
  status: 'pending_payment' | 'processing' | 'shipped' | 'completed' | 'cancelled'
  trackingNumber?: string
}

export interface AdminUpdateReturnRequestInput {
  requestId: string
  status: 'pending' | 'approved' | 'rejected' | 'completed'
  adminNotes?: string | null
  refundAmount?: number | null
}

export function useAdminOrders(status = 'all', search = '', page = 1, limit = 20, countryCode = 'all') {
  return useQuery({
    queryKey: ['admin', 'orders', status, search, page, limit, countryCode],
    queryFn: () => adminGetOrdersAction({ status, search, page, limit, countryCode }),
  })
}

export function useAdminUpdateOrderStatus() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ orderId, status, trackingNumber }: AdminUpdateOrderStatusInput) => {
      const res = await adminUpdateOrderStatusAction(orderId, status, trackingNumber)
      if (!res.success) throw new Error(res.error?.message || 'Gagal mengupdate status pesanan')
      return res.data!
    },
    onSuccess: () => {
      invalidateAdminQueries(queryClient, ['orders', 'dashboard', 'erp'])
    },
  })
}

export function useAdminUpdateTrackingNumber() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      orderId,
      trackingNumber,
    }: {
      orderId: string
      trackingNumber: string
    }) => {
      const res = await adminUpdateTrackingNumberAction(orderId, trackingNumber)
      if (!res.success) throw new Error(res.error?.message || 'Gagal menyimpan resi')
      return res.data!
    },
    onSuccess: () => {
      invalidateAdminQueries(queryClient, ['orders', 'dashboard', 'erp'])
    },
  })
}

export function useAdminReturnRequests(page = 1, limit = 50) {
  return useQuery({
    queryKey: ['admin', 'return-requests', page, limit],
    queryFn: () => adminGetReturnRequestsAction(page, limit),
  })
}

export function useAdminUpdateReturnRequest() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      requestId,
      status,
      adminNotes,
      refundAmount,
    }: AdminUpdateReturnRequestInput) => {
      const res = await adminUpdateReturnRequestAction(requestId, {
        status,
        adminNotes,
        refundAmount,
      })
      if (!res.success) throw new Error(res.error?.message || 'Gagal mengupdate permintaan retur')
      return res.data!
    },
    onSuccess: () => {
      invalidateAdminQueries(queryClient, ['return-requests', 'orders', 'variants', 'dashboard', 'erp'])
    },
  })
}

export function useAdminOrderDetail(orderNumber: string) {
  return useQuery({
    queryKey: ['admin', 'order-detail', orderNumber],
    queryFn: () => adminGetOrderDetailAction(orderNumber),
    enabled: !!orderNumber,
  })
}

export function useAdminSyncPayment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (orderNumber: string) => {
      const res = await adminSyncPaymentStatusAction(orderNumber)
      if (!res.success) throw new Error(res.error?.message || 'Gagal menyinkronkan status pembayaran')
      return res.data!
    },
    onSuccess: (_, orderNumber) => {
      invalidateAdminQueries(queryClient, ['orders', 'dashboard'])
      queryClient.invalidateQueries({ queryKey: ['admin', 'order-detail', orderNumber] })
      queryClient.invalidateQueries({ queryKey: ['order', orderNumber] })
    },
  })
}
