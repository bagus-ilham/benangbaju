'use client'

import React, { useId } from 'react'
import Image from 'next/image'
import { motion, AnimatePresence } from 'framer-motion'
import { Button, HandDrawnIcon } from '@/shared/components'
import { cn, formatIDR, formatMYR } from '@/lib/utils'
import { QRIS_MAX_AMOUNT_IDR, DEFAULT_MYR_EXCHANGE_RATE } from '@/lib/constants'
import type { CartItem } from '@/modules/cart/stores/cartStore'
import { getProxiedImageUrl } from '@/lib/getImageUrl'

interface AppliedVoucher {
  code: string
  currency?: 'IDR' | 'MYR'
  discount_amount: number
  discount_type?: string | null
  value: number
  max_discount?: number | null
}

interface CheckoutSummaryCardProps {
  displayItems: CartItem[]
  subtotal: number
  shippingCost: number
  paymentFee?: number
  discountAmount: number
  totalAmount: number
  subtotalMyr?: number
  shippingCostMyr?: number
  paymentFeeMyr?: number
  discountAmountMyr?: number
  totalMyr?: number
  voucherCodeInput: string
  onVoucherInputChange: (val: string) => void
  appliedVoucher: AppliedVoucher | null
  onApplyVoucher: () => void
  onApplyVoucherDirectly: (code: string) => void
  onRemoveVoucher: () => void
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  availableVouchers: any[]
  voucherLoading: boolean
  onPaymentSubmit: () => void
  isCheckoutProcessing: boolean
  isPaymentTokenLoading: boolean
  canSubmit: boolean
  selectedChannelCode?: string | null
  isMalaysia?: boolean
  myrExchangeRate?: number
}

