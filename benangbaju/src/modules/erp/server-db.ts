import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { revalidateTag } from 'next/cache'
import { formatVariantDisplayName } from '@/lib/utils/format'
import type { CashWallet, ErpVariantOption, StockBucket } from './types'

export { formatVariantDisplayName }

export const BUCKET_COLUMN_MAP: Record<
  StockBucket,
  'stock' | 'stock_reject' | 'stock_sample' | 'stock_display'
> = {
  grade_a: 'stock',
  reject: 'stock_reject',
  sample: 'stock_sample',
  display: 'stock_display',
}

/**
 * Shared untyped Supabase service-role client for ERP tables.
 * Single Source of Truth across all ERP server action modules.
 */
export function getErpDb(): SupabaseClient {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.NEXT_PUBLIC_SUPABASE_URL) {
    throw new Error('Konfigurasi Supabase belum lengkap')
  }
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}

export function wrapErpDbError(
  error: { message?: string; code?: string } | null,
  fallback: string
): never {
  if (error?.code === '42P01' || error?.message?.includes('does not exist')) {
    throw new Error(
      'Tabel/kolom Mini-ERP belum ada di database. Jalankan `supabase db push` terlebih dahulu.'
    )
  }
  throw new Error(error?.message || fallback)
}

/**
 * Revalidates Next.js 16 cacheComponents tags whenever Grade A storefront stock changes.
 */
export function revalidateStorefrontStockCache(): void {
  try {
    revalidateTag('products', 'weeks')
    revalidateTag('homepage-data', 'hours')
  } catch {
    // Safe no-op outside Next.js request context (e.g. unit tests)
  }
}

/**
 * Dispatches customer "Back in Stock" notifications when ERP actions
 * (Production QC, SO, Bucket Transfer, or Good Return) raise Grade A stock from <= 0 to > 0.
 */
export async function notifyRestockIfRecovered(
  variantId: string,
  qtyBefore: number,
  qtyAfter: number
): Promise<void> {
  if (qtyBefore > 0 || qtyAfter <= 0) return
  try {
    const { createAdminClient } = await import('@/lib/supabase/admin')
    const { checkAndDispatchStockNotifications } = await import(
      '@/modules/products/inventory.repository'
    )
    const adminClient = createAdminClient()
    await checkAndDispatchStockNotifications(adminClient, variantId, qtyAfter, 'ID')
  } catch {
    // Non-blocking notification dispatch
  }
}

/**
 * Fast read-only wallet fetch (3 rows, ~5ms). Use this on read/overview actions;
 * call `recalculateWalletBalances` only after write/edit/delete mutations.
 */
export async function fetchCashWallets(db: SupabaseClient): Promise<CashWallet[]> {
  const { data: wallets, error: wErr } = await db
    .from('cash_wallets')
    .select('*')
    .order('sort_order', { ascending: true })
  if (wErr) wrapErpDbError(wErr, 'Gagal memuat dompet')
  return (wallets || []).map((w) => ({
    ...w,
    initial_balance: Number(w.initial_balance || 0),
    current_balance: Number(w.current_balance || 0),
  })) as CashWallet[]
}

export async function recalculateWalletBalances(db: SupabaseClient): Promise<CashWallet[]> {
  const { data: wallets, error: wErr } = await db
    .from('cash_wallets')
    .select('*')
    .order('sort_order', { ascending: true })
  if (wErr) wrapErpDbError(wErr, 'Gagal memuat dompet')

  const { data: entries, error: eErr } = await db
    .from('cashflow_entries')
    .select('entry_type, wallet_id, target_wallet_id, amount')
  if (eErr) wrapErpDbError(eErr, 'Gagal memuat mutasi kas')

  const deltaMap: Record<string, number> = {}
  for (const e of entries || []) {
    const amt = Number(e.amount) || 0
    if (e.entry_type === 'in') {
      deltaMap[e.wallet_id] = (deltaMap[e.wallet_id] || 0) + amt
    } else if (e.entry_type === 'out') {
      deltaMap[e.wallet_id] = (deltaMap[e.wallet_id] || 0) - amt
    } else if (e.entry_type === 'transfer') {
      deltaMap[e.wallet_id] = (deltaMap[e.wallet_id] || 0) - amt
      if (e.target_wallet_id) {
        deltaMap[e.target_wallet_id] = (deltaMap[e.target_wallet_id] || 0) + amt
      }
    }
  }

  const updated: CashWallet[] = []
  for (const w of wallets || []) {
    const nextBal = Number(w.initial_balance || 0) + (deltaMap[w.id] || 0)
    if (nextBal !== Number(w.current_balance || 0)) {
      await db
        .from('cash_wallets')
        .update({ current_balance: nextBal, updated_at: new Date().toISOString() })
        .eq('id', w.id)
    }
    updated.push({ ...w, current_balance: nextBal } as CashWallet)
  }
  return updated
}

