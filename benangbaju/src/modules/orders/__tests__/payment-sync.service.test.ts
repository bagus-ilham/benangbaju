import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const mockMaybeSingle = vi.fn()
const mockRpc = vi.fn()
const mockInvoke = vi.fn()

const mockAdminSupabase = {
  from: vi.fn(() => ({
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    maybeSingle: mockMaybeSingle,
  })),
  rpc: mockRpc,
  functions: {
    invoke: mockInvoke,
  },
}

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: vi.fn(() => mockAdminSupabase),
}))

vi.mock('@/lib/logger', () => ({
  safeLogError: vi.fn(),
}))

import { paymentSyncService } from '../payment-sync.service'

describe('PaymentSyncService.syncOrderPayment', () => {
  const ORIGINAL_CLIENT_ID = process.env.DOKU_CLIENT_ID
  const ORIGINAL_SECRET = process.env.DOKU_SECRET_KEY
  const originalFetch = global.fetch

  beforeEach(() => {
    vi.clearAllMocks()
    process.env.DOKU_CLIENT_ID = 'BRN-TEST'
    process.env.DOKU_SECRET_KEY = 'SK-TEST'
  })

  afterEach(() => {
    global.fetch = originalFetch
    if (ORIGINAL_CLIENT_ID === undefined) delete process.env.DOKU_CLIENT_ID
    else process.env.DOKU_CLIENT_ID = ORIGINAL_CLIENT_ID
    if (ORIGINAL_SECRET === undefined) delete process.env.DOKU_SECRET_KEY
    else process.env.DOKU_SECRET_KEY = ORIGINAL_SECRET
  })

  function mockDokuResponse(body: Record<string, unknown>, status = 200) {
    global.fetch = vi.fn().mockResolvedValue({
      ok: status >= 200 && status < 300,
      status,
      text: async () => JSON.stringify(body),
    } as Response)
  }

  it('fails closed when DOKU returns SUCCESS without order.amount', async () => {
    mockMaybeSingle.mockResolvedValueOnce({
      data: {
        id: 'order-1',
        order_number: 'ORD-20261202-00001',
        user_id: 'user-1',
        status: 'pending_payment',
        total_amount: 250000,
        order_shipping: [{ country_code: 'ID' }],
      },
      error: null,
    })

    mockDokuResponse({
      transaction: { status: 'SUCCESS', date: '2026-12-02T06:00:00Z' },
      order: { status: 'SUCCESS' },
    })

    const res = await paymentSyncService.syncOrderPayment('ORD-20261202-00001')
    expect(res.success).toBe(false)
    expect(mockRpc).not.toHaveBeenCalled()
    expect(mockInvoke).not.toHaveBeenCalled()
  })

  it('rejects DOKU SUCCESS when paid amount mismatches order.total_amount by more than Rp 1', async () => {
    mockMaybeSingle.mockResolvedValueOnce({
      data: {
        id: 'order-2',
        order_number: 'ORD-20261202-00002',
        user_id: 'user-1',
        status: 'pending_payment',
        total_amount: 250000,
        order_shipping: [{ country_code: 'ID' }],
      },
      error: null,
    })

    mockDokuResponse({
      transaction: { status: 'SUCCESS', date: '2026-12-02T06:00:00Z' },
      order: { amount: 100000, status: 'SUCCESS' },
    })

    const res = await paymentSyncService.syncOrderPayment('ORD-20261202-00002')
    expect(res.success).toBe(false)
    expect(mockRpc).not.toHaveBeenCalled()
  })

  it('uses atomic apply_payment_sync_result RPC and invokes generate-invoice only on first transition', async () => {
    mockMaybeSingle.mockResolvedValueOnce({
      data: {
        id: 'order-3',
        order_number: 'ORD-20261202-00003',
        user_id: 'user-1',
        status: 'pending_payment',
        total_amount: 250000,
        order_shipping: [{ country_code: 'ID' }],
      },
      error: null,
    })

    mockDokuResponse({
      transaction: { status: 'SUCCESS', date: '2026-12-02T06:00:00Z' },
      order: { amount: 250000, status: 'SUCCESS' },
    })

    mockRpc.mockResolvedValueOnce({
      data: {
        success: true,
        order_status: 'processing',
        payment_status: 'success',
        paid_at: '2026-12-02T06:00:00Z',
        transitioned: true,
        should_generate_invoice: true,
        is_anomaly: false,
        already_processed: false,
      },
      error: null,
    })

    mockInvoke.mockResolvedValueOnce({ data: { success: true }, error: null })

    const res = await paymentSyncService.syncOrderPayment('ORD-20261202-00003', {
      requestId: 'req-atomic-1',
    })

    expect(res.success).toBe(true)
    if (res.success) {
      expect(res.data.order_status).toBe('processing')
      expect(res.data.payment_status).toBe('success')
    }
    expect(mockRpc).toHaveBeenCalledWith(
      'apply_payment_sync_result',
      expect.objectContaining({
        p_order_number: 'ORD-20261202-00003',
        p_transaction_status: 'SUCCESS',
        p_paid_amount: 250000,
        p_request_id: 'req-atomic-1',
      })
    )
    expect(mockInvoke).toHaveBeenCalledTimes(1)
    expect(mockInvoke).toHaveBeenCalledWith('generate-invoice', {
      body: { order_number: 'ORD-20261202-00003' },
    })
  })

  it('does NOT revert a cancelled order to processing or trigger invoice on late SUCCESS race', async () => {
    mockMaybeSingle.mockResolvedValueOnce({
      data: {
        id: 'order-4',
        order_number: 'ORD-20261202-00004',
        user_id: 'user-1',
        status: 'pending_payment', // stale read before cancel_order committed during DOKU fetch
        total_amount: 250000,
        order_shipping: [{ country_code: 'ID' }],
      },
      error: null,
    })

    mockDokuResponse({
      transaction: { status: 'SUCCESS', date: '2026-12-02T06:00:00Z' },
      order: { amount: 250000, status: 'SUCCESS' },
    })

    mockRpc.mockResolvedValueOnce({
      data: {
        success: true,
        order_status: 'cancelled',
        payment_status: 'expired',
        paid_at: null,
        transitioned: false,
        should_generate_invoice: false,
        is_anomaly: true,
        already_processed: false,
      },
      error: null,
    })

    const res = await paymentSyncService.syncOrderPayment('ORD-20261202-00004')
    expect(res.success).toBe(true)
    if (res.success) {
      expect(res.data.order_status).toBe('cancelled')
      expect(res.data.message).toContain('PERHATIAN')
    }
    expect(mockInvoke).not.toHaveBeenCalled()
  })

  it('is idempotent on duplicate webhook retry (does not regenerate invoice)', async () => {
    mockMaybeSingle.mockResolvedValueOnce({
      data: {
        id: 'order-5',
        order_number: 'ORD-20261202-00005',
        user_id: 'user-1',
        status: 'processing',
        total_amount: 250000,
        order_shipping: [{ country_code: 'ID' }],
      },
      error: null,
    })

    mockDokuResponse({
      transaction: { status: 'SUCCESS', date: '2026-12-02T06:00:00Z' },
      order: { amount: 250000, status: 'SUCCESS' },
    })

    mockRpc.mockResolvedValueOnce({
      data: {
        success: true,
        order_status: 'processing',
        payment_status: 'success',
        paid_at: '2026-12-02T06:00:00Z',
        transitioned: false,
        should_generate_invoice: false,
        is_anomaly: false,
        already_processed: true,
      },
      error: null,
    })

    const res = await paymentSyncService.syncOrderPayment('ORD-20261202-00005', {
      requestId: 'req-dup-1',
    })
    expect(res.success).toBe(true)
    expect(mockInvoke).not.toHaveBeenCalled()
  })
})
