'use server'

import { z } from 'zod'
import { requireAdmin } from '@/lib/auth-guard'
import { DEFAULT_AVG_HPP } from './parsers'
import {
  getErpDb,
  notifyRestockIfRecovered,
  revalidateStorefrontStockCache,
  wrapErpDbError,
} from './server-db'
import { getTodayWib } from './utils'
import type {
  ConsolidatedMonthlyPnl,
  DmMonthlyTarget,
  MonthlyAdsOpexRecord,
  MonthlyPnlChannelRecord,
  PnlDashboardData,
  ReturnLossLog,
  YearlyPnlSummary,
} from './types'

// Official paid/active website order statuses in Benangbaju orders schema
const PAID_WEB_STATUSES = ['processing', 'shipped', 'completed']

export async function getPnlDashboardAction(): Promise<PnlDashboardData> {
  await requireAdmin()
  const db = getErpDb()

  const [pnlRes, adsRes, dmRes, retRes, webOrdersRes, offlineSalesRes] = await Promise.all([
    db.from('monthly_pnl_records').select('*').order('period_ym', { ascending: true }),
    db.from('monthly_ads_opex').select('*').order('period_ym', { ascending: true }),
    db.from('dm_monthly_targets').select('*').order('period_ym', { ascending: true }),
    db
      .from('return_loss_logs')
      .select('*')
      .order('log_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(1000),
    db
      .from('orders')
      .select(
        'id, subtotal, discount_amount, payment_fee, status, created_at, order_items(quantity, product_variants(hpp_cost))'
      )
      .gte('created_at', '2026-12-31T17:00:00Z')
      .in('status', PAID_WEB_STATUSES),
    db
      .from('offline_sales')
      .select(
        'sale_date, channel, gross_amount, discount_amount, sharing_fee_amount, qris_fee_amount, net_amount, total_hpp, offline_sale_items(qty)'
      )
      .gte('sale_date', '2027-01-01'),
  ])

  if (pnlRes.error) wrapErpDbError(pnlRes.error, 'Gagal memuat data P&L bulanan')
  if (adsRes.error) wrapErpDbError(adsRes.error, 'Gagal memuat data iklan & opex')
  if (dmRes.error) wrapErpDbError(dmRes.error, 'Gagal memuat target KPI DM 2027')
  if (retRes.error) wrapErpDbError(retRes.error, 'Gagal memuat log retur & hilang')

  const channelRecords: MonthlyPnlChannelRecord[] = (pnlRes.data || []).map((r) => ({
    ...r,
    qty_sold: Number(r.qty_sold || 0),
    qty_refund: Number(r.qty_refund || 0),
    gross_revenue: Number(r.gross_revenue || 0),
    marketplace_fee: Number(r.marketplace_fee || 0),
    net_payout: Number(r.net_payout || 0),
    hpp_total: Number(r.hpp_total || 0),
  }))

  const adsMap = new Map<string, MonthlyAdsOpexRecord>()
  for (const a of adsRes.data || []) {
    adsMap.set(a.period_ym, {
      ...a,
      shopee_ads: Number(a.shopee_ads || 0),
      meta_ads_regular: Number(a.meta_ads_regular || 0),
      meta_ads_cpas: Number(a.meta_ads_cpas || 0),
      tiktok_gmv_ads: Number(a.tiktok_gmv_ads || 0),
      kol_external_ads: Number(a.kol_external_ads || 0),
      sample_affiliate_cost: Number(a.sample_affiliate_cost || 0),
      salaries_bonus: Number(a.salaries_bonus || 0),
      asset_capex: Number(a.asset_capex || 0),
      utilities_internet: Number(a.utilities_internet || 0),
      packaging_extra: Number(a.packaging_extra || 0),
      content_software: Number(a.content_software || 0),
      event_transport: Number(a.event_transport || 0),
      tax_other: Number(a.tax_other || 0),
      shrinkage_override: Number(a.shrinkage_override || 0),
    })
  }

  const returnLogs: ReturnLossLog[] = (retRes.data || []).map((l) => ({
    ...l,
    qty: Number(l.qty || 1),
    hpp_loss: Number(l.hpp_loss || 0),
    reimbursed_amount: Number(l.reimbursed_amount || 0),
  }))

  // Accurate 2027 Website Orders aggregation using actual order_items quantities & variant HPP!
  type LiveBucket = { qty: number; gross: number; fee: number; net: number; hpp: number }
  const liveWebByMonth = new Map<string, LiveBucket>()
  for (const o of webOrdersRes.data || []) {
    const ym = o.created_at ? getTodayWib(new Date(o.created_at)).slice(0, 7) : ''
    if (!ym || ym < '2027-01') continue
    const gross = Math.max(0, Number(o.subtotal || 0) - Number(o.discount_amount || 0))
    const fee = Math.max(0, Number(o.payment_fee || 0))
    const net = Math.max(0, gross - fee)

    const itemsArr = Array.isArray(o.order_items) ? o.order_items : []
    let orderQty = 0
    let orderHpp = 0
    for (const oi of itemsArr) {
      const q = Math.max(1, Number((oi as { quantity?: number }).quantity || 1))
      const pvRaw = (oi as { product_variants?: unknown }).product_variants
      const pv = Array.isArray(pvRaw) ? pvRaw[0] : pvRaw
      const unitHpp = Number((pv as { hpp_cost?: number } | null)?.hpp_cost ?? DEFAULT_AVG_HPP)
      orderQty += q
      orderHpp += q * unitHpp
    }
    if (orderQty === 0) {
      orderQty = 1
      orderHpp = DEFAULT_AVG_HPP
    }

    const cur = liveWebByMonth.get(ym) || { qty: 0, gross: 0, fee: 0, net: 0, hpp: 0 }
    cur.qty += orderQty
    cur.gross += gross
    cur.fee += fee
    cur.net += net
    cur.hpp += orderHpp
    liveWebByMonth.set(ym, cur)
  }

  // Separate pure offline sales from manual Shopee/TikTok stock-deduction sales to prevent double-counting!
  const liveOfflineByMonth = new Map<string, LiveBucket>()
  const liveShopeeManualByMonth = new Map<string, LiveBucket>()
  const liveTiktokManualByMonth = new Map<string, LiveBucket>()

  for (const s of offlineSalesRes.data || []) {
    if (s.channel === 'sample') continue
    const ym = String(s.sale_date || '').slice(0, 7)
    if (!ym) continue
    const gross = Math.max(0, Number(s.gross_amount || 0) - Number(s.discount_amount || 0))
    const fee = Number(s.sharing_fee_amount || 0) + Number(s.qris_fee_amount || 0)
    const net = Number(s.net_amount || 0)
    const hpp = Number(s.total_hpp || 0)
    const sItems = Array.isArray(s.offline_sale_items) ? s.offline_sale_items : []
    const itemQty =
      sItems.reduce((acc, si) => acc + Number((si as { qty?: number }).qty || 0), 0) || 1

    const targetMap =
      s.channel === 'shopee_manual'
        ? liveShopeeManualByMonth
        : s.channel === 'tiktok_manual'
          ? liveTiktokManualByMonth
          : liveOfflineByMonth

    const cur = targetMap.get(ym) || { qty: 0, gross: 0, fee: 0, net: 0, hpp: 0 }
    cur.qty += itemQty
    cur.gross += gross
    cur.fee += fee
    cur.net += net
    cur.hpp += hpp
    targetMap.set(ym, cur)
  }

  const logShrinkageByMonth = new Map<string, number>()
  for (const log of returnLogs) {
    if (log.loss_type === 'good_restock') continue
    const netLoss =
      log.claim_status === 'reimbursed'
        ? Math.max(0, log.hpp_loss - log.reimbursed_amount)
        : log.hpp_loss
    logShrinkageByMonth.set(log.period_ym, (logShrinkageByMonth.get(log.period_ym) || 0) + netLoss)
  }

  const periodSet = new Set<string>()
  for (const r of channelRecords) periodSet.add(r.period_ym)
  for (const k of adsMap.keys()) periodSet.add(k)
  for (const k of liveWebByMonth.keys()) periodSet.add(k)
  for (const k of liveOfflineByMonth.keys()) periodSet.add(k)
  for (const k of liveShopeeManualByMonth.keys()) periodSet.add(k)
  for (const k of liveTiktokManualByMonth.keys()) periodSet.add(k)
  for (let m = 1; m <= 12; m++) {
    periodSet.add(`2027-${String(m).padStart(2, '0')}`)
  }

  const periods = Array.from(periodSet).sort((a, b) => a.localeCompare(b))

  const monthlyRows: ConsolidatedMonthlyPnl[] = periods.map((ym) => {
    const [yStr, mStr] = ym.split('-')
    const year = Number(yStr)
    const month = Number(mStr)

    const recs = channelRecords.filter((r) => r.period_ym === ym)
    const hasExplicitShopee = recs.some((r) => r.channel === 'shopee')
    const hasExplicitTiktok = recs.some((r) => r.channel === 'tiktok')
    const hasExplicitWeb = recs.some((r) => r.channel === 'website')
    const hasExplicitOffline = recs.some((r) => r.channel === 'offline')
    const isHistoricalOnly = recs.some((r) => r.channel === 'historical_combined')

    let qty_sold = 0
    let qty_refund = 0
    let gross_revenue = 0
    let marketplace_fee = 0
    let net_payout = 0
    let hpp_total = 0

    const channels = { shopee: 0, tiktok: 0, website: 0, offline: 0 }

    for (const r of recs) {
      qty_sold += r.qty_sold
      qty_refund += r.qty_refund
      gross_revenue += r.gross_revenue
      marketplace_fee += r.marketplace_fee
      net_payout += r.net_payout
      hpp_total += r.hpp_total
      if (r.channel === 'shopee') channels.shopee += r.gross_revenue
      if (r.channel === 'tiktok') channels.tiktok += r.gross_revenue
      if (r.channel === 'website') channels.website += r.gross_revenue
      if (r.channel === 'offline') channels.offline += r.gross_revenue
    }

    if (!isHistoricalOnly) {
      if (!hasExplicitWeb) {
        const lw = liveWebByMonth.get(ym)
        if (lw) {
          qty_sold += lw.qty
          gross_revenue += lw.gross
          marketplace_fee += lw.fee
          net_payout += lw.net
          hpp_total += lw.hpp
          channels.website += lw.gross
        }
      }
      if (!hasExplicitOffline) {
        const lo = liveOfflineByMonth.get(ym)
        if (lo) {
          qty_sold += lo.qty
          gross_revenue += lo.gross
          marketplace_fee += lo.fee
          net_payout += lo.net
          hpp_total += lo.hpp
          channels.offline += lo.gross
        }
      }
      // Only include manual Shopee/TikTok sales BEFORE official monthly Excel is uploaded!
      if (!hasExplicitShopee) {
        const ls = liveShopeeManualByMonth.get(ym)
        if (ls) {
          qty_sold += ls.qty
          gross_revenue += ls.gross
          marketplace_fee += ls.fee
          net_payout += ls.net
          hpp_total += ls.hpp
          channels.shopee += ls.gross
        }
      }
      if (!hasExplicitTiktok) {
        const lt = liveTiktokManualByMonth.get(ym)
        if (lt) {
          qty_sold += lt.qty
          gross_revenue += lt.gross
          marketplace_fee += lt.fee
          net_payout += lt.net
          hpp_total += lt.hpp
          channels.tiktok += lt.gross
        }
      }
    }

    const ads = adsMap.get(ym) || null
    const total_ads = ads
      ? ads.shopee_ads +
        ads.meta_ads_regular +
        ads.meta_ads_cpas +
        ads.tiktok_gmv_ads +
        ads.kol_external_ads +
        ads.sample_affiliate_cost
      : 0

    const total_opex = ads
      ? ads.salaries_bonus +
        ads.asset_capex +
        ads.utilities_internet +
        ads.packaging_extra +
        ads.content_software +
        ads.event_transport +
        ads.tax_other
      : 0

    const product_profit = net_payout - hpp_total
    const take_rate_pct =
      gross_revenue > 0 ? Number(((marketplace_fee / gross_revenue) * 100).toFixed(1)) : 0
    const product_margin_pct =
      net_payout > 0 ? Number(((product_profit / net_payout) * 100).toFixed(1)) : 0
    const blended_roas = total_ads > 0 ? Number((gross_revenue / total_ads).toFixed(1)) : 0
    const net_profit_before_shrinkage = product_profit - total_ads - total_opex
    const shrinkage_loss = (ads?.shrinkage_override || 0) + (logShrinkageByMonth.get(ym) || 0)
    const real_net_profit = net_profit_before_shrinkage - shrinkage_loss

    return {
      period_ym: ym,
      year,
      month,
      qty_sold,
      qty_refund,
      gross_revenue,
      marketplace_fee,
      take_rate_pct,
      net_payout,
      hpp_total,
      product_profit,
      product_margin_pct,
      total_ads,
      blended_roas,
      total_opex,
      net_profit_before_shrinkage,
      shrinkage_loss,
      real_net_profit,
      channels,
      ads_opex: ads,
    }
  })

  const years = [2025, 2026, 2027]
  const yearlySummaries: YearlyPnlSummary[] = years.map((yr) => {
    const rows = monthlyRows.filter((r) => r.year === yr)
    const qty_sold = rows.reduce((a, r) => a + r.qty_sold, 0)
    const qty_refund = rows.reduce((a, r) => a + r.qty_refund, 0)
    const gross_revenue = rows.reduce((a, r) => a + r.gross_revenue, 0)
    const marketplace_fee = rows.reduce((a, r) => a + r.marketplace_fee, 0)
    const net_payout = rows.reduce((a, r) => a + r.net_payout, 0)
    const hpp_total = rows.reduce((a, r) => a + r.hpp_total, 0)
    const product_profit = net_payout - hpp_total
    const total_ads = rows.reduce((a, r) => a + r.total_ads, 0)
    const total_opex = rows.reduce((a, r) => a + r.total_opex, 0)
    const shrinkage_loss = rows.reduce((a, r) => a + r.shrinkage_loss, 0)
    const real_net_profit = product_profit - total_ads - total_opex - shrinkage_loss
    return {
      year: yr,
      qty_sold,
      qty_refund,
      gross_revenue,
      marketplace_fee,
      take_rate_pct:
        gross_revenue > 0 ? Number(((marketplace_fee / gross_revenue) * 100).toFixed(1)) : 0,
      net_payout,
      hpp_total,
      product_profit,
      product_margin_pct:
        net_payout > 0 ? Number(((product_profit / net_payout) * 100).toFixed(1)) : 0,
      total_ads,
      blended_roas: total_ads > 0 ? Number((gross_revenue / total_ads).toFixed(1)) : 0,
      total_opex,
      shrinkage_loss,
      real_net_profit,
    }
  })

  const dmTargets: DmMonthlyTarget[] = (dmRes.data || []).map((t) => ({
    ...t,
    target_omzet_total: Number(t.target_omzet_total || 0),
    target_omzet_ads_only: Number(t.target_omzet_ads_only || 0),
    budget_ads_total: Number(t.budget_ads_total || 0),
    budget_shopee_ads: Number(t.budget_shopee_ads || 0),
    budget_tiktok_ads: Number(t.budget_tiktok_ads || 0),
    budget_meta_ads: Number(t.budget_meta_ads || 0),
    budget_sample_affiliate: Number(t.budget_sample_affiliate || 0),
    target_video_count: Number(t.target_video_count || 0),
    actual_video_count: Number(t.actual_video_count || 0),
    target_live_hours: Number(t.target_live_hours || 0),
    actual_live_hours: Number(t.actual_live_hours || 0),
    target_ig_posts: Number(t.target_ig_posts || 0),
    actual_ig_posts: Number(t.actual_ig_posts || 0),
    target_affiliates_active: Number(t.target_affiliates_active || 0),
    actual_affiliates_active: Number(t.actual_affiliates_active || 0),
  }))

  return {
    monthlyRows,
    yearlySummaries,
    channelRecords,
    dmTargets,
    returnLogs,
  }
}

const upsertChannelPnlSchema = z.object({
  period_ym: z.string().regex(/^\d{4}-\d{2}$/),
  channel: z.enum(['shopee', 'tiktok', 'website', 'offline']),
  qty_sold: z.number().int().nonnegative(),
  qty_refund: z.number().int().nonnegative().default(0),
  gross_revenue: z.number().nonnegative(),
  marketplace_fee: z.number().nonnegative(),
  net_payout: z.number().nonnegative(),
  hpp_total: z.number().nonnegative(),
  tiktok_gmv_ads: z.number().nonnegative().optional(),
  source: z.enum(['csv_import', 'manual', 'api_sync']).default('csv_import'),
  file_name: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
})

export async function upsertChannelMonthlyPnlAction(
  input: z.infer<typeof upsertChannelPnlSchema>
): Promise<{ period_ym: string; channel: string }> {
  const { user } = await requireAdmin()
  const parsed = upsertChannelPnlSchema.parse(input)
  const db = getErpDb()

  const { error } = await db.from('monthly_pnl_records').upsert(
    {
      period_ym: parsed.period_ym,
      channel: parsed.channel,
      qty_sold: parsed.qty_sold,
      qty_refund: parsed.qty_refund,
      gross_revenue: Math.round(parsed.gross_revenue),
      marketplace_fee: Math.round(parsed.marketplace_fee),
      net_payout: Math.round(parsed.net_payout),
      hpp_total: Math.round(parsed.hpp_total),
      source: parsed.source,
      file_name: parsed.file_name || null,
      notes: parsed.notes?.trim() || null,
      updated_by: user.id,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'period_ym,channel' }
  )
  if (error) wrapErpDbError(error, 'Gagal menyimpan data P&L channel')

  if (parsed.channel === 'tiktok' && parsed.tiktok_gmv_ads !== undefined) {
    await upsertMonthlyAdsOpexAction({
      period_ym: parsed.period_ym,
      tiktok_gmv_ads: Math.round(parsed.tiktok_gmv_ads),
    })
  }

  return { period_ym: parsed.period_ym, channel: parsed.channel }
}

const upsertAdsOpexSchema = z.object({
  period_ym: z.string().regex(/^\d{4}-\d{2}$/),
  shopee_ads: z.number().nonnegative().optional(),
  meta_ads_regular: z.number().nonnegative().optional(),
  meta_ads_cpas: z.number().nonnegative().optional(),
  tiktok_gmv_ads: z.number().nonnegative().optional(),
  kol_external_ads: z.number().nonnegative().optional(),
  sample_affiliate_cost: z.number().nonnegative().optional(),
  salaries_bonus: z.number().nonnegative().optional(),
  asset_capex: z.number().nonnegative().optional(),
  utilities_internet: z.number().nonnegative().optional(),
  packaging_extra: z.number().nonnegative().optional(),
  content_software: z.number().nonnegative().optional(),
  event_transport: z.number().nonnegative().optional(),
  tax_other: z.number().nonnegative().optional(),
  notes: z.string().nullable().optional(),
})

export async function upsertMonthlyAdsOpexAction(
  input: z.infer<typeof upsertAdsOpexSchema>
): Promise<{ period_ym: string }> {
  const { user } = await requireAdmin()
  const parsed = upsertAdsOpexSchema.parse(input)
  const db = getErpDb()

  const { data: existing } = await db
    .from('monthly_ads_opex')
    .select('*')
    .eq('period_ym', parsed.period_ym)
    .maybeSingle()

  const payload = {
    period_ym: parsed.period_ym,
    shopee_ads: Math.round(parsed.shopee_ads ?? Number(existing?.shopee_ads || 0)),
    meta_ads_regular: Math.round(
      parsed.meta_ads_regular ?? Number(existing?.meta_ads_regular || 0)
    ),
    meta_ads_cpas: Math.round(parsed.meta_ads_cpas ?? Number(existing?.meta_ads_cpas || 0)),
    tiktok_gmv_ads: Math.round(parsed.tiktok_gmv_ads ?? Number(existing?.tiktok_gmv_ads || 0)),
    kol_external_ads: Math.round(
      parsed.kol_external_ads ?? Number(existing?.kol_external_ads || 0)
    ),
    sample_affiliate_cost: Math.round(
      parsed.sample_affiliate_cost ?? Number(existing?.sample_affiliate_cost || 0)
    ),
    salaries_bonus: Math.round(parsed.salaries_bonus ?? Number(existing?.salaries_bonus || 0)),
    asset_capex: Math.round(parsed.asset_capex ?? Number(existing?.asset_capex || 0)),
    utilities_internet: Math.round(
      parsed.utilities_internet ?? Number(existing?.utilities_internet || 0)
    ),
    packaging_extra: Math.round(parsed.packaging_extra ?? Number(existing?.packaging_extra || 0)),
    content_software: Math.round(
      parsed.content_software ?? Number(existing?.content_software || 0)
    ),
    event_transport: Math.round(parsed.event_transport ?? Number(existing?.event_transport || 0)),
    tax_other: Math.round(parsed.tax_other ?? Number(existing?.tax_other || 0)),
    shrinkage_override: Number(existing?.shrinkage_override || 0),
    notes: parsed.notes !== undefined ? parsed.notes : existing?.notes || null,
    updated_by: user.id,
    updated_at: new Date().toISOString(),
  }

  const { error } = await db
    .from('monthly_ads_opex')
    .upsert(payload, { onConflict: 'period_ym' })
  if (error) wrapErpDbError(error, 'Gagal menyimpan data iklan & opex')

  return { period_ym: parsed.period_ym }
}

/**
 * 1-Click Sync: pulls Opex & Sample outflows recorded in Cashflow (/admin/keuangan)
 * for a given month YYYY-MM straight into monthly_ads_opex (/admin/laba-rugi)!
 */
export async function syncCashflowOpexToPnlAction(periodYm: string): Promise<{
  salaries_bonus: number
  utilities_internet: number
  content_software: number
  event_transport: number
  sample_affiliate_cost: number
}> {
  await requireAdmin()
  if (!/^\d{4}-\d{2}$/.test(periodYm)) throw new Error('Format bulan tidak valid')
  const db = getErpDb()

  const [y, m] = periodYm.split('-').map(Number)
  const lastDay = new Date(y, m, 0).getDate()
  const startDate = `${periodYm}-01`
  const endDate = `${periodYm}-${String(lastDay).padStart(2, '0')}`

  const { data: rows, error } = await db
    .from('cashflow_entries')
    .select('category, amount')
    .eq('entry_type', 'out')
    .gte('entry_date', startDate)
    .lte('entry_date', endDate)

  if (error) wrapErpDbError(error, 'Gagal membaca pengeluaran cashflow')

  let salaries_bonus = 0
  let utilities_internet = 0
  let content_software = 0
  let event_transport = 0
  let sample_affiliate_cost = 0

  for (const r of rows || []) {
    const amt = Number(r.amount || 0)
    if (r.category === 'Gaji & Bonus Tim') salaries_bonus += amt
    else if (r.category === 'Listrik, Air & Internet') utilities_internet += amt
    else if (r.category === 'Produksi Konten') content_software += amt
    else if (r.category === 'Sewa Booth Event' || r.category === 'Transport & Operasional Event') {
      event_transport += amt
    } else if (r.category === 'Sample Affiliate') sample_affiliate_cost += amt
  }

  await upsertMonthlyAdsOpexAction({
    period_ym: periodYm,
    ...(salaries_bonus > 0 ? { salaries_bonus } : {}),
    ...(utilities_internet > 0 ? { utilities_internet } : {}),
    ...(content_software > 0 ? { content_software } : {}),
    ...(event_transport > 0 ? { event_transport } : {}),
    ...(sample_affiliate_cost > 0 ? { sample_affiliate_cost } : {}),
  })

  return {
    salaries_bonus,
    utilities_internet,
    content_software,
    event_transport,
    sample_affiliate_cost,
  }
}

const batchMetaImportSchema = z.object({
  account_type: z.enum(['regular', 'cpas']),
  months: z.array(
    z.object({
      period_ym: z.string().regex(/^\d{4}-\d{2}$/),
      amount_billed: z.number().nonnegative(),
    })
  ),
})

export async function importMetaCsvMonthsAction(
  input: z.infer<typeof batchMetaImportSchema>
): Promise<{ importedCount: number }> {
  await requireAdmin()
  const parsed = batchMetaImportSchema.parse(input)
  for (const m of parsed.months) {
    await upsertMonthlyAdsOpexAction({
      period_ym: m.period_ym,
      ...(parsed.account_type === 'cpas'
        ? { meta_ads_cpas: m.amount_billed }
        : { meta_ads_regular: m.amount_billed }),
    })
  }
  return { importedCount: parsed.months.length }
}

const updateDmActualsSchema = z.object({
  period_ym: z.string().regex(/^\d{4}-\d{2}$/),
  actual_video_count: z.number().int().nonnegative(),
  actual_live_hours: z.number().int().nonnegative(),
  actual_ig_posts: z.number().int().nonnegative(),
  actual_affiliates_active: z.number().int().nonnegative(),
  notes: z.string().nullable().optional(),
})

export async function updateDmMonthlyActualsAction(
  input: z.infer<typeof updateDmActualsSchema>
): Promise<void> {
  await requireAdmin()
  const parsed = updateDmActualsSchema.parse(input)
  const db = getErpDb()

  const { error } = await db
    .from('dm_monthly_targets')
    .update({
      actual_video_count: parsed.actual_video_count,
      actual_live_hours: parsed.actual_live_hours,
      actual_ig_posts: parsed.actual_ig_posts,
      actual_affiliates_active: parsed.actual_affiliates_active,
      notes: parsed.notes?.trim() || null,
      updated_at: new Date().toISOString(),
    })
    .eq('period_ym', parsed.period_ym)
  if (error) wrapErpDbError(error, 'Gagal memperbarui pencapaian KPI DM')
}

const createReturnLogSchema = z.object({
  log_date: z.string().min(8),
  channel: z.enum(['shopee', 'tiktok', 'website', 'offline']),
  loss_type: z.enum([
    'good_restock',
    'damaged_return',
    'swapped_return',
    'lost_in_transit',
    'rts_overdue',
  ]),
  variant_id: z.string().uuid().nullable().optional(),
  order_number: z.string().nullable().optional(),
  tracking_number: z.string().nullable().optional(),
  sku: z.string().nullable().optional(),
  product_name: z.string().min(1),
  qty: z.number().int().positive().default(1),
  hpp_loss: z.number().nonnegative(),
  evidence_url: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
})

export async function createReturnLossLogAction(
  input: z.infer<typeof createReturnLogSchema>
): Promise<{ id: string; restock_bucket: 'none' | 'grade_a' | 'reject' }> {
  const { user } = await requireAdmin()
  const parsed = createReturnLogSchema.parse(input)
  const db = getErpDb()

  const restockBucket: 'none' | 'grade_a' | 'reject' =
    parsed.loss_type === 'good_restock'
      ? 'grade_a'
      : parsed.loss_type === 'damaged_return'
        ? 'reject'
        : 'none'

  const effectiveHppLoss = parsed.loss_type === 'good_restock' ? 0 : Math.round(parsed.hpp_loss)
  const initialClaimStatus = parsed.loss_type === 'good_restock' ? 'reimbursed' : 'open'

  const { data, error } = await db
    .from('return_loss_logs')
    .insert({
      log_date: parsed.log_date,
      period_ym: parsed.log_date.slice(0, 7),
      channel: parsed.channel,
      loss_type: parsed.loss_type,
      variant_id: parsed.variant_id || null,
      restock_bucket: restockBucket,
      order_number: parsed.order_number?.trim() || null,
      tracking_number: parsed.tracking_number?.trim() || null,
      sku: parsed.sku?.trim() || null,
      product_name: parsed.product_name.trim(),
      qty: parsed.qty,
      hpp_loss: effectiveHppLoss,
      claim_status: initialClaimStatus,
      reimbursed_amount: 0,
      evidence_url: parsed.evidence_url?.trim() || null,
      notes: parsed.notes?.trim() || null,
      created_by: user.id,
    })
    .select('id')
    .single()
  if (error) wrapErpDbError(error, 'Gagal mencatat log retur / barang hilang')

  if (parsed.variant_id && (restockBucket === 'grade_a' || restockBucket === 'reject')) {
    const col = restockBucket === 'grade_a' ? 'stock' : 'stock_reject'
    const { data: vRow } = await db
      .from('product_variants')
      .select('stock, stock_reject')
      .eq('id', parsed.variant_id)
      .single()
    const qtyBefore = Number((vRow as Record<string, unknown> | null)?.[col] || 0)
    const qtyAfter = qtyBefore + parsed.qty
    await db
      .from('product_variants')
      .update({ [col]: qtyAfter })
      .eq('id', parsed.variant_id)
    await db.from('stock_mutations').insert({
      variant_id: parsed.variant_id,
      type: restockBucket === 'grade_a' ? 'in' : 'adjustment',
      qty: parsed.qty,
      qty_before: qtyBefore,
      qty_after: qtyAfter,
      note: `Retur ${parsed.channel.toUpperCase()} (${restockBucket === 'grade_a' ? 'Barang Bagus -> Grade A' : 'Barang Cacat -> Reject B'})${parsed.tracking_number ? ` Resi ${parsed.tracking_number}` : ''}`,
      created_by: user.id,
    })
    if (restockBucket === 'grade_a') {
      revalidateStorefrontStockCache()
      await notifyRestockIfRecovered(parsed.variant_id, qtyBefore, qtyAfter)
    }
  }

  return { id: data.id, restock_bucket: restockBucket }
}

export async function updateReturnLossStatusAction(input: {
  id: string
  claim_status: 'open' | 'claimed' | 'reimbursed' | 'written_off'
  reimbursed_amount?: number
}): Promise<void> {
  await requireAdmin()
  const db = getErpDb()
  const { error } = await db
    .from('return_loss_logs')
    .update({
      claim_status: input.claim_status,
      reimbursed_amount: Math.round(input.reimbursed_amount ?? 0),
      updated_at: new Date().toISOString(),
    })
    .eq('id', input.id)
  if (error) wrapErpDbError(error, 'Gagal memperbarui status klaim')
}

export async function deleteReturnLossLogAction(id: string): Promise<void> {
  const { user } = await requireAdmin()
  const db = getErpDb()

  // Reverse any auto-restocked qty before deleting the log!
  const { data: existing } = await db
    .from('return_loss_logs')
    .select('variant_id, restock_bucket, qty, channel, tracking_number')
    .eq('id', id)
    .maybeSingle()

  const { error } = await db.from('return_loss_logs').delete().eq('id', id)
  if (error) wrapErpDbError(error, 'Gagal menghapus log retur')

  if (
    existing?.variant_id &&
    (existing.restock_bucket === 'grade_a' || existing.restock_bucket === 'reject')
  ) {
    const col = existing.restock_bucket === 'grade_a' ? 'stock' : 'stock_reject'
    const q = Math.max(1, Number(existing.qty || 1))
    const { data: vRow } = await db
      .from('product_variants')
      .select('stock, stock_reject')
      .eq('id', existing.variant_id)
      .maybeSingle()
    if (vRow) {
      const qtyBefore = Number((vRow as Record<string, unknown>)[col] || 0)
      const qtyAfter = Math.max(0, qtyBefore - q)
      await db
        .from('product_variants')
        .update({ [col]: qtyAfter })
        .eq('id', existing.variant_id)
      await db.from('stock_mutations').insert({
        variant_id: existing.variant_id,
        type: 'adjustment',
        qty: -q,
        qty_before: qtyBefore,
        qty_after: qtyAfter,
        note: `Batal/Hapus Log Retur ${String(existing.channel || '').toUpperCase()} (-${q} pcs dari ${existing.restock_bucket === 'grade_a' ? 'Grade A' : 'Reject B'})`,
        created_by: user.id,
      })
      if (existing.restock_bucket === 'grade_a') {
        revalidateStorefrontStockCache()
      }
    }
  }
}

const updateReturnLogSchema = createReturnLogSchema.extend({
  id: z.string().uuid(),
  claim_status: z.enum(['open', 'claimed', 'reimbursed', 'written_off']).optional(),
  reimbursed_amount: z.number().nonnegative().optional(),
})

export async function updateReturnLossLogAction(
  input: z.infer<typeof updateReturnLogSchema>
): Promise<{ id: string }> {
  const { user } = await requireAdmin()
  const parsed = updateReturnLogSchema.parse(input)
  const db = getErpDb()

  const { data: existing, error: fErr } = await db
    .from('return_loss_logs')
    .select('*')
    .eq('id', parsed.id)
    .single()
  if (fErr || !existing) wrapErpDbError(fErr, 'Log retur tidak ditemukan')

  const oldBucket = (existing.restock_bucket || 'none') as 'none' | 'grade_a' | 'reject'
  const newBucket: 'none' | 'grade_a' | 'reject' =
    parsed.loss_type === 'good_restock'
      ? 'grade_a'
      : parsed.loss_type === 'damaged_return'
        ? 'reject'
        : 'none'

  const oldVariantId = existing.variant_id || null
  const newVariantId = parsed.variant_id || null
  const oldQty = Math.max(1, Number(existing.qty || 1))
  const newQty = parsed.qty

  const stockChanged =
    oldVariantId !== newVariantId || oldBucket !== newBucket || oldQty !== newQty

  if (stockChanged) {
    let touchesGradeA = false
    if (oldVariantId && (oldBucket === 'grade_a' || oldBucket === 'reject')) {
      const col = oldBucket === 'grade_a' ? 'stock' : 'stock_reject'
      const { data: vRow } = await db
        .from('product_variants')
        .select('stock, stock_reject')
        .eq('id', oldVariantId)
        .maybeSingle()
      if (vRow) {
        const before = Number((vRow as Record<string, unknown>)[col] || 0)
        const after = Math.max(0, before - oldQty)
        await db
          .from('product_variants')
          .update({ [col]: after })
          .eq('id', oldVariantId)
        if (oldBucket === 'grade_a') touchesGradeA = true
      }
    }

    if (newVariantId && (newBucket === 'grade_a' || newBucket === 'reject')) {
      const col = newBucket === 'grade_a' ? 'stock' : 'stock_reject'
      const { data: vRow } = await db
        .from('product_variants')
        .select('stock, stock_reject')
        .eq('id', newVariantId)
        .maybeSingle()
      if (vRow) {
        const before = Number((vRow as Record<string, unknown>)[col] || 0)
        const after = before + newQty
        await db
          .from('product_variants')
          .update({ [col]: after })
          .eq('id', newVariantId)
        await db.from('stock_mutations').insert({
          variant_id: newVariantId,
          type: 'adjustment',
          qty: newQty,
          qty_before: before,
          qty_after: after,
          note: `Edit Log Retur ${parsed.channel.toUpperCase()} (+${newQty} pcs -> ${newBucket === 'grade_a' ? 'Grade A' : 'Reject B'})`,
          created_by: user.id,
        })
        if (newBucket === 'grade_a') {
          touchesGradeA = true
          await notifyRestockIfRecovered(newVariantId, before, after)
        }
      }
    }

    if (touchesGradeA) {
      revalidateStorefrontStockCache()
    }
  }

  const effectiveHppLoss = parsed.loss_type === 'good_restock' ? 0 : Math.round(parsed.hpp_loss)
  const { error: uErr } = await db
    .from('return_loss_logs')
    .update({
      log_date: parsed.log_date,
      period_ym: parsed.log_date.slice(0, 7),
      channel: parsed.channel,
      loss_type: parsed.loss_type,
      variant_id: newVariantId,
      restock_bucket: newBucket,
      order_number: parsed.order_number?.trim() || null,
      tracking_number: parsed.tracking_number?.trim() || null,
      sku: parsed.sku?.trim() || null,
      product_name: parsed.product_name.trim(),
      qty: newQty,
      hpp_loss: effectiveHppLoss,
      claim_status: parsed.claim_status ?? existing.claim_status,
      reimbursed_amount: Math.round(
        parsed.reimbursed_amount ?? Number(existing.reimbursed_amount || 0)
      ),
      evidence_url: parsed.evidence_url?.trim() || null,
      notes: parsed.notes?.trim() || null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', parsed.id)
  if (uErr) wrapErpDbError(uErr, 'Gagal memperbarui log retur')

  return { id: parsed.id }
}

export async function deleteChannelMonthlyPnlAction(
  periodYm: string,
  channel: string
): Promise<void> {
  await requireAdmin()
  const db = getErpDb()
  const { error } = await db
    .from('monthly_pnl_records')
    .delete()
    .eq('period_ym', periodYm)
    .eq('channel', channel)
  if (error) wrapErpDbError(error, 'Gagal menghapus rekap P&L channel bulanan')
}
