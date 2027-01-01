import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ApiErrorCode } from '@/lib/api-errors'
import * as authGuard from '@/lib/auth-guard'

const mockCreateOrder = vi.fn()
const mockValidateAndGetShippingRate = vi.fn()
const mockEnforceRateLimit = vi.fn()

vi.mock('@/lib/auth-guard')
vi.mock('../order.service', () => ({
  orderService: {
    createOrder: (...args: unknown[]) => mockCreateOrder(...args),
  },
}))
vi.mock('@/modules/shipping/shipping.utils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/modules/shipping/shipping.utils')>()
  return {
    ...actual,
    validateAndGetShippingRate: (...args: unknown[]) => mockValidateAndGetShippingRate(...args),
  }
})
vi.mock('@/lib/rate-limit', () => ({
  enforceServerRateLimit: (...args: unknown[]) => mockEnforceRateLimit(...args),
}))

import { createSecureOrderAction } from '../actions'

interface MockCheckoutFixture {
  lockError?: { message: string } | null
  address?: Record<string, unknown> | null
  firstCartItems?: Array<Record<string, unknown>>
  secondCartItems?: Array<Record<string, unknown>>
  feeConfigs?: Array<Record<string, unknown>>
  settings?: Array<{ key: string; value: string }>
  flashSaleItems?: Array<Record<string, unknown>>
  voucherRpcData?: Record<string, unknown> | null
}

function buildMockSupabase(fixture: MockCheckoutFixture) {
  let cartCallCount = 0
  const lockDeleteEq = vi.fn().mockResolvedValue({ error: null })
  const lockDelete = vi.fn(() => ({ eq: lockDeleteEq }))

  const supabase = {
    rpc: vi.fn(async (fnName: string) => {
      if (fnName === 'cleanup_checkout_locks') return { data: null, error: null }
      if (fnName === 'validate_voucher') {
        return { data: fixture.voucherRpcData ?? null, error: null }
      }
      return { data: null, error: null }
    }),
    from: vi.fn((table: string) => {
      if (table === 'checkout_locks') {
        return {
          insert: vi.fn().mockResolvedValue({ error: fixture.lockError ?? null }),
          delete: lockDelete,
        }
      }
      if (table === 'user_addresses') {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          single: vi.fn().mockResolvedValue({ data: fixture.address ?? null, error: null }),
        }
      }
      if (table === 'carts') {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          maybeSingle: vi.fn().mockImplementation(async () => {
            cartCallCount += 1
            const items =
              cartCallCount === 1
                ? fixture.firstCartItems ?? []
                : fixture.secondCartItems ?? fixture.firstCartItems ?? []
            return { data: { id: 'cart-1', cart_items: items }, error: null }
          }),
        }
      }
      if (table === 'payment_fee_config') {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockResolvedValue({ data: fixture.feeConfigs ?? [], error: null }),
        }
      }
      if (table === 'site_settings') {
        return {
          select: vi.fn().mockReturnThis(),
          in: vi.fn().mockResolvedValue({ data: fixture.settings ?? [], error: null }),
        }
      }
      if (table === 'flash_sale_items') {
        return {
          select: vi.fn().mockReturnThis(),
          in: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          lte: vi.fn().mockReturnThis(),
          gt: vi.fn().mockResolvedValue({ data: fixture.flashSaleItems ?? [], error: null }),
        }
      }
      return {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
      }
    }),
  }

  return { supabase, lockDelete, lockDeleteEq }
}

