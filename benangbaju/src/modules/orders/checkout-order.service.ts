import type { SupabaseClient } from '@supabase/supabase-js'
import { orderService } from './order.service'
import type { CreateOrderParams } from './types'
import {
  validateAndGetShippingRate,
  calculateCartWeight,
  type CartItemWithWeight,
} from '@/modules/shipping/shipping.utils'
import { fail } from '@/lib/api-response'
import { validateMalaysiaStatePostalCodeMatch, hasPoBoxAddress } from '@/lib/utils/validation'
import { QRIS_MAX_AMOUNT_IDR, parseMyrExchangeRate } from '@/lib/constants'
import {
  calculateChannelFeeIdr,
  calculateChannelFeeMyr,
  calculateMyOrderIdrSettlement,
  fromSen,
  toSen,
  type PaymentFeeLike,
} from '@/lib/utils/pricing'

const ERROR_CODES = {
  INVALID_ADDRESS: 'INVALID_ADDRESS',
  INVALID_SHIPPING: 'INVALID_SHIPPING',
  CHECKOUT_IN_PROGRESS: 'CHECKOUT_IN_PROGRESS',
  EMPTY_CART: 'EMPTY_CART',
  CART_CHANGED: 'CART_CHANGED',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  QRIS_LIMIT_EXCEEDED: 'QRIS_LIMIT_EXCEEDED',
  PRODUCT_UNAVAILABLE_MY: 'PRODUCT_UNAVAILABLE_MY',
  STOCK_INSUFFICIENT: 'STOCK_INSUFFICIENT',
} as const

interface ActiveFlashItem {
  variant_id: string
  sale_price: number | string | null
  sale_price_myr?: number | string | null
  quota: number | null
  sold_count: number | null
  flash_sales?: {
    target_market?: string | null
  } | null
}

