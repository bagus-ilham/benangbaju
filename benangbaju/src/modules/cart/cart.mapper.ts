import { LocalCartItem } from './cart.types'
import { formatVariantDisplayName } from '@/lib/utils/format'

export function mapDbCartItemToLocal(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  item: any,
  flashPrice?: number,
  flashPriceMyr?: number
): LocalCartItem {
  const pv = item.product_variants
  let prod = null
  let imagesList: Array<{ url: string; is_primary: boolean }> = []

  if (pv && !Array.isArray(pv)) {
    prod = pv.products
    if (prod && !Array.isArray(prod)) {
      imagesList = Array.isArray(prod.product_images) ? prod.product_images : []
    }
  }

  const primaryImg =
    imagesList.find((img) => img.is_primary) || (imagesList.length > 0 ? imagesList[0] : null)

  const pvStock = pv && !Array.isArray(pv) && pv.stock != null ? Number(pv.stock) : 0
  const pvStockMy = pv && !Array.isArray(pv) && pv.stock_my != null ? Number(pv.stock_my) : 0
  const pvSku = pv && !Array.isArray(pv) && typeof pv.sku === 'string' ? pv.sku : ''
  const pvPrice = pv && !Array.isArray(pv) && pv.price != null ? Number(pv.price) : 0
  const pvComparePrice =
    pv && !Array.isArray(pv) && pv.compare_price != null ? Number(pv.compare_price) : null
  const pvPriceMyr =
    pv && !Array.isArray(pv) && pv.price_myr != null && Number(pv.price_myr) > 0
      ? Number(pv.price_myr)
      : null
  const pvComparePriceMyr =
    pv && !Array.isArray(pv) && pv.compare_price_myr != null && Number(pv.compare_price_myr) > 0
      ? Number(pv.compare_price_myr)
      : null
  const pvRawName = pv && !Array.isArray(pv) && typeof pv.name === 'string' ? pv.name : ''
  const pvAttrs = pv && !Array.isArray(pv) ? pv.product_variant_attrs : null
  const pvName = formatVariantDisplayName(pvRawName, pvSku, pvAttrs)

  const effectivePrice = flashPrice != null ? flashPrice : pvPrice
  const effectiveComparePrice =
    flashPrice != null
      ? pvComparePrice && pvComparePrice > pvPrice
        ? pvComparePrice
        : pvPrice
      : pvComparePrice

  const effectivePriceMyr = flashPriceMyr != null && flashPriceMyr > 0 ? flashPriceMyr : pvPriceMyr
  const effectiveComparePriceMyr =
    flashPriceMyr != null && flashPriceMyr > 0
      ? pvComparePriceMyr && pvPriceMyr != null && pvComparePriceMyr > pvPriceMyr
        ? pvComparePriceMyr
        : pvPriceMyr
      : pvComparePriceMyr

  const prodName = prod && typeof prod.name === 'string' ? prod.name : ''
  const prodSlug = prod && typeof prod.slug === 'string' ? prod.slug : ''
  const maxStockAcrossMarkets = Math.max(pvStock, pvStockMy)

  return {
    id: item.id,
    variantId: item.variant_id,
    productName: prodName,
    variantName: pvName,
    name: `${prodName} - ${pvName}`, // Keep for backward compatibility
    sku: pvSku,
    price: effectivePrice,
    comparePrice: effectiveComparePrice,
    priceMyr: effectivePriceMyr,
    comparePriceMyr: effectiveComparePriceMyr,
    quantity: maxStockAcrossMarkets > 0 ? Math.min(item.quantity, maxStockAcrossMarkets) : item.quantity,
    imageUrl: primaryImg ? primaryImg.url : null,
    slug: prodSlug,
    stock: pvStock,
    stockMy: pvStockMy,
  }
}
