'use server'

import { z } from 'zod'
import { requireAdmin } from '@/lib/auth-guard'
import {
  BUCKET_COLUMN_MAP,
  fetchCashWallets,
  fetchErpVariants,
  getErpDb,
  recalculateWalletBalances,
  revalidateStorefrontStockCache,
  wrapErpDbError,
} from './server-db'
import {
  calculateOfflineSaleBreakdown,
  generateCode,
  getDefaultStockBucketForChannel,
  getTodayWib,
  isMarketplaceEscrowChannel,
  STOCK_BUCKET_LABELS,
} from './utils'
import type { OfflineEvent, OfflineOverviewData, OfflineSale, StockBucket } from './types'

export async function getOfflineOverviewAction(): Promise<OfflineOverviewData> {
  await requireAdmin()
  const db = getErpDb()

  const [eventsRes, salesRes, saleItemsRes, wallets, variants] = await Promise.all([
    db.from('offline_events').select('*').order('start_date', { ascending: false }),
    db.from('offline_sales').select('*').order('sale_date', { ascending: false }).limit(1000),
    db.from('offline_sale_items').select('*'),
    fetchCashWallets(db),
    fetchErpVariants(db),
  ])

  if (eventsRes.error) wrapErpDbError(eventsRes.error, 'Gagal memuat daftar event offline')
  if (salesRes.error) wrapErpDbError(salesRes.error, 'Gagal memuat penjualan')

  const walletMap = new Map(wallets.map((w) => [w.id, w.name]))
  const eventMap = new Map((eventsRes.data || []).map((e) => [e.id, e.name]))

  const sales: OfflineSale[] = (salesRes.data || []).map((s) => ({
    ...s,
    record_cashflow: s.record_cashflow !== false,
    gross_amount: Number(s.gross_amount || 0),
    discount_amount: Number(s.discount_amount || 0),
    sharing_fee_pct: Number(s.sharing_fee_pct || 0),
    sharing_fee_amount: Number(s.sharing_fee_amount || 0),
    qris_fee_pct: Number(s.qris_fee_pct || 0),
    qris_fee_amount: Number(s.qris_fee_amount || 0),
    net_amount: Number(s.net_amount || 0),
    total_hpp: Number(s.total_hpp || 0),
    wallet_name: s.wallet_id ? walletMap.get(s.wallet_id) || '-' : null,
    event_name: s.event_id ? eventMap.get(s.event_id) || null : null,
    items: (saleItemsRes.data || [])
      .filter((it) => it.sale_id === s.id)
      .map((it) => ({
        ...it,
        qty: Number(it.qty || 0),
        unit_price: Number(it.unit_price || 0),
        unit_hpp: Number(it.unit_hpp || 0),
        subtotal: Number(it.subtotal || 0),
      })),
  }))

  const events: OfflineEvent[] = (eventsRes.data || []).map((ev) => {
    const evSales = sales.filter((s) => s.event_id === ev.id)
    const total_gross_sales = evSales.reduce((a, s) => a + s.gross_amount, 0)
    const total_sharing_fee = evSales.reduce((a, s) => a + s.sharing_fee_amount, 0)
    const total_qris_fee = evSales.reduce((a, s) => a + s.qris_fee_amount, 0)
    const total_net_sales = evSales.reduce((a, s) => a + s.net_amount, 0)
    const total_hpp = evSales.reduce((a, s) => a + s.total_hpp, 0)
    const fixedEventCost = Number(ev.booth_rent_cost || 0) + Number(ev.other_cost || 0)
    return {
      ...ev,
      booth_rent_cost: Number(ev.booth_rent_cost || 0),
      deposit_amount: Number(ev.deposit_amount || 0),
      sharing_revenue_pct: Number(ev.sharing_revenue_pct || 0),
      qris_fee_pct: Number(ev.qris_fee_pct || 0),
      other_cost: Number(ev.other_cost || 0),
      total_gross_sales,
      total_sharing_fee,
      total_qris_fee,
      total_net_sales,
      total_hpp,
      net_event_profit: total_net_sales - total_hpp - fixedEventCost,
      sale_count: evSales.length,
    }
  })

  return { events, sales, variants, wallets }
}

