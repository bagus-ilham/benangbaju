'use server'

import { requireAdmin, requireAuth } from '@/lib/auth-guard'
import { adminOrderService } from './admin-order.service'
import { orderService } from './order.service'
import { checkoutOrderService } from './checkout-order.service'
import { paymentSyncService } from './payment-sync.service'
import type { CreateOrderParams, Order } from '@/modules/orders/types'
import { fail, ok, type ApiListResponse, type ApiResponse } from '@/lib/api-response'
import { ApiErrorCode } from '@/lib/api-errors'
import { enforceServerRateLimit } from '@/lib/rate-limit'
import { safeLogError } from '@/lib/logger'

export async function adminUpdateOrderStatusAction(
  orderId: string,
  status: 'pending_payment' | 'processing' | 'shipped' | 'completed' | 'cancelled',
  trackingNumber?: string
) {
  await requireAdmin()
  return adminOrderService.updateOrderStatus(orderId, status, trackingNumber)
}

export async function adminUpdateTrackingNumberAction(orderId: string, trackingNumber: string) {
  await requireAdmin()
  return adminOrderService.updateTrackingNumber(orderId, trackingNumber)
}

export async function adminUpdateReturnRequestAction(
  requestId: string,
  params: {
    status: 'pending' | 'approved' | 'rejected' | 'completed'
    adminNotes?: string | null
    refundAmount?: number | null
  }
) {
  await requireAdmin()
  return adminOrderService.updateReturnRequest(requestId, params)
}

export async function adminGetOrdersAction(
  params: { status?: string; search?: string; page?: number; limit?: number; countryCode?: string } = {}
) {
  await requireAdmin()
  return adminOrderService.getOrders(params)
}

export async function adminGetReturnRequestsAction(page = 1, limit = 50) {
  await requireAdmin()
  return adminOrderService.getReturnRequests(page, limit)
}

export async function adminGetOrderDetailAction(orderNumber: string) {
  await requireAdmin()
  return adminOrderService.getOrderDetail(orderNumber)
}

export async function adminSyncPaymentStatusAction(orderNumber: string) {
  await requireAdmin()
  return paymentSyncService.syncOrderPayment(orderNumber)
}

export async function getOrdersAction(
  userId: string,
  status?: string,
  page = 1,
  limit = 10
): Promise<ApiListResponse<Order>> {
  const { user } = await requireAuth()
  if (user.id !== userId) {
    return fail(ApiErrorCode.UNAUTHORIZED, 'Unauthorized')
  }
  return orderService.getOrders(userId, status, page, limit)
}

export async function getOrderDetailAction(
  orderNumber: string,
  userId?: string
): Promise<ApiResponse<Order | null>> {
  const { user, supabase } = await requireAuth()

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  const isAdmin = profile?.role === 'admin' || profile?.role === 'staff'
  if (isAdmin) {
    return adminOrderService.getOrderDetail(orderNumber)
  }

  const effectiveUserId = userId || user.id
  if (user.id !== effectiveUserId) {
    return fail(ApiErrorCode.UNAUTHORIZED, 'Unauthorized')
  }
  return orderService.getOrderDetail(orderNumber, effectiveUserId)
}

export async function cancelOrderAction(
  orderId: string,
  reason?: string
): Promise<ApiResponse<null>> {
  const { user, supabase } = await requireAuth()

  const { data: order, error } = await supabase
    .from('orders')
    .select('user_id')
    .eq('id', orderId)
    .single()
  if (error || !order || order.user_id !== user.id) {
    return fail(ApiErrorCode.UNAUTHORIZED, 'Unauthorized')
  }

  return orderService.cancelOrder(orderId, reason)
}

export async function confirmDeliveryAction(orderId: string): Promise<ApiResponse<null>> {
  const { user, supabase } = await requireAuth()

  const { data: order, error } = await supabase
    .from('orders')
    .select('user_id')
    .eq('id', orderId)
    .single()
  if (error || !order || order.user_id !== user.id) {
    return fail(ApiErrorCode.UNAUTHORIZED, 'Unauthorized')
  }

  return orderService.confirmDelivery(orderId)
}

export async function generatePaymentTokenAction(orderNumber: string) {
  const { user, supabase } = await requireAuth()
  const { data: order, error } = await supabase
    .from('orders')
    .select('user_id')
    .eq('order_number', orderNumber)
    .single()
  if (error || !order || order.user_id !== user.id) {
    return fail(ApiErrorCode.UNAUTHORIZED, 'Unauthorized')
  }
  return orderService.generatePaymentToken(orderNumber)
}

