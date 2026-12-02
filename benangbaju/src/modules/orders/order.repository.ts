import { isObject } from '@/lib/utils/validation'
import { invokeWithRetry } from '@/lib/utils/retry'
import { createServerClient } from '@/lib/supabase/server'
import { CreateOrderParams } from './types'
import { adminOrderRepository } from './admin-order.repository'

export class OrderRepository {
  async findMany(userId: string, status?: string, page = 1, limit = 10) {
    const supabase = await createServerClient()
    let query = supabase
      .from('orders')
      .select(
        'id, order_number, user_id, voucher_id, status, subtotal, shipping_cost, discount_amount, payment_fee, payment_channel, total_amount, notes, cancel_reason, created_at, updated_at, country_code, exchange_rate_at_order, markup_percent_at_order, subtotal_myr, shipping_cost_myr, discount_amount_myr, payment_fee_myr, total_myr, order_items(id, order_id, variant_id, flash_sale_item_id, product_name, variant_name, sku, price, quantity, subtotal, unit_price_myr), order_shipping(id, order_id, recipient_name, phone, full_address, province_name, city_name, district_name, postal_code, courier_name, tracking_number, shipped_at, delivered_at, country_code)',
        { count: 'exact' }
      )
      .eq('user_id', userId)

    if (status && status !== 'all') {
      query = query.eq('status', status)
    }

    // Order by newest first
    query = query.order('created_at', { ascending: false })

    // Pagination bounds
    const from = (page - 1) * limit
    const to = from + limit - 1
    query = query.range(from, to)

    const { data, count, error } = await query
    if (error) throw error
    return { data, count }
  }

  async findOneByOrderNumber(orderNumber: string, userId?: string) {
    const supabase = await createServerClient()
    const cleanOrderNumber = decodeURIComponent(orderNumber).trim()

    let query = supabase
      .from('orders')
      .select(
        '*, order_items(*, product_reviews:product_reviews!product_reviews_order_item_id_fkey(id, rating, body), product_variants(weight_gram, products(weight_gram, hs_code))), order_shipping(*), payments(*), profiles:user_id(name, email)'
      )
      .eq('order_number', cleanOrderNumber)

    if (userId) {
      query = query.eq('user_id', userId)
    }

    const { data, error } = await query.maybeSingle()

    if (error) {
      // Fallback query if embedded product_reviews relationship fails in PostgREST
      let fallbackQuery = supabase
        .from('orders')
        .select('*, order_items(*, product_variants(weight_gram, products(weight_gram, hs_code))), order_shipping(*), payments(*), profiles:user_id(name, email)')
        .eq('order_number', cleanOrderNumber)

      if (userId) {
        fallbackQuery = fallbackQuery.eq('user_id', userId)
      }

      const { data: fallbackData, error: fallbackErr } = await fallbackQuery.maybeSingle()
      if (fallbackErr) throw fallbackErr
      return fallbackData
    }

    return data
  }

  async create(params: CreateOrderParams) {
    // Use service-role client so create_order RPC can stay revoked from direct PostgREST anon/authenticated access
    let supabase = await createServerClient()
    if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const { createAdminClient } = await import('@/lib/supabase/admin')
      supabase = createAdminClient()
    }
    const { data, error } = await supabase.rpc('create_order', {
      p_user_id: params.userId,
      p_address_id: params.addressId,
      p_voucher_code: params.voucherCode ?? undefined,
      p_courier_name: params.courierName ?? undefined,
      p_shipping_cost: params.shippingCost || 0,
      p_notes: params.notes ?? undefined,
      p_payment_fee: params.paymentFee || 0,
      p_payment_channel: params.paymentChannel ?? undefined,
      p_shipping_cost_myr: params.shippingCostMyr ?? undefined,
      p_payment_fee_myr: params.paymentFeeMyr ?? undefined,
    })

    if (error) throw error

