import { safeLogError } from '@/lib/logger'
import { adminLogRepository } from '@/modules/admin-logs/admin-log.repository'
import { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/shared/types/database'
import { FlashSaleItemDetail, FlashSaleDetail, AdminFlashSaleListItem } from './types'
import { ApiListResponse, ApiResponse, ok, paginated, fail } from '@/lib/api-response'
import { ApiErrorCode } from '@/lib/api-errors'
import { createServerClient } from '@/lib/supabase/server'
import { createStaticClient } from '@/lib/supabase/static'

export class FlashSaleRepository {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private mapActiveFlashSale(activeSale: any): FlashSaleDetail {
    const rawItems = activeSale.flash_sale_items
    const itemsList = Array.isArray(rawItems) ? rawItems : []

    const flash_sale_items: FlashSaleItemDetail[] = []

    for (const item of itemsList) {
      if (!item) continue
      const pv = item.product_variants as any
      if (!pv || pv.is_active === false) continue
      const prod = pv.products as any
      if (!prod || prod.is_active === false) continue

      const rawImages = prod.product_images as any
      const imagesList = Array.isArray(rawImages) ? rawImages : []
      const product_images = imagesList.map((img) => ({
        url: img.url,
        alt_text: img.alt_text,
        is_primary: img.is_primary,
      }))

      flash_sale_items.push({
        id: item.id,
        flash_sale_id: item.flash_sale_id,
        variant_id: item.variant_id,
        original_price: item.original_price,
        sale_price: item.sale_price,
        original_price_myr:
          (item as any).original_price_myr != null ? Number((item as any).original_price_myr) : null,
        sale_price_myr:
          (item as any).sale_price_myr != null ? Number((item as any).sale_price_myr) : null,
        discount_percent: item.discount_percent || 0,
        quota: item.quota,
        sold_count: item.sold_count,
        product_variants: {
          id: pv.id,
          sku: pv.sku,
          name: pv.name,
          price: pv.price,
          price_myr: pv.price_myr != null ? Number(pv.price_myr) : null,
          stock: pv.stock,
          stock_my: pv.stock_my != null ? Number(pv.stock_my) : 0,
          products: {
            id: prod.id,
            name: prod.name,
            slug: prod.slug,
            product_images,
          },
        },
      })
    }

    return {
      id: activeSale.id,
      name: activeSale.name,
      description: activeSale.description,
      banner_url: activeSale.banner_url,
      starts_at: activeSale.starts_at,
      ends_at: activeSale.ends_at,
      is_active: activeSale.is_active,
      target_market: (activeSale as any).target_market || 'ALL',
      flash_sale_items,
    }
  }

  async getActiveFlashSales(
    client?: SupabaseClient<Database>
  ): Promise<ApiResponse<FlashSaleDetail[]>> {
    const supabase = client || createStaticClient()
    const now = new Date().toISOString()

    const { data, error } = await supabase
      .from('flash_sales')
      .select(
        `
          id, name, description, banner_url, starts_at, ends_at, is_active, target_market,
          flash_sale_items (
            id, flash_sale_id, variant_id, original_price, sale_price, original_price_myr, sale_price_myr, discount_percent, quota, sold_count,
            product_variants (
              id, sku, name, price, price_myr, stock, stock_my, is_active,
              products (
                id, name, slug, is_active,
                product_images (url, alt_text, is_primary)
              )
            )
          )
        `
      )
      .eq('is_active', true)
      .lte('starts_at', now)
      .gte('ends_at', now)
      .order('starts_at', { ascending: false })
      .limit(10)

    if (error) {
      safeLogError('Error fetching active flash sales:', error)
      return fail(ApiErrorCode.INTERNAL_ERROR, 'Gagal mengambil flash sale aktif')
    }

    const mapped = (Array.isArray(data) ? data : []).map((sale) => this.mapActiveFlashSale(sale))
    return ok(mapped)
  }

  async getActiveFlashSale(
    client?: SupabaseClient<Database>,
    market?: 'ID' | 'MY'
  ): Promise<ApiResponse<FlashSaleDetail | null>> {
    const res = await this.getActiveFlashSales(client)
    if (!res.success) return fail(res.error.code, res.error.message)

    const sales = res.data || []
    if (!market) {
      return ok(sales[0] || null)
    }

    const matched = sales.find(
      (s) => !s.target_market || s.target_market === 'ALL' || s.target_market === market
    )
    return ok(matched || null)
  }

  async adminGetFlashSales(page = 1, limit = 100): Promise<ApiListResponse<AdminFlashSaleListItem>> {
    const supabase = await createServerClient()
    const from = (page - 1) * limit
    const to = from + limit - 1
    const { data, error, count } = await supabase
      .from('flash_sales')
      .select(
        `
        id, name, description, banner_url, starts_at, ends_at, is_active, target_market,
        flash_sale_items (
          id, variant_id, original_price, sale_price, original_price_myr, sale_price_myr, quota, sold_count,
          product_variants (
            name,
            price_myr,
            products (name)
          )
        )
      `,
        { count: 'exact' }
      )
      .order('starts_at', { ascending: false })
      .range(from, to)

    if (error) {
      safeLogError('Error fetching admin flash sales:', error)
      return fail(ApiErrorCode.INTERNAL_ERROR, 'Gagal mengambil data flash sale')
    }

    if (!data) return paginated([], page, limit, count || 0)

    const result = data.map((sale) => {
      const rawItems = sale.flash_sale_items
      const itemsList = Array.isArray(rawItems) ? rawItems : []
      const flash_sale_items = itemsList.map((item) => {
        const pv = item.product_variants as any
        const prod = pv?.products as any
        return {
          id: item.id,
          variant_id: item.variant_id,
          original_price: item.original_price,
          sale_price: item.sale_price,
          original_price_myr:
            (item as any).original_price_myr != null
              ? Number((item as any).original_price_myr)
              : null,
          sale_price_myr:
            (item as any).sale_price_myr != null ? Number((item as any).sale_price_myr) : null,
          quota: item.quota,
          sold_count: item.sold_count,
          product_variants: pv
            ? {
                name: pv.name,
                price_myr: pv.price_myr != null ? Number(pv.price_myr) : null,
                products: prod ? { name: prod.name } : null,
              }
            : null,
        }
      })

      return {
        id: sale.id,
        name: sale.name,
        description: sale.description,
        banner_url: sale.banner_url,
        starts_at: sale.starts_at,
        ends_at: sale.ends_at,
        is_active: sale.is_active,
        target_market: (sale as any).target_market || 'ALL',
        flash_sale_items,
      }
    })

    return paginated(result, page, limit, count || 0)
  }

  async adminCreateFlashSale(
    saleData: {
      name: string
      description: string | null
      banner_url: string | null
      starts_at: string
      ends_at: string
      is_active: boolean
      target_market?: 'ALL' | 'ID' | 'MY'
    },
    items: {
      variant_id: string
      original_price: number
      sale_price: number
      original_price_myr?: number | null
      sale_price_myr?: number | null
      quota: number
    }[]
  ): Promise<ApiResponse<{ id: string }>> {
    const supabase = await createServerClient()
    const { data: result, error: rpcErr } = await supabase.rpc('admin_create_flash_sale', {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      p_flash_sale: saleData as any,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      p_items: items as any,
    })

    if (rpcErr) {
      safeLogError('Error creating flash sale (RPC):', rpcErr)
      return fail(ApiErrorCode.INTERNAL_ERROR, 'Gagal membuat flash sale')
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const res = result as any
    if (res && res.success === false) {
      safeLogError('Error creating flash sale (RPC transaction):', res.error)
      return fail(ApiErrorCode.INTERNAL_ERROR, res.error?.message || 'Transaction failed')
    }

    const flashSaleId = res?.data?.id

    await adminLogRepository.insertAdminActivityLog(
      supabase,
      'create',
      'flash_sale',
      flashSaleId,
      `Created flash sale ${saleData.name}`
    )

    return ok({ id: flashSaleId })
  }

  async adminUpdateFlashSale(
    saleId: string,
    saleData: {
      name: string
      description: string | null
      banner_url: string | null
      starts_at: string
      ends_at: string
      is_active: boolean
      target_market?: 'ALL' | 'ID' | 'MY'
    },
    items: {
      variant_id: string
      original_price: number
      sale_price: number
      original_price_myr?: number | null
      sale_price_myr?: number | null
      quota: number
    }[]
  ): Promise<ApiResponse<{ id: string }>> {
    const supabase = await createServerClient()
    // Fetch old banner_url BEFORE RPC overwrites it so we can clean up replaced banners
    const { data: oldSale } = await supabase
      .from('flash_sales')
      .select('banner_url')
      .eq('id', saleId)
      .maybeSingle()

    // Fetch current items to determine deletions
    const { data: existingItems, error: fetchErr } = await supabase
      .from('flash_sale_items')
      .select('variant_id')
      .eq('flash_sale_id', saleId)

    if (fetchErr) {
      safeLogError('Error fetching existing flash sale items:', fetchErr)
      return fail(ApiErrorCode.INTERNAL_ERROR, 'Gagal mengambil item flash sale saat ini')
    }

    // Determine items to delete (those that are not in the new items list)
    const newVariantIds = new Set(items.map((item) => item.variant_id))
    const itemsToDelete = (existingItems || [])
      .filter((item) => !newVariantIds.has(item.variant_id))
      .map((item) => item.variant_id)

    const { data: result, error: rpcErr } = await supabase.rpc('admin_update_flash_sale', {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      p_flash_sale_id: saleId as any,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      p_flash_sale: saleData as any,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      p_items_to_upsert: items as any,
      p_variant_ids_to_delete: itemsToDelete,
    })

    if (rpcErr) {
      safeLogError('Error updating flash sale (RPC):', rpcErr)
      return fail(ApiErrorCode.INTERNAL_ERROR, 'Gagal memperbarui flash sale')
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const res = result as any
    if (res && res.success === false) {
      safeLogError('Error updating flash sale (RPC transaction):', res.error)
      return fail(ApiErrorCode.INTERNAL_ERROR, res.error?.message || 'Transaction failed')
    }

    // Clean up old banner image if banner_url has changed
    if (oldSale?.banner_url && saleData.banner_url !== oldSale.banner_url) {
      const { deleteImageByUrlServer } = await import('@/lib/supabase/storage-server')
      await deleteImageByUrlServer(supabase, oldSale.banner_url, 'flash-sales').catch(() => {})
    }

    await adminLogRepository.insertAdminActivityLog(
      supabase,
      'update',
      'flash_sale',
      saleId,
      `Updated flash sale ${saleData.name}`
    )

    return ok({ id: saleId })
  }

  async adminDeleteFlashSale(saleId: string): Promise<ApiResponse<void>> {
    const supabase = await createServerClient()
    // 1. Fetch banner image URL before delete
    const { data: sale } = await supabase
      .from('flash_sales')
      .select('banner_url')
      .eq('id', saleId)
      .maybeSingle()

    // 2. Delete flash sale DB record first
    const { error } = await supabase.from('flash_sales').delete().eq('id', saleId)

    if (error) {
      safeLogError('Error deleting flash sale:', error)
      return fail(ApiErrorCode.INTERNAL_ERROR, 'Gagal menghapus flash sale')
    }

    // 3. If DB delete succeeds, clean up physical image from Supabase Storage
    if (sale && sale.banner_url) {
      const { deleteImageByUrlServer } = await import('@/lib/supabase/storage-server')
      await deleteImageByUrlServer(supabase, sale.banner_url, 'flash-sales').catch(() => {})
    }

    await adminLogRepository.insertAdminActivityLog(
      supabase,
      'delete',
      'flash_sale',
      saleId,
      `Deleted flash sale ${saleId}`
    )

    return ok()
  }
}

export const flashSaleRepository = new FlashSaleRepository()
