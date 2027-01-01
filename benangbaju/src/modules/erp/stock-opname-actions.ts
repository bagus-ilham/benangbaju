'use server'

import { z } from 'zod'
import { requireAdmin } from '@/lib/auth-guard'
import {
  BUCKET_COLUMN_MAP,
  fetchErpVariants,
  getErpDb,
  notifyRestockIfRecovered,
  revalidateStorefrontStockCache,
  wrapErpDbError,
} from './server-db'
import { generateCode, STOCK_BUCKET_LABELS } from './utils'
import type { StockOpnameOverviewData } from './types'

export async function getStockOpnameDataAction(): Promise<StockOpnameOverviewData> {
  await requireAdmin()
  const db = getErpDb()
  const [variants, histRes] = await Promise.all([
    fetchErpVariants(db),
    db.from('stock_opnames').select('*').order('created_at', { ascending: false }).limit(100),
  ])
  if (histRes.error) wrapErpDbError(histRes.error, 'Gagal memuat riwayat Stock Opname')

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
        exclude_from_asset: z.boolean().optional(),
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
    const isExcluded = Boolean(it.exclude_from_asset)
    const diff = it.physical_stock - it.system_stock
    const diffVal = isExcluded ? 0 : Math.round(diff * it.unit_hpp)
    if (!isExcluded) {
      totalPhysical += it.physical_stock
      totalDiffQty += diff
      totalAssetValue += Math.round(it.physical_stock * it.unit_hpp)
      totalDiffValue += diffVal
    }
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
      exclude_from_asset: isExcluded,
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
  if (oErr) wrapErpDbError(oErr, 'Gagal menyimpan Stock Opname')

  await db
    .from('stock_opname_items')
    .insert(
      itemRows.map((r) => ({
        opname_id: opname.id,
        variant_id: r.variant_id,
        sku: r.sku,
        product_name: r.product_name,
        variant_name: r.variant_name,
        system_stock: r.system_stock,
        physical_stock: r.physical_stock,
        physical_reject: r.physical_reject,
        physical_sample: r.physical_sample,
        physical_display: r.physical_display,
        diff_qty: r.diff_qty,
        unit_hpp: r.unit_hpp,
        diff_value: r.diff_value,
      }))
    )

  let anyGradeAChanged = false
  for (const r of itemRows) {
    await db
      .from('product_variants')
      .update({
        stock: r.physical_stock,
        stock_reject: r.physical_reject,
        stock_sample: r.physical_sample,
        stock_display: r.physical_display,
        hpp_cost: r.unit_hpp,
        exclude_from_asset: r.exclude_from_asset,
      })
      .eq('id', r.variant_id)

    if (r.diff_qty !== 0) {
      anyGradeAChanged = true
      await db.from('stock_mutations').insert({
        variant_id: r.variant_id,
        type: 'adjustment',
        qty: r.diff_qty,
        qty_before: r.system_stock,
        qty_after: r.physical_stock,
        note: `Stock Opname ${opnameCode} (Grade A: ${r.physical_stock}, Reject: ${r.physical_reject}, Sample: ${r.physical_sample}, Display: ${r.physical_display})`,
        created_by: user.id,
      })
      await notifyRestockIfRecovered(r.variant_id, r.system_stock, r.physical_stock)
    }
  }

  if (anyGradeAChanged) {
    revalidateStorefrontStockCache()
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
  if (vErr || !vRow) wrapErpDbError(vErr, 'Varian tidak ditemukan')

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
  if (uErr) wrapErpDbError(uErr, 'Gagal memindahkan stok antar ember')

  const touchesGradeA = parsed.from_bucket === 'grade_a' || parsed.to_bucket === 'grade_a'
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

  if (touchesGradeA) {
    revalidateStorefrontStockCache()
    if (parsed.to_bucket === 'grade_a') {
      await notifyRestockIfRecovered(parsed.variant_id, toBefore, toAfter)
    }
  }

  return { variant_id: parsed.variant_id, qty: parsed.qty }
}

export interface StockOpnameItemDetail {
  id: string
  variant_id: string
  sku: string
  product_name: string
  variant_name: string
  system_stock: number
  physical_stock: number
  physical_reject: number
  physical_sample: number
  physical_display: number
  diff_qty: number
  unit_hpp: number
  diff_value: number
}

export async function getStockOpnameItemsAction(opnameId: string): Promise<StockOpnameItemDetail[]> {
  await requireAdmin()
  const db = getErpDb()
  const { data, error } = await db
    .from('stock_opname_items')
    .select('*')
    .eq('opname_id', opnameId)
    .order('sku', { ascending: true })
  if (error) wrapErpDbError(error, 'Gagal memuat rincian item Stock Opname')
  return (data || []).map((r) => ({
    id: r.id,
    variant_id: r.variant_id,
    sku: r.sku,
    product_name: r.product_name,
    variant_name: r.variant_name,
    system_stock: Number(r.system_stock || 0),
    physical_stock: Number(r.physical_stock || 0),
    physical_reject: Number(r.physical_reject || 0),
    physical_sample: Number(r.physical_sample || 0),
    physical_display: Number(r.physical_display || 0),
    diff_qty: Number(r.diff_qty || 0),
    unit_hpp: Number(r.unit_hpp || 0),
    diff_value: Number(r.diff_value || 0),
  }))
}

export async function updateStockOpnameAction(input: {
  id: string
  counted_at: string
  notes?: string | null
}): Promise<void> {
  await requireAdmin()
  const db = getErpDb()
  const { error } = await db
    .from('stock_opnames')
    .update({
      counted_at: input.counted_at,
      notes: input.notes?.trim() || null,
    })
    .eq('id', input.id)
  if (error) wrapErpDbError(error, 'Gagal memperbarui catatan Stock Opname')
}

export async function deleteStockOpnameAction(opnameId: string): Promise<void> {
  await requireAdmin()
  const db = getErpDb()
  await db.from('stock_opname_items').delete().eq('opname_id', opnameId)
  const { error } = await db.from('stock_opnames').delete().eq('id', opnameId)
  if (error) wrapErpDbError(error, 'Gagal menghapus riwayat Stock Opname')
}
