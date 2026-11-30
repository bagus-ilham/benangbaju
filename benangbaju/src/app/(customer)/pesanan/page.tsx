'use client'

import React, { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { motion } from 'framer-motion'
import { useAuthStore } from '@/modules/users/stores/authStore'
import {
  useOrdersList,
  useCancelOrder,
  useConfirmDelivery,
  useGeneratePaymentToken,
} from '@/modules/orders/hooks/useOrders'
import { lazyCancelExpiredOrdersAction } from '@/modules/orders/actions'
import {
  Button,
  AuthLoading,
  EmptyState,
  PageContainer,
  PageHero,
  Modal,
  HandDrawnIcon,
  Pagination,
} from '@/shared/components'
import { SmartLink as Link } from '@/shared/components'
import toast from 'react-hot-toast'
import { OrderCard } from './components/OrderCard'
import { useDokuCheckoutScript } from '@/shared/hooks/useDokuCheckoutScript'
import { useMarket } from '@/shared/stores/marketStore'
import { getOrderStatusLabel } from '@/lib/i18n'

const STATUS_TABS = [
  { id: 'all', label: 'Semua' },
  { id: 'pending_payment', label: 'Menunggu Pembayaran' },
  { id: 'processing', label: 'Diproses' },
  { id: 'shipped', label: 'Dikirim' },
  { id: 'completed', label: 'Selesai' },
  { id: 'cancelled', label: 'Dibatalkan' },
]

export default function PesananPage(): React.JSX.Element {
  const market = useMarket()
  const isMY = market === 'MY'
  const router = useRouter()
  const { user, isAuthenticated, isLoading: authLoading } = useAuthStore()
  const [activeTab, setActiveTab] = useState('all')
  const [page, setPage] = useState(1)
  const [cancelOrderInfo, setCancelOrderInfo] = useState<{ id: string; number: string } | null>(
    null
  )
  const [receiptOrderInfo, setReceiptOrderInfo] = useState<{ id: string; number: string } | null>(
    null
  )
  const limit = 8

  // 1. Redirect if not authenticated
  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      router.push('/masuk?redirect=/pesanan')
    }
  }, [isAuthenticated, authLoading, router])

  // 2. Trigger Lazy Cancellation of Expired Orders on Load
  useEffect(() => {
    if (user?.id) {
      lazyCancelExpiredOrdersAction().catch((err) => console.error('Lazy cancel error:', err))
    }
  }, [user])

  // 3. Fetch Orders
  const {
    data: ordersResponse,
    isLoading: ordersLoading,
    refetch,
  } = useOrdersList(user?.id || '', activeTab, page, limit)

  const orders = Array.isArray(ordersResponse?.data) ? ordersResponse.data : []
  const totalCount = ordersResponse?.pagination?.total_count || 0
  const totalPages = Math.ceil(totalCount / limit)

  const cancelMutation = useCancelOrder()
  const confirmMutation = useConfirmDelivery()
  const generatePaymentTokenMutation = useGeneratePaymentToken()

  // Load DOKU Checkout Script dynamically
  useDokuCheckoutScript()

  // Reset page when tab changes
  const handleTabChange = (tabId: string) => {
    setActiveTab(tabId)
    setPage(1)
  }

  // Handle Cancel Action
  const handleCancelOrder = (orderId: string, orderNumber: string) => {
    setCancelOrderInfo({ id: orderId, number: orderNumber })
  }

  const executeCancelOrder = async () => {
    if (!cancelOrderInfo) return
    try {
      await cancelMutation.mutateAsync({
        orderId: cancelOrderInfo.id,
        reason: 'Dibatalkan oleh customer',
      })
      toast.success('Pesanan berhasil dibatalkan')
      refetch()
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Gagal membatalkan pesanan'
      toast.error(errorMessage)
    } finally {
      setCancelOrderInfo(null)
    }
  }

  // Handle Confirm Receipt Action
  const handleConfirmDelivery = (orderId: string, orderNumber: string) => {
    setReceiptOrderInfo({ id: orderId, number: orderNumber })
  }

  const executeConfirmDelivery = async () => {
    if (!receiptOrderInfo) return
    try {
      await confirmMutation.mutateAsync(receiptOrderInfo.id)
      toast.success('Pesanan berhasil dikonfirmasi')
      refetch()
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Gagal mengkonfirmasi pesanan'
      toast.error(errorMessage)
    } finally {
      setReceiptOrderInfo(null)
    }
  }

  // Handle Pay Action (Retry Payment via DOKU)
  const handlePayOrder = async (orderNumber: string) => {
    const payWindow = typeof window !== 'undefined' ? window.open('about:blank', '_blank') : null
    try {
      toast.loading('Membuka gerbang pembayaran...', { id: 'payment-loading' })
      const { redirect_url } = await generatePaymentTokenMutation.mutateAsync(orderNumber)
      toast.dismiss('payment-loading')

      if (redirect_url) {
        if (payWindow) {
          payWindow.location.href = redirect_url
        } else {
          window.open(redirect_url, '_blank')
        }
      } else {
        if (payWindow) payWindow.close()
        toast.error('Gagal memuat pembayaran. Coba lagi.')
      }
    } catch {
      if (payWindow) payWindow.close()
      toast.dismiss('payment-loading')
      toast.error('Gagal memproses pembayaran')
    }
  }

  if (authLoading || !isAuthenticated) {
    return <AuthLoading message="Memuat riwayat..." />
  }

  return (
    <div className="min-h-screen bg-brand-cream font-sans">
      <PageHero
        eyebrow="Akun Saya"
        title="Riwayat Pesanan"
        subtitle="Lacak pengiriman dan riwayat pembelian produk Anda."
      />
      <PageContainer size="lg" className="pt-10 pb-20 md:pb-24 page-content">
        {/* Navigation Breadcrumb */}
        <div className="mb-8 flex items-center space-x-2 text-xs uppercase tracking-wider text-neutral-600">
          <Link href="/akun" className="hover:text-brand-plum transition font-sans font-bold">
            Akun Saya
          </Link>
          <span>/</span>
          <span className="text-brand-plum font-bold">Pesanan Saya</span>
        </div>

        {/* Sliding Pill Tab Filter */}
        <div className="flex overflow-x-auto scrollbar-none mb-8 -mx-4 px-4 sm:mx-0 sm:px-0">
          <div className="inline-flex items-center gap-1 p-1.5 bg-brand-card border border-brand-plum/12 rounded-2xl shadow-2xs">
            {STATUS_TABS.map((tab) => {
              const isTabActive = activeTab === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleTabChange(tab.id)}
                  className={`relative py-2 px-4 text-[11px] font-sans uppercase tracking-wider whitespace-nowrap rounded-xl transition-colors duration-200 cursor-pointer z-10 ${
                    isTabActive
                      ? 'text-brand-cream font-bold'
                      : 'text-neutral-600 hover:text-brand-plum font-semibold'
                  }`}
                >
                  {isTabActive && (
                    <motion.span
                      layoutId="orders-status-tab"
                      className="absolute inset-0 bg-brand-plum rounded-xl -z-10 shadow-xs"
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                    />
                  )}
                  <span>
                    {tab.id === 'all'
                      ? isMY
                        ? 'All'
                        : 'Semua'
                      : getOrderStatusLabel(tab.id, isMY)}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Orders Listing */}
        {ordersLoading ? (
          <div className="space-y-4">
            <div className="h-44 skeleton-shimmer border border-neutral-200 rounded-2xl" />
            <div className="h-44 skeleton-shimmer border border-neutral-200 rounded-2xl" />
          </div>
        ) : orders.length > 0 ? (
          <div className="space-y-6">
            {orders.map((order, index) => (
              <OrderCard
                key={order.id}
                order={order}
                index={index}
                onCancelOrder={handleCancelOrder}
                onPayOrder={handlePayOrder}
                onConfirmDelivery={handleConfirmDelivery}
              />
            ))}

            {/* Pagination Controls */}
            {totalPages > 1 && (
              <div className="pt-4 flex justify-center">
                <Pagination
                  currentPage={page}
                  totalPages={totalPages}
                  onPageChange={(p) => setPage(p)}
                />
              </div>
            )}
          </div>
        ) : (
          <EmptyState
            handDrawnIcon="clipboard-list"
            title={isMY ? 'No Orders Yet' : 'Belum Ada Pesanan'}
            description={isMY ? 'No orders found with this status.' : 'Belum ada pesanan dengan status ini.'}
            action={{ label: isMY ? 'Shop Now' : 'Belanja Sekarang', href: '/produk' }}
          />
        )}

        <div className="mt-12 pt-6 border-t border-neutral-100">
          <Link
            href="/akun"
            className="inline-flex items-center text-xs uppercase tracking-wider font-semibold text-neutral-600 hover:text-brand-blue-text transition-colors duration-200"
          >
            <HandDrawnIcon name="arrow-left" className="w-3.5 h-3.5 mr-2" /> {isMY ? 'Back to Account' : 'Kembali ke Akun'}
          </Link>
        </div>
      </PageContainer>

      {/* Modal Konfirmasi Batal */}
      <Modal
        isOpen={cancelOrderInfo !== null}
        onClose={() => setCancelOrderInfo(null)}
        title={isMY ? 'Cancel Order' : 'Batalkan Pesanan'}
        size="sm"
      >
        <div className="space-y-6">
          <p className="text-sm text-neutral-600">
            {isMY ? `Are you sure you want to cancel order ${cancelOrderInfo?.number}? This action cannot be undone.` : `Apakah Anda yakin ingin membatalkan pesanan ${cancelOrderInfo?.number}? Tindakan ini tidak dapat dibatalkan.`}
          </p>
          <div className="flex gap-3">
            <Button
              onClick={() => setCancelOrderInfo(null)}
              variant="outline"
              className="flex-1 py-3 text-xs uppercase tracking-widest font-semibold border-neutral-300 text-neutral-700 hover:bg-neutral-50"
            >
              Kembali
            </Button>
            <Button
              onClick={executeCancelOrder}
              isLoading={cancelMutation.isPending}
              disabled={cancelMutation.isPending}
              className="flex-1 py-3 text-xs uppercase tracking-widest font-semibold bg-red-600 border-red-600 text-white hover:bg-red-700 hover:border-red-700"
            >
              Batalkan
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal Konfirmasi Penerimaan */}
      <Modal
        isOpen={receiptOrderInfo !== null}
        onClose={() => setReceiptOrderInfo(null)}
        title={isMY ? 'Complete Order' : 'Selesaikan Pesanan'}
        size="sm"
      >
        <div className="space-y-6">
          <p className="text-sm text-neutral-600">
            {isMY ? `Have you received your package for order ${receiptOrderInfo?.number} and would like to mark it as completed?` : `Apakah Anda sudah menerima barang untuk pesanan ${receiptOrderInfo?.number} dan yakin ingin menyelesaikannya?`}
          </p>
          <div className="flex gap-3">
            <Button
              onClick={() => setReceiptOrderInfo(null)}
              variant="outline"
              className="flex-1 py-3 text-xs uppercase tracking-widest font-semibold border-neutral-300 text-neutral-700 hover:bg-neutral-50"
            >
              Kembali
            </Button>
            <Button
              onClick={executeConfirmDelivery}
              isLoading={confirmMutation.isPending}
              disabled={confirmMutation.isPending}
              className="flex-1 py-3 text-xs uppercase tracking-widest font-semibold"
            >
              Konfirmasi
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
