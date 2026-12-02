'use client'

import React, { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import { useMarketStore, type Market } from '@/shared/stores/marketStore'
import { useHydrated } from '@/shared/hooks/useHydrated'
import { HandDrawnIcon } from '@/shared/components'
import { cn } from '@/lib/utils'

interface MarketSwitcherProps {
  variant?: 'compact' | 'full'
  isTransparentHome?: boolean
  className?: string
}

export function MarketFlagIcon({
  market,
  className,
}: {
  market: Market
  className?: string
}): React.JSX.Element {
  if (market === 'MY') {
    return (
      <svg
        viewBox="0 0 20 20"
        className={cn('w-4 h-4 rounded-full overflow-hidden shrink-0 ring-1 ring-black/10', className)}
        aria-hidden="true"
      >
        <rect width="20" height="20" fill="#FFFFFF" />
        <rect y="0" width="20" height="2.2" fill="#CC0001" />
        <rect y="4.4" width="20" height="2.2" fill="#CC0001" />
        <rect y="8.8" width="20" height="2.2" fill="#CC0001" />
        <rect y="13.2" width="20" height="2.2" fill="#CC0001" />
        <rect y="17.6" width="20" height="2.4" fill="#CC0001" />
        <rect width="11" height="11" fill="#010066" />
        <circle cx="5.4" cy="5.5" r="2.7" fill="#FFCC00" />
        <circle cx="6.3" cy="5.5" r="2.2" fill="#010066" />
        <circle cx="8.1" cy="5.5" r="1.1" fill="#FFCC00" />
      </svg>
    )
  }

  return (
    <svg
      viewBox="0 0 20 20"
      className={cn('w-4 h-4 rounded-full overflow-hidden shrink-0 ring-1 ring-black/10', className)}
      aria-hidden="true"
    >
      <rect width="20" height="10" fill="#CE1126" />
      <rect y="10" width="20" height="10" fill="#FFFFFF" />
    </svg>
  )
}

export function MarketSwitcher({
  variant = 'compact',
  isTransparentHome = false,
  className,
}: MarketSwitcherProps): React.JSX.Element {
  const router = useRouter()
  const isHydrated = useHydrated()
  const { market, setMarket } = useMarketStore()
  const [isOpen, setIsOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  // Close dropdown on outside click & Escape
  useEffect(() => {
    if (!isOpen) return
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false)
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false)
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen])

  if (!isHydrated) {
    return (
      <div className={cn('h-7 w-16 bg-brand-surface/70 rounded-full animate-pulse', className)} />
    )
  }

  const handleSelect = (selectedMarket: Market) => {
    setMarket(selectedMarket)
    setIsOpen(false)
    router.refresh()
  }

  if (variant === 'full') {
    return (
      <div className={cn('space-y-2.5 p-3.5 bg-brand-card border border-brand-plum/12 rounded-2xl shadow-2xs', className)}>
        <div className="flex items-center justify-between text-[10px] uppercase font-bold tracking-wider text-brand-plum">
          <span className="flex items-center gap-1.5">
            <HandDrawnIcon name="sparkles" className="h-3 w-3 text-brand-blue-text" /> Wilayah / Market
          </span>
          <span className="text-[9px] font-sans text-neutral-500">
            {market === 'MY' ? 'Malaysia (MYR)' : 'Indonesia (IDR)'}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => handleSelect('ID')}
            className={cn(
              'flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer',
              market === 'ID'
                ? 'bg-brand-plum text-brand-cream border-brand-plum shadow-xs'
                : 'bg-brand-cream/65 text-neutral-600 border-brand-plum/12 hover:border-brand-plum/30 hover:text-brand-plum'
            )}
          >
            <MarketFlagIcon market="ID" />
            <span>Indonesia (Rp)</span>
          </button>
          <button
            type="button"
            onClick={() => handleSelect('MY')}
            className={cn(
              'flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer',
              market === 'MY'
                ? 'bg-brand-plum text-brand-cream border-brand-plum shadow-xs'
                : 'bg-brand-cream/65 text-neutral-600 border-brand-plum/12 hover:border-brand-plum/30 hover:text-brand-plum'
            )}
          >
            <MarketFlagIcon market="MY" />
            <span>Malaysia (RM)</span>
          </button>
        </div>
        {market === 'MY' && (
          <p className="text-[10px] text-brand-plum bg-brand-blue-soft/65 border border-brand-blue-stroke/80 p-2.5 rounded-xl leading-relaxed font-sans">
            <strong>International Mode:</strong> Direct shipping from Bandung to Malaysia (West &amp; East). Harga dalam <strong>RM</strong> dengan pembayaran QRIS / DuitNow.
          </p>
        )}
      </div>
    )
  }

  return (
    <div ref={containerRef} className={cn('relative inline-block text-left', className)}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={cn(
          'flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold transition-all duration-200 cursor-pointer select-none border',
          isTransparentHome
            ? 'bg-white/10 hover:bg-white/20 text-white border-white/30 backdrop-blur-xs'
            : market === 'MY'
              ? 'bg-brand-gold/85 text-brand-plum border-brand-gold-stroke hover:bg-brand-gold shadow-2xs'
              : 'bg-brand-card hover:bg-brand-cream-hover text-brand-plum border-brand-plum/15 shadow-2xs'
        )}
        aria-label="Pilih Wilayah / Switch Country Market"
        aria-expanded={isOpen}
      >
        <MarketFlagIcon market={market} />
        <span className="uppercase tracking-wider">{market === 'MY' ? 'MY · RM' : 'ID'}</span>
        <HandDrawnIcon
          name="chevron-down"
          className={cn(
            'h-2.5 w-2.5 transition-transform duration-200 opacity-65',
            isOpen && 'rotate-180 opacity-100'
          )}
        />
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 4 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="absolute left-0 mt-2 w-56 bg-brand-card border border-brand-plum/12 rounded-2xl shadow-[0_18px_48px_-12px_rgba(45,38,64,0.2)] p-1.5 pt-2 z-50 font-sans overflow-hidden space-y-0.5"
          >
            <div className="card-accent-bar" aria-hidden="true" />
            <div className="px-2.5 py-1.5 text-[9px] uppercase font-bold tracking-wider text-neutral-400 border-b border-brand-plum/10 mb-1">
              Pilih Wilayah / Region
            </div>
            <button
              type="button"
              onClick={() => handleSelect('ID')}
              className={cn(
                'w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs text-left transition-colors cursor-pointer gap-2',
                market === 'ID'
                  ? 'bg-brand-blue-soft/85 text-brand-plum font-bold'
                  : 'text-neutral-700 hover:bg-brand-gold/40 font-medium'
              )}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <MarketFlagIcon market="ID" className="w-4 h-4" />
                <div className="min-w-0">
                  <span className="block leading-tight">Indonesia (IDR)</span>
                  <span className="block text-[10px] font-normal text-neutral-500 mt-0.5">
                    Rupiah · Pengiriman Domestik
                  </span>
                </div>
              </div>
              {market === 'ID' && (
                <span className="w-4 h-4 rounded-full bg-brand-plum text-brand-cream flex items-center justify-center shrink-0">
                  <HandDrawnIcon name="check" className="h-2.5 w-2.5 brightness-0 invert" />
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => handleSelect('MY')}
              className={cn(
                'w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs text-left transition-colors cursor-pointer gap-2',
                market === 'MY'
                  ? 'bg-brand-blue-soft/85 text-brand-plum font-bold'
                  : 'text-neutral-700 hover:bg-brand-gold/40 font-medium'
              )}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <MarketFlagIcon market="MY" className="w-4 h-4" />
                <div className="min-w-0">
                  <span className="block leading-tight">Malaysia (MYR)</span>
                  <span className="block text-[10px] font-normal text-neutral-500 mt-0.5">
                    Ringgit · Direct Cross-Border
                  </span>
                </div>
              </div>
              {market === 'MY' && (
                <span className="w-4 h-4 rounded-full bg-brand-plum text-brand-cream flex items-center justify-center shrink-0">
                  <HandDrawnIcon name="check" className="h-2.5 w-2.5 brightness-0 invert" />
                </span>
              )}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
