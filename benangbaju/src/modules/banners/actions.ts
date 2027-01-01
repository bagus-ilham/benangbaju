'use server'

import { bannerService } from './banner.service'
import { requireAdmin } from '@/lib/auth-guard'
import { revalidateStorefrontCache } from '@/lib/cache-revalidation'

// Public Actions
export async function getActiveBannersAction(page = 1, limit = 20) {
  return bannerService.getActiveBanners(page, limit)
}

// Admin Actions
export async function getAdminBannersAction(page = 1, limit = 100) {
  await requireAdmin()
  return bannerService.adminGetBanners(page, limit)
}

export async function createAdminBannerAction(bannerData: {
  title: string
  subtitle: string | null
  title_en?: string | null
  subtitle_en?: string | null
  target_market?: 'ALL' | 'ID' | 'MY'
  image_url: string
  image_mobile_url: string | null
  link_url: string | null
  position: string
  sort_order: number
  is_active: boolean
  starts_at: string | null
  ends_at: string | null
}) {
  await requireAdmin()
  const res = await bannerService.adminCreateBanner(bannerData)
  if (res.success) {
    revalidateStorefrontCache(['banners', 'homepage-data'], ['/'])
  }
  return res
}

export async function updateAdminBannerAction(
  bannerId: string,
  bannerData: {
    title?: string
    subtitle: string | null
    title_en?: string | null
    subtitle_en?: string | null
    target_market?: 'ALL' | 'ID' | 'MY'
    image_url: string
    image_mobile_url: string | null
    link_url: string | null
    position: string
    sort_order: number
    is_active: boolean
    starts_at: string | null
    ends_at: string | null
  }
) {
  await requireAdmin()
  const res = await bannerService.adminUpdateBanner(bannerId, bannerData)
  if (res.success) {
    revalidateStorefrontCache(['banners', 'homepage-data'], ['/'])
  }
  return res
}

export async function deleteAdminBannerAction(bannerId: string) {
  await requireAdmin()
  const res = await bannerService.adminDeleteBanner(bannerId)
  if (res.success) {
    revalidateStorefrontCache(['banners', 'homepage-data'], ['/'])
  }
  return res
}
