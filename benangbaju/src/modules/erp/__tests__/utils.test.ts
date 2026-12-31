import { describe, it, expect } from 'vitest'
import { formatVariantDisplayName } from '../server-db'
import {
  convertPurchaseToMeters,
  calculateExpectedPcs,
  calculateOfflineSaleBreakdown,
  calculateBatchItemHpps,
  formatIdr,
  getDefaultStockBucketForChannel,
  getTodayWib,
  getCurrentMonthWib,
  isMarketplaceEscrowChannel,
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
      expect(getDefaultStockBucketForChannel('shopee_manual')).toBe('grade_a')
      expect(getDefaultStockBucketForChannel('tiktok_manual')).toBe('grade_a')
    })
  })

  describe('isMarketplaceEscrowChannel', () => {
    it('identifies shopee_manual and tiktok_manual as escrow stock-cut channels', () => {
      expect(isMarketplaceEscrowChannel('shopee_manual')).toBe(true)
      expect(isMarketplaceEscrowChannel('tiktok_manual')).toBe(true)
      expect(isMarketplaceEscrowChannel('event')).toBe(false)
      expect(isMarketplaceEscrowChannel('whatsapp')).toBe(false)
      expect(isMarketplaceEscrowChannel('offline_direct')).toBe(false)
    })
  })

  describe('getTodayWib & getCurrentMonthWib', () => {
    it('uses Asia/Jakarta UTC+7 so early morning WIB does not roll back to previous UTC day', () => {
      // 2026-12-31 20:00 UTC === 2027-01-01 03:00 WIB
      const earlyMorningWib = new Date('2026-12-31T20:00:00.000Z')
      expect(getTodayWib(earlyMorningWib)).toBe('2027-01-01')
      expect(getCurrentMonthWib(earlyMorningWib)).toBe('2027-01')
    })
  })

  describe('calculateBatchItemHpps', () => {
    it('computes distinct per-model HPPs weighted by fabric consumption and per-model tailoring fee', () => {
      // 60m weighted fabric @ Rp3.000.000 = Rp50.000/m; 40 pcs total @ Rp200.000 accessories = Rp5.000/pcs
      const hpps = calculateBatchItemHpps({
        totalFabricCost: 3000000,
        accessoriesFeeTotal: 200000,
        items: [
          {
            id: 'item-blouse',
            qty_good: 20,
            consumption_m_per_pcs: 1.2,
            unit_tailoring_fee: 28000,
          },
          {
            id: 'item-dress',
            qty_good: 20,
            consumption_m_per_pcs: 1.8,
            unit_tailoring_fee: 42000,
          },
        ],
      })

      // Blouse: (1.2 * 50.000) + 28.000 + 5.000 = 93.000
      expect(hpps['item-blouse']).toBe(93000)
      // Dress: (1.8 * 50.000) + 42.000 + 5.000 = 137.000
      expect(hpps['item-dress']).toBe(137000)
    })

    it('returns 0 HPP for items with 0 good qty', () => {
      const hpps = calculateBatchItemHpps({
        totalFabricCost: 1500000,
        accessoriesFeeTotal: 0,
        items: [
          { id: 'zero-item', qty_good: 0, consumption_m_per_pcs: 1.5, unit_tailoring_fee: 30000 },
        ],
      })
      expect(hpps['zero-item']).toBe(0)
    })
  })

  describe('formatVariantDisplayName', () => {
    it('joins product_variant_attrs instead of generic "Warna" label', () => {
      expect(
        formatVariantDisplayName('Warna', 'BW S-M', [
          { attr_name: 'Warna', attr_value: 'Broken White' },
          { attr_name: 'Ukuran', attr_value: 'S-M' },
        ])
      ).toBe('Broken White • S-M')

      expect(formatVariantDisplayName('Warna ', 'Dusty Brown', [])).toBe('Dusty Brown')
      expect(formatVariantDisplayName('Custom Size', 'Lingkar Dada 100', [])).toBe('Custom Size')
    })
  })
})
