import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import {
  autoMatchMarketplaceItem,
  makeMarketplaceAliasKey,
  parseMarketplaceOrdersWorkbook,
} from '../marketplace-order-parser'
import type { ErpVariantOption } from '../types'

function makeWorkbookBuffer(rows: unknown[][], sheetName = 'OrderSKUList'): ArrayBuffer {
  const wb = XLSX.utils.book_new()
  const ws = XLSX.utils.aoa_to_sheet(rows)
  XLSX.utils.book_append_sheet(wb, ws, sheetName)
  const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' })
  return buf as ArrayBuffer
}

const SAMPLE_VARIANTS: ErpVariantOption[] = [
  {
    id: 'v-pleats-black',
    product_id: 'p1',
    product_name: 'Pleats 2in1 Blouse-Shirt',
    sku: 'PL-SMK',
    variant_name: 'Smokey Black',
    price: 169900,
    stock: 15,
    stock_my: 0,
    stock_reject: 0,
    stock_sample: 0,
    stock_display: 0,
    hpp_cost: 95000,
    fabric_consumption_m: 1.5,
    tailoring_cost: 30000,
    accessories_cost: 0,
    exclude_from_asset: false,
    is_active: true,
  },
  {
    id: 'v-plain-bw-sm',
    product_id: 'p2',
    product_name: 'Plain Shirt',
    sku: 'PS-BW-SM',
    variant_name: 'Broken White • S-M',
    price: 159900,
    stock: 10,
    stock_my: 0,
    stock_reject: 0,
    stock_sample: 0,
    stock_display: 0,
    hpp_cost: 85000,
    fabric_consumption_m: 1.5,
    tailoring_cost: 30000,
    accessories_cost: 0,
    exclude_from_asset: false,
    is_active: true,
  },
  {
    id: 'v-plain-blk-lxl',
    product_id: 'p2',
    product_name: 'Plain Shirt',
    sku: 'PS-BLK-LXL',
    variant_name: 'Black • L-XL',
    price: 159900,
    stock: 8,
    stock_my: 0,
    stock_reject: 0,
    stock_sample: 0,
    stock_display: 0,
    hpp_cost: 85000,
    fabric_consumption_m: 1.5,
    tailoring_cost: 30000,
    accessories_cost: 0,
    exclude_from_asset: false,
    is_active: true,
  },
]

describe('marketplace-order-parser', () => {
  it('parses TikTok OrderSKUList, skips description row & cancelled rows, and groups quantities', () => {
    const buf = makeWorkbookBuffer([
      [
        'Order ID',
        'Order Status',
        'Cancelation/Return Type',
        'Seller SKU',
        'Product Name',
        'Variation',
        'Quantity',
        'Sku Quantity of return',
        'SKU Subtotal After Discount',
        'Created Time',
      ],
      ['Platform unique order ID.', 'Current order status.', '', '', '', '', '', '', '', ''],
      [
        'TTK-001',
        'Selesai',
        '',
        '',
        'Benang Baju Pleats 2in1 - Atasan Wanita Kemeja Blouse Plisket',
        'Smokey Black',
        '2',
        '0',
        '314874',
        '2027-01-01 10:15:00',
      ],
      [
        'TTK-002',
        'Dikirim',
        '',
        '',
        'Benang Baju Pleats 2in1 - Atasan Wanita Kemeja Blouse Plisket',
        'Smokey Black',
        '1',
        '0',
        '157437',
        '2027-01-01 11:00:00',
      ],
      [
        'TTK-003',
        'Dibatalkan',
        'Cancel',
        '',
        'Benang Baju Pleats 2in1 - Atasan Wanita Kemeja Blouse Plisket',
        'Smokey Black',
        '1',
        '1',
        '157437',
        '2027-01-01 12:00:00',
      ],
    ])

    const parsed = parseMarketplaceOrdersWorkbook(buf, 'pesanan-tiktok.xlsx', '2027-01-01')
    expect(parsed.channel).toBe('tiktok_manual')
    expect(parsed.skippedCancelledCount).toBe(1)
    expect(parsed.validLineCount).toBe(2)
    expect(parsed.uniqueOrderIds).toEqual(['TTK-001', 'TTK-002'])
    expect(parsed.groupedItems).toHaveLength(1)
    expect(parsed.groupedItems[0].totalQty).toBe(3)
    expect(parsed.groupedItems[0].orderCount).toBe(2)
  })

  it('parses Shopee order export headers and ignores Belum Bayar / Batal rows', () => {
    const buf = makeWorkbookBuffer(
      [
        [
          'No. Pesanan',
          'Status Pesanan',
          'Nomor Referensi SKU',
          'Nama Produk',
          'Nama Variasi',
          'Jumlah',
          'Total Harga Produk',
          'Waktu Pesanan Dibuat',
        ],
        [
          'SHP-1001',
          'Perlu Dikirim',
          'PS-BW-SM',
          'Benang Baju Plain Shirt - Atasan Kemeja Polos',
          'Broken White, S - M',
          2,
          '319.800',
          '2027-01-02 09:00',
        ],
        [
          'SHP-1002',
          'Belum Bayar',
          'PS-BW-SM',
          'Benang Baju Plain Shirt - Atasan Kemeja Polos',
          'Broken White, S - M',
          1,
          '159.900',
          '2027-01-02 09:30',
        ],
      ],
      'orders'
    )

    const parsed = parseMarketplaceOrdersWorkbook(buf, 'Order.all.20270102.xlsx', '2027-01-02')
    expect(parsed.channel).toBe('shopee_manual')
    expect(parsed.skippedCancelledCount).toBe(1)
    expect(parsed.groupedItems[0].totalQty).toBe(2)
    expect(parsed.groupedItems[0].totalSubtotal).toBe(319800)
  })

  it('auto-matches by saved alias, exact SKU, and fuzzy product+variation', () => {
    // 1) Exact SKU
    const bySku = autoMatchMarketplaceItem(
      'shopee_manual',
      { sellerSku: 'PS-BW-SM', productName: 'Anything', variation: '' },
      SAMPLE_VARIANTS
    )
    expect(bySku).toEqual({ variantId: 'v-plain-bw-sm', confidence: 'sku' })

    // 2) Fuzzy match with empty Seller SKU & normalized "S - M"
    const byFuzzy = autoMatchMarketplaceItem(
      'tiktok_manual',
      {
        sellerSku: '',
        productName: 'Benang Baju Plain Shirt - Atasan Kemeja Polos Wanita',
        variation: 'Broken White, S - M',
      },
      SAMPLE_VARIANTS
    )
    expect(byFuzzy.variantId).toBe('v-plain-bw-sm')
    expect(['high', 'low']).toContain(byFuzzy.confidence)

    // 3) Saved alias overrides everything
    const aliasKey = makeMarketplaceAliasKey('tiktok_manual', 'Judul Custom', 'Hitam')
    const byAlias = autoMatchMarketplaceItem(
      'tiktok_manual',
      { sellerSku: '', productName: 'Judul Custom', variation: 'Hitam' },
      SAMPLE_VARIANTS,
      { [aliasKey]: 'v-pleats-black' }
    )
    expect(byAlias).toEqual({ variantId: 'v-pleats-black', confidence: 'alias' })
  })
})
