'use server'

import { requireAdmin } from '@/lib/auth-guard'
import { revalidateStorefrontCache } from '@/lib/cache-revalidation'
import { adminProductService } from './admin-product.service'
import { productService } from './product.service'
import { ProductFilters, ProductPayload } from './types'

function revalidateProductTags(slug?: string) {
  const tags = ['products', 'catalog', 'homepage-data', 'flash-sales', 'collections', 'categories']
  const paths = ['/', '/produk']
  if (slug) {
    tags.push(`product-${slug}`)
    paths.push(`/produk/${slug}`)
  }
  revalidateStorefrontCache(tags, paths)
}

export async function updateProductActiveStatusAction(productId: string, isActive: boolean) {
  await requireAdmin()
  const res = await adminProductService.updateActiveStatus(productId, isActive)
  if (!res.success) throw new Error(res.error?.message)
  revalidateProductTags(res.data?.slug)
}

export async function updateProductFeaturedStatusAction(productId: string, isFeatured: boolean) {
  await requireAdmin()
  const res = await adminProductService.updateFeaturedStatus(productId, isFeatured)
  if (!res.success) throw new Error(res.error?.message)
  revalidateProductTags(res.data?.slug)
}

export async function getProductsAction(filters: ProductFilters = {}) {
  return productService.getProducts(filters)
}

export async function getProductBySlugAction(slug: string) {
  return productService.getProductBySlug(slug)
}

export async function getRelatedProductsAction(productId: string, categoryId: string, limit = 4) {
  return productService.getRelatedProducts(productId, categoryId, limit)
}

export async function adminGetProductsAction(
  params: {
    page?: number
    limit?: number
    search?: string
    statusFilter?: 'all' | 'active' | 'inactive'
  } = {}
) {
  await requireAdmin()
  return adminProductService.getProducts(params)
}

export async function adminGetVariantsAction(
  params: {
    page?: number
    limit?: number
    search?: string
    stockFilter?: 'all' | 'in_stock' | 'low_stock' | 'out_of_stock'
    statusFilter?: 'all' | 'active' | 'inactive'
    sortBy?: 'name_asc' | 'price_asc' | 'price_desc' | 'stock_asc' | 'stock_desc' | 'newest'
    market?: 'ID' | 'MY'
  } = {}
) {
  await requireAdmin()
  return adminProductService.getVariants(params)
}

export async function adminUpdateVariantAction(
  variantId: string,
  data: import('./types').UpdateVariantInput
) {
  await requireAdmin()
  const res = await adminProductService.updateVariant(variantId, data)
  if (!res.success) throw new Error(res.error?.message)
  revalidateProductTags()
}

export async function adminBatchUpdateVariantsAction(
  updates: import('./types').UpdateVariantInput[]
) {
  await requireAdmin()
  const res = await adminProductService.batchUpdateVariants(updates)
  if (!res.success) throw new Error(res.error?.message)
  revalidateProductTags()
}

export async function adminQuickUpdateVariantStockAction(
  variantId: string,
  stock: number,
  market: 'ID' | 'MY' = 'ID'
) {
  const { supabase } = await requireAdmin()
  const safeStock = Math.max(0, Math.floor(Number(stock) || 0))
  const safeMarket: 'ID' | 'MY' = market === 'MY' ? 'MY' : 'ID'

  // Atomic RPC with FOR UPDATE lock, stock_mutations ledger, and admin_activity_logs
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: rpcRes, error } = await (supabase.rpc as any)('admin_quick_update_variant_stock', {
    p_variant_id: variantId,
    p_new_stock: safeStock,
    p_market: safeMarket,
  })

  if (error) throw new Error(error.message)
  if (!rpcRes || rpcRes.success !== true) {
    throw new Error(rpcRes?.message || 'Gagal memperbarui stok varian')
  }

  const oldStock = Number(rpcRes.data?.old_stock ?? 0)
  if (oldStock <= 0 && safeStock > 0) {
    const { checkAndDispatchStockNotifications } = await import('./inventory.repository')
    await checkAndDispatchStockNotifications(supabase, variantId, safeStock, safeMarket)
  }

  revalidateProductTags()
}

export async function adminCreateProductAction(
  productData: ProductPayload['productData'],
  variants: ProductPayload['variants'],
  images: ProductPayload['images'],
  marketplaceLinks: ProductPayload['links'],
  collectionIds: string[] = []
) {
  await requireAdmin()
  const res = await adminProductService.createProduct(
    productData,
    variants,
    images,
    marketplaceLinks,
    collectionIds
  )
  if (!res.success) throw new Error(res.error?.message)
  revalidateProductTags(productData.slug)
  return res.data!
}

export async function adminUpdateProductAction(
  productId: string,
  productData: ProductPayload['productData'],
  variants: ProductPayload['variants'],
  images: ProductPayload['images'],
  marketplaceLinks: ProductPayload['links'],
  collectionIds: string[] = []
) {
  await requireAdmin()
  const res = await adminProductService.updateProduct(
    productId,
    productData,
    variants,
    images,
    marketplaceLinks,
    collectionIds
  )
  if (!res.success) throw new Error(res.error?.message)
  revalidateProductTags(productData.slug)
  return res.data!
}

export async function adminDeleteProductAction(productId: string) {
  await requireAdmin()
  const res = await adminProductService.deleteProduct(productId)
  if (!res.success) throw new Error(res.error?.message)
  revalidateProductTags()
  return res.data
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function logSearchAction(_query: string, _resultsCount: number) {
  // Search logging has been disabled to prevent database bloat
  return
}

export async function toggleStockNotificationAction(variantId: string, marketParam?: 'ID' | 'MY') {
  const { requireAuth } = await import('@/lib/auth-guard')
  const { user, supabase } = await requireAuth()

  let userMarket: 'ID' | 'MY' = marketParam || 'ID'
  if (!marketParam) {
    try {
      const { cookies } = await import('next/headers')
      const cookieStore = await cookies()
      if (cookieStore.get('bb_market')?.value === 'MY') {
        userMarket = 'MY'
      }
    } catch {
      userMarket = 'ID'
    }
  }

  const { data: existing } = await supabase
    .from('stock_notifications')
    .select('id, is_notified')
    .eq('user_id', user.id)
    .eq('variant_id', variantId)
    .eq('market', userMarket)
    .maybeSingle()

  if (existing) {
    if (existing.is_notified) {
      // Previously notified when restocked earlier; re-subscribe cleanly
      const { error } = await supabase
        .from('stock_notifications')
        .update({ is_notified: false, notified_at: null })
        .eq('id', existing.id)
      if (error) return { success: false, isSubscribed: false, error: error.message }
      return { success: true, isSubscribed: true }
    }

    const { error } = await supabase.from('stock_notifications').delete().eq('id', existing.id)
    if (error) return { success: false, isSubscribed: true, error: error.message }
    return { success: true, isSubscribed: false }
  } else {
    const { error } = await supabase.from('stock_notifications').insert({
      user_id: user.id,
      variant_id: variantId,
      market: userMarket,
    })
    if (error) return { success: false, isSubscribed: false, error: error.message }
    return { success: true, isSubscribed: true }
  }
}
