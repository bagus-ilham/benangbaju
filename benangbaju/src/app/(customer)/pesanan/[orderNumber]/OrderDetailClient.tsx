'use client'

import React, { useState, useEffect, useRef, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { useAuthStore } from '@/modules/users/stores/authStore'
import { useOrderDetail } from '@/modules/orders/hooks/useOrders'
import { getOrderReturnRequestAction } from '@/modules/orders/actions'
import { useSubmitReview } from '@/modules/reviews/hooks/useReviews'
import { AuthLoading } from '@/shared/components/AuthLoading'
import {
  Button,
  PageHero,
  PageContainer,
  EmptyState,
  Modal,
  HandDrawnIcon,
  SmartLink as Link,
} from '@/shared/components'
import { OrderTrackingSection } from './components/OrderTrackingSection'
import { OrderReturnTrackingSection } from './components/OrderReturnTrackingSection'
import { OrderPaymentSection } from './components/OrderPaymentSection'
import { OrderItemsList } from './components/OrderItemsList'
import { OrderReviewModal } from './components/OrderReviewModal'
import { OrderShippingSection } from './components/OrderShippingSection'
import { useOrderPaymentPolling } from './hooks/useOrderPaymentPolling'
import { useOrderActions } from './hooks/useOrderActions'
import { useSiteSettings } from '@/shared/hooks/useSiteSettings'
import { useMarket } from '@/shared/stores/marketStore'
import { formatDateWithTimezone } from '@/lib/utils'
import { trackPurchase } from '@/lib/analytics'

interface OrderDetailPageProps {
  params: {
    orderNumber: string
  }
}

function OrderDetailContent({ params }: OrderDetailPageProps): React.JSX.Element | null {
  const { orderNumber } = params
  const router = useRouter()
  const searchParams = useSearchParams()
  const { user, isAuthenticated, isLoading: authLoading } = useAuthStore()
  const market = useMarket()
  const isMY = market === 'MY'
  const { myrExchangeRate: siteMyrRate } = useSiteSettings()

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [selectedReviewItem, setSelectedReviewItem] = useState<any | null>(null)
  const [formattedDate, setFormattedDate] = useState('')
  const hasTrackedPurchase = useRef(false)

  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      router.push(`/masuk?redirect=${encodeURIComponent(`/pesanan/${orderNumber}`)}`)
    }
  }, [authLoading, isAuthenticated, orderNumber, router])

  const {
    data: orderResponse,
    isLoading: orderLoading,
    refetch,
  } = useOrderDetail(orderNumber, user?.id)
  const order = orderResponse?.data

  const snapRate = order?.exchange_rate_at_order
  const myrExchangeRate = snapRate && Number(snapRate) > 0 ? Number(snapRate) : siteMyrRate

  const { data: returnRequest } = useQuery({
    queryKey: ['order-return-request', order?.id],
    queryFn: async () => {
      const res = await getOrderReturnRequestAction(order!.id)
      return res.success ? res.data : null
    },
    enabled: !!order?.id,
  })

  useEffect(() => {
    if (order?.created_at) {
      const countryCode = order.order_shipping?.country_code || 'ID'
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setFormattedDate(formatDateWithTimezone(order.created_at, countryCode))
    }
  }, [order?.created_at, order?.order_shipping?.country_code])

  useEffect(() => {
    if (
      order &&
      (order.status === 'processing' || order.status === 'completed') &&
      !hasTrackedPurchase.current
    ) {
      hasTrackedPurchase.current = true
      trackPurchase({
        orderNumber: order.order_number,
        totalAmount: Number(order.total_amount),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        items: (order.order_items || []).map((item: any) => ({
          id: item.variant_id || item.id,
          name: item.product_name,
          price: Number(item.price),
          quantity: item.quantity,
          variant: item.variant_name,
        })),
      })
    }
  }, [order])

  const submitReviewMutation = useSubmitReview()

  const {
    isVerifyingPayment,
    isGeneratingToken,
    isCheckingPayment,
    handleManualCheckStatus,
    handlePayOrder,
  } = useOrderPaymentPolling({ orderNumber, order, isMY, refetch })

  const {
    isInvoiceLoading,
    isReordering,
    cancelConfirmOpen,
    setCancelConfirmOpen,
    receiptConfirmOpen,
    setReceiptConfirmOpen,
    isCancelling,
    isConfirming,
    handleReorder,
    executeCancelOrder,
    executeConfirmDelivery,
    handleDownloadInvoice,
  } = useOrderActions({ order, isMY, refetch })

  if (authLoading || orderLoading) {
    return <AuthLoading message={isMY ? 'Loading order...' : 'Memuat pesanan...'} />
  }

  if (!isAuthenticated) {
    return null
  }

  if (!order) {
    return (
      <div className="bg-brand-cream min-h-screen">
        <PageHero
          eyebrow={isMY ? 'Orders' : 'Pesanan'}
          title={isMY ? 'Order Details' : 'Detail Pesanan'}
          variant="cream"
        />
        <PageContainer size="md" className="pt-12 pb-20 md:pb-24 page-content">
          <EmptyState
            handDrawnIcon="alert-triangle"
            title={isMY ? 'Order Not Found' : 'Pesanan Tidak Ditemukan'}
            description={
              isMY
                ? 'The link is invalid or the order data has been removed.'
                : 'Tautan tidak valid atau data telah dihapus.'
            }
            action={{
              label: isMY ? 'Back to My Orders' : 'Kembali ke Daftar Pesanan',
              href: '/pesanan',
            }}
          />
        </PageContainer>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-brand-cream font-sans">
      <PageHero
        eyebrow={isMY ? 'My Orders' : 'Pesanan Saya'}
        title={isMY ? 'Order Details' : 'Detail Pesanan'}
        subtitle={`No. ${order.order_number} · ${formattedDate || '...'}`}
      >
        <div className="flex flex-wrap items-center gap-4 mt-2">
          <Link
            href="/pesanan"
            className="inline-flex items-center text-[10px] uppercase tracking-wider font-bold text-neutral-600 hover:text-brand-plum transition"
          >
            <HandDrawnIcon name="arrow-left" className="w-3.5 h-3.5 mr-1" />{' '}
            {isMY ? 'Back' : 'Kembali'}
          </Link>
          {order.status !== 'pending_payment' && order.status !== 'cancelled' && (
            <div className="flex items-center space-x-2">
              <Button
                onClick={handleDownloadInvoice}
                variant="outline"
                isLoading={isInvoiceLoading}
                className="flex items-center text-[10px] uppercase tracking-wider font-bold py-2 px-4"
              >
                <HandDrawnIcon name="download" className="h-3.5 w-3.5 mr-2" />{' '}
                {isMY ? 'Download Invoice' : 'Unduh Invoice'}
              </Button>
              <Button
                onClick={handleReorder}
                variant="accent"
                className="flex items-center text-[10px] uppercase tracking-wider font-bold py-2 px-4"
              >
                <HandDrawnIcon name="refresh" className="h-3.5 w-3.5 mr-1.5" />{' '}
                {isMY ? 'Re-order' : 'Beli Lagi'}
              </Button>
            </div>
          )}
        </div>
      </PageHero>

      <PageContainer size="lg" className="pt-10 pb-20 md:pb-24 page-content space-y-8">
        {searchParams.get('return_submitted') === '1' && (
          <div className="p-4 bg-emerald-50 border border-emerald-300 text-emerald-800 rounded-2xl flex items-center justify-between text-xs font-semibold shadow-xs">
            <div className="flex items-center space-x-2">
              <HandDrawnIcon name="check-circle" className="h-5 w-5 text-emerald-600 shrink-0" />
              <span>
                {isMY
                  ? 'Return request submitted! Our team is reviewing your request.'
                  : 'Pengajuan retur berhasil dikirim! Tim kami sedang meninjau pengajuan Anda.'}
              </span>
            </div>
          </div>
        )}

        <OrderTrackingSection status={order.status} cancelReason={order.cancel_reason} />

        <OrderReturnTrackingSection returnRequest={returnRequest} orderNumber={order.order_number} />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <OrderShippingSection orderShipping={order.order_shipping} notes={order.notes} />

          <OrderPaymentSection
            order={order}
            returnRequest={returnRequest}
            isVerifyingPayment={isVerifyingPayment}
            isGeneratingToken={isGeneratingToken}
            isCheckingPayment={isCheckingPayment}
            isReordering={isReordering}
            onPayOrder={handlePayOrder}
            onCheckStatus={handleManualCheckStatus}
            onCancelOrder={() => setCancelConfirmOpen(true)}
            onConfirmDelivery={() => setReceiptConfirmOpen(true)}
            onReorder={handleReorder}
            myrExchangeRate={myrExchangeRate}
          />
        </div>

        <OrderItemsList order={order} onOpenReviewModal={(item) => setSelectedReviewItem(item)} />
      </PageContainer>

      <Modal
        isOpen={cancelConfirmOpen}
        onClose={() => setCancelConfirmOpen(false)}
        title={isMY ? 'Cancel Order' : 'Batalkan Pesanan'}
        size="sm"
      >
        <div className="space-y-6">
          <p className="text-sm text-neutral-600">
            {isMY
              ? 'Are you sure you want to cancel this order? This action cannot be undone.'
              : 'Apakah Anda yakin ingin membatalkan pesanan ini? Tindakan ini tidak dapat dibatalkan.'}
          </p>
          <div className="flex gap-3">
            <Button
              onClick={() => setCancelConfirmOpen(false)}
              variant="outline"
              className="flex-1 py-3 text-xs uppercase tracking-widest font-semibold border-neutral-300 text-neutral-700 hover:bg-neutral-50"
            >
              {isMY ? 'Back' : 'Kembali'}
            </Button>
            <Button
              onClick={executeCancelOrder}
              isLoading={isCancelling}
              disabled={isCancelling}
              className="flex-1 py-3 text-xs uppercase tracking-widest font-semibold bg-red-600 border-red-600 text-white hover:bg-red-700 hover:border-red-700"
            >
              {isMY ? 'Cancel' : 'Batalkan'}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={receiptConfirmOpen}
        onClose={() => setReceiptConfirmOpen(false)}
        title={isMY ? 'Complete Order' : 'Selesaikan Pesanan'}
        size="sm"
      >
        <div className="space-y-6">
          <p className="text-sm text-neutral-600">
            {isMY
              ? 'Have you received the items for this order and would like to mark it as completed?'
              : 'Apakah Anda sudah menerima barang untuk pesanan ini dan yakin ingin menyelesaikannya?'}
          </p>
          <div className="flex gap-3">
            <Button
              onClick={() => setReceiptConfirmOpen(false)}
              variant="outline"
              className="flex-1 py-3 text-xs uppercase tracking-widest font-semibold border-neutral-300 text-neutral-700 hover:bg-neutral-50"
            >
              {isMY ? 'Back' : 'Kembali'}
            </Button>
            <Button
              onClick={executeConfirmDelivery}
              isLoading={isConfirming}
              disabled={isConfirming}
              className="flex-1 py-3 text-xs uppercase tracking-widest font-semibold"
            >
              {isMY ? 'Confirm' : 'Konfirmasi'}
            </Button>
          </div>
        </div>
      </Modal>

      <OrderReviewModal
        selectedReviewItem={selectedReviewItem}
        onClose={() => setSelectedReviewItem(null)}
        user={user}
        submitReviewMutation={submitReviewMutation}
        refetch={refetch}
      />
    </div>
  )
}

export default function OrderDetailPage({ params }: OrderDetailPageProps): React.JSX.Element {
  return (
    <Suspense fallback={<AuthLoading message="Memuat pesanan..." />}>
      <OrderDetailContent params={params} />
    </Suspense>
  )
}
