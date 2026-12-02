'use client'

import React, { useEffect } from 'react'
import { SmartLink as Link, HandDrawnIcon } from '@/shared/components'
import { motion } from 'framer-motion'
import { Button } from '@/shared/components/Button'
import { useMarket } from '@/shared/stores/marketStore'

export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}): React.JSX.Element {
  const market = useMarket()
  const isMY = market === 'MY'

  useEffect(() => {
    console.error('Root application error:', error.digest || 'unknown')
  }, [error])

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center bg-brand-cream font-sans">
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="max-w-md space-y-6 flex flex-col items-center"
      >
        <motion.div
          initial={{ scale: 0.8, rotate: -10 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: 'spring', stiffness: 200, damping: 15 }}
          className="p-4 bg-red-50 border border-red-100 rounded-none text-red-600 mb-2"
        >
          <HandDrawnIcon name="alert-triangle" className="h-8 w-8" />
        </motion.div>

        <div className="space-y-2">
          <h1 className="text-xl md:text-2xl font-heading font-light uppercase tracking-wider text-brand-plum">
            {isMY ? 'Something Went Wrong' : 'Terjadi Kesalahan'}
          </h1>
          <p className="text-xs text-neutral-600 leading-relaxed max-w-xs mx-auto">
            {isMY
              ? 'Sorry, our application encountered an unexpected error. Please try again.'
              : 'Mohon maaf, sistem mendeteksi kesalahan yang tidak terduga pada aplikasi kami.'}
          </p>
          {error.digest && (
            <p className="text-[10px] font-mono text-neutral-500 pt-1">ID: {error.digest}</p>
          )}
        </div>

        <div className="flex justify-center space-x-3 w-full max-w-xs pt-2">
          <Button onClick={() => reset()} variant="primary" className="flex-1 text-[10px] py-3">
            {isMY ? 'Try Again' : 'Coba Lagi'}
          </Button>
          <Link href="/" className="flex-1">
            <Button variant="outline" className="w-full text-[10px] py-3">
              {isMY ? 'Go Home' : 'Ke Beranda'}
            </Button>
          </Link>
        </div>
      </motion.div>
    </div>
  )
}
