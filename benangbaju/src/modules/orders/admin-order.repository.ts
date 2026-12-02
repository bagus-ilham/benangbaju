import { isObject, clampInt } from '@/lib/utils/validation'
import { createServerClient } from '@/lib/supabase/server'
import { safeLogError } from '@/lib/logger'

export class AdminOrderRepository {
  async adminFindMany(
    params: {
      status?: string
      escapedSearch?: string
      offset?: number
      limit?: number
      countryCode?: string
    } = {}
  ) {
    const supabase = await createServerClient()
    const {
      status = 'all',
      escapedSearch = '',
      offset = 0,
      limit = 20,
      countryCode = 'all',
    } = params

    const shippingRelation =
      countryCode === 'MY' || countryCode === 'ID' ? 'order_shipping!inner' : 'order_shipping!left'

    let query = supabase.from('orders').select(
      `
        id, order_number, user_id, voucher_id, status, subtotal, shipping_cost, discount_amount, payment_fee, payment_channel, total_amount, notes, cancel_reason, created_at, updated_at, country_code, exchange_rate_at_order, markup_percent_at_order, subtotal_myr, shipping_cost_myr, discount_amount_myr, payment_fee_myr, total_myr,
        order_items (id, order_id, variant_id, flash_sale_item_id, product_name, variant_name, sku, price, quantity, subtotal, unit_price_myr),
        ${shippingRelation} (id, order_id, recipient_name, phone, full_address, province_name, city_name, district_name, postal_code, courier_name, tracking_number, shipped_at, delivered_at, country_code),
        profiles!left (name, email)
      `,
      { count: 'exact' }
    )

    if (status && status !== 'all') {
      query = query.eq('status', status)
    }

    if (countryCode === 'MY') {
      query = query.eq('order_shipping.country_code', 'MY')
    } else if (countryCode === 'ID') {
      query = query.eq('order_shipping.country_code', 'ID')
    }

    if (escapedSearch) {
      const cleanSearch = escapedSearch.replace(/\./g, '\\.')
      query = query.or(
        `order_number.ilike.%${cleanSearch}%,order_shipping.recipient_name.ilike.%${cleanSearch}%`
      )
    }

    const { data, count, error } = await query
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1)

    if (error) throw error
    return { data, count }
  }

  async adminUpdateStatus(
    orderId: string,
    status: 'pending_payment' | 'processing' | 'shipped' | 'completed' | 'cancelled',
    trackingNumber?: string
  ) {
    const supabase = await createServerClient()

    // State machine validation
    const { data: order, error: fetchErr } = await supabase
      .from('orders')
      .select('status')
      .eq('id', orderId)
      .single()

    if (fetchErr) throw fetchErr

    const terminalStates = ['cancelled', 'completed', 'refunded']
    if (terminalStates.includes(order.status)) {
      throw new Error(
        `Invalid state transition: Cannot change status from ${order.status} to ${status}`
      )
    }

    if (status === 'cancelled') {
      // Atomic PostgreSQL RPC with FOR UPDATE locks on orders, product_variants, flash_sale_items, and vouchers
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: rpcRes, error: rpcErr } = await (supabase.rpc as any)(
        'admin_force_cancel_order',
        {
          p_order_id: orderId,
          p_cancel_reason: 'Dibatalkan oleh Admin',
        }
      )

      if (rpcErr) throw rpcErr
      if (!rpcRes || !isObject(rpcRes) || rpcRes.success !== true) {
        throw new Error(
          isObject(rpcRes) && typeof rpcRes.message === 'string'
            ? rpcRes.message
            : 'Gagal membatalkan pesanan'
        )
      }
      return
    }

    const now = new Date().toISOString()

    const { error: orderErr } = await supabase
      .from('orders')
      .update({ status, updated_at: now })
      .eq('id', orderId)

    if (orderErr) throw orderErr

    if (status === 'shipped' && trackingNumber) {
      const { error: shippingErr } = await supabase
        .from('order_shipping')
        .update({
          tracking_number: trackingNumber,
          shipped_at: now,
        })
        .eq('order_id', orderId)

      if (shippingErr) throw shippingErr
    }

    if (status === 'completed') {
      const { error: shippingErr } = await supabase
        .from('order_shipping')
        .update({
          delivered_at: now,
        })
        .eq('order_id', orderId)

      if (shippingErr) {
        safeLogError('Error updating order_shipping delivered_at:', shippingErr)
      }
    }
  }

  async adminGetReturnRequests(page = 1, limit = 50) {
    const supabase = await createServerClient()
    const safePage = clampInt(page, 1, 1000, 1)
    const safeLimit = clampInt(limit, 1, 100, 50)
    const from = (safePage - 1) * safeLimit
    const to = from + safeLimit - 1

    const { data, count, error } = await supabase
      .from('return_requests')
      .select(
        `
        id, order_id, user_id, status, reason, customer_notes, admin_notes,
        refund_amount, refund_bank_name, refund_account_number, refund_account_name,
        refund_transferred_at, approved_at, rejected_at, completed_at, created_at, updated_at,
        profiles (name, email),
        orders (order_number, total_amount),
        return_items (
          id, return_request_id, order_item_id, quantity, reason,
          order_items (product_name, variant_name, price, sku)
        ),
        return_media (
          id, url, sort_order
        )
      `,
        { count: 'exact' }
      )
      .order('created_at', { ascending: false })
      .range(from, to)

    if (error) throw error
    return { data, count: count || 0 }
  }

  async adminUpdateReturnRequest(
    requestId: string,
    params: {
      status: 'pending' | 'approved' | 'rejected' | 'completed'
      adminNotes?: string | null
      refundAmount?: number | null
    }
  ) {
    const supabase = await createServerClient()
    const { status, adminNotes, refundAmount } = params

    // Atomic PostgreSQL RPC with FOR UPDATE lock on return_requests & product_variants
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: rpcRes, error } = await (supabase.rpc as any)('admin_process_return_request', {
      p_request_id: requestId,
      p_status: status,
      p_admin_notes: adminNotes ?? null,
      p_refund_amount: refundAmount ?? null,
    })

    if (error) throw error
    if (!rpcRes || !isObject(rpcRes) || rpcRes.success !== true) {
      throw new Error(
        isObject(rpcRes) && typeof rpcRes.message === 'string'
          ? rpcRes.message
          : 'Gagal memperbarui pengajuan retur'
      )
    }
  }

  async adminUpdateTrackingNumber(orderId: string, trackingNumber: string) {
    const supabase = await createServerClient()
    const { error } = await supabase
      .from('order_shipping')
      .update({ tracking_number: trackingNumber })
      .eq('order_id', orderId)

    if (error) throw error
  }
}

export const adminOrderRepository = new AdminOrderRepository()
