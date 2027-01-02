export type WalletType = 'reserve' | 'operational' | 'cash' | 'marketplace'

export interface CashWallet {
  id: string
  code: string
  name: string
  wallet_type: WalletType
  initial_balance: number
  current_balance: number
  description: string | null
  is_active: boolean
  sort_order: number
}

export interface LoanAllocationItem {
  key: string
  label: string
  budget: number
}

export interface InvestorLoan {
  id: string
  code: string
  lender_name: string
  principal_amount: number
  disbursed_amount: number
  repaid_amount: number
  interest_rate: number
  target_wallet_code: string | null
  allocations: LoanAllocationItem[]
  status: 'planned' | 'active' | 'repaid'
  disbursed_at: string | null
  notes: string | null
}

export type CashflowEntryType = 'in' | 'out' | 'transfer'

export interface CashflowEntry {
  id: string
  entry_date: string
  entry_type: CashflowEntryType
  wallet_id: string
  target_wallet_id: string | null
  category: string
  amount: number
  loan_id: string | null
  loan_bucket: string | null
  reference_type: string | null
  reference_id: string | null
  description: string
  notes: string | null
  created_at: string
  wallet_name?: string
  target_wallet_name?: string | null
}

export type StockBucket = 'grade_a' | 'reject' | 'sample' | 'display'

export interface BalanceSheetSummary {
  total_cash: number
  total_fabric_value: number
  total_finished_goods_value: number
  total_vendor_deposits: number
  total_event_deposits: number
  total_assets: number
  total_loan_remaining: number
  total_loan_plafon: number
  net_equity: number
  // Separate pcs info (non-asset buckets valued at Rp0 in Balance Sheet)
  total_grade_a_pcs: number
  total_excluded_virtual_pcs: number
  total_reject_pcs: number
  total_sample_pcs: number
  total_display_pcs: number
}

export interface FinanceOverviewData {
  wallets: CashWallet[]
  loans: InvestorLoan[]
  loanBucketUsage: Record<string, number>
  entries: CashflowEntry[]
  balanceSheet: BalanceSheetSummary
  monthlyTotals: {
    totalIn: number
    totalOut: number
    netCashflow: number
  }
}

export type FabricPurchaseUnit = 'meter' | 'yard' | 'kg'

export interface FabricRestockLog {
  id: string
  fabric_roll_id: string
  supplier_name: string
  purchase_unit: FabricPurchaseUnit
  purchase_qty: number
  meters_per_kg: number | null
  meters_added: number
  total_cost: number
  cost_per_meter: number
  wallet_id: string | null
  loan_id: string | null
  purchased_at: string
  notes: string | null
  created_at: string
}

export interface FabricRoll {
  id: string
  roll_code: string
  supplier_name: string
  fabric_type: string
  color_name: string
  purchase_unit: FabricPurchaseUnit
  purchase_qty: number
  meters_per_kg: number | null
  total_meters: number
  remaining_meters: number
  total_cost: number
  cost_per_meter: number
  wallet_id: string | null
  loan_id: string | null
  purchased_at: string
  notes: string | null
  restock_logs?: FabricRestockLog[]
}

export interface TailorVendor {
  id: string
  name: string
  phone: string | null
  address: string | null
  deposit_balance: number
  default_fee_per_pcs: number
  notes: string | null
  is_active: boolean
}

export type BatchStatus = 'planned' | 'cutting' | 'sewing' | 'qc' | 'completed' | 'cancelled'

export interface ProductionBatchFabric {
  id: string
  batch_id: string
  fabric_roll_id: string
  meters_used: number
  meters_returned: number
  cost_allocated: number
  roll_label?: string
}

export interface ProductionBatchItem {
  id: string
  batch_id: string
  variant_id: string
  consumption_m_per_pcs: number
  unit_tailoring_fee: number
  qty_target: number
  qty_good: number
  qty_reject: number
  qty_synced_to_stock: number
  qty_reject_synced_to_stock?: number
  hpp_actual_per_pcs: number
  sku?: string
  product_name?: string
  variant_name?: string
}

