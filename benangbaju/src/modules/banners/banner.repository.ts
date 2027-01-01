import { safeLogError } from '@/lib/logger'
import { adminLogRepository } from '@/modules/admin-logs/admin-log.repository'
import { createServerClient } from '@/lib/supabase/server'
import { createStaticClient } from '@/lib/supabase/static'
import { ApiListResponse, ApiResponse, ok, paginated, fail } from '@/lib/api-response'
import { ApiErrorCode } from '@/lib/api-errors'
import type { Banner } from './types'

export class BannerRepository {
  async getActiveBanners(page = 1, limit = 20): Promise<ApiListResponse<Banner>> {
    const supabase = createStaticClient()
    const now = new Date().toISOString()

    const from = (page - 1) * limit
    const to = from + limit - 1

    const { data, error, count } = await supabase
      .from('banners')
      .select(
        'id, title, subtitle, title_en, subtitle_en, target_market, image_url, image_mobile_url, link_url, position, sort_order, is_active, starts_at, ends_at, created_at',
        { count: 'exact' }
      )
      .eq('is_active', true)
      .or(`starts_at.is.null,starts_at.lte.${now}`)
      .or(`ends_at.is.null,ends_at.gte.${now}`)
      .order('sort_order', { ascending: true })
      .range(from, to)

    if (error) {
      safeLogError('Error fetching banners:', error)
      return fail(ApiErrorCode.INTERNAL_ERROR, 'Gagal mengambil banner')
    }

    return paginated(data || [], page, limit, count || 0)
  }

  async adminGetBanners(page = 1, limit = 100): Promise<ApiListResponse<Banner>> {
    const supabase = await createServerClient()
    const from = (page - 1) * limit
    const to = from + limit - 1
    const { data, error, count } = await supabase
      .from('banners')
      .select(
        'id, title, subtitle, title_en, subtitle_en, target_market, image_url, image_mobile_url, link_url, position, sort_order, is_active, starts_at, ends_at, created_at',
        { count: 'exact' }
      )
      .order('sort_order', { ascending: true })
      .range(from, to)

    if (error) {
      safeLogError('Error fetching admin banners:', error)
      return fail(ApiErrorCode.INTERNAL_ERROR, 'Gagal mengambil banner admin')
    }

    return paginated(data || [], page, limit, count || 0)
  }

  async adminCreateBanner(bannerData: {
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
  }): Promise<ApiResponse<Banner>> {
    const supabase = await createServerClient()
    const { data, error } = await supabase
      .from('banners')
      .insert(bannerData)
      .select(
        'id, title, subtitle, title_en, subtitle_en, target_market, image_url, image_mobile_url, link_url, position, sort_order, is_active, starts_at, ends_at, created_at'
      )
      .single()

    if (error) {
      safeLogError('Error creating banner:', error)
      return fail(ApiErrorCode.INTERNAL_ERROR, 'Gagal membuat banner')
    }

    await adminLogRepository.insertAdminActivityLog(
      supabase,
      'create',
      'banner',
      data.id,
      `Created banner ${bannerData.title || 'Untitled'}`
    )

    return ok(data)
  }

  async adminUpdateBanner(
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
  ): Promise<ApiResponse<Banner>> {
    const supabase = await createServerClient()
    const { data: oldBanner } = await supabase
      .from('banners')
      .select('image_url, image_mobile_url')
      .eq('id', bannerId)
      .maybeSingle()

    const { data, error } = await supabase
      .from('banners')
      .update(bannerData)
      .eq('id', bannerId)
      .select(
        'id, title, subtitle, title_en, subtitle_en, target_market, image_url, image_mobile_url, link_url, position, sort_order, is_active, starts_at, ends_at, created_at'
      )
      .single()

    if (error) {
      safeLogError('Error updating banner:', error)
      return fail(ApiErrorCode.INTERNAL_ERROR, 'Gagal memperbarui banner')
    }

    if (oldBanner) {
      const { deleteImageByUrlServer } = await import('@/lib/supabase/storage-server')
      if (oldBanner.image_url && bannerData.image_url !== oldBanner.image_url) {
        await deleteImageByUrlServer(supabase, oldBanner.image_url, 'banners').catch(() => {})
      }
      if (
        oldBanner.image_mobile_url &&
        bannerData.image_mobile_url !== oldBanner.image_mobile_url
      ) {
        await deleteImageByUrlServer(supabase, oldBanner.image_mobile_url, 'banners').catch(() => {})
      }
    }

    await adminLogRepository.insertAdminActivityLog(
      supabase,
      'update',
      'banner',
      bannerId,
      `Updated banner ${bannerData.title || 'Untitled'}`
    )

    return ok(data)
  }

  async adminDeleteBanner(bannerId: string): Promise<ApiResponse<void>> {
    const supabase = await createServerClient()
    // 1. Fetch images associated with this banner before delete
    const { data: banner } = await supabase
      .from('banners')
      .select('image_url, image_mobile_url')
      .eq('id', bannerId)
      .maybeSingle()

    // 2. Delete banner DB record first
    const { error } = await supabase.from('banners').delete().eq('id', bannerId)

    if (error) {
      safeLogError('Error deleting banner:', error)
      return fail(ApiErrorCode.INTERNAL_ERROR, 'Gagal menghapus banner')
    }

    // 3. If DB delete succeeds, clean up physical images from Supabase Storage
    if (banner) {
      const { deleteImageByUrlServer } = await import('@/lib/supabase/storage-server')
      const cleanupPromises = []
      if (banner.image_url)
        cleanupPromises.push(deleteImageByUrlServer(supabase, banner.image_url, 'banners').catch(() => {}))
      if (banner.image_mobile_url)
        cleanupPromises.push(deleteImageByUrlServer(supabase, banner.image_mobile_url, 'banners').catch(() => {}))
      if (cleanupPromises.length > 0) {
        await Promise.all(cleanupPromises)
      }
    }

    await adminLogRepository.insertAdminActivityLog(
      supabase,
      'delete',
      'banner',
      bannerId,
      `Deleted banner ${bannerId}`
    )

    return ok()
  }
}

export const bannerRepository = new BannerRepository()
