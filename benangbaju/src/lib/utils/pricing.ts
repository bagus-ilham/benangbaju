import { formatIDR } from './format'

import { DEFAULT_MYR_EXCHANGE_RATE } from '@/lib/constants'

export type MyPriceRounding = 'none' | 'x.90' | 'whole'

export interface MyPricingConfig {
  exchangeRate?: number
  markupPercent?: number
  rounding?: MyPriceRounding
}

export interface MyPriceResult {
  baseIdr: number
  markupPercent: number
  exchangeRate: number
  rounding: MyPriceRounding
  rawSen: number
  finalSen: number
  priceMyr: number
  chargedIdr: number
  formattedMyr: string
  formattedChargedIdr: string
}

export interface DisplayPriceResult {
  primaryText: string
  secondaryText: string | null
  priceMyr: number | null
  chargedIdr: number
  isMY: boolean
}

/**
 * Formats a numeric MYR value to standard currency string (e.g. "RM 79.90" or "≈ RM 79.90").
 */
export function formatMYR(amountMyr: number, withApprox = false): string {
  if (isNaN(amountMyr) || amountMyr <= 0) {
    return withApprox ? '≈ RM 0.00' : 'RM 0.00'
  }
  const formatted = amountMyr.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  return `${withApprox ? '≈ ' : ''}RM ${formatted}`
}

/**
 * Applies integer-sen psychological rounding:
 * - 'none': raw sen without change
 * - 'x.90': rounds up to the nearest .90 sen (e.g. 7986 -> 7990, 7990 -> 7990, 7991 -> 8090)
 * - 'whole': rounds up to the nearest whole Ringgit (e.g. 7986 -> 8000, 8000 -> 8000, 8001 -> 8100)
 */
export function roundSen(rawSen: number, mode: MyPriceRounding): number {
  if (rawSen <= 0) return 0
  switch (mode) {
    case 'x.90':
      return Math.floor((rawSen + 9) / 100) * 100 + 90
    case 'whole':
      return Math.floor((rawSen + 99) / 100) * 100
    case 'none':
    default:
      return rawSen
  }
}

/**
 * Core pricing engine for Malaysia (MY).
 * Single Source of Truth (R1 & R2) calculating integer sen to prevent floating point mismatch.
 */
export function getMyPrice(baseIdr: number, config?: MyPricingConfig): MyPriceResult {
  const cleanBaseIdr = Math.max(0, Math.round(baseIdr || 0))
  const exchangeRate =
    typeof config?.exchangeRate === 'number' && config.exchangeRate > 0
      ? config.exchangeRate
      : DEFAULT_MYR_EXCHANGE_RATE
  const markupPercent =
    typeof config?.markupPercent === 'number' && !isNaN(config.markupPercent)
      ? Math.max(0, config.markupPercent)
      : 0
  const rounding = config?.rounding || 'none'

  if (cleanBaseIdr === 0) {
    return {
      baseIdr: 0,
      markupPercent,
      exchangeRate,
      rounding,
      rawSen: 0,
      finalSen: 0,
      priceMyr: 0,
      chargedIdr: 0,
      formattedMyr: formatMYR(0),
      formattedChargedIdr: formatIDR(0),
    }
  }

  // 1. Calculate raw sen: ROUND((base_idr * (100 + markup)) / exchangeRate)
  const rawSen = Math.round((cleanBaseIdr * (100 + markupPercent)) / exchangeRate)

  // 2. Apply rounding mode
  const finalSen = roundSen(rawSen, rounding)
  const priceMyr = finalSen / 100

  // 3. Calculate charged IDR:
  // If no markup and no rounding, preserve the exact base IDR
  const chargedIdr =
    markupPercent === 0 && rounding === 'none'
      ? cleanBaseIdr
      : Math.round((finalSen * exchangeRate) / 100)

  return {
    baseIdr: cleanBaseIdr,
    markupPercent,
    exchangeRate,
    rounding,
    rawSen,
    finalSen,
    priceMyr,
    chargedIdr,
    formattedMyr: formatMYR(priceMyr),
    formattedChargedIdr: formatIDR(chargedIdr),
  }
}

/**
 * Helper to produce primary and secondary price texts according to active market.
 */
export function getDisplayPrice(
  baseIdr: number,
  market: 'ID' | 'MY' | string | null | undefined,
  config?: MyPricingConfig
): DisplayPriceResult {
  const isMY = market?.toUpperCase() === 'MY'
  if (isMY) {
    const my = getMyPrice(baseIdr, config)
    return {
      primaryText: my.formattedMyr,
      secondaryText: `≈ ${my.formattedChargedIdr}`,
      priceMyr: my.priceMyr,
      chargedIdr: my.chargedIdr,
      isMY: true,
    }
  }

  const cleanIdr = Math.max(0, Math.round(baseIdr || 0))
  return {
    primaryText: formatIDR(cleanIdr),
    secondaryText: null,
    priceMyr: null,
    chargedIdr: cleanIdr,
    isMY: false,
  }
}

export interface PaymentFeeLike {
  fee_type: 'flat' | 'percentage' | 'flat_and_percentage' | string
  fee_flat?: number | null
  fee_percentage?: number | null
}