const createEventSchema = z.object({
  name: z.string().min(1),
  location: z.string().nullable().optional(),
  start_date: z.string().min(8),
  end_date: z.string().nullable().optional(),
  booth_rent_cost: z.number().nonnegative().default(0),
  deposit_amount: z.number().nonnegative().default(0),
  sharing_revenue_pct: z.number().min(0).max(100).default(0),
  qris_fee_pct: z.number().min(0).max(100).default(0.7),
  other_cost: z.number().nonnegative().default(0),
  wallet_id: z.string().uuid().nullable().optional(),
  record_cashflow: z.boolean().default(true),
  notes: z.string().nullable().optional(),
})

export async function createOfflineEventAction(
  input: z.infer<typeof createEventSchema>
): Promise<{ id: string }> {
  const { user } = await requireAdmin()
  const parsed = createEventSchema.parse(input)
  const db = getErpDb()

  const { data, error } = await db
    .from('offline_events')
    .insert({
      name: parsed.name.trim(),
      location: parsed.location?.trim() || null,
      start_date: parsed.start_date,
      end_date: parsed.end_date || null,
      booth_rent_cost: Math.round(parsed.booth_rent_cost),
      deposit_amount: Math.round(parsed.deposit_amount),
      deposit_status: parsed.deposit_amount > 0 ? 'held' : 'none',
      deposit_wallet_id: parsed.deposit_amount > 0 ? parsed.wallet_id || null : null,
      sharing_revenue_pct: parsed.sharing_revenue_pct,
      qris_fee_pct: parsed.qris_fee_pct,
      other_cost: Math.round(parsed.other_cost),
      status: 'active',
      notes: parsed.notes?.trim() || null,
    })
    .select('id')
    .single()
  if (error) wrapErpDbError(error, 'Gagal membuat event offline')

  if (parsed.record_cashflow && parsed.wallet_id) {
    if (parsed.booth_rent_cost > 0) {
      await db.from('cashflow_entries').insert({
        entry_date: parsed.start_date,
        entry_type: 'out',
        wallet_id: parsed.wallet_id,
        category: 'Sewa Booth Event',
        amount: Math.round(parsed.booth_rent_cost),
        reference_type: 'offline_event',
        reference_id: data.id,
        description: `Sewa Booth Event: ${parsed.name.trim()}`,
        created_by: user.id,
      })
    }
    if (parsed.deposit_amount > 0) {
      await db.from('cashflow_entries').insert({
        entry_date: parsed.start_date,
        entry_type: 'out',
        wallet_id: parsed.wallet_id,
        category: 'Deposit Awal Event',
        amount: Math.round(parsed.deposit_amount),
        reference_type: 'offline_event',
        reference_id: data.id,
        description: `Deposit Awal Event (Dapat Kembali): ${parsed.name.trim()}`,
        created_by: user.id,
      })
    }
    if (parsed.other_cost > 0) {
      await db.from('cashflow_entries').insert({
        entry_date: parsed.start_date,
        entry_type: 'out',
        wallet_id: parsed.wallet_id,
        category: 'Transport & Operasional Event',
        amount: Math.round(parsed.other_cost),
        reference_type: 'offline_event',
        reference_id: data.id,
        description: `Biaya Operasional/SPG/Transport Event: ${parsed.name.trim()}`,
        created_by: user.id,
      })
    }
    await recalculateWalletBalances(db)
  }

  return data
}

export async function returnEventDepositAction(
  eventId: string,
  targetWalletId: string
): Promise<void> {
  const { user } = await requireAdmin()
  const db = getErpDb()

  const { data: ev, error: eErr } = await db
    .from('offline_events')
    .select('*')
    .eq('id', eventId)
    .single()
  if (eErr || !ev) wrapErpDbError(eErr, 'Event tidak ditemukan')
  if (ev.deposit_status !== 'held' || Number(ev.deposit_amount || 0) <= 0) {
    throw new Error('Deposit event ini sudah dikembalikan atau bernilai Rp0')
  }

  const today = getTodayWib()
  await db
    .from('offline_events')
    .update({
      deposit_status: 'returned',
      deposit_returned_wallet_id: targetWalletId,
      deposit_returned_at: today,
      updated_at: new Date().toISOString(),
    })
    .eq('id', eventId)

  await db.from('cashflow_entries').insert({
    entry_date: today,
    entry_type: 'in',
    wallet_id: targetWalletId,
    category: 'Deposit Event Kembali',
    amount: Number(ev.deposit_amount),
    reference_type: 'offline_event',
    reference_id: ev.id,
    description: `Pengembalian Deposit Event: ${ev.name}`,
    created_by: user.id,
  })
  await recalculateWalletBalances(db)
}

