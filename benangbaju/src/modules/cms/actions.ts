'use server'

import { cmsService } from './cms.service'
import { requireAdmin } from '@/lib/auth-guard'
import { revalidateStorefrontCache } from '@/lib/cache-revalidation'
import type { RedirectRule, LandingPage } from './types'

export async function adminGetRedirectsAction(page = 1, limit = 200) {
  await requireAdmin()
  return cmsService.adminGetRedirects(page, limit)
}

export async function adminCreateRedirectAction(redirect: Omit<RedirectRule, 'id' | 'created_at'>) {
  await requireAdmin()
  return cmsService.adminCreateRedirect(redirect)
}

export async function adminUpdateRedirectAction(
  redirectId: string,
  redirect: Partial<Omit<RedirectRule, 'id' | 'created_at'>>
) {
  await requireAdmin()
  return cmsService.adminUpdateRedirect(redirectId, redirect)
}

export async function adminDeleteRedirectAction(redirectId: string) {
  await requireAdmin()
  return cmsService.adminDeleteRedirect(redirectId)
}

export async function adminGetLandingPagesAction(page = 1, limit = 100) {
  await requireAdmin()
  return cmsService.adminGetLandingPages(page, limit)
}

export async function adminCreateLandingPageAction(
  landingPage: Omit<LandingPage, 'id' | 'created_at' | 'updated_at'>
) {
  await requireAdmin()
  const res = await cmsService.adminCreateLandingPage(landingPage)
  if (res.success) {
    revalidateStorefrontCache(
      ['cms-pages', `cms-page-${landingPage.slug}`],
      [`/${landingPage.slug}`]
    )
  }
  return res
}

export async function adminUpdateLandingPageAction(
  landingPageId: string,
  landingPage: Partial<Omit<LandingPage, 'id' | 'created_at' | 'updated_at'>>
) {
  await requireAdmin()
  const res = await cmsService.adminUpdateLandingPage(landingPageId, landingPage)
  if (res.success) {
    const tags = ['cms-pages']
    const paths: string[] = []
    if (landingPage.slug) {
      tags.push(`cms-page-${landingPage.slug}`)
      paths.push(`/${landingPage.slug}`)
    }
    revalidateStorefrontCache(tags, paths)
  }
  return res
}

export async function adminDeleteLandingPageAction(landingPageId: string) {
  await requireAdmin()
  const res = await cmsService.adminDeleteLandingPage(landingPageId)
  if (res.success) {
    revalidateStorefrontCache(['cms-pages'])
  }
  return res
}