export class CheckoutOrderService {
  /**
   * Orchestrates secure server-side checkout:
   * - Acquires DB-backed checkout lock (anti double-submit)
   * - Validates shipping address, zone, Malaysia rules, and shipping rate
   * - Mitigates TOCTOU cart changes
   * - Recalculates subtotal (with flash sales), voucher discount, payment fee, and QRIS limits
   * - Delegates order creation to orderService.createOrder
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async createSecureOrder(supabase: SupabaseClient<any>, userId: string, params: CreateOrderParams) {
    // Idempotency / Double-Submit Lock (Database-backed)
    await supabase.rpc('cleanup_checkout_locks')

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error: lockError } = await (supabase.from as any)('checkout_locks').insert({
      user_id: userId,
    })
    if (lockError) {
      return fail(ERROR_CODES.CHECKOUT_IN_PROGRESS, 'Sedang memproses pesanan Anda. Silakan tunggu.')
    }

    try {
      const [addressRes, cartRes, feeConfigsRes, settingsRes] = await Promise.all([
        supabase
          .from('user_addresses')
          .select('id, zone_id, country_code, postal_code, full_address, province_name')
          .eq('id', params.addressId)
          .eq('user_id', userId)
          .single(),
        supabase
          .from('carts')
          .select(
            'id, cart_items(variant_id, quantity, product_variants(price, price_myr, stock, stock_my, weight_gram, is_active, products(name, weight_gram, is_active)))'
          )
          .eq('user_id', userId)
          .maybeSingle(),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (supabase.from as any)('payment_fee_config').select('*').eq('is_active', true),
        supabase
          .from('site_settings')
          .select('key, value')
          .in('key', ['enable_malaysia_shipping', 'myr_exchange_rate']),
      ])

      const address = addressRes.data
      const userCart = cartRes.data

      if (!address || !address.zone_id) {
        return fail(ERROR_CODES.INVALID_ADDRESS, 'Invalid address or missing shipping zone')
      }

      const isMalaysia = address.country_code === 'MY'

      if (isMalaysia) {
        const enableMalaysia = settingsRes.data?.find(
          (s: { key: string; value: string }) => s.key === 'enable_malaysia_shipping'
        )?.value
        if (enableMalaysia === 'false') {
          return fail(
            ERROR_CODES.INVALID_SHIPPING,
            'Pengiriman ke Malaysia saat ini sedang dinonaktifkan'
          )
        }

        const postalCheck = validateMalaysiaStatePostalCodeMatch(
          address.province_name || '',
          address.postal_code || ''
        )
        if (!postalCheck.valid) {
          return fail(
            ERROR_CODES.INVALID_ADDRESS,
            postalCheck.errorMessage || 'Poskod Malaysia tidak valid untuk negeri yang dipilih'
          )
        }

        if (hasPoBoxAddress(address.full_address || '')) {
          return fail(
            ERROR_CODES.INVALID_ADDRESS,
            'Alamat P.O. Box tidak didukung untuk pengiriman internasional'
          )
        }

        if (params.paymentChannel?.toUpperCase() !== 'QRIS') {
          return fail(
            ERROR_CODES.VALIDATION_ERROR,
            'Pembayaran untuk pengiriman ke Malaysia hanya mendukung QRIS / DuitNow'
          )
        }
      }

      const cartItems = Array.isArray(userCart?.cart_items) ? userCart.cart_items : []

      if (cartItems.length === 0) {
        return fail(ERROR_CODES.EMPTY_CART, 'Keranjang belanja kosong')
      }

      // Reject inactive products or variants before calculating shipping or creating order
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      for (const ci of cartItems as any[]) {
        const pv = Array.isArray(ci.product_variants) ? ci.product_variants[0] : ci.product_variants
        const prod = pv ? (Array.isArray(pv.products) ? pv.products[0] : pv.products) : null
        if (!pv || pv.is_active === false || prod?.is_active === false) {
          const prodLabel = prod?.name ? `"${prod.name}"` : 'Salah satu produk'
          return fail(
            ERROR_CODES.VALIDATION_ERROR,
            isMalaysia
              ? `${prodLabel} is currently unavailable. Please review your shopping bag.`
              : `Produk ${prodLabel} saat ini sedang dinonaktifkan. Silakan periksa kembali keranjang belanja Anda.`
          )
        }
      }

      const totalWeight = calculateCartWeight(cartItems as CartItemWithWeight[])

      const selectedRate = await validateAndGetShippingRate(address.zone_id, totalWeight, params)
      if (!selectedRate) {
        return fail(ERROR_CODES.INVALID_SHIPPING, 'Invalid shipping method selected')
      }

      // TOCTOU Mitigation: Re-verify cart state right before ordering
      const cartResCheck = await supabase
        .from('carts')
        .select(
          'id, cart_items(variant_id, quantity, product_variants(price, price_myr, stock, stock_my, weight_gram, is_active, products(name, weight_gram, is_active)))'
        )
        .eq('user_id', userId)
        .maybeSingle()

      const newCartItems = Array.isArray(cartResCheck.data?.cart_items)
        ? cartResCheck.data.cart_items
        : []
      const newTotalWeight = calculateCartWeight(newCartItems as CartItemWithWeight[])

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const extractSort = (items: any[]) =>
        items
          .map((i) => ({ id: i.variant_id, q: i.quantity }))
          .sort((a, b) => String(a.id).localeCompare(String(b.id)))

      if (
        totalWeight !== newTotalWeight ||
        JSON.stringify(extractSort(cartItems)) !== JSON.stringify(extractSort(newCartItems))
      ) {
        return fail(
          ERROR_CODES.CART_CHANGED,
          'Keranjang Anda telah berubah. Silakan ulangi proses checkout.'
        )
      }

      // Server-side recalculation of subtotal (including active flash sales), voucher, and payment fee
      const nowIso = new Date().toISOString()
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const variantIds = (newCartItems as any[]).map((ci) => ci.variant_id).filter(Boolean)
      let activeFlashItems: ActiveFlashItem[] = []
      if (variantIds.length > 0) {
        const { data: fData } = await supabase
          .from('flash_sale_items')
          .select(
            'variant_id, sale_price, sale_price_myr, quota, sold_count, flash_sales!inner(is_active, starts_at, ends_at, target_market)'
          )
          .in('variant_id', variantIds)
          .eq('flash_sales.is_active', true)
          .lte('flash_sales.starts_at', nowIso)
          .gt('flash_sales.ends_at', nowIso)
        activeFlashItems = (fData || []) as unknown as ActiveFlashItem[]
      }

      const exchangeRate = parseMyrExchangeRate(
        settingsRes.data?.find((s: { key: string; value: string }) => s.key === 'myr_exchange_rate')
          ?.value
      )

      if (isMalaysia) {
        let serverSubtotalSen = 0
        const mySettlementItems: Array<{ unitPriceMyr: number; quantity: number }> = []
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        for (const ci of newCartItems as any[]) {
          const pv = ci.product_variants
          const regularPriceMyr = pv?.price_myr != null ? Number(pv.price_myr) : null
          if (regularPriceMyr == null || regularPriceMyr <= 0) {
            return fail(
              ERROR_CODES.PRODUCT_UNAVAILABLE_MY,
              'Salah satu produk di keranjang belum tersedia untuk pengiriman Malaysia.'
            )
          }
          const qty = Math.max(1, Math.trunc(Number(ci.quantity) || 1))
          if (typeof pv?.stock_my === 'number' && pv.stock_my < qty) {
            return fail(
              ERROR_CODES.STOCK_INSUFFICIENT,
              'Stok Malaysia untuk salah satu produk tidak mencukupi.'
            )
          }

          const flash = activeFlashItems.find(
            (f) =>
              f.variant_id === ci.variant_id &&
              (f.quota === 0 ||
                (f.quota != null &&
                  f.sold_count != null &&
                  f.sold_count + qty <= f.quota)) &&
              (!f.flash_sales?.target_market ||
                f.flash_sales.target_market === 'ALL' ||
                f.flash_sales.target_market === 'MY') &&
              f.sale_price_myr != null &&
              Number(f.sale_price_myr) > 0
          )

          const unitPriceMyr =
            flash?.sale_price_myr != null && Number(flash.sale_price_myr) > 0
              ? Number(flash.sale_price_myr)
              : regularPriceMyr
          serverSubtotalSen += toSen(unitPriceMyr) * qty
          mySettlementItems.push({ unitPriceMyr, quantity: qty })
        }

        const serverSubtotalMyr = fromSen(serverSubtotalSen)

        let serverDiscountMyr = 0
        if (params.voucherCode && params.voucherCode.trim()) {
          try {
            const { data: vData } = await supabase.rpc('validate_voucher', {
              p_code: params.voucherCode.trim(),
              p_subtotal: serverSubtotalMyr,
              p_user_id: userId,
              p_country_code: 'MY',
            })
            const vObj = vData as Record<string, unknown> | null
            if (vObj && typeof vObj === 'object' && vObj.valid) {
              serverDiscountMyr = fromSen(toSen(Number(vObj.discount_amount) || 0))
            }
          } catch {
            // Fallback: discount remains 0 if voucher validation fails
          }
        }

        const shippingCostMyr =
          selectedRate.price_myr != null && Number(selectedRate.price_myr) >= 0
            ? fromSen(toSen(Number(selectedRate.price_myr)))
            : fromSen(Math.round((selectedRate.price * 100) / exchangeRate))

        const baseAmountMyr = fromSen(
          Math.max(0, serverSubtotalSen - toSen(serverDiscountMyr) + toSen(shippingCostMyr))
        )
        const channelConfig =
          params.paymentChannel && feeConfigsRes.data
            ? (feeConfigsRes.data as Array<Record<string, unknown>>).find(
                (c) =>
                  String(c.channel_code || '').toUpperCase() === params.paymentChannel?.toUpperCase()
              )
            : undefined

        const serverPaymentFeeMyr = calculateChannelFeeMyr(
          channelConfig as unknown as PaymentFeeLike | undefined,
          baseAmountMyr,
          exchangeRate
        )

        const settlement = calculateMyOrderIdrSettlement({
          items: mySettlementItems,
          shippingCostMyr,
          discountAmountMyr: serverDiscountMyr,
          paymentFeeMyr: serverPaymentFeeMyr,
          exchangeRate,
        })

        if (settlement.totalIdr > QRIS_MAX_AMOUNT_IDR) {
          return fail(
            ERROR_CODES.QRIS_LIMIT_EXCEEDED,
            'Total transaksi melebihi batas regulasi QRIS Antarnegara (Rp 10.000.000). Silakan bagi menjadi 2 pesanan.'
          )
        }

        return await orderService.createOrder({
          ...params,
          shippingCost: settlement.shippingIdr,
          shippingCostMyr,
          paymentFee: settlement.paymentFeeIdr,
          paymentFeeMyr: serverPaymentFeeMyr,
          paymentChannel: params.paymentChannel,
        })
      }

      // Indonesia (IDR) flow
      let serverSubtotal = 0
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      for (const ci of newCartItems as any[]) {
        const pv = ci.product_variants
        const qty = Math.max(1, Math.trunc(Number(ci.quantity) || 1))
        const flash = activeFlashItems.find(
          (f) =>
            f.variant_id === ci.variant_id &&
            (f.quota === 0 ||
              (f.quota != null &&
                f.sold_count != null &&
                f.sold_count + qty <= f.quota)) &&
            (!f.flash_sales?.target_market ||
              f.flash_sales.target_market === 'ALL' ||
              f.flash_sales.target_market === 'ID')
        )
        const unitPrice = flash?.sale_price != null ? Number(flash.sale_price) : Number(pv?.price) || 0
        serverSubtotal += unitPrice * qty
      }

      let serverDiscount = 0
      if (params.voucherCode && params.voucherCode.trim()) {
        try {
          const { data: vData } = await supabase.rpc('validate_voucher', {
            p_code: params.voucherCode.trim(),
            p_subtotal: serverSubtotal,
            p_user_id: userId,
            p_country_code: 'ID',
          })
          const vObj = vData as Record<string, unknown> | null
          if (vObj && typeof vObj === 'object' && vObj.valid) {
            serverDiscount = Number(vObj.discount_amount) || 0
          }
        } catch {
          // Fallback: discount remains 0 if voucher validation fails
        }
      }

      const baseAmount = Math.max(0, serverSubtotal - serverDiscount + selectedRate.price)
      const idrChannelConfig =
        params.paymentChannel && feeConfigsRes.data
          ? (feeConfigsRes.data as Array<Record<string, unknown>>).find(
              (c) => String(c.channel_code || '').toUpperCase() === params.paymentChannel?.toUpperCase()
            )
          : undefined
      const serverPaymentFee = calculateChannelFeeIdr(
        idrChannelConfig as unknown as PaymentFeeLike | undefined,
        baseAmount
      )

      const calculatedTotalAmount = Math.max(
        0,
        serverSubtotal - serverDiscount + selectedRate.price + serverPaymentFee
      )

      if (params.paymentChannel?.toUpperCase() === 'QRIS' && calculatedTotalAmount > QRIS_MAX_AMOUNT_IDR) {
        return fail(
          ERROR_CODES.QRIS_LIMIT_EXCEEDED,
          'Total transaksi melebihi batas regulasi QRIS Antarnegara (Rp 10.000.000). Silakan bagi menjadi 2 pesanan.'
        )
      }

      return await orderService.createOrder({
        ...params,
        shippingCost: selectedRate.price,
        paymentFee: serverPaymentFee,
        paymentChannel: params.paymentChannel,
      })
    } finally {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (supabase.from as any)('checkout_locks')
        .delete()
        .eq('user_id', userId)
    }
  }
}

export const checkoutOrderService = new CheckoutOrderService()
