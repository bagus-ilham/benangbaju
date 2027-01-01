import { safeLogError } from '@/lib/logger'
import { adminLogRepository } from '@/modules/admin-logs/admin-log.repository'
import { createServerClient } from '@/lib/supabase/server'
import { ApiListResponse, ApiResponse, ok, paginated, fail } from '@/lib/api-response'
import { ApiErrorCode } from '@/lib/api-errors'
import { validateSubmitReviewInput } from '@/lib/utils/validation'
import {
  ReviewDetail,
  AdminReviewListItem,
  SubmitReviewParams,
  ProductReview,
  ReviewReply,
} from './types'

export class ReviewRepository {
  async getApprovedReviews(
    productId: string,
    page = 1,
    limit = 20
  ): Promise<ApiListResponse<ReviewDetail>> {
    const supabase = await createServerClient()
    const from = (page - 1) * limit
    const to = from + limit - 1
    const { data, error, count } = await supabase
      .from('product_reviews')
      .select(
        `
        id, rating, title, body, is_anonymous, is_verified_purchase, created_at, helpful_count,
        profiles (name, avatar_url),
        review_media (id, url, type),
        review_replies (id, body, created_at, profiles (name))
      `,
        { count: 'exact' }
      )
      .eq('product_id', productId)
      .eq('status', 'approved')
      .order('is_pinned', { ascending: false })
      .order('created_at', { ascending: false })
      .range(from, to)

    if (error) {
      safeLogError('Error fetching reviews:', error)
      return paginated([], page, limit, 0)
    }

    if (!data) return paginated([], page, limit, 0)

    const result = data.map((item) => {
      const rawProfile = item.profiles
      let profiles: { name: string; avatar_url: string | null } | null = null
      if (!item.is_anonymous && rawProfile && !Array.isArray(rawProfile)) {
        profiles = {
          name: (rawProfile as any).name,
          avatar_url: (rawProfile as any).avatar_url,
        }
      }

      const rawMedia = item.review_media
      const mediaList = Array.isArray(rawMedia) ? rawMedia : []
      const review_media = mediaList.map((m) => ({
        id: m.id,
        url: m.url,
        type: m.type,
      }))

      const rawReplies = item.review_replies
      const repliesList = Array.isArray(rawReplies) ? rawReplies : []
      const review_replies = repliesList.map((r) => {
        const rawRProfile = r.profiles
        let rProfiles: { name: string } | null = null
        if (rawRProfile && !Array.isArray(rawRProfile)) {
          rProfiles = { name: (rawRProfile as any).name }
        }
        return {
          id: r.id,
          body: r.body,
          created_at: r.created_at,
          profiles: rProfiles,
        }
      })

      return {
        id: item.id,
        rating: item.rating,
        title: item.title,
        body: item.body,
        is_anonymous: item.is_anonymous,
        is_verified_purchase: item.is_verified_purchase,
        created_at: item.created_at,
        helpful_count: item.helpful_count,
        profiles,
        review_media,
        review_replies,
      }
    })

    return paginated(result, page, limit, count || 0)
  }

