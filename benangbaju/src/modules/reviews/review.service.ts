import { reviewRepository } from './review.repository'
import { ApiListResponse, ApiResponse } from '@/lib/api-response'
import {
  ReviewDetail,
  AdminReviewListItem,
  SubmitReviewParams,
  ProductReview,
  ReviewReply,
} from './types'

export class ReviewService {
  async getApprovedReviews(
    productId: string,
    page = 1,
    limit = 20
  ): Promise<ApiListResponse<ReviewDetail>> {
    return reviewRepository.getApprovedReviews(productId, page, limit)
  }

  async adminGetReviews(page = 1, limit = 20): Promise<ApiListResponse<AdminReviewListItem>> {
    return reviewRepository.adminGetReviews(page, limit)
  }

  async adminUpdateReviewStatus(
    reviewId: string,
    status: 'pending' | 'approved' | 'rejected' | 'hidden'
  ): Promise<ApiResponse<ProductReview>> {
    return reviewRepository.adminUpdateReviewStatus(reviewId, status)
  }

  async adminReplyToReview(
    reviewId: string,
    body: string,
    adminId: string
  ): Promise<ApiResponse<ReviewReply>> {
    return reviewRepository.adminReplyToReview(reviewId, body, adminId)
  }

  async customerSubmitReview(params: SubmitReviewParams): Promise<ApiResponse<ProductReview>> {
    return reviewRepository.customerSubmitReview(params)
  }

  async voteHelpful(reviewId: string): Promise<ApiResponse<number>> {
    const { requireAuth } = await import('@/lib/auth-guard')
    await requireAuth()
    return reviewRepository.voteHelpful(reviewId)
  }

  async adminTogglePinned(reviewId: string, isPinned: boolean): Promise<ApiResponse<boolean>> {
    return reviewRepository.adminTogglePinned(reviewId, isPinned)
  }

  async adminDeleteReviewReply(replyId: string): Promise<ApiResponse<boolean>> {
    return reviewRepository.adminDeleteReviewReply(replyId)
  }

  async adminDeleteReview(reviewId: string): Promise<ApiResponse<boolean>> {
    return reviewRepository.adminDeleteReview(reviewId)
  }
}

export const reviewService = new ReviewService()
