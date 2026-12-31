'use server'

import { z } from 'zod'
import { requireAdmin } from '@/lib/auth-guard'
import {
  BUCKET_COLUMN_MAP,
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
    db.from('offline_sales').select('*').order('sale_date', { ascending: false }).limit(120),
    db.from('offline_sale_items').select('*'),
    recalculateWalletBalances(db),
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
