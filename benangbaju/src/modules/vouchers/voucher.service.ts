import { voucherRepository } from './voucher.repository'
import { ApiListResponse, ApiResponse, ok, fail, paginated } from '@/lib/api-response'
import { ApiErrorCode } from '@/lib/api-errors'
import type { Voucher, VoucherValidationResult } from './types'
import { safeLogError } from '@/lib/logger'
import { validateAdminVoucherInput } from '@/lib/utils/validation'

export class VoucherService {
  async validateVoucher(
    code: string,
    subtotal: number,
    userId: string,
    countryCode = 'ID'
  ): Promise<ApiResponse<VoucherValidationResult>> {
    const cleanCode = typeof code === 'string' ? code.trim() : ''
    if (cleanCode.length === 0 || cleanCode.length > 64) {
      return fail(ApiErrorCode.VALIDATION_ERROR, 'Kode voucher tidak valid')
    }
    if (typeof subtotal !== 'number' || !Number.isFinite(subtotal) || subtotal < 0) {
      return fail(ApiErrorCode.VALIDATION_ERROR, 'Subtotal pesanan tidak valid')
    }
    const safeCountry = countryCode === 'MY' ? 'MY' : 'ID'

    try {
      const result = await voucherRepository.validateVoucher(cleanCode, subtotal, userId, safeCountry)
      return ok(result)
    } catch (error: any) {
      safeLogError('Error in VoucherService.validateVoucher:', error)
      return fail(ApiErrorCode.VALIDATION_ERROR, error.message || 'Voucher tidak valid')
    }
  }

  async adminGetVouchers(page = 1, limit = 20): Promise<ApiListResponse<Voucher>> {
    try {
      const { data, count } = await voucherRepository.adminGetVouchers(page, limit)
      return paginated(data, page, limit, count)
    } catch (error) {
      safeLogError('Error in VoucherService.adminGetVouchers:', error)
      return fail(ApiErrorCode.INTERNAL_ERROR, 'Gagal mengambil daftar voucher')
    }
  }

  async adminCreateVoucher(voucherData: {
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
  }): Promise<ApiResponse<Voucher>> {
    const check = validateAdminVoucherInput(voucherData as unknown as Record<string, unknown>)
    if (!check.valid) {
      return fail(ApiErrorCode.VALIDATION_ERROR, check.error || 'Data voucher tidak valid')
    }

    try {
      const voucher = await voucherRepository.adminCreateVoucher(voucherData)
      return ok(voucher)
    } catch (error: any) {
      safeLogError('Error in VoucherService.adminCreateVoucher:', error)
      return fail(ApiErrorCode.VALIDATION_ERROR, error.message || 'Gagal membuat voucher')
    }
  }

  async adminUpdateVoucher(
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
  ): Promise<ApiResponse<Voucher>> {
    const check = validateAdminVoucherInput(voucherData as unknown as Record<string, unknown>)
    if (!check.valid) {
      return fail(ApiErrorCode.VALIDATION_ERROR, check.error || 'Data voucher tidak valid')
    }

    try {
      const voucher = await voucherRepository.adminUpdateVoucher(voucherId, voucherData)
      return ok(voucher)
    } catch (error: any) {
      safeLogError('Error in VoucherService.adminUpdateVoucher:', error)
      return fail(ApiErrorCode.VALIDATION_ERROR, error.message || 'Gagal memperbarui voucher')
    }
  }

  async adminDeleteVoucher(voucherId: string): Promise<ApiResponse<void>> {
    try {
      await voucherRepository.adminDeleteVoucher(voucherId)
      return ok()
    } catch (error: any) {
      safeLogError('Error in VoucherService.adminDeleteVoucher:', error)
      return fail(ApiErrorCode.VALIDATION_ERROR, error.message || 'Gagal menghapus voucher')
    }
  }
}

export const voucherService = new VoucherService()
