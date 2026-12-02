import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import crypto from 'crypto'
import { NextRequest } from 'next/server'

const syncOrderPaymentMock = vi.fn()

vi.mock('@/modules/orders/payment-sync.service', () => ({
  paymentSyncService: {
    syncOrderPayment: (...args: unknown[]) => syncOrderPaymentMock(...args),
  },
}))

vi.mock('@/lib/logger', () => ({
  safeLogError: vi.fn(),
}))

import { POST } from '../route'

describe('POST /api/v1/payments/doku-webhook', () => {
  const ORIGINAL_SECRET = process.env.DOKU_SECRET_KEY
  const ORIGINAL_CLIENT_ID = process.env.DOKU_CLIENT_ID

  beforeEach(() => {
    vi.clearAllMocks()
    process.env.DOKU_SECRET_KEY = 'test-doku-secret-key'
    process.env.DOKU_CLIENT_ID = 'BRN-123'
  })

  afterEach(() => {
    if (ORIGINAL_SECRET === undefined) {
      delete process.env.DOKU_SECRET_KEY
    } else {
      process.env.DOKU_SECRET_KEY = ORIGINAL_SECRET
    }
    if (ORIGINAL_CLIENT_ID === undefined) {
      delete process.env.DOKU_CLIENT_ID
    } else {
      process.env.DOKU_CLIENT_ID = ORIGINAL_CLIENT_ID
    }
  })

  function freshTimestamp(offsetSeconds = 0): string {
    return new Date(Date.now() + offsetSeconds * 1000).toISOString().slice(0, 19) + 'Z'
  }

  function buildSignature(
    rawBody: string,
    secretKey: string,
    clientId: string,
    requestId: string,
    timestamp: string,
    target: string
  ) {
    const digest = crypto.createHash('sha256').update(rawBody).digest('base64')
    const component = `Client-Id:${clientId}\nRequest-Id:${requestId}\nRequest-Timestamp:${timestamp}\nRequest-Target:${target}\nDigest:${digest}`
    return `HMACSHA256=${crypto.createHmac('sha256', secretKey).update(component).digest('base64')}`
  }

  it('rejects requests missing signature headers with 401 and does not sync order', async () => {
    const body = JSON.stringify({ order: { invoice_number: 'BB-2026-0001' } })
    const req = new NextRequest('https://benangbaju.com/api/v1/payments/doku-webhook', {
      method: 'POST',
      body,
      headers: { 'Content-Type': 'application/json' },
    })

    const res = await POST(req)
    expect(res.status).toBe(401)
    expect(syncOrderPaymentMock).not.toHaveBeenCalled()
  })

  it('returns 401 (not 500) when signature contains multi-byte UTF-8 characters of equal JS length', async () => {
    const body = JSON.stringify({ order: { invoice_number: 'BB-2026-0002' } })
    const target = '/api/v1/payments/doku-webhook'
    const ts = freshTimestamp()
    const validSig = buildSignature(body, 'test-doku-secret-key', 'BRN-123', 'req-1', ts, target)
    const multiByteSig = 'é'.repeat(validSig.length)

    const req = new NextRequest(`https://benangbaju.com${target}`, {
      method: 'POST',
      body,
      headers: {
        'Content-Type': 'application/json',
        'Client-Id': 'BRN-123',
        'Request-Id': 'req-1',
        'Request-Timestamp': ts,
        Signature: multiByteSig,
      },
    })

    const res = await POST(req)
    expect(res.status).toBe(401)
    expect(syncOrderPaymentMock).not.toHaveBeenCalled()
  })

  it('rejects webhook when Client-Id does not match DOKU_CLIENT_ID', async () => {
    const body = JSON.stringify({ order: { invoice_number: 'BB-2026-0005' } })
    const target = '/api/v1/payments/doku-webhook'
    const ts = freshTimestamp()
    const sigWithWrongClient = buildSignature(
      body,
      'test-doku-secret-key',
      'BRN-WRONG',
      'req-wrong-client',
      ts,
      target
    )

    const req = new NextRequest(`https://benangbaju.com${target}`, {
      method: 'POST',
      body,
      headers: {
        'Content-Type': 'application/json',
        'Client-Id': 'BRN-WRONG',
        'Request-Id': 'req-wrong-client',
        'Request-Timestamp': ts,
        Signature: sigWithWrongClient,
      },
    })

    const res = await POST(req)
    expect(res.status).toBe(401)
    expect(syncOrderPaymentMock).not.toHaveBeenCalled()
  })

  it('rejects replayed webhook with expired Request-Timestamp (>5 minutes old)', async () => {
    const body = JSON.stringify({ order: { invoice_number: 'BB-2026-0006' } })
    const target = '/api/v1/payments/doku-webhook'
    const oldTs = freshTimestamp(-600)
    const validSig = buildSignature(body, 'test-doku-secret-key', 'BRN-123', 'req-old', oldTs, target)

    const req = new NextRequest(`https://benangbaju.com${target}`, {
      method: 'POST',
      body,
      headers: {
        'Content-Type': 'application/json',
        'Client-Id': 'BRN-123',
        'Request-Id': 'req-old',
        'Request-Timestamp': oldTs,
        Signature: validSig,
      },
    })

    const res = await POST(req)
    expect(res.status).toBe(401)
    expect(syncOrderPaymentMock).not.toHaveBeenCalled()
  })

  it('rejects webhook signed against arbitrary client-supplied Request-Target header', async () => {
    const body = JSON.stringify({ order: { invoice_number: 'BB-2026-0004' } })
    const customTarget = '/custom/proxy/doku-webhook'
    const ts = freshTimestamp()
    const validSig = buildSignature(
      body,
      'test-doku-secret-key',
      'BRN-123',
      'req-3',
      ts,
      customTarget
    )

    const req = new NextRequest('https://www.benangbaju.com/api/v1/payments/doku-webhook', {
      method: 'POST',
      body,
      headers: {
        'Content-Type': 'application/json',
        'Client-Id': 'BRN-123',
        'Request-Id': 'req-3',
        'Request-Timestamp': ts,
        'Request-Target': customTarget,
        Signature: validSig,
      },
    })

    const res = await POST(req)
    expect(res.status).toBe(401)
    expect(syncOrderPaymentMock).not.toHaveBeenCalled()
  })

  it('verifies valid signature, fresh timestamp, canonical target, and passes requestId to paymentSyncService', async () => {
    const body = JSON.stringify({ order: { invoice_number: 'BB-2026-0003' } })
    const target = '/api/v1/payments/doku-webhook'
    const ts = freshTimestamp()
    const validSig = buildSignature(body, 'test-doku-secret-key', 'BRN-123', 'req-2', ts, target)

    syncOrderPaymentMock.mockResolvedValueOnce({
      success: true,
      data: { order_status: 'processing', payment_status: 'success' },
    })

    const req = new NextRequest(`https://benangbaju.com${target}`, {
      method: 'POST',
      body,
      headers: {
        'Content-Type': 'application/json',
        'Client-Id': 'BRN-123',
        'Request-Id': 'req-2',
        'Request-Timestamp': ts,
        Signature: validSig,
      },
    })

    const res = await POST(req)
    expect(res.status).toBe(200)
    expect(syncOrderPaymentMock).toHaveBeenCalledWith('BB-2026-0003', { requestId: 'req-2' })
  })

  it('masks internal error details on unhandled 500 exceptions', async () => {
    const body = JSON.stringify({ order: { invoice_number: 'BB-2026-0007' } })
    const target = '/api/v1/payments/doku-webhook'
    const ts = freshTimestamp()
    const validSig = buildSignature(body, 'test-doku-secret-key', 'BRN-123', 'req-err', ts, target)

    syncOrderPaymentMock.mockRejectedValueOnce(new Error('FATAL: secret db password leaked'))

    const req = new NextRequest(`https://benangbaju.com${target}`, {
      method: 'POST',
      body,
      headers: {
        'Content-Type': 'application/json',
        'Client-Id': 'BRN-123',
        'Request-Id': 'req-err',
        'Request-Timestamp': ts,
        Signature: validSig,
      },
    })

    const res = await POST(req)
    expect(res.status).toBe(500)
    const json = await res.json()
    expect(json.message).toBe('Internal server error')
    expect(json.message).not.toContain('secret db password')
  })
})