export async function checkPaymentStatusAction(orderNumber: string) {
  const { user, supabase } = await requireAuth()
  const { data: order, error } = await supabase
    .from('orders')
    .select('user_id')
    .eq('order_number', orderNumber)
    .single()
  if (error || !order) {
    return fail(ApiErrorCode.NOT_FOUND, 'Pesanan tidak ditemukan')
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  const isAdmin = profile?.role === 'admin' || profile?.role === 'staff'
  if (!isAdmin && order.user_id !== user.id) {
    return fail(ApiErrorCode.UNAUTHORIZED, 'Unauthorized')
  }

  return paymentSyncService.syncOrderPayment(orderNumber)
}

export async function lazyCancelExpiredOrdersAction() {
  const { user } = await requireAuth()
  return orderService.lazyCancelExpiredOrders(user.id)
}

export async function createSecureOrderAction(params: CreateOrderParams) {
  const { user, supabase } = await requireAuth()

  if (user.id !== params.userId) {
    return fail(ApiErrorCode.UNAUTHORIZED, 'Unauthorized')
  }

  const allowed = await enforceServerRateLimit({
    key: `user:${user.id}`,
    route: 'checkout_order',
    maxRequests: 5,
    windowSec: 60,
    failClosed: true,
  })
  if (!allowed) {
    return fail(
      'RATE_LIMITED',
      'Terlalu banyak percobaan checkout. Silakan tunggu 1 menit lalu coba lagi.'
    )
  }

  return checkoutOrderService.createSecureOrder(supabase, user.id, params)
}

export async function getOrderReturnRequestAction(orderId: string) {
  const { user, supabase } = await requireAuth()
  if (!orderId || typeof orderId !== 'string') {
    return fail(ApiErrorCode.VALIDATION_ERROR, 'Order ID tidak valid')
  }

  try {
    const [{ data: order }, { data: profile }] = await Promise.all([
      supabase.from('orders').select('user_id').eq('id', orderId).maybeSingle(),
      supabase.from('profiles').select('role').eq('id', user.id).maybeSingle(),
    ])
    const isAdmin = profile?.role === 'admin' || profile?.role === 'staff'
    if (!order || (!isAdmin && order.user_id !== user.id)) {
      return fail(ApiErrorCode.UNAUTHORIZED, 'Unauthorized')
    }

    const { data, error } = await supabase
      .from('return_requests')
      .select('*')
      .eq('order_id', orderId)
      .maybeSingle()

    if (error) throw error
    return ok(data)
  } catch (err) {
    safeLogError('getOrderReturnRequestAction failed', err, { orderId })
    return fail(ApiErrorCode.INTERNAL_ERROR, 'Gagal mengambil status retur')
  }
}

export async function getReorderVariantsStockAction(variantIds: string[]) {
  const { supabase } = await requireAuth()
  const cleanIds = Array.isArray(variantIds)
    ? Array.from(new Set(variantIds.filter((id) => typeof id === 'string' && id.trim().length > 0))).slice(0, 50)
    : []

  if (cleanIds.length === 0) return ok([])

  try {
    const { data, error } = await supabase
      .from('product_variants')
      .select(
        'id, price, compare_price, price_myr, compare_price_myr, stock, stock_my, sku, name, is_active, products(name, slug, is_active, product_images(url, is_primary))'
      )
      .in('id', cleanIds)

    if (error) throw error
    return ok(data || [])
  } catch (err) {
    safeLogError('getReorderVariantsStockAction failed', err)
    return fail(ApiErrorCode.INTERNAL_ERROR, 'Gagal memeriksa stok produk')
  }
}

export async function getPaidOrderInvoiceAction(orderNumber: string) {
  const { user, supabase } = await requireAuth()
  if (!orderNumber || typeof orderNumber !== 'string') {
    return fail(ApiErrorCode.VALIDATION_ERROR, 'Nomor pesanan tidak valid')
  }

  try {
    const [{ data: order }, { data: profile }] = await Promise.all([
      supabase.from('orders').select('user_id, status').eq('order_number', orderNumber).maybeSingle(),
      supabase.from('profiles').select('role').eq('id', user.id).maybeSingle(),
    ])
    const isAdmin = profile?.role === 'admin' || profile?.role === 'staff'
    if (!order || (!isAdmin && order.user_id !== user.id)) {
      return fail(ApiErrorCode.UNAUTHORIZED, 'Unauthorized')
    }

    const { data: invoiceRes, error } = await supabase.functions.invoke('generate-invoice', {
      body: { order_number: orderNumber },
    })

    if (error || !invoiceRes?.success || !invoiceRes?.data?.html) {
      return fail(ApiErrorCode.INTERNAL_ERROR, 'Invoice belum tersedia dari server')
    }

    return ok({ html: String(invoiceRes.data.html) })
  } catch (err) {
    safeLogError('getPaidOrderInvoiceAction failed', err, { orderNumber })
    return fail(ApiErrorCode.INTERNAL_ERROR, 'Gagal memuat invoice')
  }
}

export async function getCheckoutAuxiliaryDataAction(variantIds: string[]) {
  const { supabase } = await requireAuth()
  const cleanIds = Array.isArray(variantIds)
    ? Array.from(new Set(variantIds.filter((id) => typeof id === 'string' && id.trim().length > 0))).slice(0, 50)
    : []

  try {
    const now = new Date().toISOString()
    const [vouchersRes, variantsRes] = await Promise.all([
      supabase
        .from('vouchers')
        .select(
          'id, code, name, currency, discount_type, value, max_discount, min_purchase, starts_at, expires_at, usage_limit, usage_per_user, used_count, is_active, applicable_countries, created_at'
        )
        .eq('is_active', true)
        .eq('is_hidden', false)
        .lte('starts_at', now)
        .gte('expires_at', now)
        .order('created_at', { ascending: false })
        .limit(50),
      cleanIds.length > 0
        ? supabase
            .from('product_variants')
            .select('id, weight_gram, products (weight_gram)')
            .in('id', cleanIds)
        : Promise.resolve({ data: [], error: null }),
    ])

    if (vouchersRes.error) throw vouchersRes.error
    if (variantsRes.error) throw variantsRes.error

    const availableVouchers = (vouchersRes.data || []).filter(
      (v) => v.usage_limit === null || v.usage_limit === undefined || v.used_count < v.usage_limit
    )

    return ok({
      availableVouchers,
      variantDetails: variantsRes.data || [],
    })
  } catch (err) {
    safeLogError('getCheckoutAuxiliaryDataAction failed', err)
    return fail(ApiErrorCode.INTERNAL_ERROR, 'Gagal memuat data checkout')
  }
}
