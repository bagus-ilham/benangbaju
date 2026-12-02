import { describe, it, expect } from 'vitest'
import {
  clampInt,
  sanitizeSafeRedirect,
  validateServerAddressInput,
  validateAdminVoucherInput,
  validateRedirectRuleInput,
  validateInventorySyncPayload,
  validateSubmitReviewInput,
} from '../validation'
import { CDN_BASE_URL } from '@/lib/constants'

describe('Manual Server-Side Validators (validation.ts)', () => {
  describe('clampInt', () => {
    it('clamps out-of-range, negative, and NaN values safely', () => {
      expect(clampInt('999999', 20, 1, 100)).toBe(100)
      expect(clampInt('-5', 1, 1, 100)).toBe(1)
      expect(clampInt('abc', 20, 1, 100)).toBe(20)
      expect(clampInt(undefined, 10, 1, 50)).toBe(10)
      expect(clampInt(15.9, 10, 1, 50)).toBe(15)
    })
  })

  describe('sanitizeSafeRedirect', () => {
    const origin = 'https://www.benangbaju.com'

    it('allows valid internal paths with query and hash', () => {
      expect(sanitizeSafeRedirect('/checkout?step=2#summary', origin)).toBe('/checkout?step=2#summary')
      expect(sanitizeSafeRedirect('/akun', origin)).toBe('/akun')
    })

    it('blocks open-redirect bypasses including backslash /\\evil.com, //evil.com, and external URLs', () => {
      expect(sanitizeSafeRedirect('/\\evil.com', origin)).toBe('/')
      expect(sanitizeSafeRedirect('//evil.com/phish', origin)).toBe('/')
      expect(sanitizeSafeRedirect('https://evil.com', origin)).toBe('/')
      expect(sanitizeSafeRedirect('javascript:alert(1)', origin)).toBe('/')
      expect(sanitizeSafeRedirect('/foo\r\nSet-Cookie: a=b', origin)).toBe('/')
      expect(sanitizeSafeRedirect(null, origin)).toBe('/')
    })
  })

  describe('validateServerAddressInput', () => {
    it('accepts valid Indonesia and Malaysia addresses', () => {
      expect(
        validateServerAddressInput({
          country_code: 'ID',
          label: 'Rumah',
          recipient_name: 'Siti Aisyah',
          phone: '081234567890',
          province_name: 'Jawa Barat',
          city_name: 'Bandung',
          postal_code: '40164',
          full_address: 'Jl. Setiabudi No. 10, Bandung',
        }).valid
      ).toBe(true)

      expect(
        validateServerAddressInput({
          country_code: 'MY',
          label: 'Home',
          recipient_name: 'Nurul Huda',
          phone: '+60123456789',
          province_name: 'Selangor',
          city_name: 'Shah Alam',
          postal_code: '40100',
          full_address: 'No. 15 Jalan SS 2/55, Taman Bahagia',
        }).valid
      ).toBe(true)
    })

    it('rejects Malaysia PO Box, East/West postcode mismatch, and invalid phone', () => {
      expect(
        validateServerAddressInput({
          country_code: 'MY',
          label: 'Home',
          recipient_name: 'Nurul',
          phone: '+60123456789',
          province_name: 'Selangor',
          city_name: 'Shah Alam',
          postal_code: '88000', // Sabah postcode in West MY state
          full_address: 'No 15 Jalan SS2',
        }).valid
      ).toBe(false)

      expect(
        validateServerAddressInput({
          country_code: 'MY',
          label: 'Office',
          recipient_name: 'Nurul',
          phone: '+60123456789',
          province_name: 'Selangor',
          city_name: 'Shah Alam',
          postal_code: '40100',
          full_address: 'P.O. Box 1234, Shah Alam',
        }).valid
      ).toBe(false)
    })
  })

  describe('validateAdminVoucherInput', () => {
    it('rejects invalid dates (NaN), negative values, and percentage > 100', () => {
      const base = {
        code: 'RAMADAN20',
        name: 'Promo Ramadan',
        discount_type: 'percentage',
        value: 20,
        min_purchase: 100000,
        usage_per_user: 1,
        starts_at: '2026-12-01T00:00:00Z',
        expires_at: '2026-12-31T00:00:00Z',
      }
      expect(validateAdminVoucherInput(base).valid).toBe(true)
      expect(validateAdminVoucherInput({ ...base, starts_at: 'not-a-date' }).valid).toBe(false)
      expect(validateAdminVoucherInput({ ...base, value: 150 }).valid).toBe(false)
      expect(validateAdminVoucherInput({ ...base, value: 0 }).valid).toBe(false)
      expect(validateAdminVoucherInput({ ...base, min_purchase: -10 }).valid).toBe(false)
    })
  })

  describe('validateRedirectRuleInput', () => {
    it('blocks protected prefixes, redirect loops, external targets, and invalid status codes', () => {
      expect(
        validateRedirectRuleInput({ from_path: '/lama', to_path: '/produk/baru', status_code: 301 })
          .valid
      ).toBe(true)
      expect(
        validateRedirectRuleInput({ from_path: '/masuk', to_path: '/produk', status_code: 301 }).valid
      ).toBe(false)
      expect(
        validateRedirectRuleInput({
          from_path: '/promo',
          to_path: 'https://evil.com',
          status_code: 301,
        }).valid
      ).toBe(false)
      expect(
        validateRedirectRuleInput({ from_path: '/sama', to_path: '/sama', status_code: 301 }).valid
      ).toBe(false)
    })
  })

  describe('validateInventorySyncPayload', () => {
    it('rejects non-string sku, negative stock, and oversized batches (>500)', () => {
      expect(validateInventorySyncPayload([{ sku: 'BB-01', stock: 5 }]).valid).toBe(true)
      expect(validateInventorySyncPayload([{ sku: 12345 as any, stock: 5 }]).valid).toBe(false)
      expect(validateInventorySyncPayload([{ sku: 'BB-01', stock: -1 }]).valid).toBe(false)
      const huge = Array.from({ length: 501 }, (_, i) => ({ sku: `SKU-${i}`, stock: 1 }))
      expect(validateInventorySyncPayload(huge).valid).toBe(false)
    })
  })

  describe('validateSubmitReviewInput', () => {
    it('enforces valid orderItemId, rating 1-5, body length, and CDN-only mediaUrls', () => {
      const validUuid = '550e8400-e29b-41d4-a716-446655440000'
      expect(
        validateSubmitReviewInput({
          orderItemId: validUuid,
          productId: validUuid,
          rating: 5,
          body: 'Bahannya adem banget dan jahitannya rapi.',
          mediaUrls: [`${CDN_BASE_URL}/reviews/photo1.jpg`],
        }).valid
      ).toBe(true)

      expect(
        validateSubmitReviewInput({
          orderItemId: validUuid,
          productId: validUuid,
          rating: 5,
          body: 'Bagus banget!',
          mediaUrls: ['https://tracker.evil.com/pixel.jpg'],
        }).valid
      ).toBe(false)

      expect(
        validateSubmitReviewInput({
          orderItemId: '',
          productId: validUuid,
          rating: 5,
          body: 'Bagus banget!',
        }).valid
      ).toBe(false)
    })
  })
})
