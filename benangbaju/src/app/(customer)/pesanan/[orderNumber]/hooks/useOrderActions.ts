'use client'

import { useState } from 'react'
import toast from 'react-hot-toast'
import { useCancelOrder, useConfirmDelivery } from '@/modules/orders/hooks/useOrders'
import {
  getPaidOrderInvoiceAction,
  getReorderVariantsStockAction,
} from '@/modules/orders/actions'
import { useCartStore } from '@/modules/cart/stores/cartStore'
import type { Order } from '@/modules/orders/types'

interface UseOrderActionsParams {
  order: Order | null | undefined
  isMY: boolean
  refetch: () => Promise<unknown> | unknown
}

export function useOrderActions({ order, isMY, refetch }: UseOrderActionsParams) {
  const cancelMutation = useCancelOrder()
  const confirmMutation = useConfirmDelivery()
  const addItem = useCartStore((state) => state.addItem)
  const setCartDrawerOpen = useCartStore((state) => state.setCartDrawerOpen)

  const [isInvoiceLoading, setIsInvoiceLoading] = useState(false)
  const [isReordering, setIsReordering] = useState(false)
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false)
  const [receiptConfirmOpen, setReceiptConfirmOpen] = useState(false)

  const handleReorder = async () => {
    if (!order || !order.order_items || order.order_items.length === 0 || isReordering) return
    setIsReordering(true)
    try {
      toast.loading(
        isMY ? 'Processing reorder...' : 'Memproses pembatalan & pemesanan ulang...',
        { id: 'reorder' }
      )

      if (order.status === 'pending_payment') {
        try {
          await cancelMutation.mutateAsync({
            orderId: order.id,
            reason: 'Sesi pembayaran kedaluwarsa (Dipesan ulang oleh customer)',
          })
          await refetch()
        } catch (cancelErr) {
          console.warn('Could not auto-cancel pending order during reorder:', cancelErr)
        }
      }

      const variantIds = order.order_items.map((i) => i.variant_id).filter(Boolean) as string[]
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const variantsMap = new Map<string, any>()
      if (variantIds.length > 0) {
        const res = await getReorderVariantsStockAction(variantIds)
        if (res.success && Array.isArray(res.data)) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          res.data.forEach((v: any) => variantsMap.set(v.id, v))
        }
      }

      let addedCount = 0
      const outOfStockNames: string[] = []
      const isMalaysiaOrder =
        isMY || order.country_code === 'MY' || order.order_shipping?.country_code === 'MY'

      for (const item of order.order_items) {
        if (!item.variant_id) continue
        const freshVariant = variantsMap.get(item.variant_id)
        if (!freshVariant || !freshVariant.is_active || freshVariant.products?.is_active === false) {
          outOfStockNames.push(item.product_name || 'Produk')
          continue
        }

        const freshStock = isMalaysiaOrder
          ? Number(freshVariant.stock_my) || 0
          : Number(freshVariant.stock) || 0
        if (
          freshStock <= 0 ||
          (isMalaysiaOrder && (!freshVariant.price_myr || Number(freshVariant.price_myr) <= 0))
        ) {
          outOfStockNames.push(item.product_name || 'Produk')
          continue
        }

        const images = Array.isArray(freshVariant.products?.product_images)
          ? freshVariant.products.product_images
          : []
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const primaryImg = images.find((img: any) => img.is_primary) || images[0]

        const qtyToAdd = Math.min(item.quantity || 1, freshStock)

        await addItem(
          {
            variantId: freshVariant.id,
            productName: freshVariant.products?.name || item.product_name || 'Produk',
            variantName: freshVariant.name || item.variant_name || 'Default',
            name: `${freshVariant.products?.name || item.product_name || 'Produk'} - ${freshVariant.name || ''}`,
            sku: freshVariant.sku || item.sku || '',
            price: Number(freshVariant.price),
            comparePrice: freshVariant.compare_price ? Number(freshVariant.compare_price) : null,
            priceMyr: freshVariant.price_myr != null ? Number(freshVariant.price_myr) : null,
            comparePriceMyr:
              freshVariant.compare_price_myr != null
                ? Number(freshVariant.compare_price_myr)
                : null,
            imageUrl: primaryImg ? primaryImg.url : null,
            slug: freshVariant.products?.slug || '',
            stock: Number(freshVariant.stock) || 0,
            stockMy: Number(freshVariant.stock_my) || 0,
          },
          qtyToAdd
        )
        addedCount++
      }

      if (outOfStockNames.length > 0) {
        toast.error(
          isMY
            ? `Some items could not be added (out of stock): ${outOfStockNames.join(', ')}`
            : `Beberapa produk tidak dapat ditambahkan karena stok habis: ${outOfStockNames.join(', ')}`
        )
      }

      if (addedCount > 0) {
        toast.success(
          isMY
            ? 'Items added to your bag with updated pricing & stock!'
            : 'Produk berhasil ditambahkan ke keranjang dengan harga & stok terbaru!',
          { id: 'reorder' }
        )
        setCartDrawerOpen(true)
      } else {
        toast.error(
          isMY
            ? 'Unable to re-order: all items in this order are out of stock.'
            : 'Tidak dapat memesan ulang: semua produk dalam pesanan ini sedang habis.',
          { id: 'reorder' }
        )
      }
    } catch {
      toast.error(isMY ? 'Failed to process reorder.' : 'Gagal memproses pemesanan ulang.', {
        id: 'reorder',
      })
    } finally {
      setIsReordering(false)
    }
  }

  const executeCancelOrder = async () => {
    if (!order) return
    try {
      await cancelMutation.mutateAsync({ orderId: order.id, reason: 'Dibatalkan oleh customer' })
      toast.success(isMY ? 'Order cancelled successfully' : 'Pesanan berhasil dibatalkan')
      refetch()
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (err: any) {
      toast.error(err.message || (isMY ? 'Failed to cancel order' : 'Gagal membatalkan pesanan'))
    } finally {
      setCancelConfirmOpen(false)
    }
  }

  const executeConfirmDelivery = async () => {
    if (!order) return
    try {
      await confirmMutation.mutateAsync(order.id)
      toast.success(isMY ? 'Order marked as completed!' : 'Pesanan berhasil diselesaikan!')
      refetch()
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (err: any) {
      toast.error(
        err.message || (isMY ? 'Failed to complete order' : 'Gagal menyelesaikan pesanan')
      )
    } finally {
      setReceiptConfirmOpen(false)
    }
  }

  const handleDownloadInvoice = async () => {
    if (!order) return
    setIsInvoiceLoading(true)
    try {
      let htmlContent: string | null = null
      const isMalaysiaOrder =
        isMY || order.country_code === 'MY' || order.order_shipping?.country_code === 'MY'

      if (!isMalaysiaOrder) {
        try {
          const invoiceRes = await getPaidOrderInvoiceAction(order.order_number)
          if (invoiceRes.success && invoiceRes.data?.html) {
            htmlContent = invoiceRes.data.html
          }
        } catch {
          // Fallback to client generator below
        }
      }

      if (!htmlContent) {
        const { generateCustomerInvoiceHtml } = await import('@/lib/utils/invoice-generator')
        htmlContent = generateCustomerInvoiceHtml(order, { isBilingualMY: isMalaysiaOrder })
      }

      if (htmlContent) {
        const printWindow = window.open('', '_blank')
        if (printWindow) {
          printWindow.document.open()
          printWindow.document.write(htmlContent)
          printWindow.document.close()
        } else {
          toast.error(
            isMY
              ? 'Pop-up blocked by browser. Please allow pop-ups to print invoice.'
              : 'Pop-up terblokir browser. Harap izinkan pop-up untuk mencetak invoice.'
          )
        }
      } else {
        toast.error(isMY ? 'Failed to generate invoice' : 'Gagal menghasilkan invoice')
      }
    } catch (err) {
      console.error(err)
      toast.error(
        isMY
          ? 'An error occurred while generating invoice'
          : 'Terjadi kesalahan saat mengunduh invoice'
      )
    } finally {
      setIsInvoiceLoading(false)
    }
  }

  return {
    isInvoiceLoading,
    isReordering,
    cancelConfirmOpen,
    setCancelConfirmOpen,
    receiptConfirmOpen,
    setReceiptConfirmOpen,
    isCancelling: cancelMutation.isPending,
    isConfirming: confirmMutation.isPending,
    handleReorder,
    executeCancelOrder,
    executeConfirmDelivery,
    handleDownloadInvoice,
  }
}
