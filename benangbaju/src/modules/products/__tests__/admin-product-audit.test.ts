import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mapInitialDataToForm } from '../components/ProductForm.schema'
import { adminProductService } from '../admin-product.service'
import { productRepository } from '../product.repository'
import { flashSaleRepository } from '@/modules/flash-sales/flash-sale.repository'

const mockCartDeleteIn = vi.fn().mockResolvedValue({ error: null })
const mockHeadCount = vi.fn().mockResolvedValue({ count: 0, error: null })

vi.mock('@/lib/supabase/server', () => ({
  createServerClient: vi.fn(async () => ({
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          maybeSingle: vi.fn().mockResolvedValue({
            data: { name: 'Free Items', slug: 'free-items' },
            error: null,
          }),
        })),
      })),
      delete: vi.fn(() => ({
        in: mockCartDeleteIn,
        eq: vi.fn().mockResolvedValue({ error: null }),
      })),
    })),
  })),
}))

vi.mock('@/modules/admin-logs/admin-log.repository', () => ({
  adminLogRepository: {
    insertAdminActivityLog: vi.fn().mockResolvedValue(undefined),
  },
}))

vi.mock('@/modules/erp/server-db', () => ({
  formatVariantDisplayName: (name: string) => name,
  getErpDb: vi.fn(() => ({
    from: vi.fn((table: string) => {
      if (table === 'cart_items') {
        return {
          delete: vi.fn(() => ({
            in: mockCartDeleteIn,
            eq: vi.fn().mockResolvedValue({ error: null }),
          })),
        }
      }
      return {
        select: vi.fn(() => ({
          in: mockHeadCount,
        })),
      }
    }),
  })),
}))

