import * as XLSX from 'xlsx'
import type { ErpVariantOption } from './types'

export type MarketplaceImportChannel = 'shopee_manual' | 'tiktok_manual'

export interface ParsedMarketplaceOrderLine {
  orderId: string
  orderDate: string // YYYY-MM-DD
  status: string
  sellerSku: string
  productName: string
  variation: string
  qty: number
  subtotal: number
}

export interface GroupedMarketplaceItem {
  groupKey: string
  sellerSku: string
  productName: string
  variation: string
  totalQty: number
  totalSubtotal: number
  avgUnitPrice: number
  orderCount: number
  orderIds: string[]
}

export interface ParsedMarketplaceWorkbook {
  channel: MarketplaceImportChannel
  fileName: string
  latestDate: string
  totalRawRows: number
  validLineCount: number
  uniqueOrderIds: string[]
  skippedCancelledCount: number
  skippedZeroQtyCount: number
  lines: ParsedMarketplaceOrderLine[]
  groupedItems: GroupedMarketplaceItem[]
}

export interface VariantMatchResult {
  variantId: string | null
  confidence: 'alias' | 'sku' | 'high' | 'low' | 'none'
}

const CANCELLED_OR_UNPAID_KEYWORDS = [
  'batal',
  'cancel',
  'belum bayar',
  'unpaid',
  'pengembalian',
  'return',
  'refund',
  'gagal',
  'failed',
]

const STOP_WORDS = new Set([
  'benang',
  'baju',
  'benangbaju',
  'atasan',
  'wanita',
  'kemeja',
  'blouse',
  'katun',
  'basic',
  'casual',
  'stylish',
  'kuliah',
  'kerja',
  'lengan',
  'panjang',
  'pendek',
  'balon',
  'polos',
  'series',
  'bisa',
  'dipakai',
  'depan',
  'belakang',
  'dua',
  'sisi',
  'dan',
  'atau',
  'untuk',
  'premium',
  'terbaru',
])

function toNum(val: unknown): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0
  if (val == null) return 0
  const s = String(val)
    .replace(/[^\d.,-]/g, '')
    .trim()
  if (!s) return 0
  // Handle Indonesian/thousands dot formatting like 250.000
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    return Number(s.replace(/\./g, '')) || 0
  }
  const normalized = s.replace(/,/g, '')
  const n = Number(normalized)
  return Number.isFinite(n) ? n : 0
}

