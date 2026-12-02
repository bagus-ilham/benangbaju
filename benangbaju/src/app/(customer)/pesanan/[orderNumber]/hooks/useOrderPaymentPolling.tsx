'use client'

import React, { useState, useEffect, useCallback, useRef } from 'react'
import { useSearchParams } from 'next/navigation'
import toast from 'react-hot-toast'
import {
  useGeneratePaymentToken,
  useCheckPaymentStatus,
} from '@/modules/orders/hooks/useOrders'
import { useDokuCheckoutScript } from '@/shared/hooks/useDokuCheckoutScript'
import type { Order } from '@/modules/orders/types'

interface UseOrderPaymentPollingParams {
  orderNumber: string
  order: Order | null | undefined
  isMY: boolean
  refetch: () => Promise<unknown> | unknown
}

export function useOrderPaymentPolling({
  orderNumber,
  order,
  isMY,
  refetch,
}: UseOrderPaymentPollingParams) {
  const searchParams = useSearchParams()
  const generatePaymentTokenMutation = useGeneratePaymentToken()
  const checkPaymentMutation = useCheckPaymentStatus()

  const [isVerifyingPayment, setIsVerifyingPayment] = useState(
    () => searchParams.get('verifying') === '1'
  )
  const verifyTimeoutsRef = useRef<NodeJS.Timeout[]>([])
  const hasTriggeredVerification = useRef(false)
  const lastFocusSyncRef = useRef<number>(0)

  const checkPaymentMutationRef = useRef(checkPaymentMutation)
  useEffect(() => {
    checkPaymentMutationRef.current = checkPaymentMutation
  }, [checkPaymentMutation])

  useDokuCheckoutScript()

  const clearPendingVerificationTimeouts = useCallback(() => {
    verifyTimeoutsRef.current.forEach(clearTimeout)
    verifyTimeoutsRef.current = []
  }, [])

  const startPaymentVerification = useCallback(() => {
    if (verifyTimeoutsRef.current.length > 0) return

    setIsVerifyingPayment(true)

    const doCheck = async (attempt: number) => {
      try {
        const result = await checkPaymentMutationRef.current.mutateAsync(orderNumber)
        if (result.order_status && result.order_status !== 'pending_payment') {
          setIsVerifyingPayment(false)
          refetch()
          if (result.order_status === 'processing' || result.order_status === 'completed') {
            toast.success(
              isMY
                ? 'Payment verified! Your order status has been updated.'
                : 'Pembayaran terverifikasi! Status pesanan diperbarui.'
            )
          } else if (result.order_status === 'cancelled' || result.order_status === 'expired') {
            toast(
              isMY
                ? 'Payment session has expired or the order was cancelled.'
                : 'Sesi pembayaran telah kedaluwarsa atau pesanan dibatalkan.',
              { icon: '⚠️' }
            )
          }
          return true
        }
      } catch (err) {
        console.error(`Error checking payment status on attempt ${attempt}:`, err)
      }
      refetch()
      return false
    }

    // Schedule 7 attempts across 3 minutes: 5s, 15s, 30s, 60s, 90s, 120s, 180s
    const delays = [5000, 15000, 30000, 60000, 90000, 120000, 180000]

    delays.forEach((delay, index) => {
      const timeoutId = setTimeout(async () => {
        const done = await doCheck(index + 1)
        if (done) {
          clearPendingVerificationTimeouts()
        } else if (index === delays.length - 1) {
          setIsVerifyingPayment(false)
          toast(
            isMY
              ? 'Automatic verification finished. Please use the manual check button if status has not updated.'
              : 'Verifikasi otomatis selesai. Jika pembayaran belum terupdate, silakan gunakan tombol cek manual.',
            { icon: 'ℹ️' }
          )
        }
      }, delay)
      verifyTimeoutsRef.current.push(timeoutId)
    })
  }, [orderNumber, refetch, isMY, clearPendingVerificationTimeouts])

  // Auto-sync payment status when customer returns from DOKU / banking / e-wallet app
  useEffect(() => {
    if (!order || order.status !== 'pending_payment') return

    const checkOnReturn = async () => {
      if (document.visibilityState && document.visibilityState !== 'visible') return
      const now = Date.now()
      if (now - lastFocusSyncRef.current < 10_000) return
      lastFocusSyncRef.current = now

      try {
        const result = await checkPaymentMutationRef.current.mutateAsync(orderNumber)
        if (result.order_status && result.order_status !== 'pending_payment') {
          clearPendingVerificationTimeouts()
          setIsVerifyingPayment(false)
          refetch()
          if (result.order_status === 'processing' || result.order_status === 'completed') {
            toast.success(
              isMY
                ? 'Payment verified! Your order status has been updated.'
                : 'Pembayaran terverifikasi! Status pesanan diperbarui.'
            )
          }
        }
      } catch {
        // Silent best-effort check on tab return
      }
    }

    window.addEventListener('focus', checkOnReturn)
    document.addEventListener('visibilitychange', checkOnReturn)
    return () => {
      window.removeEventListener('focus', checkOnReturn)
      document.removeEventListener('visibilitychange', checkOnReturn)
    }
  }, [order, orderNumber, refetch, isMY, clearPendingVerificationTimeouts])

  // Trigger verification and auto payment launch if page is loaded right after checkout
  useEffect(() => {
    const isAutoPay = searchParams.get('autoPay') === '1'
    const isVerifying = searchParams.get('verifying') === '1'

    if ((isAutoPay || isVerifying) && !hasTriggeredVerification.current && order) {
      hasTriggeredVerification.current = true

      const url = new URL(window.location.href)
      let needsReplace = false
      if (url.searchParams.has('verifying')) {
        url.searchParams.delete('verifying')
        needsReplace = true
      }
      if (url.searchParams.has('autoPay')) {
        url.searchParams.delete('autoPay')
        needsReplace = true
      }
      if (needsReplace) {
        window.history.replaceState({}, '', url.pathname + url.search)
      }

      startPaymentVerification()

      if (isAutoPay && order.status === 'pending_payment') {
        generatePaymentTokenMutation
          .mutateAsync(order.order_number)
          .then((res) => {
            const redirectUrl = res?.redirect_url
            if (redirectUrl) {
              const popup = window.open(redirectUrl, '_blank')
              if (!popup) {
                toast(
                  (t) => (
                    <div className="flex flex-col gap-2">
                      <span className="font-semibold text-xs text-brand-plum">
                        {isMY ? 'Payment Instructions Ready' : 'Instruksi Pembayaran Siap'}
                      </span>
                      <a
                        href={redirectUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => toast.dismiss(t.id)}
                        className="px-3 py-1.5 bg-brand-gold text-brand-plum text-xs font-bold rounded-lg text-center shadow-xs hover:bg-brand-gold-hover"
                      >
                        {isMY ? 'Open Payment Page' : 'Buka Halaman Pembayaran'}
                      </a>
                    </div>
                  ),
                  { duration: 10000, icon: '💳' }
                )
              }
            }
          })
          .catch((err) => {
            console.error('Error auto-generating payment token:', err)
          })
      }
    }
  }, [searchParams, order, startPaymentVerification, generatePaymentTokenMutation, isMY])

  useEffect(() => {
    return () => {
      clearPendingVerificationTimeouts()
    }
  }, [clearPendingVerificationTimeouts])

  const handleManualCheckStatus = async () => {
    try {
      toast.loading(isMY ? 'Checking payment status...' : 'Mengecek status pembayaran...', {
        id: 'manual-check',
      })
      const result = await checkPaymentMutation.mutateAsync(orderNumber)
      toast.dismiss('manual-check')

      if (result.order_status) {
        if (result.order_status === 'processing' || result.order_status === 'completed') {
          toast.success(
            isMY
              ? 'Payment verified! Your order status has been updated.'
              : 'Pembayaran terverifikasi! Status pesanan diperbarui.'
          )
        } else if (result.order_status === 'cancelled' || result.order_status === 'expired') {
          toast(
            isMY
              ? 'Payment session has expired or the order was cancelled.'
              : 'Sesi pembayaran telah kedaluwarsa atau pesanan dibatalkan.',
            { icon: '⚠️' }
          )
        } else {
          toast(
            isMY
              ? 'Payment has not been received yet. Please try again shortly.'
              : 'Pembayaran belum diterima/diproses. Silakan coba sesaat lagi.',
            { icon: 'ℹ️' }
          )
        }
      }
      refetch()
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (err: any) {
      toast.dismiss('manual-check')
      toast.error(
        err.message ||
          (isMY ? 'Failed to verify payment status' : 'Gagal memverifikasi status pembayaran')
      )
    }
  }

  const handlePayOrder = async () => {
    if (!order) return
    const payWindow = typeof window !== 'undefined' ? window.open('about:blank', '_blank') : null
    try {
      toast.loading(isMY ? 'Opening payment gateway...' : 'Membuka gerbang pembayaran...', {
        id: 'payment-loading',
      })
      const { redirect_url } = await generatePaymentTokenMutation.mutateAsync(order.order_number)
      toast.dismiss('payment-loading')

      if (redirect_url) {
        startPaymentVerification()
        if (payWindow) {
          payWindow.location.href = redirect_url
        } else {
          window.open(redirect_url, '_blank')
        }
      } else {
        if (payWindow) payWindow.close()
        toast.error(isMY ? 'Failed to load payment. Please try again.' : 'Gagal memuat pembayaran. Coba lagi.')
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (err: any) {
      if (payWindow) payWindow.close()
      toast.dismiss('payment-loading')
      toast.error(err.message || (isMY ? 'Failed to process payment' : 'Gagal memproses pembayaran'))
    }
  }

  return {
    isVerifyingPayment,
    isGeneratingToken: generatePaymentTokenMutation.isPending,
    isCheckingPayment: checkPaymentMutation.isPending,
    handleManualCheckStatus,
    handlePayOrder,
  }
}
