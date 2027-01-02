import type { FabricPurchaseUnit, OfflineChannel, StockBucket } from './types'

export const STOCK_BUCKET_LABELS: Record<StockBucket, string> = {
  grade_a: 'Jualan (Grade A)',
  reject: 'Reject (Grade B)',
  sample: 'Sample / Foto',
  display: 'Display / Live',
}

/**
 * Default source stock bucket for each offline channel.
 */
export function getDefaultStockBucketForChannel(channel: OfflineChannel): StockBucket {
  if (channel === 'reject_sale') return 'reject'
  if (channel === 'display_sale') return 'display'
  if (channel === 'sample') return 'sample'
  return 'grade_a'
}

/**
 * Whether a sale channel settles via marketplace escrow payout rather than immediate cash.
 */
export function isMarketplaceEscrowChannel(channel: OfflineChannel): boolean {
  return channel === 'shopee_manual' || channel === 'tiktok_manual'
}

/**
 * Returns today's date string (YYYY-MM-DD) strictly in Asia/Jakarta (WIB, UTC+7)
 * so midnight-07:00 WIB transactions never roll back to yesterday's UTC date!
 */
export function getTodayWib(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

export function getCurrentMonthWib(date: Date = new Date()): string {
  return getTodayWib(date).slice(0, 7)
}

/**
 * Computes fair per-item HPP across a multi-SKU production batch where different models
 * have different fabric consumption (m/pcs) AND different unit tailoring fees (Rp/pcs)!
 */
export function calculateBatchItemHpps(params: {
  totalFabricCost: number
  accessoriesFeeTotal: number
  items: Array<{
    id: string
    qty_good: number
    consumption_m_per_pcs: number
    unit_tailoring_fee: number
  }>
}): Record<string, number> {
  const totalGood = params.items.reduce((a, i) => a + Math.max(0, i.qty_good), 0)
  const totalWeightedMeters = params.items.reduce(
    (a, i) => a + Math.max(0, i.qty_good) * Math.max(0.1, i.consumption_m_per_pcs || 1.5),
    0
  )
  const accPerPcs = totalGood > 0 ? params.accessoriesFeeTotal / totalGood : 0

  const result: Record<string, number> = {}
  for (const it of params.items) {
    if (it.qty_good <= 0 || totalGood <= 0) {
      result[it.id] = 0
      continue
    }
    const fabricSharePerPcs =
      totalWeightedMeters > 0
        ? (params.totalFabricCost / totalWeightedMeters) * Math.max(0.1, it.consumption_m_per_pcs || 1.5)
        : 0
    result[it.id] = Math.round(fabricSharePerPcs + Math.max(0, it.unit_tailoring_fee) + accPerPcs)
  }
  return result
}

/**
 * Browser helper to export 2D string rows as a UTF-8 BOM CSV file.
 */
export function downloadCsvFile(filename: string, rows: string[][]): void {
  if (typeof window === 'undefined') return
  const csv = rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export const YARD_TO_METER = 0.9144
export const DEFAULT_METERS_PER_KG = 4.5

/**
 * Converts mixed fabric purchase quantities (Meter, Yard, Kg) into standardized meters.
 */
export function convertPurchaseToMeters(
  unit: FabricPurchaseUnit,
  qty: number,
  metersPerKg?: number | null
): number {
  const safeQty = Math.max(0, Number(qty) || 0)
  if (unit === 'meter') return Number(safeQty.toFixed(2))
  if (unit === 'yard') return Number((safeQty * YARD_TO_METER).toFixed(2))
  const ratio = metersPerKg && metersPerKg > 0 ? metersPerKg : DEFAULT_METERS_PER_KG
  return Number((safeQty * ratio).toFixed(2))
}

/**
 * Computes weighted-average cost per meter and new remaining meters when restocking an existing fabric.
 */
export function calculateRestockWeightedAverage(params: {
  currentRemainingMeters: number
  currentCostPerMeter: number
  addedMeters: number
  addedTotalCost: number
}): { nextRemainingMeters: number; nextCostPerMeter: number; addedCostPerMeter: number } {
  const curRem = Math.max(0, Number(params.currentRemainingMeters) || 0)
  const curCpm = Math.max(0, Number(params.currentCostPerMeter) || 0)
  const addM = Math.max(0, Number(params.addedMeters) || 0)
  const addCost = Math.max(0, Math.round(Number(params.addedTotalCost) || 0))

  const nextRemainingMeters = Number((curRem + addM).toFixed(2))
  const addedCostPerMeter = addM > 0 ? Math.round(addCost / addM) : 0

  if (nextRemainingMeters <= 0) {
    return { nextRemainingMeters: 0, nextCostPerMeter: curCpm, addedCostPerMeter }
  }

  // If addedTotalCost is 0 (e.g. existing stock without known price) and we already have a cost/m, preserve existing cost/m
  if (addCost === 0 && curCpm > 0 && curRem === 0) {
    return { nextRemainingMeters, nextCostPerMeter: curCpm, addedCostPerMeter: 0 }
  }

  const totalValue = curRem * curCpm + addCost
  const nextCostPerMeter = Math.round(totalValue / nextRemainingMeters)
  return { nextRemainingMeters, nextCostPerMeter, addedCostPerMeter }
}

/**
 * Estimates expected garment pcs from available meters and per-pcs consumption.
 */
export function calculateExpectedPcs(totalMeters: number, consumptionPerPcs: number): number {
  if (totalMeters <= 0 || consumptionPerPcs <= 0) return 0
  return Math.floor(totalMeters / consumptionPerPcs)
}

/**
 * Calculates gross, sharing revenue fee, QRIS fee, net cash received, and profit for offline/event sales.
 */
export function calculateOfflineSaleBreakdown(input: {
  grossAmount: number
  discountAmount: number
  sharingFeePct: number
  qrisFeePct: number
  totalHpp: number
}) {
  const gross = Math.max(0, Math.round(input.grossAmount || 0))
  const discount = Math.max(0, Math.min(gross, Math.round(input.discountAmount || 0)))
  const afterDiscount = gross - discount
  const sharingFeeAmount = Math.round(afterDiscount * (Math.max(0, input.sharingFeePct || 0) / 100))
  const qrisFeeAmount = Math.round(afterDiscount * (Math.max(0, input.qrisFeePct || 0) / 100))
  const netAmount = Math.max(0, afterDiscount - sharingFeeAmount - qrisFeeAmount)
  const totalHpp = Math.max(0, Math.round(input.totalHpp || 0))
  const estimatedProfit = netAmount - totalHpp

  return {
    grossAmount: gross,
    discountAmount: discount,
    afterDiscount,
    sharingFeeAmount,
    qrisFeeAmount,
    netAmount,
    totalHpp,
    estimatedProfit,
  }
}

export function formatIdr(amount: number): string {
  const n = Math.round(Number(amount) || 0)
  const sign = n < 0 ? '-' : ''
  return `${sign}Rp${Math.abs(n).toLocaleString('id-ID')}`
}

export function generateCode(prefix: string): string {
  const now = new Date()
  const y = String(now.getFullYear()).slice(-2)
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  const rand = Math.floor(1000 + Math.random() * 9000)
  return `${prefix}-${y}${m}${d}-${rand}`
}

export const CASHFLOW_CATEGORIES = {
  in: [
    'Modal Pinjaman Ayah',
    'Payout Shopee',
    'Payout TikTok Shop',
    'Penjualan Website',
    'Penjualan Offline / Bazar',
    'Penjualan WA / Rijek',
    'Deposit Event Kembali',
    'Kompensasi Logistik',
    'Pemasukan Lainnya',
  ],
  out: [
    'Beli Kain / Bahan Baku',
    'Biaya Makloon / Jahit',
    'Deposit Makloon',
    'Aksesoris, Label & Packing',
    'Produksi Konten',
    'Shopee Ads',
    'TikTok Ads / GMV Max',
    'Meta Ads / CPAS',
    'Sample Affiliate',
    'Gaji & Bonus Tim',
    'Listrik, Air & Internet',
    'Sewa Booth Event',
    'Deposit Awal Event',
    'Transport & Operasional Event',
    'Pelunasan Pinjaman Ayah',
    'Pengeluaran Lainnya',
  ],
  transfer: ['Transfer Antar Dompet'],
} as const

export const LOAN_BUCKETS = [
  { key: 'kain', label: 'Beli Kain / Bahan Baku' },
  { key: 'makloon', label: 'Biaya Makloon / Jahit' },
  { key: 'deposit_makloon', label: 'Deposit Makloon (Mengendap)' },
  { key: 'aksesoris_packing', label: 'Aksesoris, Label & Packing' },
  { key: 'konten', label: 'Produksi Konten Ramadan' },
  { key: 'budget_januari', label: 'Budget Jan (Ads + Sample + Opex)' },
  { key: 'buffer', label: 'Cash Buffer & Top-Up Ads Feb' },
] as const