describe('Deep Audit Bugfixes — Products, Links, Variant Images, & Flash Sale Filtering', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('preserves marketplace link IDs in mapInitialDataToForm when editing a product', () => {
    const formValues = mapInitialDataToForm({
      id: 'prod-1',
      name: 'Everyday Shirt',
      slug: 'everyday-shirt',
      category_id: 'cat-1',
      description: 'Desc',
      short_description: 'Short',
      weight_gram: 250,
      is_active: true,
      is_featured: false,
      meta_title: null,
      meta_description: null,
      product_marketplace_links: [
        {
          id: 'link-uuid-1',
          platform: 'shopee',
          url: 'https://shopee.co.id/benangbaju',
          label: 'Shopee',
          sort_order: 0,
        },
      ],
    })

    expect(formValues.links).toHaveLength(1)
    expect(formValues.links[0].id).toBe('link-uuid-1')
  })

  it('maps temp-* variant_id on images to variant_idx in adminProductService.createProduct', async () => {
    const createSpy = vi
      .spyOn(productRepository, 'adminCreate')
      .mockResolvedValueOnce('new-prod-id')

    const res = await adminProductService.createProduct(
      {
        category_id: 'cat-1',
        name: 'New Blouse',
        slug: 'new-blouse',
        description: null,
        short_description: null,
        weight_gram: 200,
        is_active: true,
        is_featured: false,
        meta_title: null,
        meta_description: null,
        size_guide: null,
        care_guide: null,
      },
      [
        {
          id: 'temp-var-0',
          sku: 'NB-MILK',
          name: 'Milk',
          price: 155000,
          compare_price: null,
          stock: 10,
          weight_gram: null,
          is_active: true,
          attrs: [{ attr_name: 'Warna', attr_value: 'Milk' }],
        },
        {
          id: 'temp-var-1',
          sku: 'NB-SAGE',
          name: 'Sage',
          price: 155000,
          compare_price: null,
          stock: 8,
          weight_gram: null,
          is_active: true,
          attrs: [{ attr_name: 'Warna', attr_value: 'Sage' }],
        },
      ],
      [
        {
          url: 'https://cdn.benangbaju.com/main.jpg',
          alt_text: 'Main',
          sort_order: 0,
          is_primary: true,
          variant_id: null,
        },
        {
          url: 'https://cdn.benangbaju.com/sage.jpg',
          alt_text: 'Sage',
          sort_order: 1,
          is_primary: false,
          variant_id: 'temp-var-1',
        },
      ],
      [],
      []
    )

    expect(res.success).toBe(true)
    expect(createSpy).toHaveBeenCalledTimes(1)
    const passedImages = createSpy.mock.calls[0][2] as unknown as Array<Record<string, unknown>>
    expect(passedImages[0].variant_idx).toBeUndefined()
    expect(passedImages[1].variant_id).toBeNull()
    expect(passedImages[1].variant_idx).toBe(1)
  })

  it('purges cart_items and returns product slug when deactivating a product', async () => {
    vi.spyOn(productRepository, 'adminUpdateActiveStatus').mockResolvedValueOnce(true)
    vi.spyOn(productRepository, 'getProductVariants').mockResolvedValueOnce([
      { id: 'var-free-1' },
      { id: 'var-free-2' },
    ])

    const res = await adminProductService.updateActiveStatus('prod-free', false)
    expect(res.success).toBe(true)
    if (res.success) {
      expect(res.data?.slug).toBe('free-items')
    }
    expect(mockCartDeleteIn).toHaveBeenCalledWith('variant_id', ['var-free-1', 'var-free-2'])
  })

  it('blocks permanent deletion with clear Indonesian guidance when product has historical Stock Opname / Order refs', async () => {
    vi.spyOn(productRepository, 'getProductVariants').mockResolvedValueOnce([{ id: 'var-free-1' }])
    mockHeadCount.mockResolvedValueOnce({ count: 0, error: null }) // order_items
    mockHeadCount.mockResolvedValueOnce({ count: 15, error: null }) // stock_opname_items
    mockHeadCount.mockResolvedValueOnce({ count: 0, error: null }) // production_batch_items
    mockHeadCount.mockResolvedValueOnce({ count: 0, error: null }) // offline_sale_items
    const deleteSpy = vi.spyOn(productRepository, 'adminDelete')

    const res = await adminProductService.deleteProduct('prod-free')
    expect(res.success).toBe(false)
    if (!res.success) {
      expect(res.error.message).toContain('Nonaktifkan Produk')
    }
    expect(deleteSpy).not.toHaveBeenCalled()
  })

  it('filters out deactivated products and variants from active Flash Sales', async () => {
    const fakeClient = {
      from: vi.fn(() => ({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        lte: vi.fn().mockReturnThis(),
        gte: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue({
          data: [
            {
              id: 'fs-1',
              name: 'Ramadan Sale',
              description: null,
              banner_url: null,
              starts_at: '2026-12-01T00:00:00Z',
              ends_at: '2027-02-01T00:00:00Z',
              is_active: true,
              target_market: 'ALL',
              flash_sale_items: [
                {
                  id: 'fsi-active',
                  flash_sale_id: 'fs-1',
                  variant_id: 'v-active',
                  original_price: 150000,
                  sale_price: 120000,
                  quota: 10,
                  sold_count: 1,
                  product_variants: {
                    id: 'v-active',
                    sku: 'ACT-1',
                    name: 'Milk',
                    price: 150000,
                    stock: 5,
                    is_active: true,
                    products: {
                      id: 'p-active',
                      name: 'Active Shirt',
                      slug: 'active-shirt',
                      is_active: true,
                      product_images: [],
                    },
                  },
                },
                {
                  id: 'fsi-inactive-prod',
                  flash_sale_id: 'fs-1',
                  variant_id: 'v-free',
                  original_price: 1000,
                  sale_price: 1,
                  quota: 10,
                  sold_count: 0,
                  product_variants: {
                    id: 'v-free',
                    sku: 'FREE-1',
                    name: 'Free',
                    price: 1,
                    stock: 10,
                    is_active: true,
                    products: {
                      id: 'p-free',
                      name: 'Free Items',
                      slug: 'free-items',
                      is_active: false,
                      product_images: [],
                    },
                  },
                },
              ],
            },
          ],
          error: null,
        }),
      })),
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const res = await flashSaleRepository.getActiveFlashSales(fakeClient as any)
    expect(res.success).toBe(true)
    if (res.success) {
      expect(res.data[0].flash_sale_items).toHaveLength(1)
      expect(res.data[0].flash_sale_items[0].variant_id).toBe('v-active')
    }
  })
})
