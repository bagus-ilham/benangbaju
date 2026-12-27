import * as XLSX from 'xlsx'

export const DEFAULT_AVG_HPP = 95417

export interface ParsedShopeeIncome {
  periodYm: string
  dateFrom: string | null
  dateTo: string | null
  grossRevenue: number
  marketplaceFee: number
  netPayout: number
  refundAmount: number
  qtySold: number
  qtyRefund: number
  estimatedHpp: number
  fileName: string
}

export interface ParsedTikTokIncome {
  periodYm: string
  periodRaw: string | null
  grossRevenue: number
  marketplaceFee: number
  tiktokGmvAds: number
  netPayoutBeforeAds: number
  netPayoutAfterAds: number
  refundAmount: number
  qtySold: number
  qtyRefund: number
  estimatedHpp: number
  fileName: string
}

export interface ParsedMetaCsvResult {
  accountId: string | null
  accountType: 'regular' | 'cpas'
  months: Array<{
    periodYm: string
    amountBilled: number
    transactionCount: number
  }>
  skippedTopups: number
  totalBilled: number
  fileName: string
}

function toNum(v: unknown): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (typeof v !== 'string') return 0
  const trimmed = v.trim()
  if (!trimmed || trimmed === '-') return 0
  // Handle "100,000" or "100.000" or "-17342"
  const cleaned = trimmed.replace(/[^0-9.,-]/g, '')
  if (!cleaned) return 0
  // If comma is thousands separator (e.g., "100,000" or "1,250,000")
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(cleaned)) {
    return Number(cleaned.replace(/,/g, '')) || 0
  }
  // If dot is thousands separator (Indonesian format e.g., "100.000")
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(cleaned)) {
    return Number(cleaned.replace(/\./g, '').replace(',', '.')) || 0
  }
  return Number(cleaned.replace(/,/g, '')) || 0
}

