import crypto from 'crypto'
import { createAdminClient } from '@/lib/supabase/admin'
import { safeLogError } from '@/lib/logger'
import { ApiResponse, ok, fail } from '@/lib/api-response'
import { ApiErrorCode } from '@/lib/api-errors'
import { generateDokuSignature, getDokuApiUrl } from '@/lib/doku'

export interface PaymentSyncResult {
  order_number: string
  order_status: string
  payment_status: string
  transaction_status: string
  paid_at?: string | null
  message: string
}

export interface SyncOrderPaymentOptions {
  requestId?: string
  source?: 'SYNC' | 'WEBHOOK'
}

interface ApplyPaymentSyncRpcData {
  success: boolean
  code?: string
  message?: string
  order_status?: string
  payment_status?: string
  paid_at?: string | null
  transitioned?: boolean
  should_generate_invoice?: boolean
  is_anomaly?: boolean
  already_processed?: boolean
}

export class PaymentSyncService {
  /**
   * Directly verifies and synchronizes order payment status with DOKU Jokul API.
   * Delegates all DB mutations to atomic PostgreSQL RPC `apply_payment_sync_result`
   * to prevent concurrent webhook/polling/cancellation race conditions.
   */
  async syncOrderPayment(
    orderNumber: string,
    options?: SyncOrderPaymentOptions
  ): Promise<ApiResponse<PaymentSyncResult>> {
    try {
      const cleanOrderNumber = decodeURIComponent(orderNumber).trim()
      const supabase = createAdminClient()

      // 1. Fetch Order from Database
      const { data: order, error: orderError } = await supabase
        .from('orders')
        .select('id, order_number, user_id, status, total_amount, order_shipping(country_code)')
        .eq('order_number', cleanOrderNumber)
        .maybeSingle()

      if (orderError || !order) {
        return fail(ApiErrorCode.NOT_FOUND, 'Pesanan tidak ditemukan di database')
      }

      // 2. Setup DOKU API Credentials
      const clientId = (process.env.DOKU_CLIENT_ID || '').trim()
      const secretKey = (process.env.DOKU_SECRET_KEY || '').trim()
      const dokuEndpoint = getDokuApiUrl()

      if (!clientId || !secretKey) {
        return fail(
          ApiErrorCode.INTERNAL_ERROR,
          'Kredensial DOKU (DOKU_CLIENT_ID / DOKU_SECRET_KEY) belum dikonfigurasi di server'
        )
      }

      // 3. Generate DOKU Signature for Status Check API
      const requestTarget = `/orders/v1/status/${cleanOrderNumber}`
      const requestId = crypto.randomUUID()
      const requestTimestamp = new Date().toISOString().slice(0, 19) + 'Z'
      const signature = generateDokuSignature({
        clientId,
        requestId,
        requestTimestamp,
        requestTarget,
        secretKey,
      })

      // 4. Call DOKU Check Status API with timeout
      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), 10000)

      let dokuResponse: Response
      try {
        dokuResponse = await fetch(`${dokuEndpoint}${requestTarget}`, {
          method: 'GET',
          headers: {
            'Client-Id': clientId,
            'Request-Id': requestId,
            'Request-Timestamp': requestTimestamp,
            Signature: signature,
          },
          signal: controller.signal,
        })
      } catch (fetchErr: unknown) {
        clearTimeout(timeoutId)
        safeLogError('Error contacting DOKU Check Status API:', fetchErr)
        return fail(
          ApiErrorCode.INTERNAL_ERROR,
          'Gagal menghubungi gateway DOKU. Silakan coba beberapa saat lagi.'
        )
      }
      clearTimeout(timeoutId)

      const resText = await dokuResponse.text()
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let dokuData: any = {}
      try {
        dokuData = JSON.parse(resText)
      } catch {
        dokuData = { raw: resText }
      }

      if (!dokuResponse.ok) {
        safeLogError('DOKU_STATUS_CHECK_ERROR', new Error(JSON.stringify(dokuData)))
        return fail(
          ApiErrorCode.VALIDATION_ERROR,
          `Gateway DOKU (${dokuResponse.status}): ${
            dokuData?.error?.message || dokuData?.message || 'Gagal mengecek status pembayaran'
          }`
        )
      }

