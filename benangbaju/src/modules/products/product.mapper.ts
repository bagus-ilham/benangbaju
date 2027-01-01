import { ProductVariant, ProductImage, ProductListItem } from './types'
import { formatVariantDisplayName } from '@/lib/utils/format'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mapCategory(rawCat: any): { name: string; slug: string } | null {
  if (rawCat && !Array.isArray(rawCat)) {
    return { name: rawCat.name, slug: rawCat.slug }
  }
  return null
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mapVariants(rawVariants: any, includeAttrs = true): ProductVariant[] {
  const variantsList = Array.isArray(rawVariants) ? rawVariants : []
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return variantsList.map((v: any) => ({
    id: v.id,
    sku: v.sku,
    name: includeAttrs
      ? formatVariantDisplayName(v.name, v.sku, v.product_variant_attrs)
      : v.name,
    price: Number(v.price) || 0,
    compare_price: v.compare_price != null ? Number(v.compare_price) : null,
    price_myr: v.price_myr != null ? Number(v.price_myr) : null,
    compare_price_myr: v.compare_price_myr != null ? Number(v.compare_price_myr) : null,
    stock: Number(v.stock) || 0,
    stock_my: v.stock_my != null ? Number(v.stock_my) : 0,
    weight_gram: v.weight_gram || null,
    is_active: v.is_active,
    ...(includeAttrs && {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      product_variant_attrs: (v.product_variant_attrs || []).map((attr: any) => ({
        id: attr.id,
        attr_name: attr.attr_name,
        attr_value: attr.attr_value,
      })),
    }),
  }))
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mapImages(rawImages: any): ProductImage[] {
  const imagesList = Array.isArray(rawImages) ? rawImages : []
  const getPriority = (img: ProductImage) => {
    if (img.is_primary && !img.variant_id) return 0
    if (img.is_primary) return 1
    if (!img.variant_id) return 2
    return 3
  }
  return imagesList
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .map((img: any) => ({
      id: img.id,
      url: img.url,
      alt_text: img.alt_text,
      sort_order: img.sort_order,
      is_primary: img.is_primary,
      variant_id: img.variant_id,
    }))
    .sort((a: ProductImage, b: ProductImage) => {
      const priorityDiff = getPriority(a) - getPriority(b)
      if (priorityDiff !== 0) return priorityDiff
      return (a.sort_order ?? 0) - (b.sort_order ?? 0)
    })
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mapProductListItem(p: any): ProductListItem {
  const categories = mapCategory(p.categories)
  const product_variants = mapVariants(p.product_variants)
  const product_images = mapImages(p.product_images)

  let minPrice = 0
  let maxPrice = 0
  let minPriceVariant = null
  let activeVariantsCount = 0

  for (let i = 0; i < product_variants.length; i++) {
    const v = product_variants[i]
    if (v.is_active) {
      activeVariantsCount++
      const price = Number(v.price)
      if (activeVariantsCount === 1) {
        minPrice = price
        maxPrice = price
        minPriceVariant = v
      } else {
        if (price < minPrice) {
          minPrice = price
          minPriceVariant = v
        }
        if (price > maxPrice) {
          maxPrice = price
        }
      }
    }
  }

  // Fallback: If no active variants, pick minimum price from all available variants to prevent Rp 0
  if (activeVariantsCount === 0 && product_variants.length > 0) {
    minPrice = Number(product_variants[0].price) || 0
    maxPrice = minPrice
    minPriceVariant = product_variants[0]
    for (let i = 1; i < product_variants.length; i++) {
      const p = Number(product_variants[i].price) || 0
      if (p < minPrice) {
        minPrice = p
        minPriceVariant = product_variants[i]
      }
      if (p > maxPrice) maxPrice = p
    }
  }

  const comparePrice = minPriceVariant?.compare_price ? Number(minPriceVariant.compare_price) : null
  const discountPercent =
    comparePrice && comparePrice > minPrice
      ? Math.round(((comparePrice - minPrice) / comparePrice) * 100)
      : null

  // Compute manual MYR price range & availability for Malaysia market
  let minPriceMyr: number | null = null
  let maxPriceMyr: number | null = null
  let minMyrVariant: ProductVariant | null = null

  for (let i = 0; i < product_variants.length; i++) {
    const v = product_variants[i]
    if (v.is_active && v.price_myr != null && Number(v.price_myr) > 0) {
      const pMyr = Number(v.price_myr)
      if (minPriceMyr === null || pMyr < minPriceMyr) {
        minPriceMyr = pMyr
        minMyrVariant = v
      }
      if (maxPriceMyr === null || pMyr > maxPriceMyr) {
        maxPriceMyr = pMyr
      }
    }
  }

  const comparePriceMyr =
    minMyrVariant?.compare_price_myr != null ? Number(minMyrVariant.compare_price_myr) : null
  const discountPercentMyr =
    comparePriceMyr && minPriceMyr != null && comparePriceMyr > minPriceMyr
      ? Math.round(((comparePriceMyr - minPriceMyr) / comparePriceMyr) * 100)
      : null
  const isAvailableInMY = minPriceMyr !== null && minPriceMyr > 0

  let primaryImage = null
  let hoverImage = null
  let foundPrimary = false
  let foundHover = false

  for (let i = 0; i < product_images.length; i++) {
    const img = product_images[i]
    if (img.is_primary && !foundPrimary) {
      primaryImage = img.url
      foundPrimary = true
    } else if (!img.is_primary && img.sort_order > 0 && !foundHover) {
      hoverImage = img.url
      foundHover = true
    }
  }

  if (!primaryImage && product_images.length > 0) primaryImage = product_images[0].url
  if (!hoverImage && product_images.length > 1) hoverImage = product_images[1].url
  if (!hoverImage) hoverImage = primaryImage

  let hasMultipleColors = false
  const colorSet = new Set<string>()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sizeVariants: any[] = []

  for (let i = 0; i < product_variants.length; i++) {
    const v = product_variants[i]
    if (!v.is_active) continue

    let hasSize = false
    if (v.product_variant_attrs) {
      for (let j = 0; j < v.product_variant_attrs.length; j++) {
        const attr = v.product_variant_attrs[j]
        const nameLower = attr.attr_name.toLowerCase()
        if (nameLower.includes('warna')) {
          colorSet.add(attr.attr_value)
          if (colorSet.size > 1) hasMultipleColors = true
        } else if (nameLower.includes('ukuran')) {
          hasSize = true
        }
      }
    }

    if (hasSize && v.stock > 0) {
      sizeVariants.push(v)
    }
  }

  return {
    id: p.id,
    category_id: p.category_id,
    name: p.name,
    slug: p.slug,
    is_featured: p.is_featured,
    created_at: p.created_at,
    categories,
    product_variants,
    product_images,
    minPrice,
    maxPrice,
    comparePrice,
    discountPercent,
    minPriceMyr,
    maxPriceMyr,
    comparePriceMyr,
    discountPercentMyr,
    isAvailableInMY,
    primaryImage,
    hoverImage,
    hasMultipleColors,
    sizeVariants,
  }
}
