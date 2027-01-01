'use server'

import { reviewService } from './review.service'
import { requireAdmin, requireAuth } from '@/lib/auth-guard'
import { revalidateStorefrontCache } from '@/lib/cache-revalidation'
import { SubmitReviewParams } from './types'

// Public Actions
export async function getApprovedReviewsAction(productId: string, page = 1, limit = 20) {
  return reviewService.getApprovedReviews(productId, page, limit)
}

// Auth Actions
export async function submitReviewAction(params: Omit<SubmitReviewParams, 'userId'>) {
  const { user } = await requireAuth()
  return reviewService.customerSubmitReview({
    ...params,
    userId: user.id,
  })
}

// Admin Actions
export async function getAdminReviewsAction(page = 1, limit = 100) {
  await requireAdmin()
  return reviewService.adminGetReviews(page, limit)
}

export async function updateAdminReviewStatusAction(
  reviewId: string,
  status: 'pending' | 'approved' | 'rejected' | 'hidden'
) {
  await requireAdmin()
  const res = await reviewService.adminUpdateReviewStatus(reviewId, status)
  if (res.success) {
    revalidateStorefrontCache(['products'])
  }
  return res
}

export async function adminReplyToReviewAction(reviewId: string, body: string) {
  const { user } = await requireAdmin()
  const res = await reviewService.adminReplyToReview(reviewId, body, user.id)
  if (res.success) {
    revalidateStorefrontCache(['products'])
  }
  return res
}

export async function voteReviewHelpfulAction(reviewId: string) {
  return reviewService.voteHelpful(reviewId)
}

export async function adminToggleReviewPinnedAction(reviewId: string, isPinned: boolean) {
  await requireAdmin()
  const res = await reviewService.adminTogglePinned(reviewId, isPinned)
  if (res.success) {
    revalidateStorefrontCache(['products'])
  }
  return res
}

export async function adminDeleteReviewReplyAction(replyId: string) {
  await requireAdmin()
  const res = await reviewService.adminDeleteReviewReply(replyId)
  if (res.success) {
    revalidateStorefrontCache(['products'])
  }
  return res
}

export async function adminDeleteReviewAction(reviewId: string) {
  await requireAdmin()
  const res = await reviewService.adminDeleteReview(reviewId)
  if (res.success) {
    revalidateStorefrontCache(['products'])
  }
  return res
}
