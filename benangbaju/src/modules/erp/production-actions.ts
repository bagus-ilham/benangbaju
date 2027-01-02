'use server'

import { z } from 'zod'
import { requireAdmin } from '@/lib/auth-guard'
import {
  fetchCashWallets,
  fetchErpVariants,
  getErpDb,
  notifyRestockIfRecovered,
  recalculateWalletBalances,
  revalidateStorefrontStockCache,
  wrapErpDbError,
} from './server-db'
import {
  calculateBatchItemHpps,
  calculateRestockWeightedAverage,
  convertPurchaseToMeters,
  generateCode,
  getTodayWib,
} from './utils'
import type {
  FabricRestockLog,
  FabricRoll,
  InvestorLoan,
  ProductionBatch,
  ProductionOverviewData,
  TailorVendor,
} from './types'

export async function getProductionOverviewAction(): Promise<ProductionOverviewData> {
  await requireAdmin()
  const db = getErpDb()

  const [
    fabricsRes,
    restockLogsRes,
    vendorsRes,
    batchesRes,
    bFabricsRes,
    bItemsRes,
    wallets,
    loansRes,
    variants,
  ] = await Promise.all([
    db.from('fabric_rolls').select('*').order('updated_at', { ascending: false }),
    db
      .from('fabric_restock_logs')
      .select('*')
      .order('purchased_at', { ascending: false })
      .order('created_at', { ascending: false }),
    db.from('tailor_vendors').select('*').order('name', { ascending: true }),
    db.from('production_batches').select('*').order('created_at', { ascending: false }).limit(80),
    db.from('production_batch_fabrics').select('*'),
    db.from('production_batch_items').select('*'),
    fetchCashWallets(db),
    db.from('investor_loans').select('*').order('created_at', { ascending: false }),
    fetchErpVariants(db),
  ])

  if (fabricsRes.error) wrapErpDbError(fabricsRes.error, 'Gagal memuat stok kain')
  if (vendorsRes.error) wrapErpDbError(vendorsRes.error, 'Gagal memuat vendor makloon')
  if (batchesRes.error) wrapErpDbError(batchesRes.error, 'Gagal memuat batch produksi')

  const restockLogsByRoll = new Map<string, FabricRestockLog[]>()
  for (const row of restockLogsRes.data || []) {
    const item: FabricRestockLog = {
      ...row,
      purchase_qty: Number(row.purchase_qty || 0),
      meters_per_kg: row.meters_per_kg != null ? Number(row.meters_per_kg) : null,
      meters_added: Number(row.meters_added || 0),
      total_cost: Number(row.total_cost || 0),
      cost_per_meter: Number(row.cost_per_meter || 0),
    }
    const list = restockLogsByRoll.get(item.fabric_roll_id) || []
    list.push(item)
    restockLogsByRoll.set(item.fabric_roll_id, list)
  }

  const fabrics: FabricRoll[] = (fabricsRes.data || []).map((f) => ({
    ...f,
    purchase_qty: Number(f.purchase_qty || 0),
    meters_per_kg: f.meters_per_kg != null ? Number(f.meters_per_kg) : null,
    total_meters: Number(f.total_meters || 0),
    remaining_meters: Number(f.remaining_meters || 0),
    total_cost: Number(f.total_cost || 0),
    cost_per_meter: Number(f.cost_per_meter || 0),
    restock_logs: restockLogsByRoll.get(f.id) || [],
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
  input: z.input<typeof createFabricRollSchema>
): Promise<{ id: string; roll_code: string; merged: boolean; cost_per_meter: number; remaining_meters: number }> {
  const { user } = await requireAdmin()
  const parsed = createFabricRollSchema.parse(input)
  const db = getErpDb()

  const normType = parsed.fabric_type.trim().toLowerCase()
  const normColor = parsed.color_name.trim().toLowerCase()

  // Check if a master fabric card with the same (fabric_type + color_name) already exists -> auto-restock!
  const { data: allRolls } = await db
    .from('fabric_rolls')
    .select('id, roll_code, fabric_type, color_name')

  const existingMaster = (allRolls || []).find(
    (r) =>
      String(r.fabric_type || '').trim().toLowerCase() === normType &&
      String(r.color_name || '').trim().toLowerCase() === normColor
  )

  if (existingMaster) {
    const restocked = await restockFabricRollAction({
      fabric_roll_id: existingMaster.id,
      supplier_name: parsed.supplier_name,
      purchase_unit: parsed.purchase_unit,
      purchase_qty: parsed.purchase_qty,
      meters_per_kg: parsed.meters_per_kg,
      total_cost: parsed.total_cost,
      wallet_id: parsed.wallet_id,
      loan_id: parsed.loan_id,
      purchased_at: parsed.purchased_at,
      record_cashflow: parsed.record_cashflow,
      notes: parsed.notes,
    })
    return {
      id: existingMaster.id,
      roll_code: existingMaster.roll_code,
      merged: true,
      cost_per_meter: restocked.next_cost_per_meter,
      remaining_meters: restocked.next_remaining_meters,
    }
  }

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

  await db.from('fabric_restock_logs').insert({
    fabric_roll_id: data.id,
    supplier_name: parsed.supplier_name.trim(),
    purchase_unit: parsed.purchase_unit,
    purchase_qty: parsed.purchase_qty,
    meters_per_kg: parsed.purchase_unit === 'kg' ? parsed.meters_per_kg || 4.5 : null,
    meters_added: totalMeters,
    total_cost: Math.round(parsed.total_cost),
    cost_per_meter: costPerMeter,
    wallet_id: parsed.wallet_id || null,
    loan_id: parsed.loan_id || null,
    purchased_at: parsed.purchased_at,
    notes: parsed.notes?.trim() || 'Pembelian / saldo awal',
    created_by: user.id,
  })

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
      description: `Beli Kain ${parsed.fabric_type.trim()} (${parsed.color_name.trim()}) ${parsed.purchase_qty} ${parsed.purchase_unit} = ${totalMeters}m [${rollCode}]`,
      created_by: user.id,
    })
    await recalculateWalletBalances(db)
  }

  return {
    ...data,
    merged: false,
    cost_per_meter: costPerMeter,
    remaining_meters: totalMeters,
  }
}