    if (data && isObject(data)) {
      const success = typeof data['success'] === 'boolean' ? data['success'] : false
      if (!success) {
        throw new Error(
          typeof data['message'] === 'string' ? data['message'] : 'Gagal membuat pesanan'
        )
      }
      return data['data']
    }
    throw new Error('Format respon buat pesanan tidak valid.')
  }

  async cancel(orderId: string, reason = 'Dibatalkan oleh customer') {
    const supabase = await createServerClient()
    const { data, error } = await supabase.rpc('cancel_order', {
      p_order_id: orderId,
      p_cancel_reason: reason,
    })

    if (error) throw error

    if (data && isObject(data)) {
      const success = typeof data['success'] === 'boolean' ? data['success'] : false
      if (!success) {
        throw new Error(
          typeof data['message'] === 'string' ? data['message'] : 'Gagal membatalkan pesanan'
        )
      }
      return true
    }
    throw new Error('Format respon pembatalan tidak valid.')
  }

  async confirmDelivery(orderId: string) {
    const supabase = await createServerClient()
    const { data, error } = await supabase.rpc('confirm_delivery', {
      p_order_id: orderId,
    })

    if (error) throw error

    if (data && isObject(data)) {
      const success = typeof data['success'] === 'boolean' ? data['success'] : false
      if (!success) {
        throw new Error(
          typeof data['message'] === 'string' ? data['message'] : 'Gagal mengkonfirmasi pesanan'
        )
      }
      return true
    }
    throw new Error('Format respon konfirmasi pengiriman tidak valid.')
  }

  async lazyCancelExpiredOrders(userId: string) {
    const supabase = await createServerClient()
    const { error } = await supabase.rpc('lazy_cancel_expired_orders', {
      p_user_id: userId,
    })
    if (error) throw error
  }

  async generatePaymentToken(orderNumber: string) {
    const supabase = await createServerClient()
    return await invokeWithRetry(async () => {
      const { data, error } = await supabase.functions.invoke('generate-payment', {
        body: { order_number: orderNumber },
        timeout: 15000,
        headers: {
          'Idempotency-Key': `payment_${orderNumber}`,
        },
      })
      if (error) {
        if ('context' in error && error.context) {
          try {
            const errBody = await (error.context as Response).json()
            if (errBody && errBody.message) {
              throw new Error(errBody.message)
            }
          } catch (e: any) {
            if (e.message && e.message !== error.message) throw e
          }
        }
        throw error
      }
      return data
    })
  }

  async checkPaymentStatus(orderNumber: string) {
    const supabase = await createServerClient()
    return await invokeWithRetry(async () => {
      const { data, error } = await supabase.functions.invoke('check-payment-status', {
        body: { order_number: orderNumber },
        timeout: 10000,
      })
      if (error) {
        if ('context' in error && error.context) {
          try {
            const errBody = await (error.context as Response).json()
            if (errBody && errBody.message) {
              throw new Error(errBody.message)
            }
          } catch (e: any) {
            if (e.message && e.message !== error.message) throw e
          }
        }
        throw error
      }
      return data
    })
  }

  // --- Admin delegations (implemented in AdminOrderRepository) ---

  adminFindMany(
    params: {
      status?: string
      escapedSearch?: string
      offset?: number
      limit?: number
      countryCode?: string
    } = {}
  ) {
    return adminOrderRepository.adminFindMany(params)
  }

  adminUpdateStatus(
    orderId: string,
    status: 'pending_payment' | 'processing' | 'shipped' | 'completed' | 'cancelled',
    trackingNumber?: string
  ) {
    return adminOrderRepository.adminUpdateStatus(orderId, status, trackingNumber)
  }

  adminGetReturnRequests(page = 1, limit = 50) {
    return adminOrderRepository.adminGetReturnRequests(page, limit)
  }

  adminUpdateReturnRequest(
    requestId: string,
    params: {
      status: 'pending' | 'approved' | 'rejected' | 'completed'
      adminNotes?: string | null
      refundAmount?: number | null
    }
  ) {
    return adminOrderRepository.adminUpdateReturnRequest(requestId, params)
  }

  adminUpdateTrackingNumber(orderId: string, trackingNumber: string) {
    return adminOrderRepository.adminUpdateTrackingNumber(orderId, trackingNumber)
  }
}

export const orderRepository = new OrderRepository()
