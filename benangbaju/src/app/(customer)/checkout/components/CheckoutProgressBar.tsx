import React from 'react'
import { motion } from 'framer-motion'
import { SmartLink as Link, HandDrawnIcon } from '@/shared/components'
import { useMarket } from '@/shared/stores/marketStore'

interface CheckoutProgressBarProps {
  checkoutStep: 'shipping' | 'payment'
}

export function CheckoutProgressBar({ checkoutStep }: CheckoutProgressBarProps): React.JSX.Element {
  const market = useMarket()
  const isMY = market === 'MY'
  const isShippingDone = checkoutStep === 'payment'

  return (
    <motion.div
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      role="list"
      className="flex items-center justify-center space-x-2 md:space-x-4 mb-10 max-w-md mx-auto px-5 py-3 bg-brand-card border border-brand-plum/12 rounded-full shadow-2xs"
    >
      <Link href="/cart" role="listitem" className="flex items-center space-x-2 group">
        <div className="w-5 h-5 rounded-full bg-brand-gold border border-brand-gold-stroke text-brand-plum flex items-center justify-center transition-all duration-300 shadow-2xs group-hover:scale-110">
          <HandDrawnIcon name="check" className="h-3 w-3" />
        </div>
        <span className="text-[10px] uppercase tracking-wider text-brand-plum font-sans font-bold transition-colors">
          {isMY ? 'Bag' : 'Keranjang'}
        </span>
      </Link>

      <div
        className="relative w-8 md:w-12 h-0.5 bg-brand-plum/15 overflow-hidden rounded-full"
        aria-hidden="true"
      >
        <motion.div
          className="h-full bg-brand-plum"
          initial={{ width: '100%' }}
          animate={{ width: '100%' }}
        />
      </div>

      <div
        role="listitem"
        aria-current={checkoutStep === 'shipping' ? 'step' : undefined}
        className="flex items-center space-x-2"
      >
        <div
          className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-sans font-bold transition-all duration-300 ${
            isShippingDone
              ? 'bg-brand-gold border border-brand-gold-stroke text-brand-plum shadow-2xs'
              : checkoutStep === 'shipping'
                ? 'bg-brand-plum text-brand-cream shadow-sm scale-110'
                : 'border border-brand-plum/25 text-brand-plum/45'
          }`}
        >
          {isShippingDone ? <HandDrawnIcon name="check" className="h-3 w-3" /> : '2'}
        </div>
        <span
          className={`text-[10px] uppercase tracking-wider font-sans transition-colors duration-300 ${
            isShippingDone || checkoutStep === 'shipping'
              ? 'font-bold text-brand-plum'
              : 'text-brand-plum/45'
          }`}
        >
          {isMY ? 'Shipping' : 'Pengiriman'}
        </span>
      </div>

      <div
        className="relative w-8 md:w-12 h-0.5 bg-brand-plum/15 overflow-hidden rounded-full"
        aria-hidden="true"
      >
        <motion.div
          className="h-full bg-brand-plum"
          initial={{ width: isShippingDone ? '100%' : '0%' }}
          animate={{ width: isShippingDone ? '100%' : '0%' }}
          transition={{ duration: 0.4 }}
        />
      </div>

      <div
        role="listitem"
        aria-current={checkoutStep === 'payment' ? 'step' : undefined}
        className="flex items-center space-x-2"
      >
        <div
          className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-sans font-bold transition-all duration-300 ${
            checkoutStep === 'payment'
              ? 'bg-brand-plum text-brand-cream shadow-sm scale-110'
              : 'border border-brand-plum/25 text-brand-plum/45'
          }`}
        >
          3
        </div>
        <span
          className={`text-[10px] uppercase tracking-wider font-sans transition-colors duration-300 ${
            checkoutStep === 'payment' ? 'font-bold text-brand-plum' : 'text-brand-plum/45'
          }`}
        >
          {isMY ? 'Payment' : 'Pembayaran'}
        </span>
      </div>
    </motion.div>
  )
}