function normalizeDate(val: unknown, fallback: string): string {
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return val.toISOString().slice(0, 10)
  }
  if (typeof val === 'number' && val > 20000 && val < 80000) {
    // Excel serial date
    const utcMs = Math.round((val - 25569) * 86400 * 1000)
    const d = new Date(utcMs)
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10)
  }
  const s = String(val ?? '').trim()
  if (!s) return fallback
  // YYYY-MM-DD
  const isoMatch = s.match(/(\d{4})[-/](\d{2})[-/](\d{2})/)
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`
  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = s.match(/(\d{2})[-/](\d{2})[-/](\d{4})/)
  if (dmyMatch) return `${dmyMatch[3]}-${dmyMatch[2]}-${dmyMatch[1]}`
  return fallback
}

function normalizeHeader(h: unknown): string {
  return String(h ?? '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

function findColIdx(headers: string[], candidates: string[]): number {
  for (const cand of candidates) {
    const exact = headers.findIndex((h) => h === cand)
    if (exact >= 0) return exact
  }
  for (const cand of candidates) {
    const partial = headers.findIndex((h) => h.includes(cand))
    if (partial >= 0) return partial
  }
  return -1
}

function isCancelledOrUnpaid(status: string, cancelType: string): boolean {
  const combined = `${status} ${cancelType}`.toLowerCase().trim()
  if (!combined) return false
  return CANCELLED_OR_UNPAID_KEYWORDS.some((kw) => combined.includes(kw))
}

export function normalizeMatchText(text: string): string {
  return text
    .toLowerCase()
    .replace(/s\s*-\s*m/g, 'sm')
    .replace(/l\s*-\s*xl/g, 'lxl')
    .replace(/m\s*-\s*l/g, 'ml')
    .replace(/all\s*size/g, 'allsize')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function tokenizeSignificant(text: string): string[] {
  return normalizeMatchText(text)
    .split(' ')
    .filter((tok) => tok.length >= 2 && !STOP_WORDS.has(tok))
}

export function makeMarketplaceAliasKey(
  channel: MarketplaceImportChannel,
  productName: string,
  variation: string
): string {
  return `${channel}::${normalizeMatchText(productName)}::${normalizeMatchText(variation)}`
}

/**
 * Parses Shopee Seller Center ("Pesanan Saya -> Export") or TikTok Shop Seller Center
 * ("Kelola Pesanan -> Ekspor") .xlsx / .xls / .csv workbooks into aggregated stock-deduction items.
 */
export function parseMarketplaceOrdersWorkbook(
  buffer: ArrayBuffer,
  fileName: string,
  fallbackDate: string
): ParsedMarketplaceWorkbook {
  const wb = XLSX.read(buffer, { type: 'array' })
  if (!wb.SheetNames.length) {
    throw new Error('File Excel/CSV kosong atau tidak memiliki sheet.')
  }

  // Prefer OrderSKUList (TikTok) or Orders (Shopee) or first sheet
  const preferredSheet =
    wb.SheetNames.find((n) => /orderskulist|orders|pesanan/i.test(n)) || wb.SheetNames[0]
  const ws = wb.Sheets[preferredSheet]
  const rawRows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' })

  if (rawRows.length < 2) {
    throw new Error('File tidak memiliki baris data pesanan.')
  }

  // Find header row within first 5 rows
  let headerRowIdx = 0
  for (let i = 0; i < Math.min(5, rawRows.length); i++) {
    const normalized = (rawRows[i] || []).map(normalizeHeader)
    if (
      normalized.some((h) => h === 'order id' || h === 'no. pesanan' || h === 'product name' || h === 'nama produk')
    ) {
      headerRowIdx = i
      break
    }
  }

  const headers = (rawRows[headerRowIdx] || []).map(normalizeHeader)

  const isTikTok =
    headers.includes('order id') ||
    headers.includes('seller sku') ||
    headers.includes('product name') ||
    /tiktok/i.test(fileName)

  const isShopee =
    headers.includes('no. pesanan') ||
    headers.includes('nama produk') ||
    headers.includes('nomor referensi sku') ||
    /shopee|order\./i.test(fileName)

  const channel: MarketplaceImportChannel = isShopee && !isTikTok ? 'shopee_manual' : isTikTok ? 'tiktok_manual' : 'shopee_manual'

  const colOrderId = findColIdx(headers, ['no. pesanan', 'order id', 'order_id', 'nomor pesanan'])
  const colStatus = findColIdx(headers, ['status pesanan', 'order status', 'status'])
  const colCancelType = findColIdx(headers, [
    'status pembatalan/ pengembalian',
    'status pembatalan',
    'cancelation/return type',
    'cancellation/return type',
  ])
  const colSku = findColIdx(headers, [
    'nomor referensi sku',
    'seller sku',
    'sku referensi',
    'sku induk',
    'sku',
  ])
  const colProduct = findColIdx(headers, ['nama produk', 'product name', 'produk'])
  const colVariation = findColIdx(headers, ['nama variasi', 'variation', 'variasi', 'varian'])
  const colQty = findColIdx(headers, ['jumlah', 'quantity', 'qty'])
  const colReturnQty = findColIdx(headers, [
    'sku quantity of return',
    'jumlah produk di kembalikan',
    'jumlah pengembalian',
    'returned quantity',
  ])
  const colSubtotal = findColIdx(headers, [
    'sku subtotal after discount',
    'total harga produk',
    'harga setelah diskon',
    'subtotal',
    'sku unit original price',
    'harga awal',
  ])
  const colDate = findColIdx(headers, [
    'waktu pesanan dibuat',
    'created time',
    'paid time',
    'waktu pembayaran dilakukan',
    'tanggal',
  ])

  if (colProduct < 0 && colSku < 0) {
    throw new Error(
      'Format kolom tidak dikenali. Pastikan file berasal dari Export Pesanan Shopee ("Pesanan Saya → Export") atau TikTok Shop ("Kelola Pesanan → Ekspor").'
    )
  }
  if (colQty < 0) {
    throw new Error('Kolom Jumlah / Quantity tidak ditemukan di file Excel.')
  }

  const lines: ParsedMarketplaceOrderLine[] = []
  let skippedCancelledCount = 0
  let skippedZeroQtyCount = 0
  let latestDate = fallbackDate
  let totalRawRows = 0

  for (let r = headerRowIdx + 1; r < rawRows.length; r++) {
    const row = rawRows[r]
    if (!row || row.every((cell) => String(cell ?? '').trim() === '')) continue

    // Skip TikTok's English description row right below header
    const firstCell = String(row[0] ?? '').toLowerCase()
    if (
      r === headerRowIdx + 1 &&
      (firstCell.includes('platform unique order id') || firstCell.includes('unique order id'))
    ) {
      continue
    }

    totalRawRows++

    const orderId = colOrderId >= 0 ? String(row[colOrderId] ?? '').trim() : `ROW-${r}`
    const status = colStatus >= 0 ? String(row[colStatus] ?? '').trim() : ''
    const cancelType = colCancelType >= 0 ? String(row[colCancelType] ?? '').trim() : ''

    if (isCancelledOrUnpaid(status, cancelType)) {
      skippedCancelledCount++
      continue
    }

    const rawQty = Math.round(toNum(row[colQty]))
    const returnQty = colReturnQty >= 0 ? Math.round(toNum(row[colReturnQty])) : 0
    const netQty = rawQty - Math.max(0, returnQty)
    if (netQty <= 0) {
      skippedZeroQtyCount++
      continue
    }

    const sellerSku = colSku >= 0 ? String(row[colSku] ?? '').trim() : ''
    const productName = colProduct >= 0 ? String(row[colProduct] ?? '').trim() : sellerSku
    const variation = colVariation >= 0 ? String(row[colVariation] ?? '').trim() : ''
    const subtotal = colSubtotal >= 0 ? Math.round(toNum(row[colSubtotal])) : 0
    const orderDate = colDate >= 0 ? normalizeDate(row[colDate], fallbackDate) : fallbackDate

    if (orderDate > latestDate) latestDate = orderDate

    lines.push({
      orderId,
      orderDate,
      status,
      sellerSku,
      productName: productName || '(Tanpa Nama Produk)',
      variation,
      qty: netQty,
      subtotal,
    })
  }

  return buildGroupedWorkbookSummary({
    channel,
    fileName,
    latestDate,
    totalRawRows,
    skippedCancelledCount,
    skippedZeroQtyCount,
    lines,
  })
}

export function buildGroupedWorkbookSummary(params: {
  channel: MarketplaceImportChannel
  fileName: string
  latestDate: string
  totalRawRows: number
  skippedCancelledCount: number
  skippedZeroQtyCount: number
  lines: ParsedMarketplaceOrderLine[]
}): ParsedMarketplaceWorkbook {
  const groupMap = new Map<string, GroupedMarketplaceItem>()
  const uniqueOrders = new Set<string>()

  for (const line of params.lines) {
    if (line.orderId) uniqueOrders.add(line.orderId)
    const key = `${line.sellerSku.toLowerCase()}||${line.productName.toLowerCase()}||${line.variation.toLowerCase()}`
    const existing = groupMap.get(key)
    if (existing) {
      existing.totalQty += line.qty
      existing.totalSubtotal += line.subtotal
      if (line.orderId && !existing.orderIds.includes(line.orderId)) {
        existing.orderIds.push(line.orderId)
        existing.orderCount += 1
      }
      existing.avgUnitPrice =
        existing.totalQty > 0 ? Math.round(existing.totalSubtotal / existing.totalQty) : 0
    } else {
      groupMap.set(key, {
        groupKey: key,
        sellerSku: line.sellerSku,
        productName: line.productName,
        variation: line.variation,
        totalQty: line.qty,
        totalSubtotal: line.subtotal,
        avgUnitPrice: line.qty > 0 ? Math.round(line.subtotal / line.qty) : 0,
        orderCount: 1,
        orderIds: line.orderId ? [line.orderId] : [],
      })
    }
  }

  return {
    channel: params.channel,
    fileName: params.fileName,
    latestDate: params.latestDate,
    totalRawRows: params.totalRawRows,
    validLineCount: params.lines.length,
    uniqueOrderIds: Array.from(uniqueOrders),
    skippedCancelledCount: params.skippedCancelledCount,
    skippedZeroQtyCount: params.skippedZeroQtyCount,
    lines: params.lines,
    groupedItems: Array.from(groupMap.values()).sort((a, b) => b.totalQty - a.totalQty),
  }
}

/**
 * Matches a marketplace Excel product+variation row against Benangbaju's active ERP variants.
 * Priority: 1) Saved Alias Map, 2) Exact Seller SKU, 3) Smart fuzzy match on Product Name + Variation.
 */
export function autoMatchMarketplaceItem(
  channel: MarketplaceImportChannel,
  item: Pick<GroupedMarketplaceItem, 'sellerSku' | 'productName' | 'variation'>,
  variants: ErpVariantOption[],
  savedAliases: Record<string, string> = {}
): VariantMatchResult {
  const activeVariants = variants.filter((v) => v.is_active)
  const pool = activeVariants.length > 0 ? activeVariants : variants

  // 1. Saved user alias
  const aliasKey = makeMarketplaceAliasKey(channel, item.productName, item.variation)
  const aliasId = savedAliases[aliasKey]
  if (aliasId && variants.some((v) => v.id === aliasId)) {
    return { variantId: aliasId, confidence: 'alias' }
  }

  // 2. Exact Seller SKU match
  if (item.sellerSku.trim()) {
    const cleanSku = item.sellerSku.trim().toLowerCase()
    const skuMatch = pool.find((v) => v.sku.trim().toLowerCase() === cleanSku)
    if (skuMatch) {
      return { variantId: skuMatch.id, confidence: 'sku' }
    }
  }

  // 3. Smart fuzzy match on Product Name + Variation
  const normProd = normalizeMatchText(item.productName)
  const normVar = normalizeMatchText(item.variation)
  const prodTokens = tokenizeSignificant(item.productName)
  const varTokens = tokenizeSignificant(item.variation)

  let bestId: string | null = null
  let bestScore = 0

  for (const v of pool) {
    const vProdNorm = normalizeMatchText(v.product_name)
    const vVarNorm = normalizeMatchText(v.variant_name)
    const vSkuNorm = normalizeMatchText(v.sku)

    // Product name score
    let prodScore = 0
    if (vProdNorm && normProd.includes(vProdNorm)) {
      prodScore = 60
    } else {
      const vProdTokens = tokenizeSignificant(v.product_name)
      if (vProdTokens.length > 0) {
        const matched = vProdTokens.filter((t) => prodTokens.includes(t) || normProd.includes(t))
        prodScore = Math.round((matched.length / vProdTokens.length) * 50)
      }
    }

    if (prodScore < 25) continue

    // Variation score
    let varScore = 0
    if (!normVar && !vVarNorm) {
      varScore = 30
    } else if (normVar && vVarNorm) {
      if (normVar === vVarNorm || vVarNorm === normVar) {
        varScore = 40
      } else if (vVarNorm.includes(normVar) || normVar.includes(vVarNorm)) {
        varScore = 32
      } else {
        const vVarTokens = tokenizeSignificant(v.variant_name)
        if (vVarTokens.length > 0 && varTokens.length > 0) {
          const matched = vVarTokens.filter((t) => varTokens.includes(t))
          const ratio = matched.length / Math.max(vVarTokens.length, varTokens.length)
          varScore = Math.round(ratio * 35)
        }
      }
    }

    // Bonus if variant SKU tokens appear inside variation
    if (vSkuNorm && normVar && normVar.includes(vSkuNorm)) {
      varScore = Math.max(varScore, 35)
    }

    const total = prodScore + varScore
    if (total > bestScore) {
      bestScore = total
      bestId = v.id
    }
  }

  if (bestId && bestScore >= 85) {
    return { variantId: bestId, confidence: 'high' }
  }
  if (bestId && bestScore >= 65) {
    return { variantId: bestId, confidence: 'low' }
  }
  return { variantId: null, confidence: 'none' }
}
