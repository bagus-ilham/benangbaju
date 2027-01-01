import { safeLogError } from '@/lib/logger'
import { adminLogRepository } from '@/modules/admin-logs/admin-log.repository'
import { createServerClient } from '@/lib/supabase/server'
import { ApiListResponse, ApiResponse, paginated, ok, fail } from '@/lib/api-response'
import { ApiErrorCode } from '@/lib/api-errors'

import { productRepository } from './product.repository'
import { mapCategory, mapVariants } from './product.mapper'
import { AdminProductListItem, AdminVariantListItem, ProductPayload, UpdateVariantInput } from './types'

export class AdminProductService {
  async getProducts(
    params: {
      page?: number
      limit?: number
      search?: string
      statusFilter?: 'all' | 'active' | 'inactive'
    } = {}
  ): Promise<ApiListResponse<AdminProductListItem>> {
    try {
      const { page = 1, limit = 20 } = params
      const { data, count } = await productRepository.adminFindMany(params)

      if (!data) return paginated([], page, limit, 0)

      const products: AdminProductListItem[] = data.map((p) => {
        const categories = mapCategory(p.categories)
        const product_variants = mapVariants(p.product_variants, false)

        return {
          id: p.id,
          name: p.name,
          slug: p.slug,
          description: p.description,
          short_description: p.short_description,
          description_en: p.description_en,
          short_description_en: p.short_description_en,
          care_guide_en: p.care_guide_en,
          weight_gram: p.weight_gram,
          is_featured: p.is_featured,
          is_active: p.is_active,
          created_at: p.created_at,
          categories,
          product_variants,
        }
      })

      return paginated(products, page, limit, count || 0)
    } catch (error) {
      safeLogError('Error in adminGetProducts:', error)
      return fail(ApiErrorCode.INTERNAL_ERROR, 'Gagal memuat daftar produk')
    }
  }

