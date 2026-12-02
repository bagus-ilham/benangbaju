'use server'

import { requireAdmin } from '@/lib/auth-guard'
import { clampInt } from '@/lib/utils/validation'

export interface RevenueData {
  date: string
  revenue: number
}

export interface TopProductData {
  name: string
  quantity: number
  revenue: number
}

export interface CountryBreakdownItem {
  countryCode: string
  ordersCount: number
  revenue: number
  revenueMyr?: number
}

export interface AnalyticsData {
  revenueTrends: RevenueData[]
  topProducts: TopProductData[]
  voucherUsage: { code: string; count: number; totalDiscount: number }[]
  countryBreakdown: CountryBreakdownItem[]
  abandonedCartsCount: number
  totalRevenue: number
  totalOrders: number
}

export async function getAdminAnalyticsAction(
  days: number = 30,
  marketFilter: 'ALL' | 'ID' | 'MY' = 'ALL'
): Promise<AnalyticsData> {
  const { supabase } = await requireAdmin()
  const safeDays = clampInt(days, 30, 1, 365)
  const safeMarket: 'ALL' | 'ID' | 'MY' =
    marketFilter === 'ID' || marketFilter === 'MY' ? marketFilter : 'ALL'

  const startDate = new Date()
  startDate.setDate(startDate.getDate() - safeDays)
  const startDateStr = startDate.toISOString()

  const yesterday = new Date()
  yesterday.setHours(yesterday.getHours() - 24)
  const yesterdayStr = yesterday.toISOString()

  const [rpcRes, cartsRes] = await Promise.all([
    supabase.rpc('get_analytics_data', {
      p_start_date: startDateStr,
      p_country_code: safeMarket,
    }),
    supabase
      .from('carts')
      .select('id, cart_items!inner(id)', { count: 'exact', head: true })
      .lte('updated_at', yesterdayStr),
  ])

  if (rpcRes.error) throw new Error(rpcRes.error.message)
  if (cartsRes.error) throw new Error(cartsRes.error.message)

  const data = (rpcRes.data as Record<string, unknown>) || {}

  // Parse dates for revenue trends if needed to match previous format
  const revenueTrends = (
    (data.revenue_trends as Array<{ date: string; revenue: number | string }>) || []
  ).map((item) => ({
    date: new Date(item.date).toLocaleDateString('id-ID', { month: 'short', day: 'numeric' }),
    revenue: Number(item.revenue),
  }))

  const topProducts = (
    (data.top_products as Array<{
      name: string
      quantity: number | string
      revenue: number | string
    }>) || []
  ).map((item) => ({
    name: item.name,
    quantity: Number(item.quantity),
    revenue: Number(item.revenue),
  }))

  // Prefer SQL-aggregated voucher_usage from get_analytics_data; bounded fallback if older DB RPC
  let voucherUsage: { code: string; count: number; totalDiscount: number }[] = []
  if (Array.isArray(data.voucher_usage)) {
    voucherUsage = (
      data.voucher_usage as Array<{
        code: string
        count: number | string
        totalDiscount: number | string
      }>
    ).map((v) => ({
      code: String(v.code || ''),
      count: Number(v.count || 0),
      totalDiscount: Number(v.totalDiscount || 0),
    }))
  } else {
    let voucherQuery = supabase
      .from('orders')
      .select('voucher_id, discount_amount, vouchers(code)')
      .in('status', ['processing', 'shipped', 'completed'])
      .gte('created_at', startDateStr)
      .not('voucher_id', 'is', null)
      .limit(1000)

    if (safeMarket !== 'ALL') {
      voucherQuery = voucherQuery.eq('country_code', safeMarket)
    }

    const voucherRes = await voucherQuery
    const voucherMap = new Map<string, { count: number; totalDiscount: number }>()
    ;(voucherRes.data || []).forEach((order) => {
      if (order.voucher_id && order.discount_amount > 0) {
        const voucherCode = Array.isArray(order.vouchers)
          ? order.vouchers[0]?.code
          : (order.vouchers as { code?: string })?.code || order.voucher_id

        const current = voucherMap.get(voucherCode) || { count: 0, totalDiscount: 0 }
        voucherMap.set(voucherCode, {
          count: current.count + 1,
          totalDiscount: current.totalDiscount + order.discount_amount,
        })
      }
    })
    voucherUsage = Array.from(voucherMap.entries())
      .map(([code, vdata]) => ({ code, ...vdata }))
      .sort((a, b) => b.count - a.count)
  }

  const countryBreakdown = (
    (data.country_breakdown as Array<{
      country_code: string
      orders_count: number | string
      revenue: number | string
      revenue_myr?: number | string
    }>) || []
  ).map((item) => ({
    countryCode: item.country_code,
    ordersCount: Number(item.orders_count),
    revenue: Number(item.revenue),
    revenueMyr: item.revenue_myr ? Number(item.revenue_myr) : undefined,
  }))

  return {
    revenueTrends,
    topProducts,
    voucherUsage,
    countryBreakdown,
    abandonedCartsCount: cartsRes.count || 0,
    totalRevenue: Number(data.total_revenue || 0),
    totalOrders: Number(data.total_orders || 0),
  }
}
