'use server'

import { z } from 'zod'
import { requireAdmin } from '@/lib/auth-guard'
import {
  fetchErpVariants,
  getErpDb,
  recalculateWalletBalances,
  wrapErpDbError,
} from './server-db'
import type { CashflowEntry, FinanceOverviewData, InvestorLoan } from './types'

export async function getFinanceOverviewAction(): Promise<FinanceOverviewData> {
  await requireAdmin()
  const db = getErpDb()

  const wallets = await recalculateWalletBalances(db)
  const walletMap = new Map(wallets.map((w) => [w.id, w.name]))

  const [loansRes, recentEntriesRes, allAggEntriesRes, fabricsRes, vendorsRes, eventsRes, variants] =
    await Promise.all([
      db.from('investor_loans').select('*').order('created_at', { ascending: false }),
      db
        .from('cashflow_entries')
        .select('*')
        .order('entry_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(200),
      // Full lightweight query WITHOUT 200-row limit so Modal Ayah Rp100 Jt & totals never truncate!
      db
        .from('cashflow_entries')
        .select('entry_type, amount, loan_id, loan_bucket, category'),
      db.from('fabric_rolls').select('remaining_meters, cost_per_meter'),
      db.from('tailor_vendors').select('deposit_balance'),
      db.from('offline_events').select('deposit_amount, deposit_status'),
      fetchErpVariants(db),
    ])

  if (loansRes.error) wrapErpDbError(loansRes.error, 'Gagal memuat data pinjaman modal')
  if (recentEntriesRes.error) wrapErpDbError(recentEntriesRes.error, 'Gagal memuat mutasi kas')
  if (allAggEntriesRes.error) wrapErpDbError(allAggEntriesRes.error, 'Gagal menghitung rekap kas')

  const entries: CashflowEntry[] = (recentEntriesRes.data || []).map((e) => ({
    ...e,
    amount: Number(e.amount || 0),
    wallet_name: walletMap.get(e.wallet_id) || '-',
    target_wallet_name: e.target_wallet_id ? walletMap.get(e.target_wallet_id) || '-' : null,
  }))

  const loanBucketUsage: Record<string, number> = {}
  const loanRepaidMap: Record<string, number> = {}
  let totalIn = 0
  let totalOut = 0

  for (const e of allAggEntriesRes.data || []) {
    const amt = Number(e.amount || 0)
    if (e.entry_type === 'in') totalIn += amt
    if (e.entry_type === 'out') {
      totalOut += amt
      if (e.loan_bucket) {
        loanBucketUsage[e.loan_bucket] = (loanBucketUsage[e.loan_bucket] || 0) + amt
      }
      if (e.loan_id && e.category === 'Pelunasan Pinjaman Ayah') {
        loanRepaidMap[e.loan_id] = (loanRepaidMap[e.loan_id] || 0) + amt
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

async function syncInvestorLoanRepaid(loanId: string) {
  const db = getErpDb()
  const { data: repRows } = await db
    .from('cashflow_entries')
    .select('amount')
    .eq('loan_id', loanId)
    .eq('entry_type', 'out')
    .eq('category', 'Pelunasan Pinjaman Ayah')
  const repaidSum = (repRows || []).reduce((acc, r) => acc + Number(r.amount || 0), 0)
  await db
    .from('investor_loans')
    .update({ repaid_amount: repaidSum, updated_at: new Date().toISOString() })
    .eq('id', loanId)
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
  if (error) wrapErpDbError(error, 'Gagal menyimpan transaksi kas')

  if (parsed.entry_type === 'out' && parsed.loan_id && parsed.category === 'Pelunasan Pinjaman Ayah') {
    await syncInvestorLoanRepaid(parsed.loan_id)
  }

  await recalculateWalletBalances(db)
  return { id: data.id }
}

export async function deleteCashflowEntryAction(entryId: string): Promise<void> {
  await requireAdmin()
  const db = getErpDb()

  // Inspect before deleting so related loan repayment or production batch payment stays synced
  const { data: existing } = await db
    .from('cashflow_entries')
    .select('loan_id, category, reference_type, reference_id')
    .eq('id', entryId)
    .maybeSingle()

  const { error } = await db.from('cashflow_entries').delete().eq('id', entryId)
  if (error) wrapErpDbError(error, 'Gagal menghapus transaksi kas')

  if (existing?.loan_id && existing.category === 'Pelunasan Pinjaman Ayah') {
    await syncInvestorLoanRepaid(existing.loan_id)
  }
  if (existing?.reference_type === 'production_batch' && existing.reference_id) {
    await db
      .from('production_batches')
      .update({
        is_paid: false,
        paid_at: null,
        payment_wallet_id: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', existing.reference_id)
  }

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
  if (error) wrapErpDbError(error, 'Gagal memperbarui saldo awal dompet')
  await recalculateWalletBalances(db)
}