export function CheckoutSummaryCard({
  displayItems,
  subtotal,
  shippingCost,
  paymentFee = 0,
  discountAmount,
  totalAmount,
  subtotalMyr = 0,
  shippingCostMyr = 0,
  paymentFeeMyr = 0,
  discountAmountMyr = 0,
  totalMyr = 0,
  voucherCodeInput,
  onVoucherInputChange,
  appliedVoucher,
  onApplyVoucher,
  onApplyVoucherDirectly,
  onRemoveVoucher,
  availableVouchers,
  voucherLoading,
  onPaymentSubmit,
  isCheckoutProcessing,
  isPaymentTokenLoading,
  canSubmit,
  selectedChannelCode = null,
  isMalaysia = false,
  myrExchangeRate = DEFAULT_MYR_EXCHANGE_RATE,
}: CheckoutSummaryCardProps): React.JSX.Element {
  const voucherInputId = useId()
  const isQris = selectedChannelCode?.toUpperCase() === 'QRIS' || isMalaysia
  const isQrisLimitExceeded = isQris && totalAmount > QRIS_MAX_AMOUNT_IDR
  const itemSubtotalMyr = subtotalMyr

  return (
    <div className="border border-brand-plum/12 p-6 bg-brand-card rounded-2xl shadow-[0_10px_32px_-12px_rgba(45,38,64,0.1)] relative overflow-hidden">
      <div className="card-accent-bar" />
      <h2 className="text-base font-serif font-semibold tracking-tight text-brand-plum mb-5 flex items-center justify-between border-b border-brand-plum/10 pb-3 pt-0.5">
        <span className="flex items-center">
          <HandDrawnIcon name="shopping-bag" className="h-4 w-4 mr-2" />{' '}
          {isMalaysia ? 'Order Summary' : 'Ringkasan Pesanan'}
        </span>
        <span className="text-[11px] font-sans font-semibold text-neutral-600">
          {displayItems.reduce((sum, i) => sum + i.quantity, 0)} pcs
        </span>
      </h2>

      {/* Items List */}
      <div className="divide-y divide-brand-plum/8 max-h-60 overflow-y-auto pr-1 mb-5">
        {displayItems.map((item) => (
          <div key={item.variantId} className="py-3 flex space-x-3 text-xs">
            {item.imageUrl && (
              <div className="relative w-11 h-14 border border-brand-plum/10 rounded-xl overflow-hidden bg-brand-surface/65 flex-shrink-0">
                <Image
                  src={getProxiedImageUrl(item.imageUrl)}
                  alt={item.productName || item.name}
                  className="object-cover"
                  fill
                  sizes="44px"
                />
              </div>
            )}
            <div className="flex-1 min-w-0">
              <p className="font-sans font-semibold text-brand-plum truncate text-[13px] leading-snug">
                {item.productName || item.name}
              </p>
              {item.variantName && (
                <p className="text-[10px] text-neutral-600 font-sans font-medium mt-0.5">
                  {item.variantName}
                </p>
              )}
              <p className="text-[10px] text-neutral-600 mt-0.5 font-sans">Qty: {item.quantity}</p>
            </div>
            <div className="text-right">
              {isMalaysia ? (
                item.priceMyr != null && item.priceMyr > 0 ? (
                  <div className="flex items-center justify-end space-x-1.5">
                    <span className="font-sans font-bold text-brand-plum">
                      {formatMYR(item.priceMyr * item.quantity)}
                    </span>
                    {item.comparePriceMyr && item.comparePriceMyr > item.priceMyr && (
                      <span className="text-[10px] text-neutral-500 line-through font-sans">
                        {formatMYR(item.comparePriceMyr * item.quantity)}
                      </span>
                    )}
                  </div>
                ) : (
                  <span className="text-[10px] font-semibold text-red-600">
                    Unavailable for MY
                  </span>
                )
              ) : (
                <div className="flex items-center justify-end space-x-1.5">
                  <span className="font-sans font-bold text-brand-plum">
                    {formatIDR(item.price * item.quantity)}
                  </span>
                  {item.comparePrice && item.comparePrice > item.price && (
                    <span className="text-[10px] text-neutral-500 line-through font-sans">
                      {formatIDR(item.comparePrice * item.quantity)}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Voucher Code Form */}
      <div className="pb-5 border-b border-brand-plum/10 mb-5">
        <label
          htmlFor={voucherInputId}
          className="block text-[10px] uppercase tracking-widest font-heading font-bold text-neutral-600 mb-2"
        >
          {isMalaysia ? 'Promo Voucher' : 'Voucher Promo'}
        </label>
        <AnimatePresence mode="wait">
          {appliedVoucher ? (
            <motion.div
              key="applied"
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 220, damping: 20 }}
              className="flex items-center justify-between bg-brand-gold/60 border border-dashed border-brand-gold-stroke px-4 py-3 rounded-xl text-xs ticket-notch"
            >
              <div className="flex items-center space-x-2 text-brand-plum font-heading font-bold uppercase tracking-wider text-[10px]">
                <HandDrawnIcon name="tag" className="h-3.5 w-3.5" />
                <span>
                  {appliedVoucher.code} · {isMalaysia ? 'Applied' : 'Terpasang'}
                </span>
              </div>
              <motion.button
                whileTap={{ scale: 0.95 }}
                type="button"
                onClick={onRemoveVoucher}
                className="text-red-600 font-bold hover:text-red-700 transition ml-2 cursor-pointer text-[11px]"
              >
                {isMalaysia ? 'Remove' : 'Hapus'}
              </motion.button>
            </motion.div>
          ) : (
            <div className="space-y-3">
              <div className="flex space-x-2">
                <input
                  id={voucherInputId}
                  type="text"
                  placeholder={isMalaysia ? 'Enter promo code' : 'Ketik kode voucher'}
                  className="flex-1 px-3.5 py-2.5 bg-brand-cream/70 border border-brand-plum/15 focus:bg-white focus:border-brand-plum outline-none text-xs uppercase rounded-xl transition-colors duration-200 focus-ring-premium font-semibold"
                  value={voucherCodeInput}
                  onChange={(e) => onVoucherInputChange(e.target.value)}
                />
                <Button
                  type="button"
                  variant="secondary"
                  className="py-2.5 px-4 text-xs font-bold uppercase tracking-wider"
                  onClick={onApplyVoucher}
                  isLoading={voucherLoading}
                >
                  {isMalaysia ? 'Apply' : 'Pakai'}
                </Button>
              </div>

              {/* Available Vouchers suggestions as Perforated Boutique Tickets */}
              {availableVouchers && availableVouchers.length > 0 && (
                <div className="pt-1 space-y-2">
                  <span className="text-[9px] uppercase tracking-widest font-heading font-bold text-neutral-600 flex items-center gap-1">
                    <HandDrawnIcon name="tag" className="w-3 h-3" />
                    <span>{isMalaysia ? 'Available Vouchers' : 'Kupon Tersedia (Klik untuk pakai)'}</span>
                  </span>
                  <div className="flex space-x-2.5 overflow-x-auto pb-1.5 px-1 scrollbar-none">
                    {availableVouchers.map((voucher) => {
                      const isVoucherMYR = voucher.currency === 'MYR'
                      const effMinSpend = isMalaysia
                        ? isVoucherMYR
                          ? Number(voucher.min_purchase || 0)
                          : Number((Number(voucher.min_purchase || 0) / myrExchangeRate).toFixed(2))
                        : isVoucherMYR
                          ? Math.round(Number(voucher.min_purchase || 0) * myrExchangeRate)
                          : Number(voucher.min_purchase || 0)
                      const effVal = isMalaysia
                        ? isVoucherMYR
                          ? Number(voucher.value || 0)
                          : Number((Number(voucher.value || 0) / myrExchangeRate).toFixed(2))
                        : isVoucherMYR
                          ? Math.round(Number(voucher.value || 0) * myrExchangeRate)
                          : Number(voucher.value || 0)
                      const effMaxDisc = voucher.max_discount
                        ? isMalaysia
                          ? isVoucherMYR
                            ? Number(voucher.max_discount)
                            : Number((Number(voucher.max_discount) / myrExchangeRate).toFixed(2))
                          : isVoucherMYR
                            ? Math.round(Number(voucher.max_discount) * myrExchangeRate)
                            : Number(voucher.max_discount)
                        : null
                      const isSpendMet = isMalaysia
                        ? itemSubtotalMyr >= effMinSpend
                        : subtotal >= effMinSpend

                      return (
                        <button
                          key={voucher.id}
                          type="button"
                          disabled={!isSpendMet}
                          onClick={() => onApplyVoucherDirectly(voucher.code)}
                          className={cn(
                            'flex-shrink-0 text-left px-3.5 py-2.5 border border-dashed transition-all duration-200 w-44 rounded-xl ticket-notch select-none',
                            isSpendMet
                              ? 'border-brand-plum/30 bg-brand-gold/45 hover:bg-brand-gold/75 hover:-translate-y-0.5 cursor-pointer shadow-2xs'
                              : 'border-neutral-200 bg-brand-cream/50 opacity-45 cursor-not-allowed'
                          )}
                        >
                          <div className="flex justify-between items-center pb-1 mb-1 border-b border-dashed border-brand-plum/15">
                            <span className="font-heading font-bold text-[10px] text-brand-plum uppercase tracking-wider">
                              {voucher.code}
                            </span>
                            <span className="text-[8px] font-bold uppercase text-brand-blue-text">
                              {isSpendMet ? (isMalaysia ? 'Use' : 'Pakai') : ''}
                            </span>
                          </div>
                          <div className="text-[10px] font-heading font-bold text-brand-plum">
                            {voucher.discount_type === 'percentage'
                              ? `${voucher.value}% OFF${
                                  effMaxDisc
                                    ? isMalaysia
                                      ? ` (Max ${formatMYR(effMaxDisc)})`
                                      : ` (Maks ${formatIDR(effMaxDisc)})`
                                    : ''
                                }`
                              : isMalaysia
                                ? `${formatMYR(effVal)} OFF`
                                : `${formatIDR(effVal)} OFF`}
                          </div>
                          <div className="text-[9px] text-neutral-500 font-sans mt-0.5 truncate">
                            {isMalaysia
                              ? `Min. ${formatMYR(effMinSpend)}`
                              : `Min. ${formatIDR(effMinSpend)}`}
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </AnimatePresence>
      </div>

      {/* Cost Calculation Details */}
      <div className="space-y-3 text-xs text-neutral-500 border-b border-brand-plum/10 pb-5 mb-5 font-sans">
        <div className="flex justify-between items-baseline">
          <span>{isMalaysia ? 'Item Subtotal' : 'Subtotal Produk'}</span>
          <div className="text-right">
            <span className="font-semibold text-brand-plum">
              {isMalaysia ? formatMYR(itemSubtotalMyr) : formatIDR(subtotal)}
            </span>
          </div>
        </div>

        <div className="flex justify-between items-baseline">
          <span>{isMalaysia ? 'Shipping Fee' : 'Ongkos Kirim'}</span>
          <div className="text-right">
            <span className="font-semibold text-brand-plum">
              {isMalaysia
                ? shippingCostMyr > 0
                  ? formatMYR(shippingCostMyr)
                  : 'Select courier...'
                : shippingCost > 0
                  ? formatIDR(shippingCost)
                  : 'Pilih kurir...'}
            </span>
          </div>
        </div>

        {(isMalaysia ? paymentFeeMyr > 0 : paymentFee > 0) && (
          <div className="flex justify-between items-baseline">
            <span>{isMalaysia ? 'Payment Service Fee' : 'Biaya Layanan Pembayaran'}</span>
            <div className="text-right">
              <span className="font-semibold text-brand-plum">
                {isMalaysia ? formatMYR(paymentFeeMyr) : formatIDR(paymentFee)}
              </span>
            </div>
          </div>
        )}

        {appliedVoucher && (
          <div className="flex justify-between items-baseline font-semibold">
            <span>{isMalaysia ? 'Voucher Discount' : 'Diskon Voucher'}</span>
            <div className="text-right text-brand-sale">
              <span>
                - {isMalaysia ? formatMYR(discountAmountMyr) : formatIDR(discountAmount)}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Grand Total */}
      <div className="mb-6">
        <div className="flex justify-between items-center text-brand-plum font-heading">
          <span className="text-xs uppercase tracking-widest font-bold">
            {isMalaysia ? 'Grand Total' : 'Total Pembayaran'}
          </span>
          <span className="text-xl font-bold">
            {isMalaysia ? formatMYR(totalMyr) : formatIDR(totalAmount)}
          </span>
        </div>
        {isMalaysia && (
          <div className="text-right mt-1.5 pt-1.5 border-t border-brand-plum/10">
            <span className="text-xs font-semibold text-neutral-600 font-sans">
              ≈ {formatIDR(totalAmount)}
            </span>
            <p className="text-[10px] text-neutral-600 mt-0.5 font-sans">
              *Charged in IDR via QRIS (DuitNow / Touch &apos;n Go). Your bank&apos;s rate may differ slightly.
            </p>
          </div>
        )}
      </div>

      {/* QRIS Limit Exceeded Warning */}
      {isQrisLimitExceeded && (
        <div className="mb-5 p-3.5 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs font-sans leading-relaxed">
          <p className="font-bold flex items-center gap-1.5">
            <HandDrawnIcon name="alert-triangle" className="h-3.5 w-3.5 text-red-600 shrink-0" />
            <span>
              {isMalaysia ? 'Transaction Exceeds QRIS Limit' : 'Transaksi Melebihi Batas QRIS'}
            </span>
          </p>
          <p className="text-[11px] mt-1 text-red-600">
            {isMalaysia
              ? `The maximum Cross-Border QRIS transaction limit is ${formatIDR(QRIS_MAX_AMOUNT_IDR)}. Please reduce your order quantity or split into two orders to continue.`
              : `Maksimal transaksi QRIS Cross-Border adalah ${formatIDR(QRIS_MAX_AMOUNT_IDR)}. Silakan kurangi jumlah pesanan untuk melanjutkan checkout.`}
          </p>
        </div>
      )}

      {/* Neutral De Minimis Customs notice (B2-5) */}
      {isMalaysia && itemSubtotalMyr >= 450 && (
        <div className="mb-5 p-3.5 bg-brand-gold/45 border border-brand-gold-stroke/65 rounded-xl text-brand-plum text-xs font-sans leading-relaxed">
          <p className="font-bold flex items-center gap-1.5 text-[11px] uppercase tracking-wide">
            <HandDrawnIcon name="alert-triangle" className="h-3.5 w-3.5 shrink-0" />
            <span>Customs &amp; Import Notice</span>
          </p>
          <p className="text-[11px] mt-1 text-brand-plum/85">
            Orders shipped to Malaysia with item subtotal exceeding <strong>RM 500</strong> may be subject to Malaysian customs import duty and sales tax upon arrival.
          </p>
        </div>
      )}

      {/* Primary Payment CTA */}
      <Button
        type="button"
        variant="cta"
        onClick={onPaymentSubmit}
        isLoading={isCheckoutProcessing}
        loadingText={
          isPaymentTokenLoading
            ? isMalaysia
              ? 'Connecting to payment gateway...'
              : 'Menghubungi DOKU...'
            : isMalaysia
              ? 'Processing order...'
              : 'Memproses Pesanan...'
        }
        className="w-full py-4 text-xs uppercase tracking-widest font-bold"
        disabled={!canSubmit || isQrisLimitExceeded}
      >
        <span className="flex items-center justify-center gap-2">
          <HandDrawnIcon name="lock" className="h-3.5 w-3.5 brightness-0 invert" />
          <span>{isMalaysia ? 'Pay Now' : 'Bayar Sekarang'}</span>
        </span>
      </Button>

      {/* Mini Trust Badges */}
      <div className="flex items-center justify-center space-x-6 mt-5">
        <div className="flex items-center space-x-1.5 text-neutral-600">
          <HandDrawnIcon name="lock" className="h-3 w-3" />
          <span className="text-[9px] font-sans">
            {isMalaysia ? 'Secure Payment' : 'Pembayaran Aman'}
          </span>
        </div>
        <div className="flex items-center space-x-1.5 text-neutral-400">
          <HandDrawnIcon name="clothes" className="h-3 w-3" />
          <span className="text-[9px] font-sans">100% Original</span>
        </div>
      </div>
    </div>
  )
}