export interface ProductionBatch {
  id: string
  batch_code: string
  vendor_id: string
  vendor_name?: string
  status: BatchStatus
  sent_at: string
  expected_done_at: string | null
  completed_at: string | null
  total_fabric_meters: number
  total_fabric_cost: number
  tailoring_fee_total: number
  accessories_fee_total: number
  is_paid: boolean
  payment_wallet_id: string | null
  paid_at: string | null
  loan_id: string | null
  notes: string | null
  fabrics: ProductionBatchFabric[]
  items: ProductionBatchItem[]
}

export interface ErpVariantOption {
  id: string
  product_id: string
  product_name: string
  product_slug?: string
  sku: string
  variant_name: string
  price: number
  stock: number
  stock_my: number
  stock_reject: number
  stock_sample: number
  stock_display: number
  hpp_cost: number
  fabric_consumption_m: number
  tailoring_cost: number
  accessories_cost: number
  exclude_from_asset: boolean
  is_active: boolean
}

export interface ProductionOverviewData {
  fabrics: FabricRoll[]
  vendors: TailorVendor[]
  batches: ProductionBatch[]
  variants: ErpVariantOption[]
  wallets: CashWallet[]
  loans: InvestorLoan[]
}

export interface StockOpnameRecord {
  id: string
  opname_code: string
  counted_at: string
  status: 'draft' | 'finalized'
  total_variants: number
  total_physical_qty: number
  total_diff_qty: number
  total_asset_value: number
  total_diff_value: number
  notes: string | null
  created_at: string
}

export interface StockOpnameOverviewData {
  variants: ErpVariantOption[]
  history: StockOpnameRecord[]
}

export type OfflineChannel =
  | 'shopee_manual'
  | 'tiktok_manual'
  | 'event'
  | 'whatsapp'
  | 'reject_sale'
  | 'display_sale'
  | 'offline_direct'
  | 'sample'

export interface OfflineEvent {
  id: string
  name: string
  location: string | null
  start_date: string
  end_date: string | null
  booth_rent_cost: number
  deposit_amount: number
  deposit_status: 'none' | 'held' | 'returned'
  deposit_wallet_id: string | null
  deposit_returned_wallet_id: string | null
  deposit_returned_at: string | null
  sharing_revenue_pct: number
  qris_fee_pct: number
  other_cost: number
  status: 'upcoming' | 'active' | 'completed'
  notes: string | null
  // Computed aggregates
  total_gross_sales?: number
  total_sharing_fee?: number
  total_qris_fee?: number
  total_net_sales?: number
  total_hpp?: number
  net_event_profit?: number
  sale_count?: number
}

export interface OfflineSaleItem {
  id: string
  sale_id: string
  variant_id: string
  sku: string
  product_name: string
  variant_name: string
  qty: number
  unit_price: number
  unit_hpp: number
  subtotal: number
}

export interface OfflineSale {
  id: string
  sale_code: string
  sale_date: string
  channel: OfflineChannel
  stock_bucket?: StockBucket
  record_cashflow?: boolean
  event_id: string | null
  event_name?: string | null
  wallet_id: string | null
  wallet_name?: string | null
  customer_name: string | null
  gross_amount: number
  discount_amount: number
  sharing_fee_pct: number
  sharing_fee_amount: number
  qris_fee_pct: number
  qris_fee_amount: number
  net_amount: number
  total_hpp: number
  notes: string | null
  items: OfflineSaleItem[]
}

export interface OfflineOverviewData {
  events: OfflineEvent[]
  sales: OfflineSale[]
  variants: ErpVariantOption[]
  wallets: CashWallet[]
}