const createOfflineSaleSchema = z.object({
  sale_date: z.string().min(8),
  channel: z.enum([
    'shopee_manual',
    'tiktok_manual',
    'event',
    'whatsapp',
    'reject_sale',
    'display_sale',
    'offline_direct',
    'sample',
  ]),
  stock_bucket: z.enum(['grade_a', 'reject', 'sample', 'display']).optional(),
  record_cashflow: z.boolean().optional(),
  event_id: z.string().uuid().nullable().optional(),
  wallet_id: z.string().uuid().nullable().optional(),
  customer_name: z.string().nullable().optional(),
  discount_amount: z.number().nonnegative().default(0),
  sharing_fee_pct: z.number().min(0).max(100).default(0),
  qris_fee_pct: z.number().min(0).max(100).default(0),
  notes: z.string().nullable().optional(),
  items: z
    .array(
      z.object({
        variant_id: z.string().uuid(),
        sku: z.string(),
        product_name: z.string(),
        variant_name: z.string(),
        qty: z.number().int().positive(),
        unit_price: z.number().nonnegative(),
        unit_hpp: z.number().nonnegative(),
      })
    )
    .min(1, 'Tambahkan minimal 1 item produk'),
})

export async function createOfflineSaleAction(
  input: z.infer<typeof createOfflineSaleSchema>
): Promise<{ id: string; sale_code: string; net_amount: number; cashflow_recorded: boolean }> {
  const { user } = await requireAdmin()
  const parsed = createOfflineSaleSchema.parse(input)
  const db = getErpDb()

  const stockBucket: StockBucket =
    parsed.stock_bucket ?? getDefaultStockBucketForChannel(parsed.channel)
  const bucketCol = BUCKET_COLUMN_MAP[stockBucket]
  const isZeroHppRecovery = stockBucket !== 'grade_a'
  const shouldRecordCashflow =
    parsed.channel === 'sample'
      ? false
      : parsed.record_cashflow ?? !isMarketplaceEscrowChannel(parsed.channel)

  const grossAmount = parsed.items.reduce((acc, it) => acc + it.qty * it.unit_price, 0)
  const totalHpp = isZeroHppRecovery
    ? 0
    : parsed.items.reduce((acc, it) => acc + it.qty * it.unit_hpp, 0)

  const calc = calculateOfflineSaleBreakdown({
    grossAmount: parsed.channel === 'sample' ? 0 : grossAmount,
    discountAmount: parsed.channel === 'sample' ? 0 : parsed.discount_amount,
    sharingFeePct: parsed.channel === 'sample' ? 0 : parsed.sharing_fee_pct,
    qrisFeePct: parsed.channel === 'sample' ? 0 : parsed.qris_fee_pct,
    totalHpp,
  })

  const prefixMap: Record<string, string> = {
    shopee_manual: 'SHP',
    tiktok_manual: 'TTK',
    event: 'EVN',
    reject_sale: 'RJK',
    display_sale: 'DSP',
  }
  const saleCode = generateCode(prefixMap[parsed.channel] || 'OFF')

  const { data: sale, error: sErr } = await db
    .from('offline_sales')
    .insert({
      sale_code: saleCode,
      sale_date: parsed.sale_date,
      channel: parsed.channel,
      stock_bucket: stockBucket,
      record_cashflow: shouldRecordCashflow,
      event_id: parsed.channel === 'event' ? parsed.event_id || null : null,
      wallet_id: shouldRecordCashflow ? parsed.wallet_id || null : null,
      customer_name: parsed.customer_name?.trim() || null,
      gross_amount: calc.grossAmount,
      discount_amount: calc.discountAmount,
      sharing_fee_pct: parsed.sharing_fee_pct,
      sharing_fee_amount: calc.sharingFeeAmount,
      qris_fee_pct: parsed.qris_fee_pct,
      qris_fee_amount: calc.qrisFeeAmount,
      net_amount: calc.netAmount,
      total_hpp: calc.totalHpp,
      notes: parsed.notes?.trim() || null,
      created_by: user.id,
    })
    .select('id, sale_code')
    .single()
  if (sErr) wrapErpDbError(sErr, 'Gagal mencatat penjualan')

  await db.from('offline_sale_items').insert(
    parsed.items.map((it) => ({
      sale_id: sale.id,
      variant_id: it.variant_id,
      sku: it.sku,
      product_name: it.product_name,
      variant_name: it.variant_name,
      qty: it.qty,
      unit_price: Math.round(parsed.channel === 'sample' ? 0 : it.unit_price),
      unit_hpp: isZeroHppRecovery ? 0 : Math.round(it.unit_hpp),
      subtotal: Math.round(parsed.channel === 'sample' ? 0 : it.qty * it.unit_price),
    }))
  )

  for (const it of parsed.items) {
    const { data: vRow } = await db
      .from('product_variants')
      .select('stock, stock_reject, stock_sample, stock_display')
      .eq('id', it.variant_id)
      .single()
    const qtyBefore = Number((vRow as Record<string, unknown> | null)?.[bucketCol] || 0)
    const qtyAfter = Math.max(0, qtyBefore - it.qty)
    await db
      .from('product_variants')
      .update({ [bucketCol]: qtyAfter })
      .eq('id', it.variant_id)
    await db.from('stock_mutations').insert({
      variant_id: it.variant_id,
      type: 'out',
      qty: -it.qty,
      qty_before: qtyBefore,
      qty_after: qtyAfter,
      note: `Penjualan ${parsed.channel.toUpperCase()} [${STOCK_BUCKET_LABELS[stockBucket]}] ${saleCode}${parsed.customer_name ? ` (${parsed.customer_name})` : ''}`,
      created_by: user.id,
    })
  }

  if (stockBucket === 'grade_a') {
    revalidateStorefrontStockCache()
  }

  let cashflowRecorded = false
  if (shouldRecordCashflow && calc.netAmount > 0 && parsed.wallet_id) {
    const cat =
      parsed.channel === 'shopee_manual'
        ? 'Payout Shopee'
        : parsed.channel === 'tiktok_manual'
          ? 'Payout TikTok Shop'
          : parsed.channel === 'event'
            ? 'Penjualan Offline / Bazar'
            : 'Penjualan WA / Rijek'
    await db.from('cashflow_entries').insert({
      entry_date: parsed.sale_date,
      entry_type: 'in',
      wallet_id: parsed.wallet_id,
      category: cat,
      amount: calc.netAmount,
      reference_type: 'offline_sale',
      reference_id: sale.id,
      description: `Jual ${parsed.channel.toUpperCase()} ${saleCode}${parsed.customer_name ? ` - ${parsed.customer_name}` : ''}`,
      created_by: user.id,
    })
    await recalculateWalletBalances(db)
    cashflowRecorded = true
  }

  return {
    id: sale.id,
    sale_code: sale.sale_code,
    net_amount: calc.netAmount,
    cashflow_recorded: cashflowRecorded,
  }
}

