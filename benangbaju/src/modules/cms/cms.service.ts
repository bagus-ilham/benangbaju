import { cmsRepository } from './cms.repository'
import type { RedirectRule, LandingPage } from './types'
import { ApiListResponse, ApiResponse, fail } from '@/lib/api-response'
import { ApiErrorCode } from '@/lib/api-errors'
import { validateRedirectRuleInput } from '@/lib/utils/validation'

export class CmsService {
  async adminGetRedirects(page = 1, limit = 20): Promise<ApiListResponse<RedirectRule>> {
    return cmsRepository.adminGetRedirects(page, limit)
  }

  async adminCreateRedirect(
    redirect: Omit<RedirectRule, 'id' | 'created_at'>
  ): Promise<ApiResponse<RedirectRule>> {
    const check = validateRedirectRuleInput(redirect)
    if (!check.valid) {
      return fail(ApiErrorCode.VALIDATION_ERROR, check.error || 'Aturan redirect tidak valid')
    }
    return cmsRepository.adminCreateRedirect({
      ...redirect,
      from_path: redirect.from_path.trim(),
      to_path: redirect.to_path.trim(),
    })
  }

  async adminUpdateRedirect(
    redirectId: string,
    redirect: Partial<Omit<RedirectRule, 'id' | 'created_at'>>
  ): Promise<ApiResponse<void>> {
    if (redirect.from_path !== undefined || redirect.to_path !== undefined || redirect.status_code !== undefined) {
      const check = validateRedirectRuleInput({
        from_path: redirect.from_path ?? '/placeholder-check',
        to_path: redirect.to_path ?? '/placeholder-target',
        status_code: redirect.status_code,
      })
      if (!check.valid) {
        return fail(ApiErrorCode.VALIDATION_ERROR, check.error || 'Aturan redirect tidak valid')
      }
    }
    return cmsRepository.adminUpdateRedirect(redirectId, redirect)
  }

  async adminDeleteRedirect(redirectId: string): Promise<ApiResponse<void>> {
    return cmsRepository.adminDeleteRedirect(redirectId)
  }

  async adminGetLandingPages(page = 1, limit = 20): Promise<ApiListResponse<LandingPage>> {
    return cmsRepository.adminGetLandingPages(page, limit)
  }

  async adminCreateLandingPage(
    landingPage: Omit<LandingPage, 'id' | 'created_at' | 'updated_at'>
  ): Promise<ApiResponse<LandingPage>> {
    return cmsRepository.adminCreateLandingPage(landingPage)
  }

  async adminUpdateLandingPage(
    landingPageId: string,
    landingPage: Partial<Omit<LandingPage, 'id' | 'created_at' | 'updated_at'>>
  ): Promise<ApiResponse<void>> {
    return cmsRepository.adminUpdateLandingPage(landingPageId, landingPage)
  }

  async adminDeleteLandingPage(landingPageId: string): Promise<ApiResponse<void>> {
    return cmsRepository.adminDeleteLandingPage(landingPageId)
  }

  async getLandingPageBySlug(slug: string): Promise<ApiResponse<LandingPage | null>> {
    return cmsRepository.getLandingPageBySlug(slug)
  }
}

export const cmsService = new CmsService()
