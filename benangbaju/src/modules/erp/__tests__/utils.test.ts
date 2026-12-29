import { describe, it, expect } from 'vitest'
import {
  convertPurchaseToMeters,
  calculateExpectedPcs,
  calculateOfflineSaleBreakdown,
  formatIdr,
  getDefaultStockBucketForChannel,
  YARD_TO_METER,
  DEFAULT_METERS_PER_KG,
} from '../utils'

describe('ERP Utilities', () => {
  describe('convertPurchaseToMeters', () => {
    it('keeps meter quantities as-is rounded to 2 decimals', () => {
      expect(convertPurchaseToMeters('meter', 45.556)).toBe(45.56)
      expect(convertPurchaseToMeters('meter', 0)).toBe(0)
      expect(convertPurchaseToMeters('meter', -10)).toBe(0)
    })

    it('converts yards to meters using 0.9144 factor', () => {
      expect(convertPurchaseToMeters('yard', 100)).toBe(Number((100 * YARD_TO_METER).toFixed(2)))
      expect(convertPurchaseToMeters('yard', 50)).toBe(45.72)
    })

    it('converts kilograms to meters using custom or default ratio', () => {
      expect(convertPurchaseToMeters('kg', 20)).toBe(Number((20 * DEFAULT_METERS_PER_KG).toFixed(2)))
      expect(convertPurchaseToMeters('kg', 20, 5.2)).toBe(104)
      expect(convertPurchaseToMeters('kg', 10, 0)).toBe(45)
    })
  })

  describe('calculateExpectedPcs', () => {
    it('computes floor of totalMeters / consumptionPerPcs', () => {
      expect(calculateExpectedPcs(91.44, 1.5)).toBe(60)
      expect(calculateExpectedPcs(30, 1.75)).toBe(17)
      expect(calculateExpectedPcs(0, 1.5)).toBe(0)
      expect(calculateExpectedPcs(50, 0)).toBe(0)
    })
  })

  describe('calculateOfflineSaleBreakdown', () => {
    it('calculates discount, sharing revenue %, QRIS %, net cash, and profit', () => {
      const result = calculateOfflineSaleBreakdown({
        grossAmount: 1000000,
        discountAmount: 100000,
        sharingFeePct: 10,
        qrisFeePct: 0.7,
        totalHpp: 400000,
      })

      expect(result.grossAmount).toBe(1000000)
      expect(result.discountAmount).toBe(100000)
      expect(result.afterDiscount).toBe(900000)
      expect(result.sharingFeeAmount).toBe(90000)
      expect(result.qrisFeeAmount).toBe(6300)
      expect(result.netAmount).toBe(803700)
      expect(result.estimatedProfit).toBe(403700)
    })

    it('clamps discount at gross amount and prevents negative net cash', () => {
      const result = calculateOfflineSaleBreakdown({
        grossAmount: 200000,
        discountAmount: 300000,
        sharingFeePct: 15,
        qrisFeePct: 1,
        totalHpp: 95000,
      })

      expect(result.discountAmount).toBe(200000)
      expect(result.afterDiscount).toBe(0)
      expect(result.netAmount).toBe(0)
      expect(result.estimatedProfit).toBe(-95000)
    })
  })

  describe('formatIdr', () => {
    it('formats positive and negative Rupiah values cleanly', () => {
      expect(formatIdr(100000000)).toBe('Rp100.000.000')
      expect(formatIdr(-50000)).toBe('-Rp50.000')
      expect(formatIdr(0)).toBe('Rp0')
    })
  })

  describe('getDefaultStockBucketForChannel', () => {
    it('maps offline channels to their expected stock buckets', () => {
      expect(getDefaultStockBucketForChannel('reject_sale')).toBe('reject')
      expect(getDefaultStockBucketForChannel('display_sale')).toBe('display')
      expect(getDefaultStockBucketForChannel('sample')).toBe('sample')
      expect(getDefaultStockBucketForChannel('event')).toBe('grade_a')
      expect(getDefaultStockBucketForChannel('whatsapp')).toBe('grade_a')
    })
  })
})