// ============================================================================
// PHASE 2: P&L 2025-2027, ADS/OPEX, DM KPI ROADMAP & RETURN/LOSS LOGS
// ============================================================================

export type PnlChannel = 'shopee' | 'tiktok' | 'website' | 'offline' | 'historical_combined'

export interface MonthlyPnlChannelRecord {
  id: string
  period_ym: string
  channel: PnlChannel
  qty_sold: number
  qty_refund: number
  gross_revenue: number
  marketplace_fee: number
  net_payout: number
  hpp_total: number
  source: 'seed_2025_2026' | 'csv_import' | 'manual' | 'api_sync'
  file_name: string | null
  notes: string | null
}

export interface MonthlyAdsOpexRecord {
  id: string
  period_ym: string
  shopee_ads: number
  meta_ads_regular: number
  meta_ads_cpas: number
  tiktok_gmv_ads: number
  kol_external_ads: number
  sample_affiliate_cost: number
  salaries_bonus: number
  asset_capex: number
  utilities_internet: number
  packaging_extra: number
  content_software: number
  event_transport: number
  tax_other: number
  shrinkage_override: number
  notes: string | null
}

export interface ConsolidatedMonthlyPnl {
  period_ym: string
  year: number
  month: number
  qty_sold: number
  qty_refund: number
  gross_revenue: number
  marketplace_fee: number
  take_rate_pct: number
  net_payout: number
  hpp_total: number
  product_profit: number
  product_margin_pct: number
  total_ads: number
  blended_roas: number
  total_opex: number
  net_profit_before_shrinkage: number
  shrinkage_loss: number
  real_net_profit: number
  channels: {
    shopee: number
    tiktok: number
    website: number
    offline: number
  }
  ads_opex: MonthlyAdsOpexRecord | null
}

export interface YearlyPnlSummary {
  year: number
  qty_sold: number
  qty_refund: number
  gross_revenue: number
  marketplace_fee: number
  take_rate_pct: number
  net_payout: number
  hpp_total: number
  product_profit: number
  product_margin_pct: number
  total_ads: number
  blended_roas: number
  total_opex: number
  shrinkage_loss: number
  real_net_profit: number
}

export interface DmMonthlyTarget {
  id: string
  period_ym: string
  phase_label: string
  target_omzet_total: number
  target_omzet_ads_only: number
  budget_ads_total: number
  budget_shopee_ads: number
  budget_tiktok_ads: number
  budget_meta_ads: number
  budget_sample_affiliate: number
  target_video_count: number
  actual_video_count: number
  target_live_hours: number
  actual_live_hours: number
  target_ig_posts: number
  actual_ig_posts: number
  target_affiliates_active: number
  actual_affiliates_active: number
  notes: string | null
}

export type ReturnLossChannel = 'shopee' | 'tiktok' | 'website' | 'offline'
export type ReturnLossType =
  | 'good_restock'
  | 'damaged_return'
  | 'swapped_return'
  | 'lost_in_transit'
  | 'rts_overdue'
export type ReturnClaimStatus = 'open' | 'claimed' | 'reimbursed' | 'written_off'

export interface ReturnLossLog {
  id: string
  log_date: string
  period_ym: string
  channel: ReturnLossChannel
  loss_type: ReturnLossType
  variant_id?: string | null
  restock_bucket?: 'none' | 'grade_a' | 'reject'
  order_number: string | null
  tracking_number: string | null
  sku: string | null
  product_name: string
  qty: number
  hpp_loss: number
  claim_status: ReturnClaimStatus
  reimbursed_amount: number
  evidence_url: string | null
  notes: string | null
  created_at: string
}

export interface PnlDashboardData {
  monthlyRows: ConsolidatedMonthlyPnl[]
  yearlySummaries: YearlyPnlSummary[]
  channelRecords: MonthlyPnlChannelRecord[]
  dmTargets: DmMonthlyTarget[]
  returnLogs: ReturnLossLog[]
}