      const transactionStatus = String(dokuData.transaction?.status || 'UNKNOWN').toUpperCase()
      const dokuOrderStatus = String(dokuData.order?.status || 'UNKNOWN').toUpperCase()
      const dokuAmount =
        dokuData.order?.amount !== null && dokuData.order?.amount !== undefined
          ? Number(dokuData.order.amount)
          : null

      // 5. Fail-closed amount verification before calling atomic RPC
      if (transactionStatus === 'SUCCESS') {
        if (
          dokuAmount === null ||
          !Number.isFinite(dokuAmount) ||
          Math.abs(dokuAmount - Number(order.total_amount)) > 1
        ) {
          safeLogError(
            'DOKU_AMOUNT_MISMATCH',
            new Error(
              `Order ${cleanOrderNumber} expected ${order.total_amount}, got ${String(dokuAmount)}`
            )
          )
          return fail(
            ApiErrorCode.VALIDATION_ERROR,
            'Nominal pembayaran dari DOKU kosong atau tidak sesuai dengan total pesanan'
          )
        }
      }

      const paidDate =
        dokuData.transaction?.date ||
        dokuData.qris_payment?.date ||
        dokuData.virtual_account_payment?.date ||
        new Date().toISOString()

      // 6. Apply state transition atomically inside PostgreSQL (FOR UPDATE lock)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: rpcRaw, error: rpcError } = await (supabase.rpc as any)(
        'apply_payment_sync_result',
        {
          p_order_number: cleanOrderNumber,
          p_transaction_status: transactionStatus,
          p_doku_order_status: dokuOrderStatus,
          p_paid_amount: dokuAmount,
          p_paid_at: transactionStatus === 'SUCCESS' ? paidDate : null,
          p_raw_payload: dokuData,
          p_source: options?.source || (options?.requestId ? 'WEBHOOK' : 'SYNC'),
          p_request_id: options?.requestId || null,
        }
      )

      if (rpcError) {
        safeLogError('APPLY_PAYMENT_SYNC_RPC_ERROR', rpcError)
        return fail(ApiErrorCode.INTERNAL_ERROR, 'Gagal menyinkronkan status pembayaran di database')
      }

      const rpcData = (rpcRaw || {}) as ApplyPaymentSyncRpcData
      if (!rpcData.success) {
        return fail(
          rpcData.code === 'AMOUNT_MISMATCH'
            ? ApiErrorCode.VALIDATION_ERROR
            : ApiErrorCode.INTERNAL_ERROR,
          rpcData.message || 'Gagal memperbarui status pembayaran'
        )
      }

      // 7. Trigger invoice generation ONLY when RPC confirms the first transition to processing
      if (rpcData.should_generate_invoice) {
        try {
          await supabase.functions.invoke('generate-invoice', {
            body: { order_number: cleanOrderNumber },
          })
        } catch (invErr) {
          safeLogError('INVOICE_GENERATION_ERROR', invErr)
        }
      }

      let message = 'Status pembayaran: Belum dibayar'
      if (rpcData.is_anomaly) {
        message = `PERHATIAN: Pembayaran tercatat SUKSES (LUNAS) di DOKU (${paidDate}), tetapi pesanan ini berstatus DIBATALKAN di sistem. Segera lakukan pemulihan pesanan atau refund manual.`
      } else if (transactionStatus === 'SUCCESS') {
        message = 'Pembayaran terverifikasi! Pesanan siap diproses.'
      } else if (transactionStatus === 'FAILED') {
        message = 'Pembayaran gagal di gateway DOKU.'
      } else if (transactionStatus === 'EXPIRED' || dokuOrderStatus === 'ORDER_EXPIRED') {
        message = 'Sesi pembayaran telah kedaluwarsa.'
      }

      return ok({
        order_number: cleanOrderNumber,
        order_status: rpcData.order_status || order.status,
        payment_status: rpcData.payment_status || 'pending',
        transaction_status: transactionStatus,
        paid_at: rpcData.paid_at ?? null,
        message,
      })
    } catch (err: unknown) {
      safeLogError('Unexpected error during payment sync:', err)
      return fail(
        ApiErrorCode.INTERNAL_ERROR,
        'Terjadi kesalahan saat menyinkronkan status pembayaran'
      )
    }
  }
}

export const paymentSyncService = new PaymentSyncService()
