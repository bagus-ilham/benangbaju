import { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/shared/types/database'
import { ApiErrorCode } from '@/lib/api-errors'

export interface StockUpdate {
  sku: string
  stock: number
}

export async function checkAndDispatchStockNotifications(
  supabase: SupabaseClient<Database>,
  variantId: string,
  newStock: number,
  market?: 'ID' | 'MY'
) {
  if (newStock <= 0) return

  try {
    // Use service-role client on server so RLS on stock_notifications and notifications doesn't block dispatch
    let dbClient = supabase
    if (typeof window === 'undefined' && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const { createAdminClient } = await import('@/lib/supabase/admin')
      dbClient = createAdminClient()
    }

    let query = dbClient
      .from('stock_notifications')
      .select(
        'id, user_id, market, product_variants(name, sku, product_variant_attrs(attr_name, attr_value), products(name, slug))'
      )
      .eq('variant_id', variantId)
      .eq('is_notified', false)

    if (market) {
      query = query.eq('market', market)
    }

    const { data: pending } = await query

    if (!pending || pending.length === 0) return

    const { formatVariantDisplayName } = await import('@/modules/erp/server-db')
    const nowIso = new Date().toISOString()
    const notificationInserts = pending.map((item) => {
      const isMY = item.market === 'MY'
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const pv = item.product_variants as any
      const variantName =
        formatVariantDisplayName(pv?.name, pv?.sku, pv?.product_variant_attrs) ||
        (isMY ? 'Variant' : 'Varian')
      const productName = pv?.products?.name || (isMY ? 'Product' : 'Produk')
      const productSlug = pv?.products?.slug || ''

      return {
        user_id: item.user_id,
        type: 'stock_restock',
        title: isMY ? 'Back in Stock! ✨' : 'Produk Tersedia Kembali!',
        message: isMY
          ? `${productName} (${variantName}) is back in stock and ready to order.`
          : `${productName} (${variantName}) kini sudah restock dan tersedia kembali.`,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        data: { variant_id: variantId, product_slug: productSlug, market: item.market || 'ID' } as any,
      }
    })

    const pendingIds = pending.map((item) => item.id)

    // Batch insert notifications and batch update stock_notifications
    await Promise.all([
      dbClient.from('notifications').insert(notificationInserts),
      dbClient
        .from('stock_notifications')
        .update({ is_notified: true, notified_at: nowIso })
        .in('id', pendingIds),
    ])
  } catch (err) {
    console.error('Error dispatching stock notifications:', err)
  }
}

export async function bulkUpdateStock(supabase: SupabaseClient<Database>, updates: StockUpdate[]) {
  const { error } = await supabase.rpc('bulk_update_stock', {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    updates: updates as any,
  })

  if (error) {
    console.error('Failed to bulk update stock via RPC:', error)
    return {
      success: false as const,
      error: { code: ApiErrorCode.INTERNAL_ERROR, message: 'Gagal mengupdate stok ke database.' },
      status: 500,
    }
  }

  // Batch trigger restock notification checks for updated variants with stock > 0
  const restockedUpdates = updates.filter((u) => u.stock > 0)
  if (restockedUpdates.length > 0) {
    const skus = restockedUpdates.map((u) => u.sku)
    const { data: variants } = await supabase
      .from('product_variants')
      .select('id, sku')
      .in('sku', skus)

    if (variants && variants.length > 0) {
      const variantMap = new Map(variants.map((v) => [v.sku, v.id]))
      await Promise.all(
        restockedUpdates.map((u) => {
          const vId = variantMap.get(u.sku)
          return vId ? checkAndDispatchStockNotifications(supabase, vId, u.stock, 'ID') : Promise.resolve()
        })
      )
    }
  }

  return {
    success: true as const,
    data: { message: `Successfully updated ${updates.length} items` },
    status: 200,
  }
}