const restockFabricRollSchema = z.object({
  fabric_roll_id: z.string().uuid(),
  supplier_name: z.string().min(1),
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

export async function restockFabricRollAction(
  input: z.input<typeof restockFabricRollSchema>
): Promise<{
  log_id: string
  meters_added: number
  next_remaining_meters: number
  next_cost_per_meter: number
}> {
  const { user } = await requireAdmin()
  const parsed = restockFabricRollSchema.parse(input)
  const db = getErpDb()

  const { data: roll, error: rErr } = await db
    .from('fabric_rolls')
    .select('*')
    .eq('id', parsed.fabric_roll_id)
    .single()
  if (rErr || !roll) wrapErpDbError(rErr, 'Master kain tidak ditemukan')

  const metersAdded = convertPurchaseToMeters(
    parsed.purchase_unit,
    parsed.purchase_qty,
    parsed.meters_per_kg
  )
  const calc = calculateRestockWeightedAverage({
    currentRemainingMeters: Number(roll.remaining_meters || 0),
    currentCostPerMeter: Number(roll.cost_per_meter || 0),
    addedMeters: metersAdded,
    addedTotalCost: parsed.total_cost,
  })

  const nextTotalMeters = Number((Number(roll.total_meters || 0) + metersAdded).toFixed(2))
  const nextTotalCost = Math.round(Number(roll.total_cost || 0) + Math.round(parsed.total_cost))

  const { data: logRow, error: lErr } = await db
    .from('fabric_restock_logs')
    .insert({
      fabric_roll_id: roll.id,
      supplier_name: parsed.supplier_name.trim(),
      purchase_unit: parsed.purchase_unit,
      purchase_qty: parsed.purchase_qty,
      meters_per_kg: parsed.purchase_unit === 'kg' ? parsed.meters_per_kg || 4.5 : null,
      meters_added: metersAdded,
      total_cost: Math.round(parsed.total_cost),
      cost_per_meter: calc.addedCostPerMeter,
      wallet_id: parsed.wallet_id || null,
      loan_id: parsed.loan_id || null,
      purchased_at: parsed.purchased_at,
      notes: parsed.notes?.trim() || 'Restock / Repeat Order',
      created_by: user.id,
    })
    .select('id')
    .single()
  if (lErr) wrapErpDbError(lErr, 'Gagal mencatat riwayat restock kain')

  const { error: uErr } = await db
    .from('fabric_rolls')
    .update({
      supplier_name: parsed.supplier_name.trim(),
      purchased_at: parsed.purchased_at,
      total_meters: nextTotalMeters,
      remaining_meters: calc.nextRemainingMeters,
      total_cost: nextTotalCost,
      cost_per_meter: calc.nextCostPerMeter,
      updated_at: new Date().toISOString(),
    })
    .eq('id', roll.id)
  if (uErr) wrapErpDbError(uErr, 'Gagal memperbarui stok master kain')

  if (parsed.record_cashflow && parsed.wallet_id && parsed.total_cost > 0) {
    await db.from('cashflow_entries').insert({
      entry_date: parsed.purchased_at,
      entry_type: 'out',
      wallet_id: parsed.wallet_id,
      category: 'Beli Kain / Bahan Baku',
      amount: Math.round(parsed.total_cost),
      loan_id: parsed.loan_id || null,
      loan_bucket: parsed.loan_id ? 'kain' : null,
      reference_type: 'fabric_restock',
      reference_id: logRow.id,
      description: `Restock Kain ${roll.fabric_type} (${roll.color_name}) +${parsed.purchase_qty} ${parsed.purchase_unit} = +${metersAdded}m [${roll.roll_code}]`,
      created_by: user.id,
    })
    await recalculateWalletBalances(db)
  }

  return {
    log_id: logRow.id,
    meters_added: metersAdded,
    next_remaining_meters: calc.nextRemainingMeters,
    next_cost_per_meter: calc.nextCostPerMeter,
  }
}

export async function deleteFabricRestockLogAction(logId: string): Promise<void> {
  await requireAdmin()
  const db = getErpDb()

  const { data: log, error: lErr } = await db
    .from('fabric_restock_logs')
    .select('*')
    .eq('id', logId)
    .single()
  if (lErr || !log) wrapErpDbError(lErr, 'Riwayat restock tidak ditemukan')

  const { data: roll, error: rErr } = await db
    .from('fabric_rolls')
    .select('id, remaining_meters, total_meters, total_cost')
    .eq('id', log.fabric_roll_id)
    .single()
  if (rErr || !roll) wrapErpDbError(rErr, 'Master kain tidak ditemukan')

  const metersToRemove = Number(log.meters_added || 0)
  const currentRem = Number(roll.remaining_meters || 0)
  if (currentRem + 0.001 < metersToRemove) {
    throw new Error(
      `Tidak dapat membatalkan restock (+${metersToRemove}m) karena sisa kain saat ini hanya ${currentRem}m (sebagian sudah terpakai di produksi).`
    )
  }

  const nextRem = Math.max(0, Number((currentRem - metersToRemove).toFixed(2)))
  const nextTotal = Math.max(0, Number((Number(roll.total_meters || 0) - metersToRemove).toFixed(2)))
  const nextCost = Math.max(0, Math.round(Number(roll.total_cost || 0) - Number(log.total_cost || 0)))

  await db
    .from('fabric_rolls')
    .update({
      remaining_meters: nextRem,
      total_meters: nextTotal,
      total_cost: nextCost,
      updated_at: new Date().toISOString(),
    })
    .eq('id', roll.id)

  await db
    .from('cashflow_entries')
    .delete()
    .eq('reference_type', 'fabric_restock')
    .eq('reference_id', logId)

  const { error: dErr } = await db.from('fabric_restock_logs').delete().eq('id', logId)
  if (dErr) wrapErpDbError(dErr, 'Gagal menghapus riwayat restock')

  await recalculateWalletBalances(db)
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

const updateFabricRollSchema = z.object({
  id: z.string().uuid(),
  mode: z.enum(['purchase_data', 'remaining_only']).default('purchase_data'),
  supplier_name: z.string().min(1).optional(),
  fabric_type: z.string().min(1).optional(),
  color_name: z.string().min(1).optional(),
  purchased_at: z.string().min(8).optional(),
  purchase_unit: z.enum(['meter', 'yard', 'kg']).optional(),
  purchase_qty: z.number().positive().optional(),
  meters_per_kg: z.number().positive().nullable().optional(),
  total_cost: z.number().nonnegative().optional(),
  wallet_id: z.string().uuid().nullable().optional(),
  loan_id: z.string().uuid().nullable().optional(),
  remaining_meters_override: z.number().nonnegative().optional(),
  sync_cashflow: z.boolean().default(true),
  notes: z.string().nullable().optional(),
})

export async function updateFabricRollAction(
  input: z.input<typeof updateFabricRollSchema>
): Promise<{ id: string; total_meters: number; remaining_meters: number; cost_per_meter: number }> {
  await requireAdmin()
  const parsed = updateFabricRollSchema.parse(input)
  const db = getErpDb()

  const { data: existing, error: fetchErr } = await db
    .from('fabric_rolls')
    .select('*')
    .eq('id', parsed.id)
    .single()
  if (fetchErr || !existing) wrapErpDbError(fetchErr, 'Roll kain tidak ditemukan')

  if (parsed.mode === 'remaining_only') {
    if (parsed.remaining_meters_override === undefined) {
      throw new Error('Masukkan sisa meter fisik yang baru')
    }
    const nextRem = Number(parsed.remaining_meters_override.toFixed(2))
    const { error: updErr } = await db
      .from('fabric_rolls')
      .update({
        remaining_meters: nextRem,
        ...(parsed.notes !== undefined ? { notes: parsed.notes?.trim() || null } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq('id', parsed.id)
    if (updErr) wrapErpDbError(updErr, 'Gagal mengoreksi sisa meter kain')

    return {
      id: parsed.id,
      total_meters: Number(existing.total_meters || 0),
      remaining_meters: nextRem,
      cost_per_meter: Number(existing.cost_per_meter || 0),
    }
  }

  const { data: usages, error: uErr } = await db
    .from('production_batch_fabrics')
    .select('meters_used, meters_returned')
    .eq('fabric_roll_id', parsed.id)
  if (uErr) wrapErpDbError(uErr, 'Gagal memeriksa pemakaian kain di batch produksi')

  const usedMeters = Number(
    (usages || [])
      .reduce(
        (acc, u) => acc + Math.max(0, Number(u.meters_used || 0) - Number(u.meters_returned || 0)),
        0
      )
      .toFixed(2)
  )

  const nextUnit = parsed.purchase_unit ?? (existing.purchase_unit as 'meter' | 'yard' | 'kg')
  const nextQty = parsed.purchase_qty ?? Number(existing.purchase_qty || 0)
  const nextMetersPerKg =
    nextUnit === 'kg'
      ? parsed.meters_per_kg ?? (existing.meters_per_kg != null ? Number(existing.meters_per_kg) : 4.5)
      : null
  const nextTotalMeters = convertPurchaseToMeters(nextUnit, nextQty, nextMetersPerKg)

  if (nextTotalMeters < usedMeters) {
    throw new Error(
      `Total kain baru (${nextTotalMeters}m) lebih kecil dari kain yang sudah terpakai di produksi (${usedMeters}m).`
    )
  }

  const nextRemaining = Number(Math.max(0, nextTotalMeters - usedMeters).toFixed(2))
  const nextTotalCost = Math.round(parsed.total_cost ?? Number(existing.total_cost || 0))
  const nextCostPerMeter = nextTotalMeters > 0 ? Math.round(nextTotalCost / nextTotalMeters) : 0
  const nextSupplier = parsed.supplier_name?.trim() || existing.supplier_name
  const nextFabricType = parsed.fabric_type?.trim() || existing.fabric_type
  const nextColor = parsed.color_name?.trim() || existing.color_name
  const nextPurchasedAt = parsed.purchased_at || existing.purchased_at
  const nextWalletId = parsed.wallet_id !== undefined ? parsed.wallet_id : existing.wallet_id
  const nextLoanId = parsed.loan_id !== undefined ? parsed.loan_id : existing.loan_id

  const { error: updErr } = await db
    .from('fabric_rolls')
    .update({
      supplier_name: nextSupplier,
      fabric_type: nextFabricType,
      color_name: nextColor,
      purchased_at: nextPurchasedAt,
      purchase_unit: nextUnit,
      purchase_qty: nextQty,
      meters_per_kg: nextMetersPerKg,
      total_meters: nextTotalMeters,
      remaining_meters: nextRemaining,
      total_cost: nextTotalCost,
      cost_per_meter: nextCostPerMeter,
      wallet_id: nextWalletId,
      loan_id: nextLoanId,
      notes: parsed.notes !== undefined ? parsed.notes?.trim() || null : existing.notes,
      updated_at: new Date().toISOString(),
    })
    .eq('id', parsed.id)
  if (updErr) wrapErpDbError(updErr, 'Gagal memperbarui data roll kain')

  if (parsed.sync_cashflow) {
    const { data: cfRow } = await db
      .from('cashflow_entries')
      .select('id, wallet_id')
      .eq('reference_type', 'fabric_roll')
      .eq('reference_id', parsed.id)
      .maybeSingle()

    if (cfRow) {
      await db
        .from('cashflow_entries')
        .update({
          entry_date: nextPurchasedAt,
          wallet_id: nextWalletId || cfRow.wallet_id,
          amount: nextTotalCost,
          loan_id: nextLoanId || null,
          loan_bucket: nextLoanId ? 'kain' : null,
          description: `Beli Kain ${nextFabricType} (${nextColor}) ${nextQty} ${nextUnit} = ${nextTotalMeters}m [${existing.roll_code}]`,
        })
        .eq('id', cfRow.id)
      await recalculateWalletBalances(db)
    }
  }

  return {
    id: parsed.id,
    total_meters: nextTotalMeters,
    remaining_meters: nextRemaining,
    cost_per_meter: nextCostPerMeter,
  }
}

export async function deleteFabricRollAction(rollId: string): Promise<void> {
  await requireAdmin()
  const db = getErpDb()

  const { count, error: cErr } = await db
    .from('production_batch_fabrics')
    .select('id', { count: 'exact', head: true })
    .eq('fabric_roll_id', rollId)
  if (cErr) wrapErpDbError(cErr, 'Gagal memeriksa relasi roll kain')
  if ((count || 0) > 0) {
    throw new Error(
      `Roll kain ini sudah dipakai di ${count} batch produksi. Hapus atau ubah batch produksi terkait terlebih dahulu.`
    )
  }

  const { data: rollLogs } = await db
    .from('fabric_restock_logs')
    .select('id')
    .eq('fabric_roll_id', rollId)
  const logIds = (rollLogs || []).map((l) => l.id)
  if (logIds.length > 0) {
    await db
      .from('cashflow_entries')
      .delete()
      .eq('reference_type', 'fabric_restock')
      .in('reference_id', logIds)
  }

  await db
    .from('cashflow_entries')
    .delete()
    .eq('reference_type', 'fabric_roll')
    .eq('reference_id', rollId)

  const { error: delErr } = await db.from('fabric_rolls').delete().eq('id', rollId)
  if (delErr) wrapErpDbError(delErr, 'Gagal menghapus roll kain')

  await recalculateWalletBalances(db)
}

const updateVendorSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
  phone: z.string().nullable().optional(),
  address: z.string().nullable().optional(),
  default_fee_per_pcs: z.number().nonnegative(),
  deposit_balance: z.number().nonnegative(),
  deposit_wallet_id: z.string().uuid().nullable().optional(),
  loan_id: z.string().uuid().nullable().optional(),
  record_deposit_diff_cashflow: z.boolean().default(false),
  is_active: z.boolean().optional(),
  notes: z.string().nullable().optional(),
})

export async function updateTailorVendorAction(
  input: z.input<typeof updateVendorSchema>
): Promise<{ id: string }> {
  const { user } = await requireAdmin()
  const parsed = updateVendorSchema.parse(input)
  const db = getErpDb()

  const { data: existing, error: fErr } = await db
    .from('tailor_vendors')
    .select('*')
    .eq('id', parsed.id)
    .single()
  if (fErr || !existing) wrapErpDbError(fErr, 'Vendor makloon tidak ditemukan')

  const nextDeposit = Math.round(parsed.deposit_balance)
  const depositDiff = nextDeposit - Number(existing.deposit_balance || 0)

  const { error: updErr } = await db
    .from('tailor_vendors')
    .update({
      name: parsed.name.trim(),
      phone: parsed.phone?.trim() || null,
      address: parsed.address?.trim() || null,
      default_fee_per_pcs: Math.round(parsed.default_fee_per_pcs),
      deposit_balance: nextDeposit,
      ...(parsed.is_active !== undefined ? { is_active: parsed.is_active } : {}),
      notes: parsed.notes?.trim() || null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', parsed.id)
  if (updErr) wrapErpDbError(updErr, 'Gagal memperbarui vendor makloon')

  if (parsed.record_deposit_diff_cashflow && parsed.deposit_wallet_id && depositDiff !== 0) {
    await db.from('cashflow_entries').insert({
      entry_date: getTodayWib(),
      entry_type: depositDiff > 0 ? 'out' : 'in',
      wallet_id: parsed.deposit_wallet_id,
      category: 'Deposit Makloon',
      amount: Math.abs(depositDiff),
      loan_id: parsed.loan_id || null,
      loan_bucket: depositDiff > 0 && parsed.loan_id ? 'deposit_makloon' : null,
      reference_type: 'tailor_vendor',
      reference_id: parsed.id,
      description:
        depositDiff > 0
          ? `Tambah Deposit Makloon: ${parsed.name.trim()}`
          : `Pengembalian Sebagian Deposit Makloon: ${parsed.name.trim()}`,
      created_by: user.id,
    })
    await recalculateWalletBalances(db)
  }

  return { id: parsed.id }
}

export async function deleteTailorVendorAction(
  vendorId: string
): Promise<{ archived: boolean }> {
  await requireAdmin()
  const db = getErpDb()

  const { count, error: cErr } = await db
    .from('production_batches')
    .select('id', { count: 'exact', head: true })
    .eq('vendor_id', vendorId)
  if (cErr) wrapErpDbError(cErr, 'Gagal memeriksa relasi vendor')

  if ((count || 0) > 0) {
    const { error: aErr } = await db
      .from('tailor_vendors')
      .update({ is_active: false, updated_at: new Date().toISOString() })
      .eq('id', vendorId)
    if (aErr) wrapErpDbError(aErr, 'Gagal menonaktifkan vendor')
    return { archived: true }
  }

  await db
    .from('cashflow_entries')
    .delete()
    .eq('reference_type', 'tailor_vendor')
    .eq('reference_id', vendorId)

  const { error: dErr } = await db.from('tailor_vendors').delete().eq('id', vendorId)
  if (dErr) wrapErpDbError(dErr, 'Gagal menghapus vendor')

  await recalculateWalletBalances(db)
  return { archived: false }
}

const updateBatchSchema = z.object({
  id: z.string().uuid(),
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
    .min(1)
    .optional(),
  items: z
    .array(
      z.object({
        id: z.string().uuid().optional(),
        variant_id: z.string().uuid(),
        consumption_m_per_pcs: z.number().positive(),
        qty_target: z.number().int().positive(),
        unit_tailoring_fee: z.number().nonnegative(),
      })
    )
    .min(1)
    .optional(),
})

export async function updateProductionBatchAction(
  input: z.infer<typeof updateBatchSchema>
): Promise<{ id: string }> {
  await requireAdmin()
  const parsed = updateBatchSchema.parse(input)
  const db = getErpDb()

  const { data: batch, error: bErr } = await db
    .from('production_batches')
    .select('*')
    .eq('id', parsed.id)
    .single()
  if (bErr || !batch) wrapErpDbError(bErr, 'Batch produksi tidak ditemukan')

  let nextTotalMeters = Number(batch.total_fabric_meters || 0)
  let nextTotalFabricCost = Number(batch.total_fabric_cost || 0)

  if (parsed.fabrics) {
    const { data: oldFabrics } = await db
      .from('production_batch_fabrics')
      .select('fabric_roll_id, meters_used')
      .eq('batch_id', parsed.id)

    const oldUsageMap = new Map<string, number>()
    for (const f of oldFabrics || []) {
      oldUsageMap.set(
        f.fabric_roll_id,
        (oldUsageMap.get(f.fabric_roll_id) || 0) + Number(f.meters_used || 0)
      )
    }

    const newUsageMap = new Map<string, number>()
    for (const f of parsed.fabrics) {
      newUsageMap.set(f.fabric_roll_id, (newUsageMap.get(f.fabric_roll_id) || 0) + f.meters_used)
    }

    const allRollIds = Array.from(new Set([...oldUsageMap.keys(), ...newUsageMap.keys()]))
    const { data: rolls, error: rErr } = await db
      .from('fabric_rolls')
      .select('id, remaining_meters, cost_per_meter, roll_code')
      .in('id', allRollIds)
    if (rErr) wrapErpDbError(rErr, 'Gagal memverifikasi stok kain')

    const rollMap = new Map((rolls || []).map((r) => [r.id, r]))

    for (const rollId of allRollIds) {
      const roll = rollMap.get(rollId)
      if (!roll) throw new Error('Roll kain tidak ditemukan')
      const oldU = oldUsageMap.get(rollId) || 0
      const newU = newUsageMap.get(rollId) || 0
      const available = Number(roll.remaining_meters || 0) + oldU
      if (newU > available + 0.001) {
        throw new Error(
          `Sisa kain ${roll.roll_code} tersedia ${available.toFixed(2)}m (kurang dari ${newU}m)`
        )
      }
    }

    for (const rollId of allRollIds) {
      const roll = rollMap.get(rollId)!
      const oldU = oldUsageMap.get(rollId) || 0
      const newU = newUsageMap.get(rollId) || 0
      if (Math.abs(newU - oldU) > 0.0001) {
        const nextRem = Math.max(
          0,
          Number((Number(roll.remaining_meters || 0) + oldU - newU).toFixed(2))
        )
        await db
          .from('fabric_rolls')
          .update({ remaining_meters: nextRem, updated_at: new Date().toISOString() })
          .eq('id', rollId)
      }
    }

    nextTotalMeters = 0
    nextTotalFabricCost = 0
    const newRows = parsed.fabrics.map((f) => {
      const roll = rollMap.get(f.fabric_roll_id)!
      const costAllocated = Math.round(f.meters_used * Number(roll.cost_per_meter || 0))
      nextTotalMeters += f.meters_used
      nextTotalFabricCost += costAllocated
      return {
        batch_id: parsed.id,
        fabric_roll_id: f.fabric_roll_id,
        meters_used: f.meters_used,
        cost_allocated: costAllocated,
      }
    })

    await db.from('production_batch_fabrics').delete().eq('batch_id', parsed.id)
    await db.from('production_batch_fabrics').insert(newRows)
  }

  let nextTailoringFeeTotal = Number(batch.tailoring_fee_total || 0)

  if (parsed.items) {
    const { data: existingItems } = await db
      .from('production_batch_items')
      .select('id, qty_synced_to_stock, qty_reject_synced_to_stock')
      .eq('batch_id', parsed.id)

    const existingMap = new Map((existingItems || []).map((it) => [it.id, it]))
    const keptIds = new Set(parsed.items.map((it) => it.id).filter(Boolean) as string[])

    for (const ex of existingItems || []) {
      if (!keptIds.has(ex.id)) {
        if (Number(ex.qty_synced_to_stock || 0) > 0 || Number(ex.qty_reject_synced_to_stock || 0) > 0) {
          throw new Error(
            'Item varian yang sudah disinkronkan ke stok tidak dapat dihapus. Batalkan/hapus batch jika ingin mengulang.'
          )
        }
        await db.from('production_batch_items').delete().eq('id', ex.id)
      }
    }

    for (const it of parsed.items) {
      if (it.id && existingMap.has(it.id)) {
        await db
          .from('production_batch_items')
          .update({
            variant_id: it.variant_id,
            consumption_m_per_pcs: it.consumption_m_per_pcs,
            qty_target: it.qty_target,
            unit_tailoring_fee: Math.round(it.unit_tailoring_fee),
            updated_at: new Date().toISOString(),
          })
          .eq('id', it.id)
      } else {
        await db.from('production_batch_items').insert({
          batch_id: parsed.id,
          variant_id: it.variant_id,
          consumption_m_per_pcs: it.consumption_m_per_pcs,
          qty_target: it.qty_target,
          unit_tailoring_fee: Math.round(it.unit_tailoring_fee),
        })
      }
    }

    if (!batch.is_paid && batch.status !== 'completed') {
      nextTailoringFeeTotal = parsed.items.reduce(
        (acc, it) => acc + Math.round(it.qty_target * it.unit_tailoring_fee),
        0
      )
    }
  }

  const { error: updErr } = await db
    .from('production_batches')
    .update({
      vendor_id: parsed.vendor_id,
      sent_at: parsed.sent_at,
      expected_done_at: parsed.expected_done_at || null,
      loan_id: parsed.loan_id || null,
      notes: parsed.notes?.trim() || null,
      total_fabric_meters: Number(nextTotalMeters.toFixed(2)),
      total_fabric_cost: nextTotalFabricCost,
      tailoring_fee_total: nextTailoringFeeTotal,
      updated_at: new Date().toISOString(),
    })
    .eq('id', parsed.id)
  if (updErr) wrapErpDbError(updErr, 'Gagal memperbarui batch produksi')

  return { id: parsed.id }
}

export async function deleteProductionBatchAction(batchId: string): Promise<void> {
  const { user } = await requireAdmin()
  const db = getErpDb()

  const { data: batch, error: bErr } = await db
    .from('production_batches')
    .select('id, batch_code')
    .eq('id', batchId)
    .single()
  if (bErr || !batch) wrapErpDbError(bErr, 'Batch produksi tidak ditemukan')

  const [{ data: bFabrics }, { data: bItems }] = await Promise.all([
    db.from('production_batch_fabrics').select('fabric_roll_id, meters_used').eq('batch_id', batchId),
    db
      .from('production_batch_items')
      .select('variant_id, qty_synced_to_stock, qty_reject_synced_to_stock')
      .eq('batch_id', batchId),
  ])

  for (const bf of bFabrics || []) {
    const used = Number(bf.meters_used || 0)
    if (used > 0) {
      const { data: roll } = await db
        .from('fabric_rolls')
        .select('remaining_meters')
        .eq('id', bf.fabric_roll_id)
        .maybeSingle()
      if (roll) {
        const nextRem = Number((Number(roll.remaining_meters || 0) + used).toFixed(2))
        await db
          .from('fabric_rolls')
          .update({ remaining_meters: nextRem, updated_at: new Date().toISOString() })
          .eq('id', bf.fabric_roll_id)
      }
    }
  }

  let anyGradeAReversed = false
  for (const bi of bItems || []) {
    const revGood = Number(bi.qty_synced_to_stock || 0)
    const revReject = Number(bi.qty_reject_synced_to_stock || 0)
    if (revGood > 0 || revReject > 0) {
      const { data: vRow } = await db
        .from('product_variants')
        .select('stock, stock_reject')
        .eq('id', bi.variant_id)
        .maybeSingle()
      if (vRow) {
        const qtyBefore = Number(vRow.stock || 0)
        const qtyAfter = Math.max(0, qtyBefore - revGood)
        const rejBefore = Number(vRow.stock_reject || 0)
        const rejAfter = Math.max(0, rejBefore - revReject)
        await db
          .from('product_variants')
          .update({
            ...(revGood > 0 ? { stock: qtyAfter } : {}),
            ...(revReject > 0 ? { stock_reject: rejAfter } : {}),
          })
          .eq('id', bi.variant_id)

        if (revGood > 0) {
          anyGradeAReversed = true
          await db.from('stock_mutations').insert({
            variant_id: bi.variant_id,
            type: 'adjustment',
            qty: -revGood,
            qty_before: qtyBefore,
            qty_after: qtyAfter,
            note: `Batal/Hapus Batch Produksi ${batch.batch_code} (-${revGood} pcs Grade A)`,
            created_by: user.id,
          })
        }
        if (revReject > 0) {
          await db.from('stock_mutations').insert({
            variant_id: bi.variant_id,
            type: 'adjustment',
            qty: -revReject,
            qty_before: rejBefore,
            qty_after: rejAfter,
            note: `Batal/Hapus Batch Produksi ${batch.batch_code} (-${revReject} pcs Reject Grade B)`,
            created_by: user.id,
          })
        }
      }
    }
  }

  if (anyGradeAReversed) {
    revalidateStorefrontStockCache()
  }

  await db
    .from('cashflow_entries')
    .delete()
    .eq('reference_type', 'production_batch')
    .eq('reference_id', batchId)

  await db.from('production_batch_fabrics').delete().eq('batch_id', batchId)
  await db.from('production_batch_items').delete().eq('batch_id', batchId)
  const { error: delErr } = await db.from('production_batches').delete().eq('id', batchId)
  if (delErr) wrapErpDbError(delErr, 'Gagal menghapus batch produksi')

  await recalculateWalletBalances(db)
}
