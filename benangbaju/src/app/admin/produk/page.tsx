'use client'

import React, { useState, useMemo, useCallback } from 'react'
import {
  useAdminProducts,
  useAdminDeleteProduct,
  useAdminUpdateProductActiveStatus,
  useAdminUpdateProductFeaturedStatus,
} from '@/app/admin/hooks/useAdmin'
import type { AdminProductListItem } from '@/modules/products/types'
import {
  Button,
  AdminPageHeader,
  DataTable,
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  Pagination,
  AdminSearchInput,
} from '@/shared/components'
import { SmartLink as Link, HandDrawnIcon } from '@/shared/components'
import { cn, getErrorMessage } from '@/lib/utils'
import toast from 'react-hot-toast'
import type { Column } from '@/shared/components/DataTable'
import { bulkTranslateEmptyProductsAction } from '@/modules/products/translate.actions'

export default function AdminProductListPage(): React.JSX.Element {
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all')
  const [page, setPage] = useState(1)
  const [isBulkTranslating, setIsBulkTranslating] = useState(false)
  const limit = 10

  const {
    data: dataRes,
    isLoading,
    isError,
    refetch,
  } = useAdminProducts(page, limit, search, statusFilter)

  const deleteMutation = useAdminDeleteProduct()
  const updateActiveStatusMutation = useAdminUpdateProductActiveStatus()
  const updateFeaturedStatusMutation = useAdminUpdateProductFeaturedStatus()

  const handleToggleActive = useCallback(
    async (productId: string, currentStatus: boolean, productName?: string) => {
      const nextStatus = !currentStatus
      try {
        await updateActiveStatusMutation.mutateAsync({ productId, isActive: nextStatus })
        toast.success(
          nextStatus
            ? `Produk${productName ? ` "${productName}"` : ''} berhasil diaktifkan`
            : `Produk${productName ? ` "${productName}"` : ''} berhasil dinonaktifkan`
        )
        refetch()
      } catch (err) {
        toast.error(getErrorMessage(err, 'Gagal memperbarui status produk'))
      }
    },
    [updateActiveStatusMutation, refetch]
  )

  const handleToggleFeatured = useCallback(
    async (productId: string, currentStatus: boolean) => {
      try {
        await updateFeaturedStatusMutation.mutateAsync({ productId, isFeatured: !currentStatus })
        toast.success('Status unggulan berhasil diubah')
        refetch()
      } catch (err) {
        toast.error(getErrorMessage(err, 'Gagal memperbarui status unggulan'))
      }
    },
    [updateFeaturedStatusMutation, refetch]
  )

  const handleDeleteProduct = useCallback(
    async (id: string, name: string) => {
      if (
        confirm(
          `Hapus permanen produk "${name}" beserta gambarnya?\n\nCatatan: Produk yang sudah memiliki riwayat Pesanan / Stock Opname tidak dapat dihapus permanen (gunakan opsi Nonaktifkan Produk).`
        )
      ) {
        try {
          await deleteMutation.mutateAsync(id)
          toast.success(`Produk "${name}" berhasil dihapus permanen`)
          refetch()
        } catch (err) {
          toast.error(getErrorMessage(err, 'Gagal menghapus produk'))
        }
      }
    },
    [deleteMutation, refetch]
  )

  const handleBulkTranslate = useCallback(async () => {
    setIsBulkTranslating(true)
    toast.loading('Menerjemahkan produk yang belum memiliki teks Inggris...', {
      id: 'bulk-translate',
    })
    try {
      const res = await bulkTranslateEmptyProductsAction(5)
      if (!res.success || !res.data) {
        toast.error(res.error || 'Gagal menjalankan bulk translate', { id: 'bulk-translate' })
        return
      }
      if (res.data.translatedCount === 0) {
        toast.success('Semua produk aktif sudah memiliki terjemahan Bahasa Inggris!', {
          id: 'bulk-translate',
        })
      } else {
        const remMsg =
          res.data.remainingCount > 0
            ? ` (${res.data.remainingCount} produk lagi tersisa, klik lagi untuk melanjutkan)`
            : ''
        toast.success(
          `Berhasil menerjemahkan ${res.data.translatedCount} produk ke Bahasa Inggris!${remMsg}`,
          { id: 'bulk-translate', duration: 5000 }
        )
        refetch()
      }
    } catch {
      toast.error('Terjadi kesalahan saat menerjemahkan produk', { id: 'bulk-translate' })
    } finally {
      setIsBulkTranslating(false)
    }
  }, [refetch])

  const products = dataRes?.data || []
  const totalCount = dataRes?.pagination?.total_count || 0
  const totalPages = Math.ceil(totalCount / limit)

  const columns: Column<AdminProductListItem>[] = useMemo(
    () => [
      {
        key: 'name',
        header: 'Nama Produk',
        render: (p) => {
          const hasEnglish = Boolean(p.description_en?.trim() || p.short_description_en?.trim())
          return (
            <div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span
                  className={cn(
                    'font-semibold text-sm block transition',
                    p.is_active ? 'text-neutral-900 hover:text-neutral-600' : 'text-neutral-400'
                  )}
                >
                  {p.name}
                </span>
                {hasEnglish && (
                  <span
                    className="inline-flex items-center px-1.5 py-0.2 rounded text-[9px] font-bold bg-amber-100 text-amber-900 border border-amber-300"
                    title="Memiliki deskripsi Bahasa Inggris (Malaysia)"
                  >
                    🇲🇾 EN
                  </span>
                )}
              </div>
              <span className="text-[10px] text-neutral-400 font-normal mt-0.5 block font-mono uppercase">
                Slug: {p.slug}
              </span>
            </div>
          )
        },
      },
      {
        key: 'categories',
        header: 'Kategori',
        render: (p) => p.categories?.name || '-',
      },
      {
        key: 'stock',
        header: <div className="text-center w-full">Total Stok</div>,
        className: 'text-center',
        render: (p) => {
          const totalStock = p.product_variants?.reduce((sum: number, v) => sum + v.stock, 0) || 0
          return (
            <span
              className={
                totalStock === 0
                  ? 'text-red-500 bg-red-50 px-2 py-0.5 rounded font-bold'
                  : 'font-bold'
              }
            >
              {totalStock}
            </span>
          )
        },
      },
      {
        key: 'featured',
        header: <div className="text-center w-full">Unggulan</div>,
        className: 'text-center',
        render: (p) => (
          <button
            onClick={() => handleToggleFeatured(p.id, p.is_featured)}
            type="button"
            className={cn(
              'inline-flex items-center justify-center p-1.5 rounded-lg transition duration-200 focus:outline-none',
              p.is_featured
                ? 'bg-amber-50 hover:bg-amber-100 text-amber-500'
                : 'hover:bg-neutral-100 text-neutral-400'
            )}
            title={p.is_featured ? 'Hapus dari Produk Unggulan' : 'Jadikan Produk Unggulan'}
          >
            <HandDrawnIcon
              name={p.is_featured ? 'star-filled' : 'star'}
              size={20}
              className="w-5 h-5"
            />
          </button>
        ),
      },
      {
        key: 'status',
        header: <div className="text-center w-full">Status</div>,
        className: 'text-center',
        render: (p) => (
          <button
            type="button"
            onClick={() => handleToggleActive(p.id, p.is_active, p.name)}
            disabled={updateActiveStatusMutation.isPending}
            title={p.is_active ? 'Klik untuk menonaktifkan produk' : 'Klik untuk mengaktifkan produk'}
            className={cn(
              'inline-flex items-center text-[10px] uppercase font-bold tracking-widest px-2.5 py-1 rounded-full border transition',
              p.is_active
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                : 'bg-neutral-100 text-neutral-500 border-neutral-200 hover:bg-neutral-200'
            )}
          >
            {p.is_active ? 'Aktif' : 'Nonaktif'}
          </button>
        ),
      },
      {
        key: 'actions',
        header: <div className="text-right w-full">Aksi</div>,
        className: 'text-right',
        render: (p) => (
          <div className="flex justify-end">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  className="p-2 border-neutral-200 text-neutral-600 hover:text-neutral-900"
                  title="Opsi"
                >
                  <HandDrawnIcon name="more-horizontal" className="h-3.5 w-3.5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="right">
                {p.is_active && (
                  <Link href={`/produk/${p.slug}`} target="_blank">
                    <DropdownMenuItem>
                      <HandDrawnIcon name="eye" className="h-3.5 w-3.5 mr-1" /> Lihat di Web
                    </DropdownMenuItem>
                  </Link>
                )}
                <Link href={`/admin/produk/tambah?duplicate=${p.id}`}>
                  <DropdownMenuItem>
                    <HandDrawnIcon name="copy" className="h-3.5 w-3.5 mr-1" /> Duplikat
                  </DropdownMenuItem>
                </Link>
                <Link href={`/admin/produk/${p.id}`}>
                  <DropdownMenuItem>
                    <HandDrawnIcon name="edit" className="h-3.5 w-3.5 mr-1" /> Edit
                  </DropdownMenuItem>
                </Link>
                <DropdownMenuItem onClick={() => handleToggleActive(p.id, p.is_active, p.name)}>
                  <HandDrawnIcon
                    name={p.is_active ? 'close' : 'check-circle'}
                    className="h-3.5 w-3.5 mr-1"
                  />{' '}
                  {p.is_active ? 'Nonaktifkan Produk' : 'Aktifkan Produk'}
                </DropdownMenuItem>
                <DropdownMenuItem destructive onClick={() => handleDeleteProduct(p.id, p.name)}>
                  <HandDrawnIcon name="trash" className="h-3.5 w-3.5 mr-1" /> Hapus Permanen
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ),
      },
    ],
    [handleToggleActive, handleToggleFeatured, handleDeleteProduct, updateActiveStatusMutation.isPending]
  )

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Daftar Produk"
        subtitle="Kelola katalog produk, harga, varian, dan stok."
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={handleBulkTranslate}
            disabled={isBulkTranslating}
            className="text-xs uppercase font-bold tracking-widest flex items-center py-3 px-4 border-amber-300 bg-amber-50/70 text-amber-900 hover:bg-amber-100"
            title="Terjemahkan otomatis produk aktif yang kolom Bahasa Inggris-nya masih kosong (maks 5 produk per klik)"
          >
            {isBulkTranslating ? 'Menerjemahkan...' : '✨ Bulk Translate (EN)'}
          </Button>
          <Link href="/admin/stok-harga">
            <Button
              variant="outline"
              className="text-xs uppercase font-bold tracking-widest flex items-center py-3 px-4 border-neutral-300"
            >
              <HandDrawnIcon name="tag" className="h-3.5 w-3.5 mr-1.5 text-brand-plum" /> Quick Stok
              & Harga
            </Button>
          </Link>
          <Link href="/admin/produk/tambah">
            <Button className="text-xs uppercase font-bold tracking-widest flex items-center py-3 px-5">
              <HandDrawnIcon name="plus" className="h-3.5 w-3.5 mr-1.5" /> Tambah Produk
            </Button>
          </Link>
        </div>
      </AdminPageHeader>

      {/* Filters Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-brand-cream border border-neutral-200 p-4 rounded-2xl shadow-sm">
        <div className="flex-1 max-w-md">
          <AdminSearchInput
            placeholder="Cari nama produk atau SKU..."
            value={search}
            onChange={(val) => {
              setSearch(val)
              setPage(1)
            }}
          />
        </div>

        <div className="flex items-center gap-1.5 bg-white/80 border border-neutral-200 p-1 rounded-xl text-xs font-semibold">
          {(
            [
              { key: 'all', label: 'Semua' },
              { key: 'active', label: 'Aktif' },
              { key: 'inactive', label: 'Nonaktif' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setStatusFilter(tab.key)
                setPage(1)
              }}
              className={cn(
                'px-3 py-1.5 rounded-lg transition text-xs font-bold',
                statusFilter === tab.key
                  ? 'bg-brand-gold text-brand-plum border border-brand-gold-stroke/60 shadow-2xs'
                  : 'text-neutral-500 hover:text-neutral-800'
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Table */}
      <div className="border border-neutral-200 bg-brand-cream rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-shadow duration-300">
        {isError ? (
          <div className="py-24 text-center">
            <p className="text-red-500 text-xs font-semibold uppercase">
              Gagal memuat produk dari server
            </p>
            <Button
              onClick={() => refetch()}
              variant="outline"
              className="mt-4 text-xs font-bold uppercase border-neutral-200 py-2 px-3 mx-auto block"
            >
              Coba Lagi
            </Button>
          </div>
        ) : (
          <DataTable
            columns={columns}
            data={products}
            isLoading={isLoading}
            emptyTitle="Tidak ada produk ditemukan"
            emptyDescription={
              search || statusFilter !== 'all'
                ? 'Coba gunakan kata kunci pencarian atau filter status yang berbeda.'
                : 'Katalog produk masih kosong.'
            }
            className="border-0"
          />
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="border-t border-neutral-150 px-5 py-3">
            <Pagination
              currentPage={page}
              totalPages={totalPages}
              onPageChange={(p) => setPage(p)}
              showInfo
              totalItems={totalCount}
            />
          </div>
        )}
      </div>
    </div>
  )
}
