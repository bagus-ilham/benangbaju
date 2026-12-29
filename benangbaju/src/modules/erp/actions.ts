'use server'

import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { requireAdmin } from '@/lib/auth-guard'
import {
  convertPurchaseToMeters,
  calculateOfflineSaleBreakdown,
  generateCode,
  getDefaultStockBucketForChannel,
  STOCK_BUCKET_LABELS,
} from './utils'
import type {
  FinanceOverviewData,
  ProductionOverviewData,
  StockOpnameOverviewData,
  OfflineOverviewData,
  CashWallet,
  InvestorLoan,
  CashflowEntry,
  FabricRoll,
  TailorVendor,
  ProductionBatch,
  ErpVariantOption,
  OfflineEvent,
  OfflineSale,
  StockBucket,
} from './types'

const BUCKET_COLUMN_MAP: Record<StockBucket, 'stock' | 'stock_reject' | 'stock_sample' | 'stock_display'> = {
  grade_a: 'stock',
  reject: 'stock_reject',
  sample: 'stock_sample',
  display: 'stock_display',
}

// Untyped Supabase service client for new ERP tables (stays compatible before/after `db:types` regen)
function getErpDb(): SupabaseClient {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.NEXT_PUBLIC_SUPABASE_URL) {
    throw new Error('Konfigurasi Supabase belum lengkap')
  }
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}

function wrapDbError(error: { message?: string; code?: string } | null, fallback: string): never {
  if (error?.code === '42P01' || error?.message?.includes('does not exist')) {
    throw new Error(
      'Tabel Mini-ERP belum ada di database. Jalankan migrasi Supabase (20261227195000_erp_phase1_finance_production_offline.sql) terlebih dahulu.'
    )
  }
  throw new Error(error?.message || fallback)
}

