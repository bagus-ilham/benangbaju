'use client'

import React, { useMemo, useState } from 'react'
import {
  useAdminReviews,
  useAdminUpdateReviewStatus,
  useAdminReplyToReview,
} from '@/app/admin/hooks/useAdmin'
import {
  useAdminDeleteReview,
  useAdminDeleteReviewReply,
} from '@/modules/reviews/hooks/useAdminReviews'
import {
  Button,
  Modal,
  AdminPageHeader,
  AdminSearchInput,
  Pagination,
  Textarea,
  HandDrawnIcon,
  ReviewStatusBadge,
} from '@/shared/components'
import { useClientPagination } from '@/shared/hooks/useClientPagination'
import { cn, formatDate } from '@/lib/utils'
import { useAuthStore } from '@/modules/users/stores/authStore'
import toast from 'react-hot-toast'
import type { AdminReviewListItem } from '@/modules/reviews/types'
import Image from 'next/image'
import { getProxiedImageUrl } from '@/lib/getImageUrl'

export default function AdminReviewsPage(): React.JSX.Element {
  const { data: reviewsRes, isLoading, isError, refetch } = useAdminReviews()
  const reviews = useMemo(() => reviewsRes?.data || [], [reviewsRes])
  const { user } = useAuthStore()

  const updateStatusMutation = useAdminUpdateReviewStatus()
  const replyMutation = useAdminReplyToReview()
  const deleteReplyMutation = useAdminDeleteReviewReply()
  const deleteReviewMutation = useAdminDeleteReview()

  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected' | 'hidden'>('all')

  const filteredReviews = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return reviews.filter((rev) => {
      if (statusFilter !== 'all' && rev.status !== statusFilter) return false
      if (q) {
        const hay = `${rev.products?.name || ''} ${rev.profiles?.name || ''} ${rev.title || ''} ${rev.body || ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [reviews, searchQuery, statusFilter])

  const pagination = useClientPagination(filteredReviews, { initialPageSize: 15 })

  const handleDeleteReply = async (replyId: string) => {
    if (!confirm('Hapus balasan admin pada ulasan ini?')) return
    try {
      await deleteReplyMutation.mutateAsync(replyId)
      toast.success('Balasan admin dihapus')
      refetch()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menghapus balasan')
    }
  }

  const handleDeleteReview = async (reviewId: string) => {
    if (!confirm('Hapus permanen ulasan ini beserta balasan & lampirannya?')) return
    try {
      await deleteReviewMutation.mutateAsync(reviewId)
      toast.success('Ulasan berhasil dihapus')
      refetch()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menghapus ulasan')
    }
  }

  // Reply Modal Control
  const [selectedReview, setSelectedReview] = useState<AdminReviewListItem | null>(null)
  const [replyText, setReplyText] = useState('')

  const handleOpenReplyModal = (rev: AdminReviewListItem) => {
    setSelectedReview(rev)
    const existingReply = rev.review_replies?.[0]?.body || ''
    setReplyText(existingReply)
  }

  const handleUpdateStatus = async (
    reviewId: string,
    status: 'approved' | 'rejected' | 'hidden' | 'pending'
  ) => {
    toast.loading('Memperbarui status ulasan...', { id: 'update-status' })
    try {
      await updateStatusMutation.mutateAsync({ reviewId, status })
      toast.success('Status ulasan berhasil diperbarui!', { id: 'update-status' })
      refetch()
    } catch {
      toast.error('Gagal memperbarui status ulasan', { id: 'update-status' })
    }
  }

  const handleSaveReply = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedReview || !user) return
    if (!replyText.trim()) {
      toast.error('Teks balasan tidak boleh kosong')
      return
    }

    toast.loading('Menyimpan balasan...', { id: 'save-reply' })
    try {
      await replyMutation.mutateAsync({
        reviewId: selectedReview.id,
        body: replyText.trim(),
      })
      toast.success('Balasan berhasil disimpan!', { id: 'save-reply' })
      setSelectedReview(null)
      refetch()
    } catch {
      toast.error('Gagal menyimpan balasan', { id: 'save-reply' })
    }
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Ulasan Produk"
        subtitle="Moderasi ulasan produk dan berikan balasan ke pelanggan."
      />

      {/* Search & Status Filter */}
      <div className="border border-neutral-200 bg-brand-cream p-4 rounded-2xl flex flex-wrap items-center gap-3">
        <AdminSearchInput
          value={searchQuery}
          onChange={(val) => {
            setSearchQuery(val)
            pagination.setPage(1)
          }}
          placeholder="Cari produk, nama pengulas, isi ulasan..."
          containerClassName="flex-1 min-w-[200px] max-w-md"
        />
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as 'all' | 'pending' | 'approved' | 'rejected' | 'hidden')
            pagination.setPage(1)
          }}
          className="rounded-xl border border-neutral-300 px-3 py-2 text-xs bg-white"
        >
          <option value="all">Semua Status ({reviews.length})</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="hidden">Hidden</option>
        </select>
      </div>

      {/* Main Table */}
      <div className="border border-neutral-200 bg-brand-cream rounded-2xl overflow-hidden">
        {isLoading ? (
          <div className="py-24 text-center">
            <p className="text-neutral-400 text-xs tracking-widest uppercase animate-pulse">
              Memuat ulasan...
            </p>
          </div>
        ) : isError ? (
          <div className="py-24 text-center">
            <p className="text-red-500 text-xs font-semibold uppercase">
              Gagal memuat ulasan dari server
            </p>
            <Button
              onClick={() => refetch()}
              variant="outline"
              className="mt-4 text-xs font-bold uppercase border-neutral-200 py-2 px-3 mx-auto block"
            >
              Coba Lagi
            </Button>
          </div>
        ) : filteredReviews.length === 0 ? (
          <div className="py-24 text-center text-neutral-400 italic text-xs">
            Tidak ada ulasan yang cocok dengan filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-sans">
              <thead>
                <tr className="bg-neutral-50/50 border-b border-neutral-200 text-neutral-400 uppercase tracking-widest font-bold text-[10px]">
                  <th className="py-3 px-5">Produk</th>
                  <th className="py-3 px-4">Pengulas</th>
                  <th className="py-3 px-4">Bintang / Ulasan</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 text-neutral-700 font-medium">
                {pagination.paginatedItems.map((rev: AdminReviewListItem) => (
                  <tr key={rev.id} className="hover:bg-neutral-50/20 transition duration-150">
                    <td className="py-4 px-5">
                      <span className="font-semibold text-neutral-900 text-sm block">
                        {rev.products?.name || 'Produk'}
                      </span>
                    </td>
                    <td className="py-4 px-4 text-neutral-600">
                      <p>{rev.is_anonymous ? 'Anonim' : rev.profiles?.name || 'Pelanggan'}</p>
                      <p className="text-[10px] text-neutral-400 font-normal">
                        {formatDate(rev.created_at)}
                      </p>
                    </td>
                    <td className="py-4 px-4 space-y-1 max-w-sm">
                      <div className="flex items-center space-x-0.5">
                        {Array.from({ length: 5 }).map((_, idx) => (
                          <HandDrawnIcon
                            key={idx}
                            name={idx < rev.rating ? 'star-filled' : 'star'}
                            className={cn('h-3.5 w-3.5', idx < rev.rating ? 'opacity-100' : 'opacity-40')}
                          />
                        ))}
                      </div>
                      {rev.title && <p className="font-bold text-neutral-800">{rev.title}</p>}
                      <p className="text-neutral-600 leading-relaxed font-normal">{rev.body}</p>

                      {/* Review Media Previews */}
                      {rev.review_media && rev.review_media.length > 0 && (
                        <div className="flex gap-2 mt-2">
                          {rev.review_media.map((media) => (
                            <a
                              key={media.id}
                              href={media.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="block border border-neutral-200 hover:border-brand-blue-stroke transition-colors relative w-12 h-12"
                            >
                              <Image
                                src={getProxiedImageUrl(media.url)}
                                alt="Review attachment"
                                fill
                                sizes="48px"
                                className="object-cover"
                              />
                            </a>
                          ))}
                        </div>
                      )}

                      {rev.review_replies?.length > 0 && (
                        <div className="bg-neutral-100/60 p-2 border-l-2 border-neutral-900 mt-2 font-normal text-[11px] flex items-start justify-between gap-2">
                          <div>
                            <span className="font-bold text-neutral-800 text-[10px] uppercase block">
                              Balasan Admin:
                            </span>
                            <span className="italic block mt-0.5 text-neutral-600">
                              {rev.review_replies[0].body}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteReply(rev.review_replies[0].id)}
                            className="text-neutral-400 hover:text-red-600 p-0.5 shrink-0 cursor-pointer"
                            title="Hapus balasan admin"
                          >
                            <HandDrawnIcon name="trash" size={12} />
                          </button>
                        </div>
                      )}
                    </td>
                    <td className="py-4 px-4 text-center">
                      <ReviewStatusBadge status={rev.status} />
                    </td>
                    <td className="py-4 px-5 text-right space-x-1 whitespace-nowrap">
                      {rev.status !== 'approved' && (
                        <Button
                          onClick={() => handleUpdateStatus(rev.id, 'approved')}
                          className="bg-green-600 hover:bg-green-700 text-white border-green-600 text-[10px] py-1.5 px-2.5 font-bold uppercase"
                        >
                          Setujui
                        </Button>
                      )}
                      {rev.status !== 'rejected' && (
                        <Button
                          onClick={() => handleUpdateStatus(rev.id, 'rejected')}
                          className="bg-red-600 hover:bg-red-700 text-white border-red-600 text-[10px] py-1.5 px-2.5 font-bold uppercase"
                        >
                          Tolak
                        </Button>
                      )}
                      {rev.status !== 'hidden' && (
                        <Button
                          onClick={() => handleUpdateStatus(rev.id, 'hidden')}
                          variant="outline"
                          className="text-[10px] py-1.5 px-2.5 font-bold uppercase border-neutral-200 text-neutral-500 hover:text-neutral-900"
                        >
                          Sembunyikan
                        </Button>
                      )}
                      <Button
                        onClick={async () => {
                          try {
                            const { adminToggleReviewPinnedAction } =
                              await import('@/modules/reviews/actions')
                            await adminToggleReviewPinnedAction(rev.id, !rev.is_pinned)
                            toast.success(
                              rev.is_pinned
                                ? 'Semat ulasan dibatalkan'
                                : 'Ulasan disematkan ke atas!'
                            )
                            refetch()
                          } catch {
                            toast.error('Gagal mengubah status pin')
                          }
                        }}
                        variant="outline"
                        className={cn(
                          'text-[10px] py-1.5 px-2.5 font-bold uppercase border-neutral-200',
                          rev.is_pinned
                            ? 'bg-amber-50 text-amber-700 border-amber-300'
                            : 'text-neutral-500 hover:text-neutral-900'
                        )}
                      >
                        <HandDrawnIcon name="tag" className="h-3 w-3 mr-1 inline" /> {rev.is_pinned ? 'Unpin' : 'Pin'}
                      </Button>
                      <Button
                        onClick={() => handleOpenReplyModal(rev)}
                        variant="outline"
                        className="text-[10px] py-1.5 px-2.5 font-bold uppercase border-neutral-800 text-neutral-800 hover:bg-neutral-50 inline-flex items-center"
                      >
                        <HandDrawnIcon name="message" className="h-3 w-3 mr-1" /> Balas
                      </Button>
                      <Button
                        onClick={() => handleDeleteReview(rev.id)}
                        variant="outline"
                        className="p-1.5 border-red-100 text-red-400 hover:text-red-600 hover:bg-red-50"
                        title="Hapus ulasan permanen"
                      >
                        <HandDrawnIcon name="trash" className="h-3.5 w-3.5" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Pagination
        currentPage={pagination.page}
        totalPages={pagination.totalPages}
        onPageChange={pagination.setPage}
        totalItems={pagination.totalItems}
        itemsPerPage={pagination.pageSize}
      />

      {/* Reply Modal */}
      {selectedReview && (
        <Modal
          isOpen={!!selectedReview}
          onClose={() => setSelectedReview(null)}
          title="Tulis Balasan Ulasan"
        >
          <form onSubmit={handleSaveReply} className="space-y-4 text-xs font-sans">
            <div className="p-3 bg-neutral-50 border border-neutral-200 rounded-2xl leading-relaxed text-neutral-600 font-normal">
              <span className="font-bold text-neutral-800 block">Ulasan Pelanggan:</span>
              <span className="italic block mt-1">&quot;{selectedReview.body}&quot;</span>
            </div>

            <Textarea
              label="Tulis Balasan Admin"
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder="Terima kasih atas ulasan positif Anda!..."
              required
              rows={4}
            />

            <div className="flex justify-end space-x-2 pt-3 border-t border-neutral-100">
              <Button type="button" variant="outline" onClick={() => setSelectedReview(null)}>
                Batal
              </Button>
              <Button type="submit" isLoading={replyMutation.isPending}>
                Kirim Balasan
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
