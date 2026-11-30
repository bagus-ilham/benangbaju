'use client'

import React, { useMemo, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { HandDrawnIcon, MarketFlagIcon } from '@/shared/components'
import type { HandDrawnIconName } from '@/shared/components'
import { cn, formatIDR, formatMYR } from '@/lib/utils'
import { DEFAULT_MYR_EXCHANGE_RATE } from '@/lib/constants'
import { useMarket } from '@/shared/stores/marketStore'
import type { PaymentFeeConfig } from '@/modules/orders/types'
import { PaymentChannelBadge } from './PaymentChannelBadge'

interface PaymentMethodSelectorProps {
  feeConfigs: PaymentFeeConfig[]
  selectedChannelCode: string | null
  onSelectChannel: (channel: PaymentFeeConfig, calculatedFee: number) => void
  subtotal: number
  shippingCost: number
  discountAmount: number
  baseAmountMyr?: number
  myrExchangeRate?: number
  loading?: boolean
  countryCode?: string
}

export function calculateChannelFee(
  config: PaymentFeeConfig,
  baseAmount: number
): number {
  if (!config) return 0
  let fee = 0
  if (config.fee_type === 'flat') {
    fee = config.fee_flat
  } else if (config.fee_type === 'percentage') {
    fee = Math.round(baseAmount * (config.fee_percentage / 100))
  } else if (config.fee_type === 'flat_and_percentage') {
    fee = config.fee_flat + Math.round(baseAmount * (config.fee_percentage / 100))
  }
  return Math.max(0, fee)
}

export function calculateChannelFeeMyr(
  config: PaymentFeeConfig,
  baseAmountMyr: number,
  exchangeRate = DEFAULT_MYR_EXCHANGE_RATE
): number {
  if (!config) return 0
  let feeMyr = 0
  if (config.fee_type === 'flat') {
    feeMyr = Number((config.fee_flat / exchangeRate).toFixed(2))
  } else if (config.fee_type === 'percentage') {
    feeMyr = Number((baseAmountMyr * (config.fee_percentage / 100)).toFixed(2))
  } else if (config.fee_type === 'flat_and_percentage') {
    feeMyr = Number(
      (config.fee_flat / exchangeRate + baseAmountMyr * (config.fee_percentage / 100)).toFixed(2)
    )
  }
  return Math.max(0, feeMyr)
}

const CHANNEL_ALIAS_MAP: Record<string, string> = {
  QRIS: 'QRIS',
  BCA_VA: 'VIRTUAL_ACCOUNT_BCA',
  MANDIRI_VA: 'VIRTUAL_ACCOUNT_BANK_MANDIRI',
  VIRTUAL_ACCOUNT_MANDIRI: 'VIRTUAL_ACCOUNT_BANK_MANDIRI',
  BNI_VA: 'VIRTUAL_ACCOUNT_BNI',
  BRI_VA: 'VIRTUAL_ACCOUNT_BRI',
  PERMATA_VA: 'VIRTUAL_ACCOUNT_BANK_PERMATA',
  VIRTUAL_ACCOUNT_PERMATA: 'VIRTUAL_ACCOUNT_BANK_PERMATA',
  CIMB_VA: 'VIRTUAL_ACCOUNT_CIMB',
  DOKU_VA: 'VIRTUAL_ACCOUNT_DOKU',
  DANA: 'EMONEY_DANA',
  OVO: 'EMONEY_OVO',
  SHOPEEPAY: 'EMONEY_SHOPEEPAY',
  EMONEY_SHOPEE_PAY: 'EMONEY_SHOPEEPAY',
  ALFAMART: 'ONLINE_TO_OFFLINE_ALFA',
  ALFA: 'ONLINE_TO_OFFLINE_ALFA',
  INDOMARET: 'ONLINE_TO_OFFLINE_INDOMARET',
}

function getCanonicalChannelKey(channelCode?: string | null): string {
  const upper = (channelCode || '').trim().toUpperCase()
  return CHANNEL_ALIAS_MAP[upper] || upper
}

const CATEGORY_ORDER = ['qris', 'virtual_account', 'ewallet', 'minimarket'] as const

const CATEGORY_LABELS: Record<
  string,
  { labelId: string; labelMy: string; iconName: HandDrawnIconName; isInstant?: boolean }
> = {
  qris: {
    labelId: 'QRIS (Semua Aplikasi Bank & E-Wallet)',
    labelMy: 'QRIS / DuitNow Cross-Border',
    iconName: 'sparkles',
    isInstant: true,
  },
  virtual_account: {
    labelId: 'Virtual Account (Transfer Bank Otomatis)',
    labelMy: 'Virtual Account (Bank Transfer)',
    iconName: 'tag',
    isInstant: true,
  },
  ewallet: {
    labelId: 'E-Wallet',
    labelMy: 'E-Wallet',
    iconName: 'shopping-bag',
    isInstant: true,
  },
  minimarket: {
    labelId: 'Minimarket (Bayar di Kasir)',
    labelMy: 'Convenience Store',
    iconName: 'map-pin',
  },
}

export function PaymentMethodSelector({
  feeConfigs,
  selectedChannelCode,
  onSelectChannel,
  subtotal,
  shippingCost,
  discountAmount,
  baseAmountMyr,
  myrExchangeRate = DEFAULT_MYR_EXCHANGE_RATE,
  loading = false,
  countryCode = 'ID',
}: PaymentMethodSelectorProps): React.JSX.Element {
  const market = useMarket()
  const isMY = countryCode === 'MY' || market === 'MY'
  const isMalaysia = countryCode === 'MY'
  const baseAmount = Math.max(0, subtotal + shippingCost - discountAmount)
  const effectiveBaseMyr =
    baseAmountMyr != null ? baseAmountMyr : Number((baseAmount / myrExchangeRate).toFixed(2))

  const [openCategories, setOpenCategories] = useState<Record<string, boolean>>({
    qris: true,
    virtual_account: true,
    ewallet: false,
    minimarket: false,
  })

  const activeConfigs = useMemo(() => {
    const activeList = (feeConfigs || []).filter((c) => c.is_active)

    const dedupedMap = new Map<string, PaymentFeeConfig>()
    for (const cfg of activeList) {
      const key = getCanonicalChannelKey(cfg.channel_code)
      const existing = dedupedMap.get(key)
      if (!existing) {
        dedupedMap.set(key, cfg)
      } else {
        const isCurrentCanonical =
          cfg.channel_code === key || cfg.channel_code === cfg.channel_code.toUpperCase()
        const isExistingCanonical =
          existing.channel_code === key || existing.channel_code === existing.channel_code.toUpperCase()
        if (isCurrentCanonical && !isExistingCanonical) {
          dedupedMap.set(key, cfg)
        }
      }
    }

    const list = Array.from(dedupedMap.values())
    if (isMalaysia) {
      return list.filter((c) => c.category === 'qris' || c.channel_code?.toUpperCase() === 'QRIS')
    }
    return list
  }, [feeConfigs, isMalaysia])

  const groupedEntries = useMemo(() => {
    const groups: Record<string, PaymentFeeConfig[]> = {}
    CATEGORY_ORDER.forEach((k) => {
      groups[k] = []
    })
    activeConfigs.forEach((c) => {
      if (!groups[c.category]) groups[c.category] = []
      groups[c.category].push(c)
    })
    return Object.entries(groups).filter(([, items]) => items.length > 0)
  }, [activeConfigs])

  const toggleCategory = (cat: string) => {
    setOpenCategories((prev) => ({ ...prev, [cat]: !prev[cat] }))
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-6 w-48 bg-brand-surface/60 animate-pulse rounded-lg" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="h-18 bg-brand-surface/45 animate-pulse rounded-2xl" />
          <div className="h-18 bg-brand-surface/45 animate-pulse rounded-2xl" />
          <div className="h-18 bg-brand-surface/45 animate-pulse rounded-2xl" />
          <div className="h-18 bg-brand-surface/45 animate-pulse rounded-2xl" />
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-brand-plum/10 pb-3">
        <h2 className="text-base font-serif font-semibold tracking-tight text-brand-plum flex items-center gap-2">
          <HandDrawnIcon name="tag" className="h-4 w-4 text-brand-plum" />
          <span>{isMY ? 'Payment Method' : 'Metode Pembayaran'}</span>
        </h2>
        <span className="text-[11px] text-neutral-500 font-sans">
          {isMalaysia
            ? isMY
              ? 'International Payment'
              : 'Pembayaran Internasional'
            : isMY
              ? 'Automated instant verification'
              : 'Verifikasi pembayaran otomatis'}
        </span>
      </div>

      {isMalaysia && (
        <div className="p-4 bg-brand-gold/70 border border-brand-gold-stroke/70 text-xs rounded-2xl space-y-3 font-sans shadow-2xs">
          <div className="flex items-center justify-between border-b border-brand-gold-stroke/60 pb-2.5">
            <div className="flex items-center gap-2.5">
              <MarketFlagIcon market="MY" className="w-5 h-5" />
              <div>
                <span className="font-serif font-semibold text-brand-plum text-sm block leading-tight">
                  DuitNow QR / Cross-Border QRIS
                </span>
                <span className="text-[10px] text-brand-plum/75">
                  {isMY
                    ? 'Official Bank Negara Malaysia & Bank Indonesia payment link'
                    : 'Kerjasama resmi Bank Indonesia & Bank Negara Malaysia'}
                </span>
              </div>
            </div>
            <span className="text-[10px] font-bold uppercase tracking-wider bg-brand-card text-brand-plum px-2.5 py-0.5 rounded-full border border-brand-gold-stroke/80">
              Instant
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            {[
              {
                num: '1',
                title: isMY ? 'Open Bank / E-Wallet' : 'Buka Bank / E-Wallet',
                desc: "Touch 'n Go, MAE, CIMB Octo, PB engage, dll.",
              },
              {
                num: '2',
                title: isMY ? 'Scan DuitNow QR' : 'Pindai Kode QRIS',
                desc: isMY
                  ? 'Scan screen directly or upload screenshot'
                  : 'Scan langsung atau unggah tangkapan layar',
              },
              {
                num: '3',
                title: isMY ? 'Real-time MYR Rate' : 'Konversi Otomatis MYR',
                desc: isMY
                  ? 'Total in RM auto-converted on phone screen'
                  : 'Nominal tertera otomatis dalam Ringgit (RM)',
              },
              {
                num: '4',
                title: isMY ? 'Instant Verification' : 'Verifikasi Otomatis',
                desc: isMY
                  ? 'Authorize with PIN, order verified instantly'
                  : 'Masukkan PIN, pesanan langsung terverifikasi',
              },
            ].map((s) => (
              <div
                key={s.num}
                className="flex items-start gap-2.5 p-2.5 bg-brand-card rounded-xl border border-brand-gold-stroke/60"
              >
                <div className="w-5 h-5 rounded-full bg-brand-plum text-brand-cream font-bold text-[10px] flex items-center justify-center shrink-0">
                  {s.num}
                </div>
                <div className="text-[11px] leading-snug">
                  <strong className="block text-brand-plum">{s.title}</strong>
                  <span className="text-neutral-500 text-[10px]">{s.desc}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-3">
        {groupedEntries.map(([category, items]) => {
          const categoryMeta = CATEGORY_LABELS[category] || {
            labelId: category,
            labelMy: category,
            iconName: 'tag' as HandDrawnIconName,
          }
          const hasSelectedInside = items.some((i) => i.channel_code === selectedChannelCode)
          const isExpanded = isMalaysia || Boolean(openCategories[category]) || hasSelectedInside

          return (
            <div
              key={category}
              className="border border-brand-plum/10 rounded-2xl bg-brand-cream/55 overflow-hidden"
            >
              {/* Accordion Header */}
              <button
                type="button"
                onClick={() => !isMalaysia && toggleCategory(category)}
                className={cn(
                  'w-full flex items-center justify-between px-4 py-3 text-left transition-colors',
                  !isMalaysia && 'cursor-pointer hover:bg-brand-gold/30'
                )}
                aria-expanded={isExpanded}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <HandDrawnIcon
                    name={categoryMeta.iconName}
                    className="h-3.5 w-3.5 text-brand-plum/80 shrink-0"
                  />
                  <span className="text-[11px] uppercase tracking-wider font-sans font-bold text-brand-plum truncate">
                    {isMalaysia
                      ? 'QRIS / DuitNow Cross-Border'
                      : isMY
                        ? categoryMeta.labelMy
                        : categoryMeta.labelId}
                  </span>
                  {categoryMeta.isInstant && (
                    <span className="hidden sm:inline-flex px-2 py-0.5 rounded-full bg-brand-gold border border-brand-gold-stroke/80 text-[9px] font-bold uppercase tracking-wider text-brand-plum shrink-0">
                      {isMY ? 'Instant' : 'Instan'}
                    </span>
                  )}
                </div>

                {!isMalaysia && (
                  <div className="flex items-center gap-2 shrink-0 ml-2">
                    <span className="text-[10px] font-sans font-semibold text-neutral-400">
                      {items.length} {isMY ? 'options' : 'opsi'}
                    </span>
                    <HandDrawnIcon
                      name="chevron-down"
                      className={cn(
                        'w-3.5 h-3.5 text-brand-plum/60 transition-transform duration-200',
                        isExpanded && 'rotate-180 text-brand-plum'
                      )}
                    />
                  </div>
                )}
              </button>

              {/* Accordion Body */}
              <AnimatePresence initial={false}>
                {isExpanded && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                    className="overflow-hidden"
                  >
                    <div className="p-3 pt-1 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {items.map((item) => {
                        const fee = calculateChannelFee(item, baseAmount)
                        const feeMyr = calculateChannelFeeMyr(item, effectiveBaseMyr, myrExchangeRate)
                        const isSelected = selectedChannelCode === item.channel_code

                        return (
                          <motion.button
                            key={item.channel_code}
                            whileHover={{ y: -1 }}
                            whileTap={{ scale: 0.99 }}
                            type="button"
                            onClick={() => onSelectChannel(item, fee)}
                            className={cn(
                              'relative p-3.5 rounded-xl border text-left transition-all duration-200 flex items-center justify-between gap-3 select-none cursor-pointer',
                              isSelected
                                ? 'border-brand-plum bg-brand-blue-soft/75 shadow-xs ring-1 ring-brand-plum/70'
                                : 'border-brand-plum/10 bg-brand-card hover:border-brand-plum/30 hover:shadow-2xs'
                            )}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <PaymentChannelBadge
                                channelCode={item.channel_code}
                                channelName={item.channel_name}
                                isMalaysia={isMalaysia}
                              />
                              <div className="min-w-0">
                                <span className="font-sans font-bold text-xs text-brand-plum block truncate">
                                  {isMalaysia ? 'QRIS / DuitNow Malaysia' : item.channel_name}
                                </span>
                                <span className="text-[10px] font-sans text-neutral-500 mt-0.5 block truncate">
                                  {isMalaysia
                                    ? item.fee_type === 'percentage'
                                      ? `Fee: +${item.fee_percentage}% (${formatMYR(feeMyr)})`
                                      : `Fee: +${formatMYR(feeMyr)}`
                                    : item.fee_type === 'flat'
                                      ? fee === 0
                                        ? 'Bebas biaya admin'
                                        : `Biaya: +${formatIDR(item.fee_flat)}`
                                      : item.fee_type === 'percentage'
                                        ? `Biaya: +${item.fee_percentage}% (${formatIDR(fee)})`
                                        : `Biaya: +${formatIDR(item.fee_flat)} + ${item.fee_percentage}%`}
                                </span>
                              </div>
                            </div>
                            <div
                              className={cn(
                                'w-4 h-4 rounded-full border flex items-center justify-center flex-shrink-0 transition-colors',
                                isSelected
                                  ? 'border-brand-plum bg-brand-plum text-white'
                                  : 'border-brand-plum/25 bg-transparent'
                              )}
                            >
                              {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                            </div>
                          </motion.button>
                        )
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )
        })}
      </div>
    </div>
  )
}