export async function fetchErpVariants(db: SupabaseClient): Promise<ErpVariantOption[]> {
  const { data, error } = await db
    .from('product_variants')
    .select(
      'id, product_id, sku, name, price, stock, stock_my, stock_reject, stock_sample, stock_display, exclude_from_asset, is_active, hpp_cost, fabric_consumption_m, tailoring_cost, accessories_cost, products(name, slug, is_active), product_variant_attrs(attr_name, attr_value)'
    )
    .order('sku', { ascending: true })

  if (error) {
    const { data: basic, error: bErr } = await db
      .from('product_variants')
      .select(
        'id, product_id, sku, name, price, stock, stock_my, stock_reject, stock_sample, stock_display, is_active, hpp_cost, fabric_consumption_m, tailoring_cost, accessories_cost, products(name, slug, is_active), product_variant_attrs(attr_name, attr_value)'
      )
      .order('sku', { ascending: true })
    if (bErr) wrapErpDbError(bErr, 'Gagal memuat varian produk')
    return (basic || []).map((v) => {
      const prod = Array.isArray(v.products) ? v.products[0] : v.products
      const slug = (prod as { slug?: string } | null)?.slug || ''
      const prodActive = (prod as { is_active?: boolean } | null)?.is_active !== false
      return {
        id: v.id,
        product_id: v.product_id,
        product_name: (prod as { name?: string } | null)?.name || '-',
        product_slug: slug,
        sku: v.sku || '',
        variant_name: formatVariantDisplayName(
          v.name,
          v.sku,
          v.product_variant_attrs as Array<{ attr_name?: string; attr_value?: string }>
        ),
        price: Number(v.price || 0),
        stock: Number(v.stock || 0),
        stock_my: Number((v as { stock_my?: number }).stock_my || 0),
        stock_reject: Number((v as { stock_reject?: number }).stock_reject || 0),
        stock_sample: Number((v as { stock_sample?: number }).stock_sample || 0),
        stock_display: Number((v as { stock_display?: number }).stock_display || 0),
        hpp_cost: Number((v as { hpp_cost?: number }).hpp_cost ?? 95417),
        fabric_consumption_m: Number((v as { fabric_consumption_m?: number }).fabric_consumption_m ?? 1.5),
        tailoring_cost: Number((v as { tailoring_cost?: number }).tailoring_cost ?? 30000),
        accessories_cost: Number((v as { accessories_cost?: number }).accessories_cost ?? 6500),
        exclude_from_asset: slug === 'customize-size',
        is_active: Boolean(v.is_active) && prodActive,
      }
    })
  }

  return (data || []).map((v) => {
    const prod = Array.isArray(v.products) ? v.products[0] : v.products
    const slug = (prod as { slug?: string } | null)?.slug || ''
    const prodActive = (prod as { is_active?: boolean } | null)?.is_active !== false
    return {
      id: v.id,
      product_id: v.product_id,
      product_name: (prod as { name?: string } | null)?.name || '-',
      product_slug: slug,
      sku: v.sku || '',
      variant_name: formatVariantDisplayName(
        v.name,
        v.sku,
        v.product_variant_attrs as Array<{ attr_name?: string; attr_value?: string }>
      ),
      price: Number(v.price || 0),
      stock: Number(v.stock || 0),
      stock_my: Number((v as { stock_my?: number }).stock_my || 0),
      stock_reject: Number(v.stock_reject || 0),
      stock_sample: Number(v.stock_sample || 0),
      stock_display: Number(v.stock_display || 0),
      hpp_cost: Number(v.hpp_cost ?? 95417),
      fabric_consumption_m: Number(v.fabric_consumption_m ?? 1.5),
      tailoring_cost: Number(v.tailoring_cost ?? 30000),
      accessories_cost: Number(v.accessories_cost ?? 6500),
      exclude_from_asset: Boolean((v as { exclude_from_asset?: boolean }).exclude_from_asset),
      is_active: Boolean(v.is_active) && prodActive,
    }
  })
}
