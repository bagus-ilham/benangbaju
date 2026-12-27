import { describe, it, expect } from 'vitest'
import * as XLSX from 'xlsx'
import {
  parseShopeeIncomeWorkbook,
  parseTikTokIncomeWorkbook,
  parseMetaInvoiceCsv,
} from '../parsers'

function makeWorkbookBuffer(sheets: Record<string, unknown[][]>): ArrayBuffer {
  const wb = XLSX.utils.book_new()
  for (const [name, rows] of Object.entries(sheets)) {
    const ws = XLSX.utils.aoa_to_sheet(rows)
    XLSX.utils.book_append_sheet(wb, ws, name)
  }
  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' })
  return out as ArrayBuffer
}

describe('Phase 2 Marketplace & Ads Parsers', () => {
  it('parses Shopee Income Excel Summary + Penghasilan accurately', () => {
    const buf = makeWorkbookBuffer({
      Summary: [
        ['Laporan Penghasilan'],
        ['Dari', '2027-01-01'],
        ['ke', '2027-01-31'],
        ['1. Total Pendapatan', 32000000],
        ['2. Total Pengeluaran', -7200000],
        ['3. Total yang Dilepas', 24800000],
        ['Jumlah Pengembalian Dana ke Pembeli', -180000],
      ],
      Penghasilan: [
        ['Nama Produk', 'Tanggal Dana Dilepaskan', 'Total Penghasilan'],
        ['-', '2027-01-10', 136125],
        ['Benang Baju Pleats 2in1', '2027-01-10', 136125],
        ['Benang Baju Dotte Shirt', '2027-01-11', 120000],
        ['Benang Baju Wavy Blouse', '2027-01-12', -50000],
      ],
    })

    const res = parseShopeeIncomeWorkbook(buf, 'Income_Jan_2027.xlsx')
    expect(res.periodYm).toBe('2027-01')
    expect(res.grossRevenue).toBe(32000000)
    expect(res.marketplaceFee).toBe(7200000)
    expect(res.netPayout).toBe(24800000)
    expect(res.qtySold).toBe(2)
    expect(res.qtyRefund).toBe(1)
  })

  it('parses TikTok Income Excel and separates GMV Max Ads from Take Rate', () => {
    const buf = makeWorkbookBuffer({
      Laporan: [
        ['Periode', '2027/01/01 - 2027/01/31'],
        ['Jumlah penyelesaian pembayaran', 10000000],
        ['Total Pendapatan', 15000000],
        ['Total Biaya', -3750000],
        ['Pembayaran GMV untuk Iklan TikTok', -1250000],
      ],
      'Detail pesanan': [
        ['ID Pesanan/Penyesuaian', 'Jenis transaksi', 'Total Pendapatan', 'Total pengembalian dana setelah diskon'],
        ['1', 'Pesanan', 165000, 0],
        ['2', 'Pesanan', 175000, 0],
        ['3', 'Pesanan', 0, -165000],
      ],
    })

    const res = parseTikTokIncomeWorkbook(buf, 'tiktok_01_2027.xlsx')
    expect(res.periodYm).toBe('2027-01')
    expect(res.grossRevenue).toBe(15000000)
    expect(res.marketplaceFee).toBe(3750000)
    expect(res.tiktokGmvAds).toBe(1250000)
    expect(res.netPayoutAfterAds).toBe(10000000)
    expect(res.netPayoutBeforeAds).toBe(11250000)
    expect(res.qtySold).toBe(2)
    expect(res.qtyRefund).toBe(1)
  })

  it('parses Meta Invoice Summary CSV, detects CPAS vs Regular, and skips Funds Added top-ups', () => {
    const csv = [
      'Meta information',
      'Account: 1380120483436828',
      '',
      'Date,Transaction ID,Transaction Description,Amount,Currency',
      '1/15/2027,TX1,Meta Ads payment,"400,000",IDR',
      '1/20/2027,TX2,Funds Added,"1,000,000",IDR',
      '1/28/2027,TX3,Meta Ads payment,"300,000",IDR',
      '2/05/2027,TX4,Meta Ads payment,"500,000",IDR',
    ].join('\n')

    const res = parseMetaInvoiceCsv(csv, 'meta_cpas_2027.csv')
    expect(res.accountId).toBe('1380120483436828')
    expect(res.accountType).toBe('cpas')
    expect(res.skippedTopups).toBe(1)
    expect(res.totalBilled).toBe(1200000)
    expect(res.months).toEqual([
      { periodYm: '2027-01', amountBilled: 700000, transactionCount: 2 },
      { periodYm: '2027-02', amountBilled: 500000, transactionCount: 1 },
    ])
  })
})