/**
 * Converts a Ringgit amount to exact integer sen to avoid binary floating-point rounding drift.
 */
export function toSen(amountMyr: number): number {
  if (!Number.isFinite(amountMyr) || amountMyr <= 0) return 0
  return Math.round(amountMyr * 100)
}

/**
 * Converts integer sen back to a 2-decimal Ringgit number.
 */
export function fromSen(sen: number): number {
  if (!Number.isFinite(sen) || sen <= 0) return 0
  return Math.round(sen) / 100
}

/**
 * Converts a MYR amount to settled IDR using integer sen arithmetic matching PostgreSQL ROUND(myr * rate).
 */
export function convertMyrToIdrSettled(amountMyr: number, exchangeRate: number): number {
  const safeRate = Number.isFinite(exchangeRate) && exchangeRate > 0 ? exchangeRate : DEFAULT_MYR_EXCHANGE_RATE
  return Math.round((toSen(amountMyr) * safeRate) / 100)
}

/**
 * Calculates channel payment fee in IDR (flat, percentage, or flat_and_percentage).
 */
export function calculateChannelFeeIdr(
  config: PaymentFeeLike | null | undefined,
  baseAmountIdr: number
): number {
  if (!config || !Number.isFinite(baseAmountIdr) || baseAmountIdr <= 0) return 0
  const feeFlat = Number(config.fee_flat) || 0
  const feePct = Number(config.fee_percentage) || 0

  let fee = 0
  if (config.fee_type === 'flat') {
    fee = feeFlat
  } else if (config.fee_type === 'percentage') {
    fee = Math.round(baseAmountIdr * (feePct / 100))
  } else if (config.fee_type === 'flat_and_percentage') {
    fee = feeFlat + Math.round(baseAmountIdr * (feePct / 100))
  }
  return Math.max(0, fee)
}

/**
 * Calculates channel payment fee in native MYR using integer sen rounding.
 */
export function calculateChannelFeeMyr(
  config: PaymentFeeLike | null | undefined,
  baseAmountMyr: number,
  exchangeRate = DEFAULT_MYR_EXCHANGE_RATE
): number {
  if (!config || !Number.isFinite(baseAmountMyr) || baseAmountMyr <= 0) return 0
  const safeRate = Number.isFinite(exchangeRate) && exchangeRate > 0 ? exchangeRate : DEFAULT_MYR_EXCHANGE_RATE
  const feeFlat = Number(config.fee_flat) || 0
  const feePct = Number(config.fee_percentage) || 0
  const baseSen = toSen(baseAmountMyr)

  let feeSen = 0
  if (config.fee_type === 'flat') {
    feeSen = Math.round((feeFlat * 100) / safeRate)
  } else if (config.fee_type === 'percentage') {
    feeSen = Math.round((baseSen * feePct) / 100)
  } else if (config.fee_type === 'flat_and_percentage') {
    feeSen = Math.round((feeFlat * 100) / safeRate + (baseSen * feePct) / 100)
  }
  return fromSen(Math.max(0, feeSen))
}

/**
 * Computes Malaysia order IDR settlement totals identically to SQL `create_order` RPC:
 * each item's unit price is converted to IDR and multiplied by quantity, then shipping,
 * fee, and discount are converted per-component and summed.
 */
export function calculateMyOrderIdrSettlement(params: {
  items: Array<{ unitPriceMyr: number; quantity: number }>
  shippingCostMyr: number
  discountAmountMyr: number
  paymentFeeMyr: number
  exchangeRate: number
}): {
  subtotalMyr: number
  totalMyr: number
  subtotalIdr: number
  shippingIdr: number
  discountIdr: number
  paymentFeeIdr: number
  totalIdr: number
} {
  const { items, shippingCostMyr, discountAmountMyr, paymentFeeMyr, exchangeRate } = params
  let subtotalSen = 0
  let subtotalIdr = 0

  for (const item of items) {
    const qty = Math.max(0, Math.trunc(item.quantity || 0))
    const unitSen = toSen(item.unitPriceMyr)
    subtotalSen += unitSen * qty
    const unitIdr = convertMyrToIdrSettled(fromSen(unitSen), exchangeRate)
    subtotalIdr += unitIdr * qty
  }

  const shippingSen = toSen(shippingCostMyr)
  const discountSen = toSen(discountAmountMyr)
  const feeSen = toSen(paymentFeeMyr)
  const totalSen = Math.max(0, subtotalSen + shippingSen + feeSen - discountSen)

  const shippingIdr = convertMyrToIdrSettled(fromSen(shippingSen), exchangeRate)
  const discountIdr = convertMyrToIdrSettled(fromSen(discountSen), exchangeRate)
  const paymentFeeIdr = convertMyrToIdrSettled(fromSen(feeSen), exchangeRate)
  const totalIdr = Math.max(0, subtotalIdr + shippingIdr + paymentFeeIdr - discountIdr)

  return {
    subtotalMyr: fromSen(subtotalSen),
    totalMyr: fromSen(totalSen),
    subtotalIdr,
    shippingIdr,
    discountIdr,
    paymentFeeIdr,
    totalIdr,
  }
}

