'use client'

import React, { useMemo, useState } from 'react'
import {
  useAdminFlashSales,
  useAdminCreateFlashSale,
  useAdminUpdateFlashSale,
  useAdminDeleteFlashSale,
} from '@/app/admin/hooks/useAdmin'
import type { AdminFlashSaleListItem } from '@/modules/flash-sales/types'
import {
  Button,
  AdminPageHeader,
  AdminSearchInput,
  Pagination,
  HandDrawnIcon,
} from '@/shared/components'
import { useClientPagination } from '@/shared/hooks/useClientPagination'
import { FlashSaleListTable, FlashSaleFormModal, type FlashSaleFormItem } from './components'
import toast from 'react-hot-toast'
import { createBrowserClient } from '@/lib/supabase/client'
import { useQuery } from '@tanstack/react-query'
import { formatLocalISO, getErrorMessage } from '@/lib/utils/format'
import { revalidateCacheTag } from '@/shared/actions/revalidate'

const supabase = createBrowserClient()

export interface VariantSimple {
  id: string
  name: string
  price: number
  price_myr?: number | null
  stock: number
  stock_my?: number
  sku: string
  products: {
    name: string
  } | null
}

export default function AdminFlashSalesPage(): React.JSX.Element {
  const { data: campaignsRes, isLoading, refetch } = useAdminFlashSales()
  const campaigns = useMemo(() => campaignsRes?.data || [], [campaignsRes])

  const [searchQuery, setSearchQuery] = useState('')
  const [marketFilter, setMarketFilter] = useState<'ALL' | 'ID' | 'MY'>('ALL')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all')

  const filteredCampaigns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return campaigns.filter((camp) => {
      if (marketFilter !== 'ALL' && (camp.target_market || 'ALL') !== marketFilter) return false
      if (statusFilter === 'active' && !camp.is_active) return false
      if (statusFilter === 'inactive' && camp.is_active) return false
      if (q && !`${camp.name} ${camp.description || ''}`.toLowerCase().includes(q)) return false
      return true
    })
  }, [campaigns, searchQuery, marketFilter, statusFilter])

  const pagination = useClientPagination(filteredCampaigns, { initialPageSize: 15 })

  const createMutation = useAdminCreateFlashSale()
  const updateMutation = useAdminUpdateFlashSale()
  const deleteMutation = useAdminDeleteFlashSale()

  // Fetch all active variants belonging to active products for choosing
  const { data: allVariants = [] } = useQuery({
    queryKey: ['admin', 'all-variants-simple'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('product_variants')
        .select('id, name, price, price_myr, stock, stock_my, sku, products!inner(name, is_active)')
        .eq('is_active', true)
        .eq('products.is_active', true)
        .order('sku')
      if (error) throw error
      return data || []
    },
  })

  // Modal control states
  const [isOpen, setIsOpen] = useState(false)
  const [editingCampaign, setEditingCampaign] = useState<AdminFlashSaleListItem | null>(null)

  // Form states
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [banner_url, setBannerUrl] = useState('')
  const [starts_at, setStartsAt] = useState('')
  const [ends_at, setEndsAt] = useState('')
  const [is_active, setIsActive] = useState(true)
  const [target_market, setTargetMarket] = useState<'ALL' | 'ID' | 'MY'>('ALL')

  // Campaign items state
  const [items, setItems] = useState<FlashSaleFormItem[]>([])

  const handleOpenAdd = () => {
    setEditingCampaign(null)
    setName('')
    setDescription('')
    setBannerUrl('')
    setStartsAt('')
    setEndsAt('')
    setIsActive(true)
    setTargetMarket('ALL')
    setItems([])
    setIsOpen(true)
  }

  const handleOpenEdit = (camp: AdminFlashSaleListItem) => {
    setEditingCampaign(camp)
    setName(camp.name || '')
    setDescription(camp.description || '')
    setBannerUrl(camp.banner_url || '')
    setStartsAt(formatLocalISO(camp.starts_at))
    setEndsAt(formatLocalISO(camp.ends_at))
    setIsActive(camp.is_active !== false)
    setTargetMarket(camp.target_market || 'ALL')

    if (camp.flash_sale_items) {
      setItems(
        camp.flash_sale_items.map((i) => ({
          variant_id: i.variant_id,
          original_price: Number(i.original_price) || 0,
          sale_price: Number(i.sale_price) || 0,
          original_price_myr:
            i.original_price_myr != null
              ? Number(i.original_price_myr)
              : i.product_variants?.price_myr != null
                ? Number(i.product_variants.price_myr)
                : null,
          sale_price_myr: i.sale_price_myr != null ? Number(i.sale_price_myr) : null,
          quota: i.quota || 0,
          name: i.product_variants?.name || '',
          prodName: i.product_variants?.products?.name || '',
        }))
      )
    } else {
      setItems([])
    }
    setIsOpen(true)
  }

  const handleDuplicate = (camp: AdminFlashSaleListItem) => {
    setEditingCampaign(null)
    setName((camp.name || '') + ' (Copy)')
    setDescription(camp.description || '')
    setBannerUrl(camp.banner_url || '')
    setStartsAt(formatLocalISO(camp.starts_at))
    setEndsAt(formatLocalISO(camp.ends_at))
    setIsActive(camp.is_active !== false)
    setTargetMarket(camp.target_market || 'ALL')

    if (camp.flash_sale_items) {
      setItems(
        camp.flash_sale_items.map((i) => ({
          variant_id: i.variant_id,
          original_price: Number(i.original_price) || 0,
          sale_price: Number(i.sale_price) || 0,
          original_price_myr:
            i.original_price_myr != null
              ? Number(i.original_price_myr)
              : i.product_variants?.price_myr != null
                ? Number(i.product_variants.price_myr)
                : null,
          sale_price_myr: i.sale_price_myr != null ? Number(i.sale_price_myr) : null,
          quota: i.quota || 0,
          name: i.product_variants?.name || '',
          prodName: i.product_variants?.products?.name || '',
        }))
      )
    } else {
      setItems([])
    }
    setIsOpen(true)
  }

  const handleToggleActive = async (camp: AdminFlashSaleListItem) => {
    try {
      const { error } = await supabase
        .from('flash_sales')
        .update({ is_active: !camp.is_active })
        .eq('id', camp.id)

      if (error) throw error
      await Promise.all([revalidateCacheTag('flash-sales'), revalidateCacheTag('homepage-data')])
      toast.success('Status aktif berhasil diubah')
      refetch()
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
    } catch (err) {
      toast.error('Gagal memperbarui status')
    }
  }

  const handleDelete = async (id: string) => {
    if (
      confirm(
        'Apakah Anda yakin ingin menghapus permanen Flash Sale ini? (Klik tombol Status Aktif/Nonaktif jika hanya ingin menonaktifkan)'
      )
    ) {
      try {
        await deleteMutation.mutateAsync(id)
        toast.success('Flash Sale berhasil dihapus')
        refetch()
      } catch (err) {
        toast.error(getErrorMessage(err, 'Gagal menghapus Flash Sale'))
      }
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const handleSubmit = async (payload: any) => {
    try {
      if (editingCampaign) {
        await updateMutation.mutateAsync({
          saleId: editingCampaign.id,
          ...payload,
        })
        toast.success('Flash Sale berhasil diperbarui')
      } else {
        await createMutation.mutateAsync(payload)
        toast.success('Flash Sale berhasil ditambahkan')
      }
      setIsOpen(false)
      refetch()
    } catch (err: unknown) {
      console.error(err)
      const message = err instanceof Error ? err.message : 'Gagal menyimpan Flash Sale'
      toast.error(message)
    }
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader title="Flash Sale" subtitle="Kelola promo kilat dengan slot waktu terbatas.">
        <Button
          onClick={handleOpenAdd}
          className="text-xs uppercase font-bold tracking-widest flex items-center py-3 px-5"
        >
          <HandDrawnIcon name="plus" className="h-3.5 w-3.5 mr-1.5" /> Tambah Flash Sale
        </Button>
      </AdminPageHeader>

      <div className="border border-neutral-200 bg-brand-cream p-4 rounded-2xl flex flex-wrap items-center gap-3">
        <AdminSearchInput
          value={searchQuery}
          onChange={(val) => {
            setSearchQuery(val)
            pagination.setPage(1)
          }}
          placeholder="Cari nama campaign flash sale..."
          containerClassName="flex-1 min-w-[200px] max-w-md"
        />
        <select
          value={marketFilter}
          onChange={(e) => {
            setMarketFilter(e.target.value as 'ALL' | 'ID' | 'MY')
            pagination.setPage(1)
          }}
          className="rounded-xl border border-neutral-300 px-3 py-2 text-xs bg-white"
        >
          <option value="ALL">Semua Market</option>
          <option value="ID">Indonesia (ID)</option>
          <option value="MY">Malaysia (MY)</option>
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

      <FlashSaleListTable
        campaigns={pagination.paginatedItems}
        isLoading={isLoading}
        onToggleActive={handleToggleActive}
        onDuplicate={handleDuplicate}
        onEdit={handleOpenEdit}
        onDelete={handleDelete}
      />

      <Pagination
        currentPage={pagination.page}
        totalPages={pagination.totalPages}
        onPageChange={pagination.setPage}
        totalItems={pagination.totalItems}
        itemsPerPage={pagination.pageSize}
      />

      <FlashSaleFormModal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        editingCampaign={editingCampaign}
        onSubmit={handleSubmit}
        allVariants={allVariants as unknown as VariantSimple[]}
        name={name}
        setName={setName}
        description={description}
        setDescription={setDescription}
        banner_url={banner_url}
        setBannerUrl={setBannerUrl}
        starts_at={starts_at}
        setStartsAt={setStartsAt}
        ends_at={ends_at}
        setEndsAt={setEndsAt}
        is_active={is_active}
        setIsActive={setIsActive}
        target_market={target_market}
        setTargetMarket={setTargetMarket}
        items={items}
        setItems={setItems}
      />
    </div>
  )
}
