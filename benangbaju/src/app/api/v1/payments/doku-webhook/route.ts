import { NextRequest, NextResponse } from 'next/server'
import { paymentSyncService } from '@/modules/orders/payment-sync.service'
import { safeLogError } from '@/lib/logger'
import { verifyDokuWebhookHeaders } from '@/lib/doku'

const CANONICAL_WEBHOOK_TARGETS = ['/api/v1/payments/doku-webhook']

export async function POST(req: NextRequest) {
  try {
    const secretKey = (process.env.DOKU_SECRET_KEY || '').trim()
    const expectedClientId = (process.env.DOKU_CLIENT_ID || '').trim()

    if (!secretKey || !expectedClientId) {
      safeLogError(
        'DOKU_WEBHOOK_CONFIG',
        new Error('Missing DOKU_CLIENT_ID or DOKU_SECRET_KEY in server environment')
      )
      return NextResponse.json(
        { success: false, message: 'Server configuration error' },
        { status: 500 }
      )
    }

    const rawBody = await req.text()
    let payload: { order?: { invoice_number?: string } } = {}
    try {
      payload = JSON.parse(rawBody)
    } catch {
      return NextResponse.json(
        { success: false, message: 'Invalid JSON payload' },
        { status: 400 }
      )
    }

    const clientId = req.headers.get('Client-Id') || ''
    const requestId = req.headers.get('Request-Id') || ''
    const requestTimestamp = req.headers.get('Request-Timestamp') || ''
    const incomingSignature = req.headers.get('Signature') || ''

    const verification = verifyDokuWebhookHeaders({
      clientId,
      expectedClientId,
      requestId,
      requestTimestamp,
      incomingSignature,
      secretKey,
      rawBody,
      allowedTargets: CANONICAL_WEBHOOK_TARGETS,
    })

    if (!verification.valid) {
      safeLogError(
        'DOKU_WEBHOOK_SIGNATURE',
        new Error(`DOKU webhook rejected: ${verification.reason || 'invalid'}`)
      )
      return NextResponse.json(
        { success: false, message: 'Unauthorized webhook request' },
        { status: 401 }
      )
    }

    const invoiceNumber =
      typeof payload.order?.invoice_number === 'string'
        ? payload.order.invoice_number.trim()
        : ''
    if (!invoiceNumber) {
      return NextResponse.json(
        { success: false, message: 'Missing order.invoice_number' },
        { status: 400 }
      )
    }

    const result = await paymentSyncService.syncOrderPayment(invoiceNumber, {
      requestId,
    })

    return NextResponse.json(
      { success: result.success, data: result.success ? result.data : undefined },
      { status: result.success ? 200 : 400 }
    )
  } catch (error: unknown) {
    safeLogError('Unhandled error in doku-webhook route:', error)
    return NextResponse.json(
      {
        success: false,
        message: 'Internal server error',
      },
      { status: 500 }
    )
  }
}