  async adminGetReviews(page = 1, limit = 100): Promise<ApiListResponse<AdminReviewListItem>> {
    const supabase = await createServerClient()
    const from = (page - 1) * limit
    const to = from + limit - 1
    const { data, error, count } = await supabase
      .from('product_reviews')
      .select(
        `
        id, order_item_id, product_id, variant_id, user_id, rating, title, body,
        is_anonymous, is_verified_purchase, is_pinned, status, helpful_count, created_at,
        profiles (name, email),
        products (name),
        review_media (id, url, type),
        review_replies (id, body, created_at, profiles (name))
      `,
        { count: 'exact' }
      )
      .order('created_at', { ascending: false })
      .range(from, to)

    if (error) {
      safeLogError('Error fetching admin reviews:', error)
      return fail(ApiErrorCode.INTERNAL_ERROR, 'Gagal mengambil daftar ulasan')
    }

    if (!data) return paginated([], page, limit, count || 0)

    const result = data.map((item) => {
      const rawProfile = item.profiles
      let profiles: { name: string; email: string | null } | null = null
      if (rawProfile && !Array.isArray(rawProfile)) {
        profiles = {
          name: (rawProfile as any).name,
          email: (rawProfile as any).email,
        }
      }

      const rawProduct = item.products
      let products: { name: string } | null = null
      if (rawProduct && !Array.isArray(rawProduct)) {
        products = {
          name: (rawProduct as any).name,
        }
      }

      const rawMedia = item.review_media
      const mediaList = Array.isArray(rawMedia) ? rawMedia : []
      const review_media = mediaList.map((m) => ({
        id: m.id,
        url: m.url,
        type: m.type,
      }))

      const rawReplies = item.review_replies
      const repliesList = Array.isArray(rawReplies) ? rawReplies : []
      const review_replies = repliesList.map((r) => {
        const rawRProfile = r.profiles
        let rProfiles: { name: string } | null = null
        if (rawRProfile && !Array.isArray(rawRProfile)) {
          rProfiles = { name: (rawRProfile as any).name }
        }
        return {
          id: r.id,
          body: r.body,
          created_at: r.created_at,
          profiles: rProfiles,
        }
      })

      return {
        id: item.id,
        order_item_id: item.order_item_id,
        product_id: item.product_id,
        variant_id: item.variant_id,
        user_id: item.user_id,
        rating: item.rating,
        title: item.title,
        body: item.body,
        is_anonymous: item.is_anonymous,
        is_verified_purchase: item.is_verified_purchase,
        is_pinned: item.is_pinned,
        status: item.status,
        helpful_count: item.helpful_count,
        created_at: item.created_at,
        profiles,
        products,
        review_media,
        review_replies,
      }
    })

    return paginated(result, page, limit, count || 0)
  }

  async adminUpdateReviewStatus(
    reviewId: string,
    status: 'pending' | 'approved' | 'rejected' | 'hidden'
  ): Promise<ApiResponse<ProductReview>> {
    const supabase = await createServerClient()
    const { data, error } = await supabase
      .from('product_reviews')
      .update({ status })
      .eq('id', reviewId)
      .select(
        'id, order_item_id, product_id, variant_id, user_id, rating, title, body, is_anonymous, is_verified_purchase, is_pinned, status, helpful_count, created_at'
      )
      .single()

    if (error) {
      safeLogError('Error updating review status:', error)
      return fail(ApiErrorCode.INTERNAL_ERROR, 'Gagal memperbarui status review')
    }

    await adminLogRepository.insertAdminActivityLog(
      supabase,
      'update',
      'review',
      reviewId,
      `Updated review status to ${status}`
    )

    return ok(data as ProductReview)
  }

  async adminReplyToReview(
    reviewId: string,
    body: string,
    adminId: string
  ): Promise<ApiResponse<ReviewReply>> {
    const supabase = await createServerClient()
    const { data, error } = await supabase
      .from('review_replies')
      .upsert(
        {
          review_id: reviewId,
          admin_id: adminId,
          body,
          created_at: new Date().toISOString(),
        },
        { onConflict: 'review_id' }
      )
      .select('id, review_id, admin_id, body, created_at')
      .single()

    if (error) {
      safeLogError('Error replying to review:', error)
      return fail(ApiErrorCode.INTERNAL_ERROR, 'Gagal membalas review')
    }

    await adminLogRepository.insertAdminActivityLog(
      supabase,
      'create',
      'review_reply',
      data.id,
      `Replied to review ${reviewId}`
    )

    return ok(data as ReviewReply)
  }

