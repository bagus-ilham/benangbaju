'use client'

import React, { useMemo, useState } from 'react'
import type { Database } from '@/shared/types/database'
import {
  useAdminBanners,
  useAdminCreateBanner,
  useAdminUpdateBanner,
  useAdminDeleteBanner,
} from '@/app/admin/hooks/useAdmin'
import {
  Button,
  AdminPageHeader,
  AdminSearchInput,
  Pagination,
  HandDrawnIcon,
} from '@/shared/components'
import { useClientPagination } from '@/shared/hooks/useClientPagination'
import toast from 'react-hot-toast'
import { createBrowserClient } from '@/lib/supabase/client'
import { formatLocalISO } from '@/lib/utils/format'
import { BannerListTable, BannerFormModal } from './components'

import { getErrorMessage } from '@/lib/utils/format'
import { revalidateCacheTag } from '@/shared/actions/revalidate'

const supabase = createBrowserClient()

type BannerRow = Database['public']['Tables']['banners']['Row']

export default function AdminBannersPage(): React.JSX.Element {
  const { data: bannersRes, isLoading, isError, refetch } = useAdminBanners()
  const banners = useMemo(() => bannersRes?.data || [], [bannersRes])

  const [searchQuery, setSearchQuery] = useState('')
  const [positionFilter, setPositionFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all')

  const positions = useMemo(
    () => Array.from(new Set(banners.map((b) => b.position).filter(Boolean))),
    [banners]
  )

  const filteredBanners = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return banners.filter((b) => {
      if (positionFilter !== 'all' && b.position !== positionFilter) return false
      if (statusFilter === 'active' && !b.is_active) return false
      if (statusFilter === 'inactive' && b.is_active) return false
      if (q && !`${b.title || ''} ${b.subtitle || ''} ${b.position || ''}`.toLowerCase().includes(q)) {
        return false
      }
      return true
    })
  }, [banners, searchQuery, positionFilter, statusFilter])

  const pagination = useClientPagination(filteredBanners, { initialPageSize: 15 })

  const createMutation = useAdminCreateBanner()
  const updateMutation = useAdminUpdateBanner()
  const deleteMutation = useAdminDeleteBanner()

  // Modal control states
  const [isOpen, setIsOpen] = useState(false)
  const [editingBanner, setEditingBanner] = useState<BannerRow | null>(null)

  // Form states
  const [title, setTitle] = useState('')
  const [subtitle, setSubtitle] = useState('')
  const [title_en, setTitleEn] = useState('')
  const [subtitle_en, setSubtitleEn] = useState('')
  const [target_market, setTargetMarket] = useState<'ALL' | 'ID' | 'MY'>('ALL')
  const [image_url, setImageUrl] = useState('')
  const [image_mobile_url, setImageMobileUrl] = useState('')
  const [link_url, setLinkUrl] = useState('')
  const [position, setPosition] = useState('homepage_hero')
  const [sort_order, setSortOrder] = useState(0)
  const [starts_at, setStartsAt] = useState('')
  const [ends_at, setEndsAt] = useState('')
  const [is_active, setIsActive] = useState(true)

  const handleOpenAdd = () => {
    setEditingBanner(null)
    setTitle('')
    setSubtitle('')
    setTitleEn('')
    setSubtitleEn('')
    setTargetMarket('ALL')
    setImageUrl('')
    setImageMobileUrl('')
    setLinkUrl('')
    setPosition('homepage_hero')
    setSortOrder(0)
    setStartsAt('')
    setEndsAt('')
    setIsActive(true)
    setIsOpen(true)
  }

  const handleOpenEdit = (b: BannerRow) => {
    setEditingBanner(b)
    setTitle(b.title || '')
    setSubtitle(b.subtitle || '')
    setTitleEn(b.title_en || '')
    setSubtitleEn(b.subtitle_en || '')
    setTargetMarket((b.target_market as 'ALL' | 'ID' | 'MY') || 'ALL')
    setImageUrl(b.image_url || '')
    setImageMobileUrl(b.image_mobile_url || '')
    setLinkUrl(b.link_url || '')
    setPosition(b.position || 'homepage_hero')
    setSortOrder(b.sort_order || 0)
    setStartsAt(formatLocalISO(b.starts_at))
    setEndsAt(formatLocalISO(b.ends_at))
    setIsActive(b.is_active !== false)
    setIsOpen(true)
  }

  const handleDuplicate = (b: BannerRow) => {
    setEditingBanner(null)
    setTitle((b.title || 'Untitled Banner') + ' (Copy)')
    setSubtitle(b.subtitle || '')
    setTitleEn(b.title_en ? b.title_en + ' (Copy)' : '')
    setSubtitleEn(b.subtitle_en || '')
    setTargetMarket((b.target_market as 'ALL' | 'ID' | 'MY') || 'ALL')
    setImageUrl(b.image_url || '')
    setImageMobileUrl(b.image_mobile_url || '')
    setLinkUrl(b.link_url || '')
    setPosition(b.position || 'homepage_hero')
    setSortOrder(b.sort_order || 0)
    setStartsAt(formatLocalISO(b.starts_at))
    setEndsAt(formatLocalISO(b.ends_at))
    setIsActive(b.is_active !== false)
    setIsOpen(true)
  }

  const handleToggleActive = async (b: BannerRow) => {
    try {
      const { error } = await supabase
        .from('banners')
        .update({ is_active: !b.is_active })
        .eq('id', b.id)

      if (error) throw error
      await Promise.all([revalidateCacheTag('banners'), revalidateCacheTag('homepage-data')])
      toast.success('Status aktif berhasil diubah')
      refetch()
    } catch (err) {
      toast.error(getErrorMessage(err, 'Gagal memperbarui status'))
    }
  }

  const handleUpdateSortOrder = async (b: BannerRow, newOrder: number) => {
    try {
      const { error } = await supabase
        .from('banners')
        .update({ sort_order: newOrder })
        .eq('id', b.id)

      if (error) throw error
      await Promise.all([revalidateCacheTag('banners'), revalidateCacheTag('homepage-data')])
      toast.success('No. urut banner berhasil diperbarui')
      refetch()
    } catch (err) {
      toast.error(getErrorMessage(err, 'Gagal memperbarui no. urut'))
    }
  }

  const handleDelete = async (id: string) => {
    if (
      confirm(
        'Apakah Anda yakin ingin menghapus permanen banner ini? (Klik tombol Status Aktif/Nonaktif jika hanya ingin menonaktifkan)'
      )
    ) {
      try {
        await deleteMutation.mutateAsync(id)
        toast.success('Banner berhasil dihapus')
        refetch()
      } catch (err) {
        toast.error(getErrorMessage(err, 'Gagal menghapus banner'))
      }
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!image_url.trim()) {
      toast.error('URL Gambar Desktop wajib diisi')
      return
    }

    if (starts_at && ends_at && new Date(ends_at) <= new Date(starts_at)) {
      toast.error('Tanggal selesai berlaku harus setelah tanggal mulai aktif')
      return
    }

    const payload = {
      title: title.trim(),
      subtitle: subtitle.trim() || null,
      title_en: title_en.trim() || null,
      subtitle_en: subtitle_en.trim() || null,
      target_market: target_market || 'ALL',
      image_url: image_url.trim(),
      image_mobile_url: image_mobile_url.trim() || null,
      link_url: link_url.trim() || null,
      position,
      sort_order: Number(sort_order) || 0,
      starts_at: starts_at ? new Date(starts_at).toISOString() : null,
      ends_at: ends_at ? new Date(ends_at).toISOString() : null,
      is_active,
    }

    try {
      if (editingBanner) {
        await updateMutation.mutateAsync({
          bannerId: editingBanner.id,
          bannerData: payload,
        })
        toast.success('Banner berhasil diperbarui')
      } else {
        await createMutation.mutateAsync(payload)
        toast.success('Banner berhasil ditambahkan')
      }
      setIsOpen(false)
      refetch()
    } catch (err: unknown) {
      console.error(err)
      const message = err instanceof Error ? err.message : 'Gagal menyimpan banner'
      toast.error(message)
    }
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader title="Banner Promosi" subtitle="Kelola slide promosi halaman depan toko.">
        <Button
          onClick={handleOpenAdd}
          className="text-xs uppercase font-bold tracking-widest flex items-center py-3 px-5"
        >
          <HandDrawnIcon name="plus" className="h-3.5 w-3.5 mr-1.5" /> Tambah Banner
        </Button>
      </AdminPageHeader>

      <div className="border border-neutral-200 bg-brand-cream p-4 rounded-2xl flex flex-wrap items-center gap-3">
        <AdminSearchInput
          value={searchQuery}
          onChange={(val) => {
            setSearchQuery(val)
            pagination.setPage(1)
          }}
          placeholder="Cari judul atau subjudul banner..."
          containerClassName="flex-1 min-w-[200px] max-w-md"
        />
        <select
          value={positionFilter}
          onChange={(e) => {
            setPositionFilter(e.target.value)
            pagination.setPage(1)
          }}
          className="rounded-xl border border-neutral-300 px-3 py-2 text-xs bg-white"
        >
          <option value="all">Semua Posisi</option>
          {positions.map((pos) => (
            <option key={pos} value={pos}>
              {pos}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')
            pagination.setPage(1)
          }}
          className="rounded-xl border border-neutral-300 px-3 py-2 text-xs bg-white"
        >
          <option value="all">Semua Status</option>
          <option value="active">Aktif</option>
          <option value="inactive">Nonaktif</option>
        </select>
      </div>

      <div className="border border-neutral-200 bg-brand-cream rounded-2xl overflow-hidden">
        <BannerListTable
          banners={pagination.paginatedItems}
          isLoading={isLoading}
          isError={isError}
          onRefetch={refetch}
          onToggleActive={handleToggleActive}
          onUpdateSortOrder={handleUpdateSortOrder}
          onEdit={handleOpenEdit}
          onDuplicate={handleDuplicate}
          onDelete={handleDelete}
        />
      </div>

      <Pagination
        currentPage={pagination.page}
        totalPages={pagination.totalPages}
        onPageChange={pagination.setPage}
        totalItems={pagination.totalItems}
        itemsPerPage={pagination.pageSize}
      />

      <BannerFormModal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        onSubmit={handleSubmit}
        editingBanner={editingBanner}
        title={title}
        setTitle={setTitle}
        subtitle={subtitle}
        setSubtitle={setSubtitle}
        title_en={title_en}
        setTitleEn={setTitleEn}
        subtitle_en={subtitle_en}
        setSubtitleEn={setSubtitleEn}
        target_market={target_market}
        setTargetMarket={setTargetMarket}
        image_url={image_url}
        setImageUrl={setImageUrl}
        image_mobile_url={image_mobile_url}
        setImageMobileUrl={setImageMobileUrl}
        link_url={link_url}
        setLinkUrl={setLinkUrl}
        position={position}
        setPosition={setPosition}
        sort_order={sort_order}
        setSortOrder={setSortOrder}
        starts_at={starts_at}
        setStartsAt={setStartsAt}
        ends_at={ends_at}
        setEndsAt={setEndsAt}
        is_active={is_active}
        setIsActive={setIsActive}
        isPending={createMutation.isPending || updateMutation.isPending}
      />
    </div>
  )
}