describe('createSecureOrderAction', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mockEnforceRateLimit.mockResolvedValue(true)
  })

  it('rejects if user.id !== params.userId', async () => {
    const { supabase } = buildMockSupabase({})
    vi.spyOn(authGuard, 'requireAuth').mockResolvedValue({
      user: { id: 'user-1' } as any,
      profile: {} as any,
      supabase: supabase as any,
    })

    const res = await createSecureOrderAction({ userId: 'user-2' } as any)
    expect(res.success).toBe(false)
    if (!res.success) {
      expect(res.error?.code).toBe(ApiErrorCode.UNAUTHORIZED)
    }
  })

  it('rejects checkout when rate limit is exceeded', async () => {
    mockEnforceRateLimit.mockResolvedValueOnce(false)
    const { supabase } = buildMockSupabase({})
    vi.spyOn(authGuard, 'requireAuth').mockResolvedValue({
      user: { id: 'user-1' } as any,
      profile: {} as any,
      supabase: supabase as any,
    })

    const res = await createSecureOrderAction({ userId: 'user-1', addressId: 'addr-1' } as any)
    expect(res.success).toBe(false)
    if (!res.success) {
      expect(res.error?.code).toBe('RATE_LIMITED')
    }
  })

  it('blocks double-submit when checkout_locks insert fails', async () => {
    const { supabase } = buildMockSupabase({ lockError: { message: 'duplicate key' } })
    vi.spyOn(authGuard, 'requireAuth').mockResolvedValue({
      user: { id: 'user-1' } as any,
      profile: {} as any,
      supabase: supabase as any,
    })

    const res = await createSecureOrderAction({ userId: 'user-1', addressId: 'addr-1' } as any)
    expect(res.success).toBe(false)
    if (!res.success) {
      expect(res.error?.code).toBe('CHECKOUT_IN_PROGRESS')
    }
  })

  it('recalculates IDR totals server-side (flash sale quota, voucher, fee) and releases lock', async () => {
    const cartItems = [
      {
        variant_id: 'v1',
        quantity: 2,
        product_variants: { price: 200000, stock: 10, weight_gram: 400 },
      },
    ]
    const { supabase, lockDeleteEq } = buildMockSupabase({
      address: { id: 'addr-1', zone_id: 'z-id', country_code: 'ID', postal_code: '40164' },
      firstCartItems: cartItems,
      feeConfigs: [
        { channel_code: 'QRIS', fee_type: 'percentage', fee_flat: 0, fee_percentage: 0.777 },
      ],
      flashSaleItems: [
        {
          variant_id: 'v1',
          sale_price: 150000,
          quota: 5,
          sold_count: 1,
          flash_sales: { target_market: 'ALL' },
        },
      ],
      voucherRpcData: { valid: true, discount_amount: 20000 },
    })

    vi.spyOn(authGuard, 'requireAuth').mockResolvedValue({
      user: { id: 'user-1' } as any,
      profile: {} as any,
      supabase: supabase as any,
    })

    mockValidateAndGetShippingRate.mockResolvedValueOnce({ id: 'rate-1', price: 15000 })
    mockCreateOrder.mockResolvedValueOnce({
      success: true,
      data: { order_id: 'o1', order_number: 'ORD-1', total_amount: 297292 },
    })

    const res = await createSecureOrderAction({
      userId: 'user-1',
      addressId: 'addr-1',
      courierName: 'JNE',
      shippingCost: 0, // tampered client value
      paymentFee: 0, // tampered client value
      paymentChannel: 'QRIS',
      voucherCode: 'HEMAT20',
    })

    expect(res.success).toBe(true)
    // Subtotal = 150000 * 2 = 300000; discount = 20000; shipping = 15000 -> base = 295000
    // QRIS 0.777% of 295000 = Math.round(2292.15) = 2292
    expect(mockCreateOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        shippingCost: 15000,
        paymentFee: 2292,
      })
    )
    expect(lockDeleteEq).toHaveBeenCalledWith('user_id', 'user-1')
  })

  it('uses per-component IDR rounding for Malaysia orders matching SQL create_order RPC', async () => {
    // RM 79.90 x 3 at rate 3633:
    // Unit IDR = Math.round(79.90 * 3633) = 290277; subtotal IDR = 290277 * 3 = 870831 (not 870830!)
    const cartItems = [
      {
        variant_id: 'v-my',
        quantity: 3,
        product_variants: { price: 250000, price_myr: 79.9, stock: 5, stock_my: 5, weight_gram: 400 },
      },
    ]
    const { supabase, lockDeleteEq } = buildMockSupabase({
      address: {
        id: 'addr-my',
        zone_id: 'z-my',
        country_code: 'MY',
        province_name: 'Selangor',
        postal_code: '40100',
        full_address: 'No 12 Jalan SS2',
      },
      firstCartItems: cartItems,
      feeConfigs: [
        { channel_code: 'QRIS', fee_type: 'percentage', fee_flat: 0, fee_percentage: 0.777 },
      ],
      settings: [
        { key: 'enable_malaysia_shipping', value: 'true' },
        { key: 'myr_exchange_rate', value: '3633' },
      ],
    })

    vi.spyOn(authGuard, 'requireAuth').mockResolvedValue({
      user: { id: 'user-1' } as any,
      profile: {} as any,
      supabase: supabase as any,
    })

    mockValidateAndGetShippingRate.mockResolvedValueOnce({
      id: 'rate-my',
      price: 108990,
      price_myr: 30,
    })
    mockCreateOrder.mockResolvedValueOnce({
      success: true,
      data: { order_id: 'o-my', order_number: 'ORD-MY-1' },
    })

    const res = await createSecureOrderAction({
      userId: 'user-1',
      addressId: 'addr-my',
      courierName: 'International Express',
      shippingCost: 0,
      paymentChannel: 'QRIS',
    })

    expect(res.success).toBe(true)
    expect(mockCreateOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        shippingCostMyr: 30,
        shippingCost: Math.round(30 * 3633),
        paymentFeeMyr: 2.1, // base RM 269.70 * 0.777% = 2.095569 -> 2.10
        paymentFee: Math.round(2.1 * 3633),
      })
    )
    expect(lockDeleteEq).toHaveBeenCalledWith('user_id', 'user-1')
  })

  it('rejects Malaysia order when total exceeds QRIS Rp 10.000.000 limit and releases lock', async () => {
    const cartItems = [
      {
        variant_id: 'v-exp',
        quantity: 40,
        product_variants: { price: 300000, price_myr: 80, stock: 50, stock_my: 50, weight_gram: 300 },
      },
    ]
    const { supabase, lockDeleteEq } = buildMockSupabase({
      address: {
        id: 'addr-my',
        zone_id: 'z-my',
        country_code: 'MY',
        province_name: 'Selangor',
        postal_code: '40100',
        full_address: 'No 12 Jalan SS2',
      },
      firstCartItems: cartItems,
      feeConfigs: [{ channel_code: 'QRIS', fee_type: 'percentage', fee_flat: 0, fee_percentage: 0.777 }],
      settings: [
        { key: 'enable_malaysia_shipping', value: 'true' },
        { key: 'myr_exchange_rate', value: '3600' },
      ],
    })

    vi.spyOn(authGuard, 'requireAuth').mockResolvedValue({
      user: { id: 'user-1' } as any,
      profile: {} as any,
      supabase: supabase as any,
    })

    mockValidateAndGetShippingRate.mockResolvedValueOnce({
      id: 'rate-my',
      price: 108000,
      price_myr: 30,
    })

    const res = await createSecureOrderAction({
      userId: 'user-1',
      addressId: 'addr-my',
      courierName: 'Express',
      shippingCost: 108000,
      paymentChannel: 'QRIS',
    })

    expect(res.success).toBe(false)
    if (!res.success) {
      expect(res.error?.code).toBe('QRIS_LIMIT_EXCEEDED')
    }
    expect(mockCreateOrder).not.toHaveBeenCalled()
    expect(lockDeleteEq).toHaveBeenCalledWith('user_id', 'user-1')
  })

  it('rejects TOCTOU cart tampering between initial fetch and pre-order verification', async () => {
    const { supabase, lockDeleteEq } = buildMockSupabase({
      address: { id: 'addr-1', zone_id: 'z-id', country_code: 'ID' },
      firstCartItems: [
        { variant_id: 'v1', quantity: 1, product_variants: { price: 100000, stock: 10, weight_gram: 400 } },
      ],
      secondCartItems: [
        { variant_id: 'v1', quantity: 2, product_variants: { price: 100000, stock: 10, weight_gram: 400 } },
      ],
    })

    vi.spyOn(authGuard, 'requireAuth').mockResolvedValue({
      user: { id: 'user-1' } as any,
      profile: {} as any,
      supabase: supabase as any,
    })

    mockValidateAndGetShippingRate.mockResolvedValueOnce({ id: 'rate-1', price: 15000 })

    const res = await createSecureOrderAction({
      userId: 'user-1',
      addressId: 'addr-1',
      courierName: 'JNE',
      shippingCost: 15000,
      paymentChannel: 'QRIS',
    })

    expect(res.success).toBe(false)
    if (!res.success) {
      expect(res.error?.code).toBe('CART_CHANGED')
    }
    expect(lockDeleteEq).toHaveBeenCalledWith('user_id', 'user-1')
  })

  it('rejects checkout immediately if a cart item belongs to a deactivated product', async () => {
    const { supabase, lockDeleteEq } = buildMockSupabase({
      address: { id: 'addr-1', zone_id: 'z-id', country_code: 'ID' },
      firstCartItems: [
        {
          variant_id: 'v-free',
          quantity: 1,
          product_variants: {
            price: 1,
            stock: 10,
            weight_gram: 100,
            is_active: true,
            products: { name: 'Free Items', weight_gram: 100, is_active: false },
          },
        },
      ],
    })

    vi.spyOn(authGuard, 'requireAuth').mockResolvedValue({
      user: { id: 'user-1' } as any,
      profile: {} as any,
      supabase: supabase as any,
    })

    const res = await createSecureOrderAction({
      userId: 'user-1',
      addressId: 'addr-1',
      courierName: 'JNE',
      shippingCost: 15000,
      paymentChannel: 'QRIS',
    })

    expect(res.success).toBe(false)
    if (!res.success) {
      expect(res.error?.code).toBe('VALIDATION_ERROR')
      expect(res.error?.message).toContain('Free Items')
    }
    expect(mockCreateOrder).not.toHaveBeenCalled()
    expect(lockDeleteEq).toHaveBeenCalledWith('user_id', 'user-1')
  })
})