  async createProduct(
    productData: ProductPayload['productData'],
    variants: ProductPayload['variants'],
    images: ProductPayload['images'],
    marketplaceLinks: ProductPayload['links'],
    collectionIds: string[] = []
  ): Promise<ApiResponse<{ id: string }>> {
    try {
      // Map temp-* variant IDs to variant_idx so admin_create_product links variant images properly
      const tempVariantIndexMap = new Map<string, number>()
      variants.forEach((v, idx) => {
        if (v.id) {
          tempVariantIndexMap.set(v.id, idx)
        }
      })

      const normalizedImages = images.map((img) => {
        const mappedIdx = img.variant_id ? tempVariantIndexMap.get(img.variant_id) : undefined
        return {
          ...img,
          variant_id: null,
          ...(mappedIdx !== undefined ? { variant_idx: mappedIdx } : {}),
        }
      })

      const productId = await productRepository.adminCreate(
        productData,
        variants,
        normalizedImages as unknown as ProductPayload['images'],
        marketplaceLinks,
        collectionIds
      )

      const supabase = await createServerClient()
      await adminLogRepository.insertAdminActivityLog(
        supabase,
        'create',
        'product',
        productId,
        `Created product ${productData.name}`
      )

      return ok({ id: productId })
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (error: any) {
      safeLogError('Gagal membuat produk', error)
      if (error?.code === '23505' || String(error?.message || '').includes('duplicate key')) {
        return fail(
          ApiErrorCode.VALIDATION_ERROR,
          'Slug produk atau SKU varian sudah digunakan oleh produk lain.'
        )
      }
      return fail(ApiErrorCode.INTERNAL_ERROR, error.message || 'Gagal membuat produk')
    }
  }

  async updateProduct(
    productId: string,
    productData: ProductPayload['productData'],
    variants: ProductPayload['variants'],
    images: ProductPayload['images'],
    marketplaceLinks: ProductPayload['links'],
    collectionIds: string[] = []
  ): Promise<ApiResponse<{ id: string }>> {
    try {
      // Variants: remember temp ID -> index mapping so images linked to new variants stay linked
      const tempVariantIndexMap = new Map<string, number>()
      variants.forEach((v, idx) => {
        if (v.id && v.id.startsWith('temp-')) {
          tempVariantIndexMap.set(v.id, idx)
        }
      })

      const variantsToUpsert = variants.map((v) => ({
        ...v,
        id: !v.id || v.id.startsWith('temp-') ? null : v.id,
      }))
      const dbVariants = await productRepository.getProductVariants(productId)
      const dbVariantIds = (dbVariants || []).map((v) => v.id)
      const incomingVariantIds = variantsToUpsert.map((v) => v.id).filter((id) => id) as string[]
      const variantIdsToDelete = dbVariantIds.filter((id) => !incomingVariantIds.includes(id))

      // Images: resolve temp-* variant_id to variant_idx for admin_update_product RPC
      const imagesToUpsert = images.map((img) => {
        const isTempVariant = Boolean(img.variant_id && img.variant_id.startsWith('temp-'))
        const variantIdx =
          isTempVariant && img.variant_id ? tempVariantIndexMap.get(img.variant_id) : undefined
        return {
          ...img,
          id: !img.id || img.id.startsWith('temp-') ? null : img.id,
          variant_id:
            !img.variant_id || img.variant_id === '' || isTempVariant ? null : img.variant_id,
          ...(variantIdx !== undefined ? { variant_idx: variantIdx } : {}),
        }
      })
      const dbImages = await productRepository.getProductImages(productId)
      const dbImageIds = (dbImages || []).map((i) => i.id).filter(Boolean) as string[]
      const incomingImageIds = imagesToUpsert.map((i) => i.id).filter((id) => id) as string[]
      const imageIdsToDelete = dbImageIds.filter((id) => !incomingImageIds.includes(id))
      const deletedImageUrls = (dbImages || [])
        .filter((i) => imageIdsToDelete.includes(i.id))
        .map((i) => i.url)

      // Links
      const linksToUpsert = marketplaceLinks.map((link) => ({
        ...link,
        id: !link.id || link.id.startsWith('temp-') ? null : link.id,
      }))
      const dbLinks = await productRepository.getProductLinks(productId)
      const dbLinkIds = (dbLinks || []).map((l) => l.id).filter(Boolean) as string[]
      const incomingLinkIds = linksToUpsert.map((l) => l.id).filter((id) => id) as string[]
      const linkIdsToDelete = dbLinkIds.filter((id) => !incomingLinkIds.includes(id))

      await productRepository.adminUpdate(
        productId,
        productData,
        variantsToUpsert,
        variantIdsToDelete,
        imagesToUpsert,
        imageIdsToDelete,
        linksToUpsert,
        linkIdsToDelete,
        collectionIds
      )

      const supabase = await createServerClient()
      if (productData.is_active === false && dbVariantIds.length > 0) {
        await supabase.from('cart_items').delete().in('variant_id', dbVariantIds)
      }

      if (deletedImageUrls.length > 0) {
        const { deleteImageByUrlServer } = await import('@/lib/supabase/storage-server')
        await Promise.all(
          deletedImageUrls.map((url) => deleteImageByUrlServer(supabase, url, 'products'))
        )
      }

      await adminLogRepository.insertAdminActivityLog(
        supabase,
        'update',
        'product',
        productId,
        `Updated product ${productData.name}`
      )

      return ok({ id: productId })
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (error: any) {
      safeLogError('Gagal memperbarui produk', error)
      if (error?.code === '23505' || String(error?.message || '').includes('duplicate key')) {
        return fail(
          ApiErrorCode.VALIDATION_ERROR,
          'Slug produk atau SKU varian sudah digunakan oleh produk lain.'
        )
      }
      return fail(ApiErrorCode.INTERNAL_ERROR, error.message || 'Gagal memperbarui produk')
    }
  }

  async deleteProduct(productId: string): Promise<ApiResponse<null>> {
    try {
      const supabase = await createServerClient()
      const dbVariants = await productRepository.getProductVariants(productId)
      const variantIds = (dbVariants || []).map((v) => v.id)

      if (variantIds.length > 0) {
        const { getErpDb } = await import('@/modules/erp/server-db')
        const erpDb = getErpDb()
        const [orderRefs, soRefs, prodRefs, offlineRefs] = await Promise.all([
          erpDb
            .from('order_items')
            .select('id', { count: 'exact', head: true })
            .in('variant_id', variantIds),
          erpDb
            .from('stock_opname_items')
            .select('id', { count: 'exact', head: true })
            .in('variant_id', variantIds),
          erpDb
            .from('production_batch_items')
            .select('id', { count: 'exact', head: true })
            .in('variant_id', variantIds),
          erpDb
            .from('offline_sale_items')
            .select('id', { count: 'exact', head: true })
            .in('variant_id', variantIds),
        ])

        const totalHistoricalRefs =
          (orderRefs.count ?? 0) +
          (soRefs.count ?? 0) +
          (prodRefs.count ?? 0) +
          (offlineRefs.count ?? 0)

        if (totalHistoricalRefs > 0) {
          return fail(
            ApiErrorCode.VALIDATION_ERROR,
            'Produk sudah memiliki riwayat Pesanan / Stock Opname / Produksi sehingga tidak dapat dihapus permanen. Gunakan opsi "Nonaktifkan Produk" untuk menyembunyikannya dari website.'
          )
        }
      }

      const images = await productRepository.getProductImages(productId)

      // Delete database record first
      await productRepository.adminDelete(productId)

      // If DB delete succeeds, clean up images from storage (only if unreferenced elsewhere)
      if (images && images.length > 0) {
        const { deleteImageByUrlServer } = await import('@/lib/supabase/storage-server')
        await Promise.all(
          images.map((img) => deleteImageByUrlServer(supabase, img.url, 'products'))
        )
      }

      await adminLogRepository.insertAdminActivityLog(
        supabase,
        'delete',
        'product',
        productId,
        `Deleted product ${productId}`
      )

      return ok(null)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (error: any) {
      safeLogError('Delete error:', error)
      if (
        error?.code === '23503' ||
        String(error?.message || '').includes('violates foreign key constraint')
      ) {
        return fail(
          ApiErrorCode.VALIDATION_ERROR,
          'Produk sudah memiliki riwayat transaksi / Stock Opname sehingga tidak dapat dihapus permanen. Gunakan opsi "Nonaktifkan Produk" untuk menyembunyikannya dari website.'
        )
      }
      return fail(ApiErrorCode.INTERNAL_ERROR, error.message || 'Gagal menghapus produk')
    }
  }

  async updateActiveStatus(
    productId: string,
    isActive: boolean
  ): Promise<ApiResponse<{ slug?: string }>> {
    try {
      const supabase = await createServerClient()
      const { data: prod } = await supabase
        .from('products')
        .select('name, slug')
        .eq('id', productId)
        .maybeSingle()

      await productRepository.adminUpdateActiveStatus(productId, isActive)

      if (!isActive) {
        const dbVariants = await productRepository.getProductVariants(productId)
        const variantIds = (dbVariants || []).map((v) => v.id)
        if (variantIds.length > 0) {
          const { getErpDb } = await import('@/modules/erp/server-db')
          await getErpDb().from('cart_items').delete().in('variant_id', variantIds)
        }
      }

      await adminLogRepository.insertAdminActivityLog(
        supabase,
        'update',
        'product',
        productId,
        `${isActive ? 'Activated' : 'Deactivated'} product ${prod?.name || productId}`
      )

      return ok({ slug: prod?.slug })
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (error: any) {
      safeLogError('Update status error:', error)
      return fail(ApiErrorCode.INTERNAL_ERROR, error.message || 'Gagal memperbarui status produk')
    }
  }

  async updateFeaturedStatus(
    productId: string,
    isFeatured: boolean
  ): Promise<ApiResponse<{ slug?: string }>> {
    try {
      const supabase = await createServerClient()
      const { data: prod } = await supabase
        .from('products')
        .select('name, slug')
        .eq('id', productId)
        .maybeSingle()

      await productRepository.adminUpdateFeaturedStatus(productId, isFeatured)

      await adminLogRepository.insertAdminActivityLog(
        supabase,
        'update',
        'product',
        productId,
        `${isFeatured ? 'Featured' : 'Unfeatured'} product ${prod?.name || productId}`
      )

      return ok({ slug: prod?.slug })
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (error: any) {
      safeLogError('Update featured error:', error)
      return fail(ApiErrorCode.INTERNAL_ERROR, error.message || 'Gagal memperbarui status featured')
    }
  }

  async getVariants(params: {
    page?: number
    limit?: number
    search?: string
    stockFilter?: 'all' | 'in_stock' | 'low_stock' | 'out_of_stock'
    statusFilter?: 'all' | 'active' | 'inactive'
    sortBy?: 'name_asc' | 'price_asc' | 'price_desc' | 'stock_asc' | 'stock_desc' | 'newest'
    market?: 'ID' | 'MY'
  } = {}): Promise<ApiListResponse<AdminVariantListItem>> {
    try {
      const { page = 1, limit = 20 } = params
      const { data, count } = await productRepository.adminFindManyVariants(params)

      if (!data) return paginated([], page, limit, 0)

      const { formatVariantDisplayName } = await import('@/modules/erp/server-db')
      const variants: AdminVariantListItem[] = data.map((v) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const prod = (v as any).products
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const attrs = (v as any).product_variant_attrs
        return {
          id: v.id,
          product_id: v.product_id,
          sku: v.sku,
          name: formatVariantDisplayName(v.name, v.sku, attrs),
          price: Number(v.price),
          compare_price: v.compare_price ? Number(v.compare_price) : null,
          price_myr: v.price_myr != null ? Number(v.price_myr) : null,
          compare_price_myr: v.compare_price_myr != null ? Number(v.compare_price_myr) : null,
          stock: v.stock,
          stock_my: v.stock_my ?? 0,
          is_active: v.is_active,
          product_is_active: prod?.is_active !== false,
          product_name: prod?.name || 'Produk Tidak Ditemukan',
          product_slug: prod?.slug || '',
          category_name: prod?.categories?.name || null,
        }
      })

      return paginated(variants, page, limit, count || 0)
    } catch (error) {
      safeLogError('Error in adminGetVariants:', error)
      return fail(ApiErrorCode.INTERNAL_ERROR, 'Gagal memuat daftar varian produk')
    }
  }

  async updateVariant(
    variantId: string,
    data: UpdateVariantInput
  ): Promise<ApiResponse<null>> {
    try {
      await productRepository.adminUpdateVariant(variantId, {
        price: data.price,
        compare_price: data.compare_price,
        price_myr: data.price_myr,
        compare_price_myr: data.compare_price_myr,
        stock: data.stock,
        stock_my: data.stock_my,
        is_active: data.is_active,
      })

      if (!data.is_active) {
        const { getErpDb } = await import('@/modules/erp/server-db')
        await getErpDb().from('cart_items').delete().eq('variant_id', variantId)
      }

      const supabase = await createServerClient()
      await adminLogRepository.insertAdminActivityLog(
        supabase,
        'update',
        'product_variant',
        variantId,
        `Updated variant ${variantId} price=${data.price} stock=${data.stock} price_myr=${data.price_myr ?? 'null'} stock_my=${data.stock_my ?? 'unchanged'}`
      )

      return ok(null)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (error: any) {
      safeLogError('Update variant error:', error)
      return fail(ApiErrorCode.INTERNAL_ERROR, error.message || 'Gagal memperbarui varian produk')
    }
  }

  async batchUpdateVariants(
    updates: UpdateVariantInput[]
  ): Promise<ApiResponse<null>> {
    try {
      await productRepository.adminBatchUpdateVariants(updates)

      const deactivatedIds = updates.filter((u) => !u.is_active).map((u) => u.variantId)
      if (deactivatedIds.length > 0) {
        const { getErpDb } = await import('@/modules/erp/server-db')
        await getErpDb().from('cart_items').delete().in('variant_id', deactivatedIds)
      }

      const supabase = await createServerClient()
      await adminLogRepository.insertAdminActivityLog(
        supabase,
        'batch_update',
        'product_variant',
        null,
        `Batch updated ${updates.length} product variants`
      )

      return ok(null)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (error: any) {
      safeLogError('Batch update variants error:', error)
      return fail(
        ApiErrorCode.INTERNAL_ERROR,
        error.message || 'Gagal memperbarui daftar varian produk'
      )
    }
  }
}

export const adminProductService = new AdminProductService()
