import React from 'react'
import { motion } from 'framer-motion'
import { Button, SmartLink as Link, OrderStatusBadge } from '@/shared/components'
import { formatIDR, formatApproxMYR, formatMYR, formatDateWithTimezone } from '@/lib/utils'
import { useMarket } from '@/shared/stores/marketStore'
import { useSiteSettings } from '@/shared/hooks/useSiteSettings'

interface OrderItem {
  id: string
  product_name: string
  variant_name: string
  quantity: number
  price: number
  subtotal: number
  unit_price_myr?: number | null
}

interface Order {
  id: string
  order_number: string
  status: string
  created_at: string
  total_amount: number
  country_code?: string | null
  exchange_rate_at_order?: number | null
  markup_percent_at_order?: number | null
  total_myr?: number | null
  order_items: OrderItem[]
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  order_shipping?: any
}

interface OrderCardProps {
  order: Order
  index: number
  onCancelOrder: (id: string, number: string) => void
  onPayOrder: (number: string) => void
  onConfirmDelivery: (id: string, number: string) => void
}

export function OrderCard({
  order,
  index,
  onCancelOrder,
  onPayOrder,
  onConfirmDelivery,
}: OrderCardProps): React.JSX.Element {
  const market = useMarket()
  const shipping = Array.isArray(order.order_shipping)
    ? order.order_shipping[0]
    : order.order_shipping
  const countryCode = order.country_code || shipping?.country_code
  const isMalaysiaOrder = countryCode === 'MY'
  const isMY = market === 'MY' || isMalaysiaOrder
  const { myrExchangeRate: siteSettingsRate } = useSiteSettings()
  const effectiveExchangeRate = order.exchange_rate_at_order
    ? Number(order.exchange_rate_at_order)
    : siteSettingsRate
  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: index * 0.06, ease: [0.16, 1, 0.3, 1] }}
      className="border border-brand-plum/12 p-5 sm:p-6 bg-brand-card transition-all duration-300 rounded-2xl shadow-[0_6px_24px_-12px_rgba(45,38,64,0.08)] hover:shadow-md font-sans relative overflow-hidden"
    >
      {/* Header info */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between pb-4 border-b border-brand-plum/10 mb-4 text-sm gap-2">
        <div className="space-y-1">
          <p className="font-bold text-brand-plum">
            {isMY ? 'Order No.:' : 'No. Pesanan:'}{' '}
            <Link
              href={`/pesanan/${order.order_number}`}
              className="underline hover:text-brand-blue-text"
            >
              {order.order_number}
            </Link>
          </p>
          <p className="text-xs text-neutral-600 font-sans">
            {isMY ? 'Date: ' : 'Tanggal: '}{formatDateWithTimezone(order.created_at, countryCode)}
          </p>
        </div>
        <div>
          <OrderStatusBadge status={order.status} />
        </div>
      </div>

      {/* Items preview */}
      <div className="space-y-3 mb-5">
        {order.order_items.map((item) => (
          <div key={item.id} className="flex justify-between items-center text-sm font-sans">
            <div className="min-w-0 pr-4">
              <p className="font-serif font-medium text-[15px] text-brand-plum truncate">
                {item.product_name} - {item.variant_name}
              </p>
              <p className="text-xs text-neutral-600 font-sans mt-0.5">
                {isMalaysiaOrder ? (
                  <>
                    {item.quantity} x{' '}
                    {item.unit_price_myr
                      ? formatMYR(Number(item.unit_price_myr))
                      : formatApproxMYR(item.price, effectiveExchangeRate)}
                  </>
                ) : (
                  <>
                    {item.quantity} x {formatIDR(item.price)}
                  </>
                )}
              </p>
            </div>
            <div className="text-right whitespace-nowrap">
              {isMalaysiaOrder ? (
                <span className="font-bold text-brand-plum block">
                  {item.unit_price_myr
                    ? formatMYR(Number(item.unit_price_myr) * item.quantity)
                    : formatApproxMYR(item.subtotal, effectiveExchangeRate)}
                </span>
              ) : (
                <span className="font-bold text-brand-plum block">
                  {formatIDR(item.subtotal)}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Total amount & Action buttons */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between pt-4 border-t border-neutral-200/60 gap-4 font-sans">
        <div className="text-sm">
          <span className="text-neutral-600">{isMY ? 'Total Amount:' : 'Total Pembayaran:'}</span>{' '}
          {isMalaysiaOrder ? (
            <>
              <span className="font-bold text-brand-plum text-base">
                {order.total_myr
                  ? formatMYR(Number(order.total_myr))
                  : formatApproxMYR(order.total_amount, effectiveExchangeRate)}
              </span>
              <span className="text-xs text-neutral-500 ml-2">
                (≈ {formatIDR(order.total_amount)})
              </span>
            </>
          ) : (
            <span className="font-bold text-brand-plum text-base">
              {formatIDR(order.total_amount)}
            </span>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <Link href={`/pesanan/${order.order_number}`}>
            <Button variant="outline" className="text-xs py-2 px-4 uppercase font-bold">
              Lihat Detail
            </Button>
          </Link>

          {order.status === 'pending_payment' && (
            <>
              <Button
                variant="outline"
                onClick={() => onCancelOrder(order.id, order.order_number)}
                className="text-xs py-2 px-4 uppercase font-bold border-red-200 text-red-600 hover:bg-red-50 hover:border-red-300"
              >
                Batalkan
              </Button>
              <Button
                variant="cta"
                onClick={() => onPayOrder(order.order_number)}
                className="text-xs py-2 px-4 uppercase font-bold"
              >
                {isMY ? 'Pay Now' : 'Bayar Sekarang'}
              </Button>
            </>
          )}

          {order.status === 'shipped' && (
            <Button
              variant="cta"
              onClick={() => onConfirmDelivery(order.id, order.order_number)}
              className="text-xs py-2 px-4 uppercase font-bold"
            >
              {isMY ? 'Complete Order' : 'Selesai (Terima Barang)'}
            </Button>
          )}
        </div>
      </div>
    </motion.div>
  )
}
