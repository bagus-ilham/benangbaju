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

export interface BalanceSheetSummary {
  total_cash: number
  total_fabric_value: number
  total_finished_goods_value: number
  total_vendor_deposits: number
  total_event_deposits: number
  total_assets: number
  total_loan_remaining: number
  net_equity: number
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
  qty_target: number
  qty_good: number
  qty_reject: number
  qty_synced_to_stock: number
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
  sku: string
  variant_name: string
  price: number
  stock: number
  hpp_cost: number
  fabric_consumption_m: number
  tailoring_cost: number
  accessories_cost: number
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

export type OfflineChannel = 'event' | 'whatsapp' | 'reject_sale' | 'offline_direct' | 'sample'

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