const updateOfflineSaleSchema = createOfflineSaleSchema.extend({
  id: z.string().uuid(),
})

export async function updateOfflineSaleAction(
  input: z.input<typeof updateOfflineSaleSchema>
): Promise<{ id: string; net_amount: number }> {
  const { user } = await requireAdmin()
  const parsed = updateOfflineSaleSchema.parse(input)
  const db = getErpDb()

  const { data: existing, error: sErr } = await db
    .from('offline_sales')
    .select('*')
    .eq('id', parsed.id)
    .single()
  if (sErr || !existing) wrapErpDbError(sErr, 'Transaksi penjualan tidak ditemukan')

  const { data: oldItems } = await db
    .from('offline_sale_items')
    .select('*')
    .eq('sale_id', parsed.id)

  const oldBucket: StockBucket =
    (existing.stock_bucket as StockBucket | null) ??
    getDefaultStockBucketForChannel(existing.channel)
  const newBucket: StockBucket =
    parsed.stock_bucket ?? getDefaultStockBucketForChannel(parsed.channel)
  const oldCol = BUCKET_COLUMN_MAP[oldBucket]
  const newCol = BUCKET_COLUMN_MAP[newBucket]

  // 1) Restore old items stock first
  for (const oi of oldItems || []) {
    const qty = Number(oi.qty || 0)
    if (qty <= 0) continue
    const { data: vRow } = await db
      .from('product_variants')
      .select('stock, stock_reject, stock_sample, stock_display')
      .eq('id', oi.variant_id)
      .maybeSingle()
    if (!vRow) continue
    const before = Number((vRow as Record<string, unknown>)[oldCol] || 0)
    const after = before + qty
    await db
      .from('product_variants')
      .update({ [oldCol]: after })
      .eq('id', oi.variant_id)
  }

  // 2) Deduct new items stock & log audit
  for (const ni of parsed.items) {
    const { data: vRow } = await db
      .from('product_variants')
      .select('stock, stock_reject, stock_sample, stock_display')
      .eq('id', ni.variant_id)
      .maybeSingle()
    if (!vRow) continue
    const before = Number((vRow as Record<string, unknown>)[newCol] || 0)
    const after = Math.max(0, before - ni.qty)
    await db
      .from('product_variants')
      .update({ [newCol]: after })
      .eq('id', ni.variant_id)
    await db.from('stock_mutations').insert({
      variant_id: ni.variant_id,
      type: 'adjustment',
      qty: -ni.qty,
      qty_before: before,
      qty_after: after,
      note: `Edit Penjualan ${parsed.channel.toUpperCase()} [${STOCK_BUCKET_LABELS[newBucket]}] ${existing.sale_code}`,
      created_by: user.id,
    })
  }

  if (oldBucket === 'grade_a' || newBucket === 'grade_a') {
    revalidateStorefrontStockCache()
  }

  const isZeroHppRecovery = newBucket !== 'grade_a'
  const shouldRecordCashflow =
    parsed.channel === 'sample'
      ? false
      : parsed.record_cashflow ?? !isMarketplaceEscrowChannel(parsed.channel)

  const grossAmount = parsed.items.reduce((acc, it) => acc + it.qty * it.unit_price, 0)
  const totalHpp = isZeroHppRecovery
    ? 0
    : parsed.items.reduce((acc, it) => acc + it.qty * it.unit_hpp, 0)

  const calc = calculateOfflineSaleBreakdown({
    grossAmount: parsed.channel === 'sample' ? 0 : grossAmount,
    discountAmount: parsed.channel === 'sample' ? 0 : parsed.discount_amount,
    sharingFeePct: parsed.channel === 'sample' ? 0 : parsed.sharing_fee_pct,
    qrisFeePct: parsed.channel === 'sample' ? 0 : parsed.qris_fee_pct,
    totalHpp,
  })

  const { error: uErr } = await db
    .from('offline_sales')
    .update({
      sale_date: parsed.sale_date,
      channel: parsed.channel,
      stock_bucket: newBucket,
      record_cashflow: shouldRecordCashflow,
      event_id: parsed.channel === 'event' ? parsed.event_id || null : null,
      wallet_id: shouldRecordCashflow ? parsed.wallet_id || null : null,
      customer_name: parsed.customer_name?.trim() || null,
      gross_amount: calc.grossAmount,
      discount_amount: calc.discountAmount,
      sharing_fee_pct: parsed.sharing_fee_pct,
      sharing_fee_amount: calc.sharingFeeAmount,
      qris_fee_pct: parsed.qris_fee_pct,
      qris_fee_amount: calc.qrisFeeAmount,
      net_amount: calc.netAmount,
      total_hpp: calc.totalHpp,
      notes: parsed.notes?.trim() || null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', parsed.id)
  if (uErr) wrapErpDbError(uErr, 'Gagal memperbarui transaksi penjualan')

  await db.from('offline_sale_items').delete().eq('sale_id', parsed.id)
  await db.from('offline_sale_items').insert(
    parsed.items.map((it) => ({
      sale_id: parsed.id,
      variant_id: it.variant_id,
      sku: it.sku,
      product_name: it.product_name,
      variant_name: it.variant_name,
      qty: it.qty,
      unit_price: Math.round(parsed.channel === 'sample' ? 0 : it.unit_price),
      unit_hpp: isZeroHppRecovery ? 0 : Math.round(it.unit_hpp),
      subtotal: Math.round(parsed.channel === 'sample' ? 0 : it.qty * it.unit_price),
    }))
  )

  const { data: cfRow } = await db
    .from('cashflow_entries')
    .select('id')
    .eq('reference_type', 'offline_sale')
    .eq('reference_id', parsed.id)
    .maybeSingle()

  if (shouldRecordCashflow && calc.netAmount > 0 && parsed.wallet_id) {
    const cat =
      parsed.channel === 'shopee_manual'
        ? 'Payout Shopee'
        : parsed.channel === 'tiktok_manual'
          ? 'Payout TikTok Shop'
          : parsed.channel === 'event'
            ? 'Penjualan Offline / Bazar'
            : 'Penjualan WA / Rijek'
    const desc = `Jual ${parsed.channel.toUpperCase()} ${existing.sale_code}${parsed.customer_name ? ` - ${parsed.customer_name}` : ''}`
    if (cfRow) {
      await db
        .from('cashflow_entries')
        .update({
          entry_date: parsed.sale_date,
          wallet_id: parsed.wallet_id,
          category: cat,
          amount: calc.netAmount,
          description: desc,
        })
        .eq('id', cfRow.id)
    } else {
      await db.from('cashflow_entries').insert({
        entry_date: parsed.sale_date,
        entry_type: 'in',
        wallet_id: parsed.wallet_id,
        category: cat,
        amount: calc.netAmount,
        reference_type: 'offline_sale',
        reference_id: parsed.id,
        description: desc,
        created_by: user.id,
      })
    }
  } else if (cfRow) {
    await db.from('cashflow_entries').delete().eq('id', cfRow.id)
  }

  await recalculateWalletBalances(db)
  return { id: parsed.id, net_amount: calc.netAmount }
}

export async function deleteOfflineSaleAction(saleId: string): Promise<void> {
  const { user } = await requireAdmin()
  const db = getErpDb()

  const { data: sale, error: sErr } = await db
    .from('offline_sales')
    .select('*')
    .eq('id', saleId)
    .single()
  if (sErr || !sale) wrapErpDbError(sErr, 'Transaksi penjualan tidak ditemukan')

  const { data: items } = await db
    .from('offline_sale_items')
    .select('*')
    .eq('sale_id', saleId)

  const stockBucket: StockBucket =
    (sale.stock_bucket as StockBucket | null) ?? getDefaultStockBucketForChannel(sale.channel)
  const bucketCol = BUCKET_COLUMN_MAP[stockBucket]

  for (const it of items || []) {
    const qty = Number(it.qty || 0)
    if (qty <= 0) continue
    const { data: vRow } = await db
      .from('product_variants')
      .select('stock, stock_reject, stock_sample, stock_display')
      .eq('id', it.variant_id)
      .maybeSingle()
    if (!vRow) continue
    const before = Number((vRow as Record<string, unknown>)[bucketCol] || 0)
    const after = before + qty
    await db
      .from('product_variants')
      .update({ [bucketCol]: after })
      .eq('id', it.variant_id)
    await db.from('stock_mutations').insert({
      variant_id: it.variant_id,
      type: 'in',
      qty,
      qty_before: before,
      qty_after: after,
      note: `Void/Hapus Penjualan ${String(sale.channel || '').toUpperCase()} [${STOCK_BUCKET_LABELS[stockBucket]}] ${sale.sale_code}`,
      created_by: user.id,
    })
  }

  if (stockBucket === 'grade_a') {
    revalidateStorefrontStockCache()
  }

  await db
    .from('cashflow_entries')
    .delete()
    .eq('reference_type', 'offline_sale')
    .eq('reference_id', saleId)

  await db.from('offline_sale_items').delete().eq('sale_id', saleId)
  const { error: dErr } = await db.from('offline_sales').delete().eq('id', saleId)
  if (dErr) wrapErpDbError(dErr, 'Gagal menghapus transaksi penjualan')

  await recalculateWalletBalances(db)
}

const updateEventSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
  location: z.string().nullable().optional(),
  start_date: z.string().min(8),
  end_date: z.string().nullable().optional(),
  booth_rent_cost: z.number().nonnegative(),
  deposit_amount: z.number().nonnegative(),
  sharing_revenue_pct: z.number().min(0).max(100),
  qris_fee_pct: z.number().min(0).max(100),
  other_cost: z.number().nonnegative(),
  status: z.enum(['upcoming', 'active', 'completed']),
  sync_cashflow: z.boolean().default(true),
  notes: z.string().nullable().optional(),
})

