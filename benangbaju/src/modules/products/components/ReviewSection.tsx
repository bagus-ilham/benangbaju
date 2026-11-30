/* eslint-disable react/no-unescaped-entities */
'use client'

import React, { useState, useMemo } from 'react'
import Image from 'next/image'
import { motion, AnimatePresence } from 'framer-motion'
import { HandDrawnIcon } from '@/shared/components'
import { useReviews } from '@/modules/reviews/hooks/useReviews'
import { ProductRatingSummary } from '@/modules/products/types'
import { cn, formatDate } from '@/lib/utils'
import { useMarket } from '@/shared/stores/marketStore'
import { getProxiedImageUrl } from '@/lib/getImageUrl'

import toast from 'react-hot-toast'
import { voteReviewHelpfulAction } from '@/modules/reviews/actions'

interface ReviewHelpfulButtonProps {
  reviewId: string
  initialCount: number
}

function ReviewHelpfulButton({ reviewId, initialCount }: ReviewHelpfulButtonProps) {
  const market = useMarket()
  const isMY = market === 'MY'
  const [count, setCount] = React.useState(initialCount)
  const [hasVoted, setHasVoted] = React.useState(false)
  const [isSubmitting, setIsSubmitting] = React.useState(false)

  const handleVote = async () => {
    if (hasVoted || isSubmitting) return
    setIsSubmitting(true)
    try {
      const res = await voteReviewHelpfulAction(reviewId)
      if (res.success && res.data !== undefined) {
        setCount(res.data)
        setHasVoted(true)
        toast.success(isMY ? 'Thank you for your feedback!' : 'Terima kasih atas masukan Anda!')
      } else {
        toast.error(isMY ? 'Failed to submit feedback.' : 'Gagal mengirim tanggapan.')
      }
    } catch {
      toast.error('Terjadi kesalahan.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <button
      type="button"
      onClick={handleVote}
      disabled={hasVoted || isSubmitting}
      className={cn(
        'inline-flex items-center text-[10px] space-x-1.5 font-sans px-3 py-1 rounded-full border transition-all',
        hasVoted
          ? 'bg-brand-gold/70 border-brand-gold-stroke/50 text-brand-plum font-bold cursor-default'
          : 'bg-brand-card border-brand-plum/12 text-neutral-500 hover:text-brand-plum hover:border-brand-plum/25 cursor-pointer'
      )}
    >
      <HandDrawnIcon name="thumbs-up" className="h-3 w-3" />
      <span>
        {hasVoted ? (isMY ? 'Helpful' : 'Terbantu') : isMY ? 'Helpful' : 'Membantu'} ({count})
      </span>
    </button>
  )
}

interface ReviewSectionProps {
  productId: string
  ratingSummary: ProductRatingSummary | null
}

export function ReviewSection({ productId, ratingSummary }: ReviewSectionProps): React.JSX.Element {
  const market = useMarket()
  const isMY = market === 'MY'
  const { data: reviewsRes, isLoading } = useReviews(productId)
  const reviews = useMemo(() => reviewsRes?.data || [], [reviewsRes?.data])
  const [mediaFilterOnly, setMediaFilterOnly] = useState(false)
  const [previewMediaUrl, setPreviewMediaUrl] = useState<string | null>(null)

  const total = ratingSummary?.total_reviews ?? reviews.length
  const avgRating =
    ratingSummary?.avg_rating ??
    (reviews.length > 0 ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length : 0)

  const starCounts = useMemo(() => {
    const counts: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 }
    reviews.forEach((r) => {
      const rounded = Math.min(5, Math.max(1, Math.round(r.rating)))
      counts[rounded] = (counts[rounded] || 0) + 1
    })
    return counts
  }, [reviews])

  const reviewsWithPhotosCount = useMemo(
    () => reviews.filter((r) => r.review_media && r.review_media.length > 0).length,
    [reviews]
  )

  const filteredReviews = useMemo(
    () =>
      mediaFilterOnly
        ? reviews.filter((r) => r.review_media && r.review_media.length > 0)
        : reviews,
    [reviews, mediaFilterOnly]
  )

  const renderStars = (rating: number, className = 'h-3.5 w-3.5') => {
    return Array.from({ length: 5 }).map((_, i) => (
      <HandDrawnIcon
        key={i}
        name={i < Math.round(rating) ? 'star-filled' : 'star'}
        className={cn(className, i < Math.round(rating) ? 'opacity-100' : 'opacity-35')}
      />
    ))
  }

  if (isLoading) {
    return (
      <div className="py-10 space-y-4">
        <h2 className="text-xl font-serif font-semibold text-brand-plum">
          {isMY ? 'Customer Reviews' : 'Ulasan Pembeli'} ({total})
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="h-52 bg-brand-card border border-brand-plum/10 rounded-3xl skeleton-shimmer" />
          <div className="md:col-span-2 space-y-4">
            <div className="h-24 bg-brand-card rounded-2xl skeleton-shimmer" />
            <div className="h-24 bg-brand-card rounded-2xl skeleton-shimmer" />
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="py-12 border-t border-brand-plum/10 space-y-8">
      <div className="flex flex-col md:flex-row md:space-x-10 space-y-6 md:space-y-0 items-start">
        {/* Left: Ratings Summary + Distribution Bars */}
        <div className="flex flex-col space-y-4 w-full md:w-1/3 bg-brand-card border border-brand-plum/12 p-6 md:p-7 rounded-3xl shadow-2xs relative overflow-hidden">
          <div className="card-accent-bar" />
          <div className="space-y-0.5">
            <span className="inline-block text-sm font-accent font-bold text-brand-blue-text leading-none">
              {isMY ? 'Customer Love' : 'Kata Mereka'}
            </span>
            <h2 className="text-xl font-serif font-semibold tracking-tight text-brand-plum">
              {isMY ? 'Customer Reviews' : 'Ulasan Pembeli'}
            </h2>
          </div>

          <div className="flex items-center gap-4 pt-1">
            <div>
              <div className="flex items-baseline space-x-1">
                <span className="text-4xl font-sans font-bold text-brand-plum tracking-tight">
                  {avgRating.toFixed(1)}
                </span>
                <span className="text-xs text-brand-plum/60 font-sans">/ 5.0</span>
              </div>
              <div className="flex space-x-1 mt-1">{renderStars(avgRating, 'h-3.5 w-3.5')}</div>
            </div>
            <p className="text-xs text-neutral-500 font-sans leading-relaxed">
              {isMY
                ? `${total} verified reviews`
                : `Dari ${total} ulasan terverifikasi`}
            </p>
          </div>

          {/* 5-1 Star Breakdown */}
          {reviews.length > 0 && (
            <div className="space-y-1.5 pt-3 border-t border-brand-plum/10">
              {[5, 4, 3, 2, 1].map((star) => {
                const count = starCounts[star] || 0
                const pct = reviews.length > 0 ? Math.round((count / reviews.length) * 100) : 0
                return (
                  <div key={star} className="flex items-center gap-2.5 text-[11px] font-sans">
                    <span className="w-7 flex items-center gap-1 font-semibold text-brand-plum shrink-0">
                      <span>{star}</span>
                      <HandDrawnIcon name="star-filled" className="w-2.5 h-2.5" />
                    </span>
                    <div className="flex-1 h-1.5 bg-brand-surface rounded-full overflow-hidden">
                      <div
                        className="h-full bg-brand-plum rounded-full transition-all duration-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-6 text-right text-[10px] text-neutral-400 tabular-nums shrink-0">
                      {count}
                    </span>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Right: Reviews List */}
        <div className="flex-1 w-full space-y-5">
          {reviewsWithPhotosCount > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMediaFilterOnly(false)}
                className={cn(
                  'px-3.5 py-1.5 rounded-full text-[11px] font-sans font-bold uppercase tracking-wider border transition-all cursor-pointer',
                  !mediaFilterOnly
                    ? 'bg-brand-plum text-brand-cream border-brand-plum'
                    : 'bg-brand-card text-neutral-600 border-brand-plum/15 hover:text-brand-plum'
                )}
              >
                {isMY ? `All (${reviews.length})` : `Semua (${reviews.length})`}
              </button>
              <button
                type="button"
                onClick={() => setMediaFilterOnly(true)}
                className={cn(
                  'px-3.5 py-1.5 rounded-full text-[11px] font-sans font-bold uppercase tracking-wider border transition-all cursor-pointer',
                  mediaFilterOnly
                    ? 'bg-brand-plum text-brand-cream border-brand-plum'
                    : 'bg-brand-card text-neutral-600 border-brand-plum/15 hover:text-brand-plum'
                )}
              >
                {isMY
                  ? `With Photos (${reviewsWithPhotosCount})`
                  : `Dengan Foto (${reviewsWithPhotosCount})`}
              </button>
            </div>
          )}

          {filteredReviews.length === 0 ? (
            <div className="p-8 rounded-3xl border border-dashed border-brand-plum/15 bg-brand-card/70 text-center space-y-1.5">
              <p className="text-base font-serif font-semibold text-brand-plum">
                {isMY ? 'No Reviews Yet' : 'Belum Ada Ulasan'}
              </p>
              <p className="text-xs text-neutral-600 font-sans">
                {isMY
                  ? 'Be the first to share your thoughts on this piece.'
                  : 'Jadilah yang pertama berbagi pengalaman memakai produk ini.'}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredReviews.map((review) => (
                <div
                  key={review.id}
                  className="p-5 sm:p-6 bg-brand-card border border-brand-plum/10 rounded-2xl shadow-2xs space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-col space-y-1">
                      <span className="text-sm font-sans font-semibold text-brand-plum">
                        {review.is_anonymous
                          ? isMY
                            ? 'Anonymous'
                            : 'Anonim'
                          : review.profiles?.name || 'Customer'}
                      </span>
                      <div className="flex items-center space-x-2">
                        <div className="flex">{renderStars(review.rating)}</div>
                        {review.is_verified_purchase && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-brand-blue-soft/80 text-[9px] uppercase tracking-wider text-brand-plum font-sans font-bold">
                            <HandDrawnIcon name="check-circle" className="h-2.5 w-2.5 mr-1" />
                            {isMY ? 'Verified Purchase' : 'Terverifikasi'}
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="text-[10px] text-neutral-400 font-sans">
                      {formatDate(review.created_at)}
                    </span>
                  </div>

                  {review.title && (
                    <h3 className="text-sm font-sans font-semibold text-brand-plum">
                      {review.title}
                    </h3>
                  )}

                  <p className="text-xs md:text-sm text-neutral-600 font-sans leading-relaxed">
                    {review.body}
                  </p>

                  {/* Review Media Attachments */}
                  {review.review_media && review.review_media.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {review.review_media.map((media) => (
                        <button
                          key={media.id}
                          type="button"
                          onClick={() => setPreviewMediaUrl(media.url)}
                          className="relative aspect-square w-16 bg-brand-surface/65 border border-brand-plum/12 overflow-hidden rounded-xl shadow-2xs hover:scale-105 transition-transform cursor-zoom-in"
                          aria-label={isMY ? 'View review photo' : 'Perbesar foto ulasan'}
                        >
                          <Image
                            src={getProxiedImageUrl(media.url)}
                            alt="Media review"
                            fill
                            sizes="64px"
                            className="object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Helpful Button */}
                  <div className="flex items-center justify-between pt-1">
                    <ReviewHelpfulButton reviewId={review.id} initialCount={review.helpful_count} />
                  </div>

                  {/* Admin Reply */}
                  {review.review_replies && review.review_replies.length > 0 && (
                    <div className="bg-brand-blue-soft/45 p-4 border-l-3 border-brand-plum mt-3 space-y-1 rounded-r-2xl rounded-l-sm">
                      <p className="text-sm font-accent font-bold text-brand-plum leading-none">
                        {isMY ? 'Reply from Benangbaju' : 'Balasan dari Benangbaju'}
                      </p>
                      <p className="text-xs text-brand-plum/85 font-sans leading-relaxed italic pt-1">
                        "{review.review_replies[0].body}"
                      </p>
                      <p className="text-[9px] text-brand-plum/60 font-sans">
                        {formatDate(review.review_replies[0].created_at)}
                      </p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Lightbox for Review Media */}
      <AnimatePresence>
        {previewMediaUrl && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setPreviewMediaUrl(null)}
            className="fixed inset-0 z-50 bg-neutral-950/85 backdrop-blur-md flex items-center justify-center p-4"
          >
            <button
              type="button"
              onClick={() => setPreviewMediaUrl(null)}
              className="absolute top-5 right-5 p-2.5 bg-white/15 hover:bg-white/25 text-white rounded-full cursor-pointer"
              aria-label="Tutup foto"
            >
              <HandDrawnIcon name="close" className="w-5 h-5 brightness-0 invert" />
            </button>
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-2xl h-[75vh] flex items-center justify-center"
            >
              <Image
                src={getProxiedImageUrl(previewMediaUrl)}
                alt="Foto ulasan pembeli"
                fill
                sizes="90vw"
                className="object-contain rounded-2xl"
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