  async customerSubmitReview(params: SubmitReviewParams): Promise<ApiResponse<ProductReview>> {
    const validation = validateSubmitReviewInput({
      orderItemId: params.orderItemId,
      productId: params.productId,
      rating: params.rating,
      title: params.title,
      body: params.body,
      mediaUrls: params.mediaUrls,
    })
    if (!validation.valid) {
      return fail(ApiErrorCode.VALIDATION_ERROR, validation.error || 'Data ulasan tidak valid')
    }

    const supabase = await createServerClient()

    // Transactional RPC: inserts product_reviews + review_media atomically (no orphaned reviews)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: rpcRes, error: rpcErr } = await (supabase.rpc as any)('submit_product_review', {
      p_order_item_id: params.orderItemId,
      p_product_id: params.productId,
      p_variant_id: params.variantId || null,
      p_rating: params.rating,
      p_title: params.title || null,
      p_body: params.body,
      p_is_anonymous: params.isAnonymous || false,
      p_media_urls: params.mediaUrls || [],
    })

    if (rpcErr) {
      safeLogError('Error submitting review via RPC:', rpcErr)
      return fail(ApiErrorCode.INTERNAL_ERROR, 'Gagal mengirim ulasan')
    }

    if (!rpcRes || rpcRes.success !== true || !rpcRes.data) {
      return fail(
        rpcRes?.code === 'VALIDATION_ERROR' || rpcRes?.code === 'DUPLICATE_REVIEW'
          ? ApiErrorCode.VALIDATION_ERROR
          : ApiErrorCode.INTERNAL_ERROR,
        rpcRes?.message || 'Gagal mengirim ulasan'
      )
    }

    return ok(rpcRes.data as ProductReview)
  }

  async voteHelpful(reviewId: string): Promise<ApiResponse<number>> {
    const supabase = await createServerClient()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: rpcCount, error: rpcError } = await (supabase.rpc as any)(
      'increment_review_helpful',
      {
        p_review_id: reviewId,
      }
    )

    if (!rpcError && typeof rpcCount === 'number') {
      return ok(rpcCount)
    }

    safeLogError('Error voting helpful via RPC:', rpcError)
    const msg = String(rpcError?.message || '').toLowerCase()
    if (msg.includes('unauthorized')) {
      return fail(ApiErrorCode.UNAUTHORIZED, 'Silakan masuk untuk memberikan vote ulasan')
    }
    return fail(ApiErrorCode.INTERNAL_ERROR, 'Gagal menambahkan vote')
  }

  async adminTogglePinned(reviewId: string, isPinned: boolean): Promise<ApiResponse<boolean>> {
    const supabase = await createServerClient()
    const { error } = await supabase
      .from('product_reviews')
      .update({ is_pinned: isPinned })
      .eq('id', reviewId)

    if (error) {
      safeLogError('Error toggling pinned status:', error)
      return fail(ApiErrorCode.INTERNAL_ERROR, 'Gagal mengubah status pin review')
    }

    await adminLogRepository.insertAdminActivityLog(
      supabase,
      'update',
      'review',
      reviewId,
      `${isPinned ? 'Pinned' : 'Unpinned'} review ${reviewId}`
    )

    return ok(isPinned)
  }

  async adminDeleteReviewReply(replyId: string): Promise<ApiResponse<boolean>> {
    const supabase = await createServerClient()
    const { error } = await supabase.from('review_replies').delete().eq('id', replyId)

    if (error) {
      safeLogError('Error deleting review reply:', error)
      return fail(ApiErrorCode.INTERNAL_ERROR, 'Gagal menghapus balasan review')
    }

    await adminLogRepository.insertAdminActivityLog(
      supabase,
      'delete',
      'review_reply',
      replyId,
      `Deleted review reply ${replyId}`
    )

    return ok(true)
  }

  async adminDeleteReview(reviewId: string): Promise<ApiResponse<boolean>> {
    const supabase = await createServerClient()
    await supabase.from('review_replies').delete().eq('review_id', reviewId)
    await supabase.from('review_media').delete().eq('review_id', reviewId)
    const { error } = await supabase.from('product_reviews').delete().eq('id', reviewId)

    if (error) {
      safeLogError('Error deleting review:', error)
      return fail(ApiErrorCode.INTERNAL_ERROR, 'Gagal menghapus ulasan')
    }

    await adminLogRepository.insertAdminActivityLog(
      supabase,
      'delete',
      'review',
      reviewId,
      `Deleted review ${reviewId}`
    )

    return ok(true)
  }
}

export const reviewRepository = new ReviewRepository()