export async function updateOfflineEventAction(
  input: z.input<typeof updateEventSchema>
): Promise<{ id: string }> {
  await requireAdmin()
  const parsed = updateEventSchema.parse(input)
  const db = getErpDb()

  const { data: existing, error: fErr } = await db
    .from('offline_events')
    .select('*')
    .eq('id', parsed.id)
    .single()
  if (fErr || !existing) wrapErpDbError(fErr, 'Event tidak ditemukan')

  const nextDepositStatus =
    parsed.deposit_amount <= 0
      ? 'none'
      : existing.deposit_status === 'returned'
        ? 'returned'
        : 'held'

  const { error: uErr } = await db
    .from('offline_events')
    .update({
      name: parsed.name.trim(),
      location: parsed.location?.trim() || null,
      start_date: parsed.start_date,
      end_date: parsed.end_date || null,
      booth_rent_cost: Math.round(parsed.booth_rent_cost),
      deposit_amount: Math.round(parsed.deposit_amount),
      deposit_status: nextDepositStatus,
      sharing_revenue_pct: parsed.sharing_revenue_pct,
      qris_fee_pct: parsed.qris_fee_pct,
      other_cost: Math.round(parsed.other_cost),
      status: parsed.status,
      notes: parsed.notes?.trim() || null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', parsed.id)
  if (uErr) wrapErpDbError(uErr, 'Gagal memperbarui event offline')

  if (parsed.sync_cashflow) {
    const { data: cfRows } = await db
      .from('cashflow_entries')
      .select('id, category')
      .eq('reference_type', 'offline_event')
      .eq('reference_id', parsed.id)
      .eq('entry_type', 'out')

    for (const r of cfRows || []) {
      if (r.category === 'Sewa Booth Event') {
        await db
          .from('cashflow_entries')
          .update({
            entry_date: parsed.start_date,
            amount: Math.round(parsed.booth_rent_cost),
            description: `Sewa Booth Event: ${parsed.name.trim()}`,
          })
          .eq('id', r.id)
      } else if (r.category === 'Deposit Awal Event') {
        await db
          .from('cashflow_entries')
          .update({
            entry_date: parsed.start_date,
            amount: Math.round(parsed.deposit_amount),
            description: `Deposit Awal Event (Dapat Kembali): ${parsed.name.trim()}`,
          })
          .eq('id', r.id)
      } else if (r.category === 'Transport & Operasional Event') {
        await db
          .from('cashflow_entries')
          .update({
            entry_date: parsed.start_date,
            amount: Math.round(parsed.other_cost),
            description: `Biaya Operasional/SPG/Transport Event: ${parsed.name.trim()}`,
          })
          .eq('id', r.id)
      }
    }
    await recalculateWalletBalances(db)
  }

  return { id: parsed.id }
}

export async function deleteOfflineEventAction(eventId: string): Promise<void> {
  await requireAdmin()
  const db = getErpDb()

  const { count, error: cErr } = await db
    .from('offline_sales')
    .select('id', { count: 'exact', head: true })
    .eq('event_id', eventId)
  if (cErr) wrapErpDbError(cErr, 'Gagal memeriksa transaksi event')
  if ((count || 0) > 0) {
    throw new Error(
      `Event ini masih terhubung dengan ${count} transaksi penjualan. Hapus atau ubah transaksi terkait terlebih dahulu.`
    )
  }

  await db
    .from('cashflow_entries')
    .delete()
    .eq('reference_type', 'offline_event')
    .eq('reference_id', eventId)

  const { error: dErr } = await db.from('offline_events').delete().eq('id', eventId)
  if (dErr) wrapErpDbError(dErr, 'Gagal menghapus event offline')

  await recalculateWalletBalances(db)
}

const importMarketplaceBatchSchema = z.object({
  sale_date: z.string().min(8),
  channel: z.enum(['shopee_manual', 'tiktok_manual']),
  file_name: z.string().min(1),
  order_ids: z.array(z.string()).default([]),
  notes: z.string().nullable().optional(),
  items: z
    .array(
      z.object({
        variant_id: z.string().uuid(),
        sku: z.string(),
        product_name: z.string(),
        variant_name: z.string(),
        qty: z.number().int().positive(),
        unit_price: z.number().nonnegative(),
        unit_hpp: z.number().nonnegative(),
      })
    )
    .min(1, 'Pilih minimal 1 varian untuk dipotong stoknya'),
})

export async function importMarketplaceSalesBatchAction(
  input: z.input<typeof importMarketplaceBatchSchema>
): Promise<{ id: string; sale_code: string; total_pcs: number; variant_count: number }> {
  const { user } = await requireAdmin()
  const parsed = importMarketplaceBatchSchema.parse(input)
  const db = getErpDb()

  // Merge duplicate variant_ids into one clean line per variant
  const mergedMap = new Map<
    string,
    {
      variant_id: string
      sku: string
      product_name: string
      variant_name: string
      qty: number
      total_price: number
      unit_hpp: number
    }
  >()

  for (const it of parsed.items) {
    const existing = mergedMap.get(it.variant_id)
    if (existing) {
      existing.qty += it.qty
      existing.total_price += it.qty * it.unit_price
    } else {
      mergedMap.set(it.variant_id, {
        variant_id: it.variant_id,
        sku: it.sku,
        product_name: it.product_name,
        variant_name: it.variant_name,
        qty: it.qty,
        total_price: it.qty * it.unit_price,
        unit_hpp: it.unit_hpp,
      })
    }
  }

  const mergedItems = Array.from(mergedMap.values()).map((m) => ({
    variant_id: m.variant_id,
    sku: m.sku,
    product_name: m.product_name,
    variant_name: m.variant_name,
    qty: m.qty,
    unit_price: m.qty > 0 ? Math.round(m.total_price / m.qty) : 0,
    unit_hpp: Math.round(m.unit_hpp),
    subtotal: Math.round(m.total_price),
  }))

  const grossAmount = mergedItems.reduce((a, i) => a + i.subtotal, 0)
  const totalHpp = mergedItems.reduce((a, i) => a + i.qty * i.unit_hpp, 0)
  const totalPcs = mergedItems.reduce((a, i) => a + i.qty, 0)

  const prefix = parsed.channel === 'shopee_manual' ? 'SHP-IMP' : 'TTK-IMP'
  const saleCode = generateCode(prefix)
  const orderIdsTag =
    parsed.order_ids.length > 0 ? ` [ORDER_IDS:${parsed.order_ids.join(',')}]` : ''
  const combinedNotes = `${parsed.notes?.trim() ? `${parsed.notes.trim()} • ` : ''}Import Excel: ${parsed.file_name} (${parsed.order_ids.length || mergedItems.length} pesanan, ${totalPcs} pcs)${orderIdsTag}`

  const { data: sale, error: sErr } = await db
    .from('offline_sales')
    .insert({
      sale_code: saleCode,
      sale_date: parsed.sale_date,
      channel: parsed.channel,
      stock_bucket: 'grade_a',
      record_cashflow: false,
      event_id: null,
      wallet_id: null,
      customer_name: `Import Excel (${parsed.order_ids.length || totalPcs} order)`,
      gross_amount: grossAmount,
      discount_amount: 0,
      sharing_fee_pct: 0,
      sharing_fee_amount: 0,
      qris_fee_pct: 0,
      qris_fee_amount: 0,
      net_amount: grossAmount,
      total_hpp: totalHpp,
      notes: combinedNotes,
      created_by: user.id,
    })
    .select('id, sale_code')
    .single()
  if (sErr) wrapErpDbError(sErr, 'Gagal menyimpan batch import penjualan marketplace')

  const { error: iErr } = await db.from('offline_sale_items').insert(
    mergedItems.map((it) => ({
      sale_id: sale.id,
      variant_id: it.variant_id,
      sku: it.sku,
      product_name: it.product_name,
      variant_name: it.variant_name,
      qty: it.qty,
      unit_price: it.unit_price,
      unit_hpp: it.unit_hpp,
      subtotal: it.subtotal,
    }))
  )
  if (iErr) wrapErpDbError(iErr, 'Gagal menyimpan rincian item import')

  for (const it of mergedItems) {
    const { data: vRow } = await db
      .from('product_variants')
      .select('stock')
      .eq('id', it.variant_id)
      .maybeSingle()
    if (!vRow) continue
    const qtyBefore = Number(vRow.stock || 0)
    const qtyAfter = Math.max(0, qtyBefore - it.qty)
    await db
      .from('product_variants')
      .update({ stock: qtyAfter })
      .eq('id', it.variant_id)
    await db.from('stock_mutations').insert({
      variant_id: it.variant_id,
      type: 'out',
      qty: -it.qty,
      qty_before: qtyBefore,
      qty_after: qtyAfter,
      note: `Import Excel ${parsed.channel === 'shopee_manual' ? 'SHOPEE' : 'TIKTOK'} ${saleCode} (${parsed.file_name})`,
      created_by: user.id,
    })
  }

  revalidateStorefrontStockCache()

  return {
    id: sale.id,
    sale_code: sale.sale_code,
    total_pcs: totalPcs,
    variant_count: mergedItems.length,
  }
}