async function recalculateWalletBalances(db: SupabaseClient): Promise<CashWallet[]> {
  const { data: wallets, error: wErr } = await db
    .from('cash_wallets')
    .select('*')
    .order('sort_order', { ascending: true })
  if (wErr) wrapDbError(wErr, 'Gagal memuat dompet')

  const { data: entries, error: eErr } = await db
    .from('cashflow_entries')
    .select('entry_type, wallet_id, target_wallet_id, amount')
  if (eErr) wrapDbError(eErr, 'Gagal memuat mutasi kas')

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

async function fetchErpVariants(db: SupabaseClient): Promise<ErpVariantOption[]> {
  const { data, error } = await db
    .from('product_variants')
    .select(
      'id, product_id, sku, name, price, stock, stock_reject, stock_sample, stock_display, is_active, hpp_cost, fabric_consumption_m, tailoring_cost, accessories_cost, products(name)'
    )
    .order('sku', { ascending: true })

  if (error) {
    // Graceful fallback if new columns haven't been migrated yet
    const { data: basic, error: bErr } = await db
      .from('product_variants')
      .select('id, product_id, sku, name, price, stock, is_active, products(name)')
      .order('sku', { ascending: true })
    if (bErr) wrapDbError(bErr, 'Gagal memuat varian produk')
    return (basic || []).map((v) => {
      const prod = Array.isArray(v.products) ? v.products[0] : v.products
      return {
        id: v.id,
        product_id: v.product_id,
        product_name: (prod as { name?: string } | null)?.name || '-',
        sku: v.sku || '',
        variant_name: v.name || '',
        price: Number(v.price || 0),
        stock: Number(v.stock || 0),
        stock_reject: 0,
        stock_sample: 0,
        stock_display: 0,
        hpp_cost: 95417,
        fabric_consumption_m: 1.5,
        tailoring_cost: 30000,
        accessories_cost: 6500,
        is_active: Boolean(v.is_active),
      }
    })
  }

  return (data || []).map((v) => {
    const prod = Array.isArray(v.products) ? v.products[0] : v.products
    return {
      id: v.id,
      product_id: v.product_id,
      product_name: (prod as { name?: string } | null)?.name || '-',
      sku: v.sku || '',
      variant_name: v.name || '',
      price: Number(v.price || 0),
      stock: Number(v.stock || 0),
      stock_reject: Number(v.stock_reject || 0),
      stock_sample: Number(v.stock_sample || 0),
      stock_display: Number(v.stock_display || 0),
      hpp_cost: Number(v.hpp_cost ?? 95417),
      fabric_consumption_m: Number(v.fabric_consumption_m ?? 1.5),
      tailoring_cost: Number(v.tailoring_cost ?? 30000),
      accessories_cost: Number(v.accessories_cost ?? 6500),
      is_active: Boolean(v.is_active),
    }
  })
}

// ============================================================================
// 1. KEUANGAN & CASHFLOW ACTIONS
// ============================================================================

export async function getFinanceOverviewAction(): Promise<FinanceOverviewData> {
  await requireAdmin()
  const db = getErpDb()

  const wallets = await recalculateWalletBalances(db)
  const walletMap = new Map(wallets.map((w) => [w.id, w.name]))

  const [loansRes, entriesRes, fabricsRes, vendorsRes, eventsRes, variants] = await Promise.all([
    db.from('investor_loans').select('*').order('created_at', { ascending: false }),
    db
      .from('cashflow_entries')
      .select('*')
      .order('entry_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(200),
    db.from('fabric_rolls').select('remaining_meters, cost_per_meter'),
    db.from('tailor_vendors').select('deposit_balance'),
    db.from('offline_events').select('deposit_amount, deposit_status'),
    fetchErpVariants(db),
  ])

  if (loansRes.error) wrapDbError(loansRes.error, 'Gagal memuat data pinjaman modal')
  if (entriesRes.error) wrapDbError(entriesRes.error, 'Gagal memuat mutasi kas')

  const entries: CashflowEntry[] = (entriesRes.data || []).map((e) => ({
    ...e,
    amount: Number(e.amount || 0),
    wallet_name: walletMap.get(e.wallet_id) || '-',
    target_wallet_name: e.target_wallet_id ? walletMap.get(e.target_wallet_id) || '-' : null,
  }))

  // Loan bucket usage & repayment sync
  const loanBucketUsage: Record<string, number> = {}
  const loanRepaidMap: Record<string, number> = {}
  let totalIn = 0
  let totalOut = 0

  for (const e of entries) {
    if (e.entry_type === 'in') totalIn += e.amount
    if (e.entry_type === 'out') {
      totalOut += e.amount
      if (e.loan_bucket) {
        loanBucketUsage[e.loan_bucket] = (loanBucketUsage[e.loan_bucket] || 0) + e.amount
      }
      if (e.loan_id && e.category === 'Pelunasan Pinjaman Ayah') {
        loanRepaidMap[e.loan_id] = (loanRepaidMap[e.loan_id] || 0) + e.amount
      }
    }
  }

  const loans: InvestorLoan[] = (loansRes.data || []).map((l) => {
    const repaid = loanRepaidMap[l.id] ?? Number(l.repaid_amount || 0)
    return {
      ...l,
      principal_amount: Number(l.principal_amount || 0),
      repaid_amount: repaid,
      interest_rate: Number(l.interest_rate || 0),
      allocations: Array.isArray(l.allocations) ? l.allocations : [],
    }
  })

  const total_cash = wallets.reduce((acc, w) => acc + Number(w.current_balance || 0), 0)
  const total_fabric_value = (fabricsRes.data || []).reduce(
    (acc, f) => acc + Math.round(Number(f.remaining_meters || 0) * Number(f.cost_per_meter || 0)),
    0
  )
  const total_finished_goods_value = variants.reduce(
    (acc, v) => acc + Math.max(0, v.stock) * v.hpp_cost,
    0
  )
  const total_vendor_deposits = (vendorsRes.data || []).reduce(
    (acc, v) => acc + Number(v.deposit_balance || 0),
    0
  )
  const total_event_deposits = (eventsRes.data || [])
    .filter((ev) => ev.deposit_status === 'held')
    .reduce((acc, ev) => acc + Number(ev.deposit_amount || 0), 0)

  const total_assets =
    total_cash +
    total_fabric_value +
    total_finished_goods_value +
    total_vendor_deposits +
    total_event_deposits
  const total_loan_remaining = loans.reduce(
    (acc, l) => acc + Math.max(0, l.principal_amount - l.repaid_amount),
    0
  )

  const total_grade_a_pcs = variants.reduce((acc, v) => acc + Math.max(0, v.stock), 0)
  const total_reject_pcs = variants.reduce((acc, v) => acc + Math.max(0, v.stock_reject), 0)
  const total_sample_pcs = variants.reduce((acc, v) => acc + Math.max(0, v.stock_sample), 0)
  const total_display_pcs = variants.reduce((acc, v) => acc + Math.max(0, v.stock_display), 0)

  return {
    wallets,
    loans,
    loanBucketUsage,
    entries,
    balanceSheet: {
      total_cash,
      total_fabric_value,
      total_finished_goods_value,
      total_vendor_deposits,
      total_event_deposits,
      total_assets,
      total_loan_remaining,
      net_equity: total_assets - total_loan_remaining,
      total_grade_a_pcs,
      total_reject_pcs,
      total_sample_pcs,
      total_display_pcs,
    },
    monthlyTotals: {
      totalIn,
      totalOut,
      netCashflow: totalIn - totalOut,
    },
  }
}

const createCashflowSchema = z.object({
  entry_date: z.string().min(8),
  entry_type: z.enum(['in', 'out', 'transfer']),
  wallet_id: z.string().uuid(),
  target_wallet_id: z.string().uuid().nullable().optional(),
  category: z.string().min(1),
  amount: z.number().positive(),
  loan_id: z.string().uuid().nullable().optional(),
  loan_bucket: z.string().nullable().optional(),
  description: z.string().min(1),
  notes: z.string().nullable().optional(),
})

export async function createCashflowEntryAction(
  input: z.infer<typeof createCashflowSchema>
): Promise<{ id: string }> {
  const { user } = await requireAdmin()
  const parsed = createCashflowSchema.parse(input)
  if (parsed.entry_type === 'transfer') {
    if (!parsed.target_wallet_id || parsed.target_wallet_id === parsed.wallet_id) {
      throw new Error('Dompet tujuan transfer harus dipilih dan berbeda dari dompet asal')
    }
  }
  const db = getErpDb()
  const { data, error } = await db
    .from('cashflow_entries')
    .insert({
      entry_date: parsed.entry_date,
      entry_type: parsed.entry_type,
      wallet_id: parsed.wallet_id,
      target_wallet_id: parsed.entry_type === 'transfer' ? parsed.target_wallet_id : null,
      category: parsed.category,
      amount: Math.round(parsed.amount),
      loan_id: parsed.loan_id || null,
      loan_bucket: parsed.loan_bucket || null,
      description: parsed.description.trim(),
      notes: parsed.notes?.trim() || null,
      created_by: user.id,
    })
    .select('id')
    .single()
  if (error) wrapDbError(error, 'Gagal menyimpan transaksi kas')

  // Sync investor loan repayment total if applicable
  if (parsed.entry_type === 'out' && parsed.loan_id && parsed.category === 'Pelunasan Pinjaman Ayah') {
    const { data: repRows } = await db
      .from('cashflow_entries')
      .select('amount')
      .eq('loan_id', parsed.loan_id)
      .eq('entry_type', 'out')
      .eq('category', 'Pelunasan Pinjaman Ayah')
    const repaidSum = (repRows || []).reduce((acc, r) => acc + Number(r.amount || 0), 0)
    await db
      .from('investor_loans')
      .update({ repaid_amount: repaidSum, updated_at: new Date().toISOString() })
      .eq('id', parsed.loan_id)
  }

  await recalculateWalletBalances(db)
  return { id: data.id }
}

export async function deleteCashflowEntryAction(entryId: string): Promise<void> {
  await requireAdmin()
  const db = getErpDb()
  const { error } = await db.from('cashflow_entries').delete().eq('id', entryId)
  if (error) wrapDbError(error, 'Gagal menghapus transaksi kas')
  await recalculateWalletBalances(db)
}

export async function updateWalletInitialBalanceAction(
  walletId: string,
  initialBalance: number
): Promise<void> {
  await requireAdmin()
  const db = getErpDb()
  const { error } = await db
    .from('cash_wallets')
    .update({ initial_balance: Math.round(initialBalance), updated_at: new Date().toISOString() })
    .eq('id', walletId)
  if (error) wrapDbError(error, 'Gagal memperbarui saldo awal dompet')
  await recalculateWalletBalances(db)
}

// ============================================================================
// 2. PRODUKSI (GUDANG KAIN & BATCH MAKLOON MULTI-SKU) ACTIONS
// ============================================================================

export async function getProductionOverviewAction(): Promise<ProductionOverviewData> {
  await requireAdmin()
  const db = getErpDb()

  const [fabricsRes, vendorsRes, batchesRes, bFabricsRes, bItemsRes, wallets, loansRes, variants] =
    await Promise.all([
      db.from('fabric_rolls').select('*').order('purchased_at', { ascending: false }),
      db.from('tailor_vendors').select('*').order('name', { ascending: true }),
      db.from('production_batches').select('*').order('created_at', { ascending: false }).limit(80),
      db.from('production_batch_fabrics').select('*'),
      db.from('production_batch_items').select('*'),
      recalculateWalletBalances(db),
      db.from('investor_loans').select('*').order('created_at', { ascending: false }),
      fetchErpVariants(db),
    ])

  if (fabricsRes.error) wrapDbError(fabricsRes.error, 'Gagal memuat stok kain')
  if (vendorsRes.error) wrapDbError(vendorsRes.error, 'Gagal memuat vendor makloon')
  if (batchesRes.error) wrapDbError(batchesRes.error, 'Gagal memuat batch produksi')

  const fabrics: FabricRoll[] = (fabricsRes.data || []).map((f) => ({
    ...f,
    purchase_qty: Number(f.purchase_qty || 0),
    meters_per_kg: f.meters_per_kg != null ? Number(f.meters_per_kg) : null,
    total_meters: Number(f.total_meters || 0),
    remaining_meters: Number(f.remaining_meters || 0),
    total_cost: Number(f.total_cost || 0),
    cost_per_meter: Number(f.cost_per_meter || 0),
  }))

  const vendors: TailorVendor[] = (vendorsRes.data || []).map((v) => ({
    ...v,
    deposit_balance: Number(v.deposit_balance || 0),
    default_fee_per_pcs: Number(v.default_fee_per_pcs || 30000),
  }))

  const vendorMap = new Map(vendors.map((v) => [v.id, v.name]))
  const fabricMap = new Map(
    fabrics.map((f) => [f.id, `${f.roll_code} — ${f.fabric_type} (${f.color_name})`])
  )
  const variantMap = new Map(variants.map((v) => [v.id, v]))

  const batches: ProductionBatch[] = (batchesRes.data || []).map((b) => {
    const bFabrics = (bFabricsRes.data || [])
      .filter((bf) => bf.batch_id === b.id)
      .map((bf) => ({
        ...bf,
        meters_used: Number(bf.meters_used || 0),
        meters_returned: Number(bf.meters_returned || 0),
        cost_allocated: Number(bf.cost_allocated || 0),
        roll_label: fabricMap.get(bf.fabric_roll_id) || '-',
      }))

    const bItems = (bItemsRes.data || [])
      .filter((bi) => bi.batch_id === b.id)
      .map((bi) => {
        const v = variantMap.get(bi.variant_id)
        return {
          ...bi,
          consumption_m_per_pcs: Number(bi.consumption_m_per_pcs || 1.5),
          qty_target: Number(bi.qty_target || 0),
          qty_good: Number(bi.qty_good || 0),
          qty_reject: Number(bi.qty_reject || 0),
          qty_synced_to_stock: Number(bi.qty_synced_to_stock || 0),
          hpp_actual_per_pcs: Number(bi.hpp_actual_per_pcs || 0),
          sku: v?.sku || '-',
          product_name: v?.product_name || '-',
          variant_name: v?.variant_name || '-',
        }
      })

    return {
      ...b,
      vendor_name: vendorMap.get(b.vendor_id) || '-',
      total_fabric_meters: Number(b.total_fabric_meters || 0),
      total_fabric_cost: Number(b.total_fabric_cost || 0),
      tailoring_fee_total: Number(b.tailoring_fee_total || 0),
      accessories_fee_total: Number(b.accessories_fee_total || 0),
      fabrics: bFabrics,
      items: bItems,
    }
  })

  const loans: InvestorLoan[] = (loansRes.data || []).map((l) => ({
    ...l,
    principal_amount: Number(l.principal_amount || 0),
    repaid_amount: Number(l.repaid_amount || 0),
    interest_rate: Number(l.interest_rate || 0),
    allocations: Array.isArray(l.allocations) ? l.allocations : [],
  }))

  return { fabrics, vendors, batches, variants, wallets, loans }
}

const createFabricRollSchema = z.object({
  supplier_name: z.string().min(1),
  fabric_type: z.string().min(1),
  color_name: z.string().min(1),
  purchase_unit: z.enum(['meter', 'yard', 'kg']),
  purchase_qty: z.number().positive(),
  meters_per_kg: z.number().positive().nullable().optional(),
  total_cost: z.number().nonnegative(),
  wallet_id: z.string().uuid().nullable().optional(),
  loan_id: z.string().uuid().nullable().optional(),
  purchased_at: z.string().min(8),
  record_cashflow: z.boolean().default(true),
  notes: z.string().nullable().optional(),
})

export async function createFabricRollAction(
  input: z.infer<typeof createFabricRollSchema>
): Promise<{ id: string; roll_code: string }> {
  const { user } = await requireAdmin()
  const parsed = createFabricRollSchema.parse(input)
  const db = getErpDb()

  const totalMeters = convertPurchaseToMeters(
    parsed.purchase_unit,
    parsed.purchase_qty,
    parsed.meters_per_kg
  )
  const costPerMeter = totalMeters > 0 ? Math.round(parsed.total_cost / totalMeters) : 0
  const rollCode = generateCode('KAIN')

  const { data, error } = await db
    .from('fabric_rolls')
    .insert({
      roll_code: rollCode,
      supplier_name: parsed.supplier_name.trim(),
      fabric_type: parsed.fabric_type.trim(),
      color_name: parsed.color_name.trim(),
      purchase_unit: parsed.purchase_unit,
      purchase_qty: parsed.purchase_qty,
      meters_per_kg: parsed.purchase_unit === 'kg' ? parsed.meters_per_kg || 4.5 : null,
      total_meters: totalMeters,
      remaining_meters: totalMeters,
      total_cost: Math.round(parsed.total_cost),
      cost_per_meter: costPerMeter,
      wallet_id: parsed.wallet_id || null,
      loan_id: parsed.loan_id || null,
      purchased_at: parsed.purchased_at,
      notes: parsed.notes?.trim() || null,
    })
    .select('id, roll_code')
    .single()

  if (error) wrapDbError(error, 'Gagal menyimpan pembelian kain')

  if (parsed.record_cashflow && parsed.wallet_id && parsed.total_cost > 0) {
    await db.from('cashflow_entries').insert({
      entry_date: parsed.purchased_at,
      entry_type: 'out',
      wallet_id: parsed.wallet_id,
      category: 'Beli Kain / Bahan Baku',
      amount: Math.round(parsed.total_cost),
      loan_id: parsed.loan_id || null,
      loan_bucket: parsed.loan_id ? 'kain' : null,
      reference_type: 'fabric_roll',
      reference_id: data.id,
      description: `Beli Kain ${parsed.fabric_type} (${parsed.color_name}) ${parsed.purchase_qty} ${parsed.purchase_unit} = ${totalMeters}m [${rollCode}]`,
      created_by: user.id,
    })
    await recalculateWalletBalances(db)
  }

  return data
}

const createVendorSchema = z.object({
  name: z.string().min(1),
  phone: z.string().nullable().optional(),
  address: z.string().nullable().optional(),
  deposit_balance: z.number().nonnegative().default(0),
  default_fee_per_pcs: z.number().nonnegative().default(30000),
  deposit_wallet_id: z.string().uuid().nullable().optional(),
  loan_id: z.string().uuid().nullable().optional(),
  record_deposit_cashflow: z.boolean().default(false),
  notes: z.string().nullable().optional(),
})

export async function createTailorVendorAction(
  input: z.infer<typeof createVendorSchema>
): Promise<{ id: string }> {
  const { user } = await requireAdmin()
  const parsed = createVendorSchema.parse(input)
  const db = getErpDb()

  const { data, error } = await db
    .from('tailor_vendors')
    .insert({
      name: parsed.name.trim(),
      phone: parsed.phone?.trim() || null,
      address: parsed.address?.trim() || null,
      deposit_balance: Math.round(parsed.deposit_balance),
      default_fee_per_pcs: Math.round(parsed.default_fee_per_pcs),
      notes: parsed.notes?.trim() || null,
    })
    .select('id')
    .single()

  if (error) wrapDbError(error, 'Gagal menyimpan vendor makloon')

  if (parsed.record_deposit_cashflow && parsed.deposit_wallet_id && parsed.deposit_balance > 0) {
    await db.from('cashflow_entries').insert({
      entry_date: new Date().toISOString().slice(0, 10),
      entry_type: 'out',
      wallet_id: parsed.deposit_wallet_id,
      category: 'Deposit Makloon',
      amount: Math.round(parsed.deposit_balance),
      loan_id: parsed.loan_id || null,
      loan_bucket: parsed.loan_id ? 'deposit_makloon' : null,
      reference_type: 'tailor_vendor',
      reference_id: data.id,
      description: `Deposit mengendap Makloon: ${parsed.name.trim()}`,
      created_by: user.id,
    })
    await recalculateWalletBalances(db)
  }

  return data
}

const createBatchSchema = z.object({
  vendor_id: z.string().uuid(),
  sent_at: z.string().min(8),
  expected_done_at: z.string().nullable().optional(),
  loan_id: z.string().uuid().nullable().optional(),
  notes: z.string().nullable().optional(),
  fabrics: z
    .array(
      z.object({
        fabric_roll_id: z.string().uuid(),
        meters_used: z.number().positive(),
      })
    )
    .min(1, 'Pilih minimal 1 roll kain'),
  items: z
    .array(
      z.object({
        variant_id: z.string().uuid(),
        consumption_m_per_pcs: z.number().positive(),
        qty_target: z.number().int().positive(),
      })
    )
    .min(1, 'Tambahkan minimal 1 varian target produk'),
})

export async function createProductionBatchAction(
  input: z.infer<typeof createBatchSchema>
): Promise<{ id: string; batch_code: string }> {
  const { user } = await requireAdmin()
  const parsed = createBatchSchema.parse(input)
  const db = getErpDb()

  // Validate fabric rolls & compute total fabric cost
  const rollIds = parsed.fabrics.map((f) => f.fabric_roll_id)
  const { data: rolls, error: rErr } = await db
    .from('fabric_rolls')
    .select('id, remaining_meters, cost_per_meter, roll_code')
    .in('id', rollIds)
  if (rErr) wrapDbError(rErr, 'Gagal memverifikasi stok kain')

  const rollMap = new Map((rolls || []).map((r) => [r.id, r]))
  let totalMeters = 0
  let totalFabricCost = 0

  const fabricRowsToInsert = parsed.fabrics.map((f) => {
    const roll = rollMap.get(f.fabric_roll_id)
    if (!roll) throw new Error('Roll kain tidak ditemukan')
    if (Number(roll.remaining_meters) < f.meters_used) {
      throw new Error(
        `Sisa kain ${roll.roll_code} hanya ${roll.remaining_meters}m (kurang dari ${f.meters_used}m)`
      )
    }
    const costAllocated = Math.round(f.meters_used * Number(roll.cost_per_meter || 0))
    totalMeters += f.meters_used
    totalFabricCost += costAllocated
    return {
      fabric_roll_id: f.fabric_roll_id,
      meters_used: f.meters_used,
      cost_allocated: costAllocated,
    }
  })

  const batchCode = generateCode('PO')
  const { data: batch, error: bErr } = await db
    .from('production_batches')
    .insert({
      batch_code: batchCode,
      vendor_id: parsed.vendor_id,
      status: 'cutting',
      sent_at: parsed.sent_at,
      expected_done_at: parsed.expected_done_at || null,
      total_fabric_meters: Number(totalMeters.toFixed(2)),
      total_fabric_cost: totalFabricCost,
      loan_id: parsed.loan_id || null,
      notes: parsed.notes?.trim() || null,
      created_by: user.id,
    })
    .select('id, batch_code')
    .single()
  if (bErr) wrapDbError(bErr, 'Gagal membuat batch produksi')

  // Deduct remaining meters on fabric rolls & save batch fabrics
  for (const bf of fabricRowsToInsert) {
    const roll = rollMap.get(bf.fabric_roll_id)!
    const nextRem = Math.max(0, Number((Number(roll.remaining_meters) - bf.meters_used).toFixed(2)))
    await db
      .from('fabric_rolls')
      .update({ remaining_meters: nextRem, updated_at: new Date().toISOString() })
      .eq('id', bf.fabric_roll_id)
  }

  await db.from('production_batch_fabrics').insert(
    fabricRowsToInsert.map((bf) => ({ ...bf, batch_id: batch.id }))
  )

  await db.from('production_batch_items').insert(
    parsed.items.map((it) => ({
      batch_id: batch.id,
      variant_id: it.variant_id,
      consumption_m_per_pcs: it.consumption_m_per_pcs,
      qty_target: it.qty_target,
    }))
  )

  return batch
}

const receiveBatchSchema = z.object({
  batch_id: z.string().uuid(),
  status: z.enum(['cutting', 'sewing', 'qc', 'completed']),
  tailoring_fee_total: z.number().nonnegative(),
  accessories_fee_total: z.number().nonnegative().default(0),
  sync_good_to_stock: z.boolean().default(true),
  record_payment_cashflow: z.boolean().default(false),
  payment_wallet_id: z.string().uuid().nullable().optional(),
  paid_at: z.string().nullable().optional(),
  items: z.array(
    z.object({
      id: z.string().uuid(),
      variant_id: z.string().uuid(),
      qty_good: z.number().int().nonnegative(),
      qty_reject: z.number().int().nonnegative(),
    })
  ),
})

export async function receiveProductionBatchAction(
  input: z.infer<typeof receiveBatchSchema>
): Promise<{ syncedPcs: number; syncedRejectPcs: number; hppPerPcs: number }> {
  const { user } = await requireAdmin()
  const parsed = receiveBatchSchema.parse(input)
  const db = getErpDb()

  const { data: batch, error: bErr } = await db
    .from('production_batches')
    .select('*')
    .eq('id', parsed.batch_id)
    .single()
  if (bErr || !batch) wrapDbError(bErr, 'Batch produksi tidak ditemukan')

  const { data: existingItems } = await db
    .from('production_batch_items')
    .select('*')
    .eq('batch_id', parsed.batch_id)

  const existingMap = new Map((existingItems || []).map((i) => [i.id, i]))
  const totalGoodAll = parsed.items.reduce((acc, i) => acc + i.qty_good, 0)
  const totalBatchCost =
    Number(batch.total_fabric_cost || 0) +
    Math.round(parsed.tailoring_fee_total) +
    Math.round(parsed.accessories_fee_total)
  // Full batch cost is absorbed by Grade A good pcs -> Grade B reject carries Rp0 book value
  const hppPerPcs = totalGoodAll > 0 ? Math.round(totalBatchCost / totalGoodAll) : 0

  let syncedPcs = 0
  let syncedRejectPcs = 0
  for (const item of parsed.items) {
    const prev = existingMap.get(item.id)
    const prevSynced = Number(prev?.qty_synced_to_stock || 0)
    const prevRejectSynced = Number(prev?.qty_reject_synced_to_stock || 0)
    const deltaGood = parsed.sync_good_to_stock ? Math.max(0, item.qty_good - prevSynced) : 0
    const deltaReject = parsed.sync_good_to_stock ? Math.max(0, item.qty_reject - prevRejectSynced) : 0

    if (deltaGood > 0 || deltaReject > 0) {
      const { data: vRow } = await db
        .from('product_variants')
        .select('stock, stock_reject')
        .eq('id', item.variant_id)
        .single()
      const qtyBefore = Number(vRow?.stock || 0)
      const qtyAfter = qtyBefore + deltaGood
      const rejBefore = Number(vRow?.stock_reject || 0)
      const rejAfter = rejBefore + deltaReject

      await db
        .from('product_variants')
        .update({
          ...(deltaGood > 0 ? { stock: qtyAfter } : {}),
          ...(deltaReject > 0 ? { stock_reject: rejAfter } : {}),
          ...(deltaGood > 0 && hppPerPcs > 0 ? { hpp_cost: hppPerPcs } : {}),
        })
        .eq('id', item.variant_id)

      if (deltaGood > 0) {
        await db.from('stock_mutations').insert({
          variant_id: item.variant_id,
          type: 'in',
          qty: deltaGood,
          qty_before: qtyBefore,
          qty_after: qtyAfter,
          note: `Terima Produksi Makloon ${batch.batch_code} (+${deltaGood} pcs Grade A)`,
          created_by: user.id,
        })
        syncedPcs += deltaGood
      }

      if (deltaReject > 0) {
        await db.from('stock_mutations').insert({
          variant_id: item.variant_id,
          type: 'adjustment',
          qty: deltaReject,
          qty_before: rejBefore,
          qty_after: rejAfter,
          note: `Terima QC Rijek ${batch.batch_code} (+${deltaReject} pcs -> Stok Reject Grade B)`,
          created_by: user.id,
        })
        syncedRejectPcs += deltaReject
      }
    }

    await db
      .from('production_batch_items')
      .update({
        qty_good: item.qty_good,
        qty_reject: item.qty_reject,
        qty_synced_to_stock: prevSynced + deltaGood,
        qty_reject_synced_to_stock: prevRejectSynced + deltaReject,
        hpp_actual_per_pcs: hppPerPcs,
        updated_at: new Date().toISOString(),
      })
      .eq('id', item.id)
  }

  const shouldPay =
    parsed.record_payment_cashflow &&
    !batch.is_paid &&
    parsed.payment_wallet_id &&
    parsed.tailoring_fee_total > 0

  await db
    .from('production_batches')
    .update({
      status: parsed.status,
      tailoring_fee_total: Math.round(parsed.tailoring_fee_total),
      accessories_fee_total: Math.round(parsed.accessories_fee_total),
      completed_at:
        parsed.status === 'completed' ? new Date().toISOString().slice(0, 10) : batch.completed_at,
      is_paid: shouldPay ? true : batch.is_paid,
      payment_wallet_id: shouldPay ? parsed.payment_wallet_id : batch.payment_wallet_id,
      paid_at: shouldPay ? parsed.paid_at || new Date().toISOString().slice(0, 10) : batch.paid_at,
      updated_at: new Date().toISOString(),
    })
    .eq('id', parsed.batch_id)

  if (shouldPay && parsed.payment_wallet_id) {
    await db.from('cashflow_entries').insert({
      entry_date: parsed.paid_at || new Date().toISOString().slice(0, 10),
      entry_type: 'out',
      wallet_id: parsed.payment_wallet_id,
      category: 'Biaya Makloon / Jahit',
      amount: Math.round(parsed.tailoring_fee_total),
      loan_id: batch.loan_id || null,
      loan_bucket: batch.loan_id ? 'makloon' : null,
      reference_type: 'production_batch',
      reference_id: batch.id,
      description: `Pelunasan Makloon ${batch.batch_code} (${totalGoodAll} pcs bagus)`,
      created_by: user.id,
    })
    await recalculateWalletBalances(db)
  }

  return { syncedPcs, syncedRejectPcs, hppPerPcs }
}

// ============================================================================
// 3. STOCK OPNAME (SO) ACTIONS
// ============================================================================

export async function getStockOpnameDataAction(): Promise<StockOpnameOverviewData> {
  await requireAdmin()
  const db = getErpDb()
  const [variants, histRes] = await Promise.all([
    fetchErpVariants(db),
    db.from('stock_opnames').select('*').order('created_at', { ascending: false }).limit(20),
  ])
  if (histRes.error) wrapDbError(histRes.error, 'Gagal memuat riwayat Stock Opname')

  return {
    variants,
    history: (histRes.data || []).map((h) => ({
      ...h,
      total_variants: Number(h.total_variants || 0),
      total_physical_qty: Number(h.total_physical_qty || 0),
      total_diff_qty: Number(h.total_diff_qty || 0),
      total_asset_value: Number(h.total_asset_value || 0),
      total_diff_value: Number(h.total_diff_value || 0),
    })),
  }
}

const finalizeSoSchema = z.object({
  counted_at: z.string().min(8),
  notes: z.string().nullable().optional(),
  items: z
    .array(
      z.object({
        variant_id: z.string().uuid(),
        sku: z.string(),
        product_name: z.string(),
        variant_name: z.string(),
        system_stock: z.number().int(),
        physical_stock: z.number().int().nonnegative(),
        physical_reject: z.number().int().nonnegative().default(0),
        physical_sample: z.number().int().nonnegative().default(0),
        physical_display: z.number().int().nonnegative().default(0),
        unit_hpp: z.number().nonnegative(),
      })
    )
    .min(1),
})

export async function finalizeStockOpnameAction(
  input: z.infer<typeof finalizeSoSchema>
): Promise<{ opname_code: string; total_diff_qty: number; total_asset_value: number }> {
  const { user } = await requireAdmin()
  const parsed = finalizeSoSchema.parse(input)
  const db = getErpDb()

  const opnameCode = generateCode('SO')
  let totalPhysical = 0
  let totalDiffQty = 0
  let totalAssetValue = 0
  let totalDiffValue = 0

  const itemRows = parsed.items.map((it) => {
    const diff = it.physical_stock - it.system_stock
    const diffVal = Math.round(diff * it.unit_hpp)
    totalPhysical += it.physical_stock
    totalDiffQty += diff
    // Only Grade A physical_stock is valued in Balance Sheet asset value
    totalAssetValue += Math.round(it.physical_stock * it.unit_hpp)
    totalDiffValue += diffVal
    return {
      variant_id: it.variant_id,
      sku: it.sku,
      product_name: it.product_name,
      variant_name: it.variant_name,
      system_stock: it.system_stock,
      physical_stock: it.physical_stock,
      physical_reject: it.physical_reject,
      physical_sample: it.physical_sample,
      physical_display: it.physical_display,
      diff_qty: diff,
      unit_hpp: Math.round(it.unit_hpp),
      diff_value: diffVal,
    }
  })

  const { data: opname, error: oErr } = await db
    .from('stock_opnames')
    .insert({
      opname_code: opnameCode,
      counted_at: parsed.counted_at,
      status: 'finalized',
      total_variants: itemRows.length,
      total_physical_qty: totalPhysical,
      total_diff_qty: totalDiffQty,
      total_asset_value: totalAssetValue,
      total_diff_value: totalDiffValue,
      notes: parsed.notes?.trim() || null,
      created_by: user.id,
    })
    .select('id')
    .single()
  if (oErr) wrapDbError(oErr, 'Gagal menyimpan Stock Opname')

  await db
    .from('stock_opname_items')
    .insert(itemRows.map((r) => ({ ...r, opname_id: opname.id })))

  // Apply all 4 stock buckets & HPP updates to product_variants + audit in stock_mutations
  for (const r of itemRows) {
    await db
      .from('product_variants')
      .update({
        stock: r.physical_stock,
        stock_reject: r.physical_reject,
        stock_sample: r.physical_sample,
        stock_display: r.physical_display,
        hpp_cost: r.unit_hpp,
      })
      .eq('id', r.variant_id)

    if (r.diff_qty !== 0) {
      await db.from('stock_mutations').insert({
        variant_id: r.variant_id,
        type: 'adjustment',
        qty: r.diff_qty,
        qty_before: r.system_stock,
        qty_after: r.physical_stock,
        note: `Stock Opname ${opnameCode} (Grade A: ${r.physical_stock}, Reject: ${r.physical_reject}, Sample: ${r.physical_sample}, Display: ${r.physical_display})`,
        created_by: user.id,
      })
    }
  }

  return {
    opname_code: opnameCode,
    total_diff_qty: totalDiffQty,
    total_asset_value: totalAssetValue,
  }
}

const transferBucketSchema = z.object({
  variant_id: z.string().uuid(),
  from_bucket: z.enum(['grade_a', 'reject', 'sample', 'display']),
  to_bucket: z.enum(['grade_a', 'reject', 'sample', 'display']),
  qty: z.number().int().positive(),
  notes: z.string().nullable().optional(),
})

export async function transferStockBucketAction(
  input: z.infer<typeof transferBucketSchema>
): Promise<{ variant_id: string; qty: number }> {
  const { user } = await requireAdmin()
  const parsed = transferBucketSchema.parse(input)
  if (parsed.from_bucket === parsed.to_bucket) {
    throw new Error('Ember stok asal dan tujuan harus berbeda')
  }

  const db = getErpDb()
  const fromCol = BUCKET_COLUMN_MAP[parsed.from_bucket]
  const toCol = BUCKET_COLUMN_MAP[parsed.to_bucket]

  const { data: vRow, error: vErr } = await db
    .from('product_variants')
    .select('id, sku, stock, stock_reject, stock_sample, stock_display')
    .eq('id', parsed.variant_id)
    .single()
  if (vErr || !vRow) wrapDbError(vErr, 'Varian tidak ditemukan')

  const fromBefore = Number((vRow as Record<string, unknown>)[fromCol] || 0)
  const toBefore = Number((vRow as Record<string, unknown>)[toCol] || 0)
  if (fromBefore < parsed.qty) {
    throw new Error(
      `Stok ${STOCK_BUCKET_LABELS[parsed.from_bucket]} hanya ${fromBefore} pcs (tidak cukup untuk pindah ${parsed.qty} pcs)`
    )
  }

  const fromAfter = fromBefore - parsed.qty
  const toAfter = toBefore + parsed.qty

  const { error: uErr } = await db
    .from('product_variants')
    .update({
      [fromCol]: fromAfter,
      [toCol]: toAfter,
    })
    .eq('id', parsed.variant_id)
  if (uErr) wrapDbError(uErr, 'Gagal memindahkan stok antar ember')

  await db.from('stock_mutations').insert({
    variant_id: parsed.variant_id,
    type: 'adjustment',
    qty: parsed.from_bucket === 'grade_a' ? -parsed.qty : parsed.to_bucket === 'grade_a' ? parsed.qty : 0,
    qty_before: Number(vRow.stock || 0),
    qty_after:
      parsed.from_bucket === 'grade_a'
        ? fromAfter
        : parsed.to_bucket === 'grade_a'
          ? toAfter
          : Number(vRow.stock || 0),
    note: `Pindah Stok: ${parsed.qty} pcs dari ${STOCK_BUCKET_LABELS[parsed.from_bucket]} -> ${STOCK_BUCKET_LABELS[parsed.to_bucket]}${parsed.notes ? ` (${parsed.notes.trim()})` : ''}`,
    created_by: user.id,
  })

  return { variant_id: parsed.variant_id, qty: parsed.qty }
}

// ============================================================================
// 4. OFFLINE EVENTS (Sewa Booth, Deposit, Sharing Revenue) & OFFLINE SALES
// ============================================================================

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

  if (eventsRes.error) wrapDbError(eventsRes.error, 'Gagal memuat daftar event offline')
  if (salesRes.error) wrapDbError(salesRes.error, 'Gagal memuat penjualan offline')

  const walletMap = new Map(wallets.map((w) => [w.id, w.name]))
  const eventMap = new Map((eventsRes.data || []).map((e) => [e.id, e.name]))

  const sales: OfflineSale[] = (salesRes.data || []).map((s) => ({
    ...s,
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
  if (error) wrapDbError(error, 'Gagal membuat event offline')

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
  if (eErr || !ev) wrapDbError(eErr, 'Event tidak ditemukan')
  if (ev.deposit_status !== 'held' || Number(ev.deposit_amount || 0) <= 0) {
    throw new Error('Deposit event ini sudah dikembalikan atau bernilai Rp0')
  }

  const today = new Date().toISOString().slice(0, 10)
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
  channel: z.enum(['event', 'whatsapp', 'reject_sale', 'display_sale', 'offline_direct', 'sample']),
  stock_bucket: z.enum(['grade_a', 'reject', 'sample', 'display']).optional(),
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
): Promise<{ id: string; sale_code: string; net_amount: number }> {
  const { user } = await requireAdmin()
  const parsed = createOfflineSaleSchema.parse(input)
  const db = getErpDb()

  const stockBucket: StockBucket = parsed.stock_bucket ?? getDefaultStockBucketForChannel(parsed.channel)
  const bucketCol = BUCKET_COLUMN_MAP[stockBucket]
  // Non-Grade-A buckets (Reject / Display / Sample) carry Rp0 book value in Balance Sheet,
  // so selling them yields 100% recovery profit with zero P&L double-counting!
  const isZeroHppRecovery = stockBucket !== 'grade_a'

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

  const saleCode = generateCode(
    parsed.channel === 'event'
      ? 'EVN'
      : parsed.channel === 'reject_sale'
        ? 'RJK'
        : parsed.channel === 'display_sale'
          ? 'DSP'
          : 'OFF'
  )

  const { data: sale, error: sErr } = await db
    .from('offline_sales')
    .insert({
      sale_code: saleCode,
      sale_date: parsed.sale_date,
      channel: parsed.channel,
      stock_bucket: stockBucket,
      event_id: parsed.channel === 'event' ? parsed.event_id || null : null,
      wallet_id: parsed.wallet_id || null,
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
  if (sErr) wrapDbError(sErr, 'Gagal mencatat penjualan offline')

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

  // Deduct matching stock bucket & log stock_mutations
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

  // Record cashflow IN if netAmount > 0 and wallet selected
  if (calc.netAmount > 0 && parsed.wallet_id) {
    const cat =
      parsed.channel === 'event' ? 'Penjualan Offline / Bazar' : 'Penjualan WA / Rijek'
    await db.from('cashflow_entries').insert({
      entry_date: parsed.sale_date,
      entry_type: 'in',
      wallet_id: parsed.wallet_id,
      category: cat,
      amount: calc.netAmount,
      reference_type: 'offline_sale',
      reference_id: sale.id,
      description: `Jual ${parsed.channel.toUpperCase()} ${saleCode}${parsed.customer_name ? ` - ${parsed.customer_name}` : ''} (Net stlh sharing/QRIS)`,
      created_by: user.id,
    })
    await recalculateWalletBalances(db)
  }

  return { id: sale.id, sale_code: sale.sale_code, net_amount: calc.netAmount }
}
