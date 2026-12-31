'use server'

import { z } from 'zod'
import { requireAdmin } from '@/lib/auth-guard'
import {
  fetchErpVariants,
  getErpDb,
  notifyRestockIfRecovered,
  recalculateWalletBalances,
  revalidateStorefrontStockCache,
  wrapErpDbError,
} from './server-db'
import {
  calculateBatchItemHpps,
  convertPurchaseToMeters,
  generateCode,
  getTodayWib,
} from './utils'
import type {
  FabricRoll,
  InvestorLoan,
  ProductionBatch,
  ProductionOverviewData,
  TailorVendor,
} from './types'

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

  if (fabricsRes.error) wrapErpDbError(fabricsRes.error, 'Gagal memuat stok kain')
  if (vendorsRes.error) wrapErpDbError(vendorsRes.error, 'Gagal memuat vendor makloon')
  if (batchesRes.error) wrapErpDbError(batchesRes.error, 'Gagal memuat batch produksi')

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

  const vendorMap = new Map(vendors.map((v) => [v.id, v]))
  const fabricMap = new Map(
    fabrics.map((f) => [f.id, `${f.roll_code} — ${f.fabric_type} (${f.color_name})`])
  )
  const variantMap = new Map(variants.map((v) => [v.id, v]))

  const batches: ProductionBatch[] = (batchesRes.data || []).map((b) => {
    const vendor = vendorMap.get(b.vendor_id)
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
        const fallbackFee = v?.tailoring_cost || vendor?.default_fee_per_pcs || 30000
        return {
          ...bi,
          consumption_m_per_pcs: Number(bi.consumption_m_per_pcs || 1.5),
          unit_tailoring_fee: Number(bi.unit_tailoring_fee ?? fallbackFee),
          qty_target: Number(bi.qty_target || 0),
          qty_good: Number(bi.qty_good || 0),
          qty_reject: Number(bi.qty_reject || 0),
          qty_synced_to_stock: Number(bi.qty_synced_to_stock || 0),
          qty_reject_synced_to_stock: Number(bi.qty_reject_synced_to_stock || 0),
          hpp_actual_per_pcs: Number(bi.hpp_actual_per_pcs || 0),
          sku: v?.sku || '-',
          product_name: v?.product_name || '-',
          variant_name: v?.variant_name || '-',
        }
      })

    return {
      ...b,
      vendor_name: vendor?.name || '-',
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

  if (error) wrapErpDbError(error, 'Gagal menyimpan pembelian kain')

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

  if (error) wrapErpDbError(error, 'Gagal menyimpan vendor makloon')

  if (parsed.record_deposit_cashflow && parsed.deposit_wallet_id && parsed.deposit_balance > 0) {
    await db.from('cashflow_entries').insert({
      entry_date: getTodayWib(),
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
        unit_tailoring_fee: z.number().nonnegative().default(30000),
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

  const rollIds = parsed.fabrics.map((f) => f.fabric_roll_id)
  const { data: rolls, error: rErr } = await db
    .from('fabric_rolls')
    .select('id, remaining_meters, cost_per_meter, roll_code')
    .in('id', rollIds)
  if (rErr) wrapErpDbError(rErr, 'Gagal memverifikasi stok kain')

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

  const estimatedTailoringTotal = parsed.items.reduce(
    (acc, it) => acc + Math.round(it.qty_target * it.unit_tailoring_fee),
    0
  )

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
      tailoring_fee_total: estimatedTailoringTotal,
      loan_id: parsed.loan_id || null,
      notes: parsed.notes?.trim() || null,
      created_by: user.id,
    })
    .select('id, batch_code')
    .single()
  if (bErr) wrapErpDbError(bErr, 'Gagal membuat batch produksi')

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
      unit_tailoring_fee: Math.round(it.unit_tailoring_fee),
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
      unit_tailoring_fee: z.number().nonnegative().optional(),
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
  if (bErr || !batch) wrapErpDbError(bErr, 'Batch produksi tidak ditemukan')

  const { data: existingItems } = await db
    .from('production_batch_items')
    .select('*')
    .eq('batch_id', parsed.batch_id)

  const existingMap = new Map((existingItems || []).map((i) => [i.id, i]))
  const totalGoodAll = parsed.items.reduce((acc, i) => acc + i.qty_good, 0)

  // Compute fair per-variant HPP based on each model's fabric consumption & unit tailoring fee!
  const itemHpps = calculateBatchItemHpps({
    totalFabricCost: Number(batch.total_fabric_cost || 0),
    accessoriesFeeTotal: Math.round(parsed.accessories_fee_total),
    items: parsed.items.map((it) => {
      const prev = existingMap.get(it.id)
      const fee = it.unit_tailoring_fee ?? Number(prev?.unit_tailoring_fee ?? 30000)
      return {
        id: it.id,
        qty_good: it.qty_good,
        consumption_m_per_pcs: Number(prev?.consumption_m_per_pcs || 1.5),
        unit_tailoring_fee: fee,
      }
    }),
  })

  const totalBatchCost =
    Number(batch.total_fabric_cost || 0) +
    Math.round(parsed.tailoring_fee_total) +
    Math.round(parsed.accessories_fee_total)
  const avgHppPerPcs = totalGoodAll > 0 ? Math.round(totalBatchCost / totalGoodAll) : 0

  let syncedPcs = 0
  let syncedRejectPcs = 0
  for (const item of parsed.items) {
    const prev = existingMap.get(item.id)
    const prevSynced = Number(prev?.qty_synced_to_stock || 0)
    const prevRejectSynced = Number(prev?.qty_reject_synced_to_stock || 0)
    const deltaGood = parsed.sync_good_to_stock ? Math.max(0, item.qty_good - prevSynced) : 0
    const deltaReject = parsed.sync_good_to_stock ? Math.max(0, item.qty_reject - prevRejectSynced) : 0
    const resolvedUnitFee = Math.round(
      item.unit_tailoring_fee ?? Number(prev?.unit_tailoring_fee ?? 30000)
    )
    const modelHpp = itemHpps[item.id] || avgHppPerPcs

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
          ...(deltaGood > 0 && modelHpp > 0 ? { hpp_cost: modelHpp, tailoring_cost: resolvedUnitFee } : {}),
        })
        .eq('id', item.variant_id)

      if (deltaGood > 0) {
        await db.from('stock_mutations').insert({
          variant_id: item.variant_id,
          type: 'in',
          qty: deltaGood,
          qty_before: qtyBefore,
          qty_after: qtyAfter,
          note: `Terima Produksi Makloon ${batch.batch_code} (+${deltaGood} pcs Grade A, HPP Rp${modelHpp.toLocaleString('id-ID')})`,
          created_by: user.id,
        })
        await notifyRestockIfRecovered(item.variant_id, qtyBefore, qtyAfter)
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
        unit_tailoring_fee: resolvedUnitFee,
        qty_synced_to_stock: prevSynced + deltaGood,
        qty_reject_synced_to_stock: prevRejectSynced + deltaReject,
        hpp_actual_per_pcs: modelHpp,
        updated_at: new Date().toISOString(),
      })
      .eq('id', item.id)
  }

  if (syncedPcs > 0) {
    revalidateStorefrontStockCache()
  }

  const todayWib = getTodayWib()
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
      completed_at: parsed.status === 'completed' ? todayWib : batch.completed_at,
      is_paid: shouldPay ? true : batch.is_paid,
      payment_wallet_id: shouldPay ? parsed.payment_wallet_id : batch.payment_wallet_id,
      paid_at: shouldPay ? parsed.paid_at || todayWib : batch.paid_at,
      updated_at: new Date().toISOString(),
    })
    .eq('id', parsed.batch_id)

  if (shouldPay && parsed.payment_wallet_id) {
    await db.from('cashflow_entries').insert({
      entry_date: parsed.paid_at || todayWib,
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

  return { syncedPcs, syncedRejectPcs, hppPerPcs: avgHppPerPcs }
}
