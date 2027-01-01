'use server'

import { voucherService } from './voucher.service'
import { requireAdmin, requireAuth } from '@/lib/auth-guard'
import { enforceServerRateLimit } from '@/lib/rate-limit'
import { fail } from '@/lib/api-response'
import { ApiErrorCode } from '@/lib/api-errors'

// Public / Auth Actions
export async function validateVoucherAction(code: string, subtotal: number, countryCode = 'ID') {
  const { user } = await requireAuth()

  const allowed = await enforceServerRateLimit({
    key: `user:${user.id}`,
    route: 'voucher_validate',
    maxRequests: 10,
    windowSec: 60,
    failClosed: true,
  })
  if (!allowed) {
    return fail(
      ApiErrorCode.VALIDATION_ERROR,
      countryCode === 'MY'
        ? 'Too many voucher attempts. Please wait a minute and try again.'
        : 'Terlalu banyak percobaan kode voucher. Silakan tunggu 1 menit.'
    )
  }

  return voucherService.validateVoucher(code, subtotal, user.id, countryCode)
}

// Admin Actions
export async function getAdminVouchersAction(page = 1, limit = 100) {
  await requireAdmin()
  return voucherService.adminGetVouchers(page, limit)
}

export async function createAdminVoucherAction(voucherData: {
  code: string
  name: string
  currency?: 'IDR' | 'MYR'
  discount_type: 'percentage' | 'fixed'
  value: number
  min_purchase: number
  max_discount: number | null
  usage_limit: number | null
  usage_per_user: number
  is_active: boolean
  is_hidden: boolean
  applicable_countries?: string[] | null
  starts_at: string
  expires_at: string
}) {
  await requireAdmin()
  return voucherService.adminCreateVoucher(voucherData)
}

export async function updateAdminVoucherAction(
  voucherId: string,
  voucherData: {
    code: string
    name: string
    currency?: 'IDR' | 'MYR'
    discount_type: 'percentage' | 'fixed'
    value: number
    min_purchase: number
    max_discount: number | null
    usage_limit: number | null
    usage_per_user: number
    is_active: boolean
    is_hidden: boolean
    applicable_countries?: string[] | null
    starts_at: string
    expires_at: string
  }
) {
  await requireAdmin()
  return voucherService.adminUpdateVoucher(voucherId, voucherData)
}

export async function deleteAdminVoucherAction(voucherId: string) {
  await requireAdmin()
  return voucherService.adminDeleteVoucher(voucherId)
}