function extractPeriodYmFromDateStr(str: string | null | undefined): string | null {
  if (!str) return null
  const s = String(str).trim()
  // YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = s.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/)
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}`
  }
  // MM/DD/YYYY or MM/DD/YY (Meta CSV format e.g. 12/27/2026 or 1/15/27)
  const usMatch = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/)
  if (usMatch) {
    const yr = usMatch[3].length === 2 ? `20${usMatch[3]}` : usMatch[3]
    return `${yr}-${usMatch[1].padStart(2, '0')}`
  }
  // Filename fallback e.g. 12_2026 or 20261201
  const ymUnder = s.match(/(?:^|[^0-9])(\d{1,2})_(20\d{2})(?:[^0-9]|$)/)
  if (ymUnder) {
    return `${ymUnder[2]}-${ymUnder[1].padStart(2, '0')}`
  }
  const compact = s.match(/(20\d{2})(\d{2})\d{2}/)
  if (compact) {
    return `${compact[1]}-${compact[2]}`
  }
  return null
}

/**
 * Parses Shopee "Laporan Penghasilan" Excel workbook (Summary + Penghasilan sheets).
 */
export function parseShopeeIncomeWorkbook(
  buffer: ArrayBuffer,
  fileName: string
): ParsedShopeeIncome {
  const wb = XLSX.read(buffer, { type: 'array' })
  const summarySheetName =
    wb.SheetNames.find((n) => n.toLowerCase().includes('summary')) || wb.SheetNames[0]
  const summaryRows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[summarySheetName], {
    header: 1,
    raw: true,
    defval: null,
  })

  let dateFrom: string | null = null
  let dateTo: string | null = null
  let grossRevenue = 0
  let marketplaceFee = 0
  let netPayout = 0
  let refundAmount = 0

  for (const row of summaryRows) {
    const cells = row.filter((c) => c !== null && c !== '')
    if (cells.length < 2) continue
    const label = String(cells[0]).trim().toLowerCase()
    const val = cells[cells.length - 1]

    if (label === 'dari' || label === 'from') dateFrom = String(val)
    if (label === 'ke' || label === 'to') dateTo = String(val)
    if (label.startsWith('1. total pendapatan') || label === 'total pendapatan') {
      grossRevenue = Math.round(Math.abs(toNum(val)))
    } else if (label.startsWith('2. total pengeluaran') || label === 'total pengeluaran') {
      marketplaceFee = Math.round(Math.abs(toNum(val)))
    } else if (label.startsWith('3. total yang dilepas') || label.includes('total yang dilepas')) {
      netPayout = Math.round(toNum(val))
    } else if (label.includes('pengembalian dana ke pembeli')) {
      refundAmount = Math.round(Math.abs(toNum(val)))
    }
  }

  // Count completed & refunded items from Penghasilan sheet if available
  let qtySold = 0
  let qtyRefund = 0
  const incomeSheetName = wb.SheetNames.find((n) => n.toLowerCase().includes('penghasilan'))
  if (incomeSheetName) {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[incomeSheetName], {
      header: 1,
      raw: true,
      defval: null,
    })
    let headerIdx = -1
    let prodCol = 0
    let payoutCol = 2
    for (let i = 0; i < Math.min(10, rows.length); i++) {
      const r = rows[i].map((c) => String(c ?? '').toLowerCase())
      const pIdx = r.findIndex((c) => c.includes('nama produk'))
      if (pIdx !== -1) {
        headerIdx = i
        prodCol = pIdx
        const tIdx = r.findIndex((c) => c.includes('total penghasilan'))
        if (tIdx !== -1) payoutCol = tIdx
        break
      }
    }
    if (headerIdx !== -1) {
      for (let i = headerIdx + 1; i < rows.length; i++) {
        const r = rows[i]
        const prod = String(r[prodCol] ?? '').trim()
        if (!prod || prod === '-' || prod.toLowerCase().startsWith('total')) continue
        const pay = toNum(r[payoutCol])
        if (pay < 0) qtyRefund += 1
        else qtySold += 1
      }
    }
  }

  if (netPayout === 0 && grossRevenue > 0) {
    netPayout = Math.max(0, grossRevenue - marketplaceFee)
  }
  if (qtySold === 0 && grossRevenue > 0) {
    qtySold = Math.max(1, Math.round(grossRevenue / 165000))
  }

  const periodYm =
    extractPeriodYmFromDateStr(dateFrom) ||
    extractPeriodYmFromDateStr(dateTo) ||
    extractPeriodYmFromDateStr(fileName) ||
    new Date().toISOString().slice(0, 7)

  return {
    periodYm,
    dateFrom,
    dateTo,
    grossRevenue,
    marketplaceFee,
    netPayout,
    refundAmount,
    qtySold,
    qtyRefund,
    estimatedHpp: qtySold * DEFAULT_AVG_HPP,
    fileName,
  }
}

/**
 * Parses TikTok Shop Income Excel workbook (Laporan + Detail pesanan sheets).
 * Automatically separates TikTok GMV Max Ads from Marketplace Take Rate.
 */
export function parseTikTokIncomeWorkbook(
  buffer: ArrayBuffer,
  fileName: string
): ParsedTikTokIncome {
  const wb = XLSX.read(buffer, { type: 'array' })
  const reportSheetName =
    wb.SheetNames.find((n) => n.toLowerCase().includes('laporan')) || wb.SheetNames[0]
  const reportRows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[reportSheetName], {
    header: 1,
    raw: true,
    defval: null,
  })

  let periodRaw: string | null = null
  let grossRevenue = 0
  let marketplaceFee = 0
  let tiktokGmvAds = 0
  let netPayoutAfterAds = 0
  let refundAmount = 0

  for (const row of reportRows) {
    const cells = row.filter((c) => c !== null && c !== '')
    if (cells.length < 2) continue
    const label = String(cells[0]).trim().toLowerCase()
    const val = cells[cells.length - 1]

    if (label === 'periode' || label === 'period') {
      periodRaw = String(val)
    } else if (label === 'total pendapatan' || label === 'total revenue') {
      grossRevenue = Math.round(Math.abs(toNum(val)))
    } else if (label === 'total biaya' || label === 'total fees') {
      marketplaceFee = Math.round(Math.abs(toNum(val)))
    } else if (label === 'jumlah penyelesaian pembayaran' || label === 'total settlement amount') {
      netPayoutAfterAds = Math.round(toNum(val))
    } else if (label.includes('pembayaran gmv untuk iklan tiktok') || label.includes('gmv payment for tiktok ads')) {
      tiktokGmvAds = Math.round(Math.abs(toNum(val)))
    } else if (label === 'total pengembalian dana setelah diskon') {
      refundAmount = Math.round(Math.abs(toNum(val)))
    }
  }

  // Count completed orders & refunded orders from Detail pesanan
  let qtySold = 0
  let qtyRefund = 0
  const detailSheetName = wb.SheetNames.find((n) => n.toLowerCase().includes('detail pesanan'))
  if (detailSheetName) {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[detailSheetName], {
      header: 1,
      raw: true,
      defval: null,
    })
    if (rows.length > 1) {
      const headers = rows[0].map((c) => String(c ?? '').toLowerCase())
      const typeCol = headers.findIndex((h) => h.includes('jenis transaksi'))
      const revCol = headers.findIndex((h) => h === 'total pendapatan')
      const refCol = headers.findIndex((h) => h.includes('total pengembalian dana setelah diskon'))

      for (let i = 1; i < rows.length; i++) {
        const r = rows[i]
        const txType = typeCol !== -1 ? String(r[typeCol] ?? '').toLowerCase() : 'pesanan'
        if (!txType.includes('pesanan') && !txType.includes('order')) continue
        const rev = revCol !== -1 ? toNum(r[revCol]) : 0
        const ref = refCol !== -1 ? toNum(r[refCol]) : 0
        if (ref < 0) qtyRefund += 1
        if (rev > 0) qtySold += 1
      }
    }
  }

  // Net payout BEFORE ads matches Benangbaju's P&L convention (Take Rate excludes GMV Max Ads)
  const netPayoutBeforeAds =
    netPayoutAfterAds > 0 ? netPayoutAfterAds + tiktokGmvAds : Math.max(0, grossRevenue - marketplaceFee)

  if (qtySold === 0 && grossRevenue > 0) {
    qtySold = Math.max(1, Math.round(grossRevenue / 165000))
  }

  const periodYm =
    extractPeriodYmFromDateStr(periodRaw) ||
    extractPeriodYmFromDateStr(fileName) ||
    new Date().toISOString().slice(0, 7)

  return {
    periodYm,
    periodRaw,
    grossRevenue,
    marketplaceFee,
    tiktokGmvAds,
    netPayoutBeforeAds,
    netPayoutAfterAds,
    refundAmount,
    qtySold,
    qtyRefund,
    estimatedHpp: qtySold * DEFAULT_AVG_HPP,
    fileName,
  }
}

/**
 * Parses Meta Ads Invoice Summary CSV (supports both Regular 2774938572817485 & CPAS 1380120483436828).
 * Automatically skips "Funds Added" / top-up transactions to prevent double counting.
 */
export function parseMetaInvoiceCsv(csvText: string, fileName: string): ParsedMetaCsvResult {
  const wb = XLSX.read(csvText, { type: 'string', raw: true })
  const sheet = wb.Sheets[wb.SheetNames[0]]
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    raw: true,
    defval: '',
  })

  let accountId: string | null = null
  let headerIdx = -1
  let dateCol = 0
  let descCol = 2
  let amountCol = 3

  for (let i = 0; i < Math.min(20, rows.length); i++) {
    const joined = rows[i].map((c) => String(c ?? '')).join(' ')
    const accMatch = joined.match(/Account:\s*(\d+)/i)
    if (accMatch) {
      accountId = accMatch[1]
    }
    const lower = rows[i].map((c) => String(c ?? '').trim().toLowerCase())
    if (lower.includes('date') && (lower.includes('amount') || lower.includes('amount billed'))) {
      headerIdx = i
      dateCol = lower.indexOf('date')
      descCol = lower.findIndex((h) => h.includes('description') || h.includes('payment') || h.includes('type'))
      amountCol = lower.findIndex((h) => h === 'amount' || h === 'amount billed')
      break
    }
  }

  const monthlyMap: Record<string, { amount: number; count: number }> = {}
  let skippedTopups = 0
  let totalBilled = 0

  if (headerIdx !== -1) {
    for (let i = headerIdx + 1; i < rows.length; i++) {
      const r = rows[i]
      const dateStr = String(r[dateCol] ?? '').trim()
      const desc = descCol !== -1 ? String(r[descCol] ?? '').trim().toLowerCase() : ''
      if (!dateStr) continue
      // Skip top-ups / prepaid balance funding
      if (desc.includes('funds added') || desc.includes('add funds') || desc.includes('top up') || desc.includes('top-up')) {
        skippedTopups += 1
        continue
      }
      const ym = extractPeriodYmFromDateStr(dateStr)
      if (!ym) continue
      const amt = Math.round(toNum(r[amountCol]))
      if (amt === 0) continue

      if (!monthlyMap[ym]) monthlyMap[ym] = { amount: 0, count: 0 }
      monthlyMap[ym].amount += amt
      monthlyMap[ym].count += 1
      totalBilled += amt
    }
  }

  const accountType: 'regular' | 'cpas' =
    accountId === '1380120483436828' || fileName.toLowerCase().includes('cpas') ? 'cpas' : 'regular'

  const months = Object.entries(monthlyMap)
    .map(([periodYm, v]) => ({
      periodYm,
      amountBilled: Math.max(0, v.amount),
      transactionCount: v.count,
    }))
    .sort((a, b) => a.periodYm.localeCompare(b.periodYm))

  return {
    accountId,
    accountType,
    months,
    skippedTopups,
    totalBilled: Math.max(0, totalBilled),
    fileName,
  }
}
