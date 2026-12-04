import React, { Suspense } from 'react'
import { notFound } from 'next/navigation'
import { cacheLife, cacheTag } from 'next/cache'
import { createStaticClient } from '@/lib/supabase/static'
import { productService } from '@/modules/products/product.service'
import { ProductDetailClient } from './ProductDetailClient'
import { RelatedProducts } from './RelatedProducts'
import { PageContainer, ProductGridSkeleton } from '@/shared/components'
import { SITE_URL, DEFAULT_OG_IMAGE, sanitizeJsonLd } from '@/lib/siteUrl'
import { getProxiedImageUrl } from '@/lib/getImageUrl'

interface ProductPageProps {
  params: Promise<{
    slug: string
  }>
}

async function getCachedProduct(slug: string) {
  'use cache'
  cacheLife('weeks')
  cacheTag('products', `product-${slug}`)

  const res = await productService.getProductBySlug(slug)
  if (!res.success || !res.data) {
    throw new Error(`Product ${slug} not found`)
  }
  return res.data
}

async function getCachedRelatedProducts(productId: string, categoryId: string) {
  'use cache'
  cacheLife('weeks')
  cacheTag('products')

  const res = await productService.getRelatedProducts(productId, categoryId, 4)
  return res.success ? res.data : []
}

async function RelatedProductsServer({
  productId,
  categoryId,
}: {
  productId: string
  categoryId: string
}) {
  const relatedProducts = await getCachedRelatedProducts(productId, categoryId)
  return <RelatedProducts products={relatedProducts} />
}

export async function generateStaticParams() {
  const supabase = createStaticClient()
  const { data } = await supabase.from('products').select('slug').eq('is_active', true)
  return (data || []).map((p) => ({ slug: p.slug }))
}

import { Metadata } from 'next'

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { slug: rawSlug } = await params
  const slug = decodeURIComponent(rawSlug)

  try {
    const product = await getCachedProduct(slug)
    const baseUrl = SITE_URL

    // Determine primary image (always via CDN so crawlers never hit Supabase Storage)
    let imageUrl = ''
    if (product.product_images && product.product_images.length > 0) {
      const primaryImg =
        product.product_images.find((img) => img.is_primary) || product.product_images[0]
      imageUrl = getProxiedImageUrl(primaryImg.url)
    }

    const canonicalUrl = `${baseUrl}/produk/${encodeURIComponent(slug)}`

    return {
      title: product.meta_title || `${product.name} | Benangbaju`,
      description:
        product.meta_description ||
        product.short_description ||
        product.description ||
        `Beli ${product.name} koleksi terbaik dari Benangbaju.`,
      alternates: {
        canonical: canonicalUrl,
      },
      openGraph: {
        title: product.meta_title || `${product.name} | Benangbaju`,
        description:
          product.meta_description ||
          product.short_description ||
          `Beli ${product.name} koleksi terbaik dari Benangbaju.`,
        url: canonicalUrl,
        images: imageUrl ? [{ url: imageUrl }] : [DEFAULT_OG_IMAGE],
        type: 'website',
      },
      twitter: {
        card: 'summary_large_image',
        title: product.meta_title || `${product.name} | Benangbaju`,
        description: product.meta_description || product.short_description || '',
        images: imageUrl ? [imageUrl] : [DEFAULT_OG_IMAGE.url],
      },
    }
  } catch {
    return {
      title: 'Produk Tidak Ditemukan | Benangbaju',
    }
  }
}

export default async function ProductDetailPage({
  params,
}: ProductPageProps): Promise<React.JSX.Element> {
  const { slug: rawSlug } = await params
  const slug = decodeURIComponent(rawSlug)

  // Fetch product detail on the server (awaited because it is required for first paint)
  let product
  try {
    product = await getCachedProduct(slug)
  } catch {
    notFound()
  }

  const hasRelated = product.categories && product.category_id

  const relatedNode = hasRelated ? (
    <Suspense
      key="related-products-suspense"
      fallback={
        <section className="bg-brand-blue-soft py-16">
          <PageContainer>
            <div className="h-8 w-48 bg-brand-cream/70 mx-auto mb-8 skeleton-shimmer rounded-md" />
            <ProductGridSkeleton count={4} />
          </PageContainer>
        </section>
      }
    >
      <RelatedProductsServer productId={product.id} categoryId={product.category_id} />
    </Suspense>
  ) : null

  // Generate JSON-LD
  const baseUrl = SITE_URL
  let primaryImageUrl = ''
  if (product.product_images && product.product_images.length > 0) {
    const primaryImg =
      product.product_images.find((img) => img.is_primary) || product.product_images[0]
    primaryImageUrl = getProxiedImageUrl(primaryImg.url)
  }

  const variants = product.product_variants ?? []
  const productUrl = `${baseUrl}/produk/${encodeURIComponent(slug)}`

  const buildMarketOffer = (
    prices: number[],
    currency: 'IDR' | 'MYR',
    availability: string,
    region: { '@type': 'Country'; name: string; identifier: string }
  ) => {
    const min = prices.length > 0 ? Math.min(...prices) : 0
    const max = prices.length > 0 ? Math.max(...prices) : 0
    return min !== max && prices.length > 1
      ? {
          '@type': 'AggregateOffer',
          url: productUrl,
          priceCurrency: currency,
          lowPrice: min,
          highPrice: max,
          offerCount: prices.length,
          availability,
          itemCondition: 'https://schema.org/NewCondition',
          eligibleRegion: region,
        }
      : {
          '@type': 'Offer',
          url: productUrl,
          priceCurrency: currency,
          price: min,
          availability,
          itemCondition: 'https://schema.org/NewCondition',
          eligibleRegion: region,
        }
  }

  const idrPrices = variants
    .map((v) => Number(v.price))
    .filter((p) => Number.isFinite(p) && p > 0)
  const idAvailability = variants.some((v) => v.stock > 0)
    ? 'https://schema.org/InStock'
    : 'https://schema.org/OutOfStock'
  const idrOffer = buildMarketOffer(idrPrices, 'IDR', idAvailability, {
    '@type': 'Country',
    name: 'Indonesia',
    identifier: 'ID',
  })

  const myrVariants = variants.filter(
    (v) => v.price_myr != null && Number.isFinite(Number(v.price_myr)) && Number(v.price_myr) > 0
  )
  const myrPrices = myrVariants.map((v) => Number(v.price_myr))
  const myAvailability = myrVariants.some((v) => (v.stock_my ?? 0) > 0)
    ? 'https://schema.org/InStock'
    : 'https://schema.org/OutOfStock'

  const offers =
    myrPrices.length > 0
      ? [
          idrOffer,
          buildMarketOffer(myrPrices, 'MYR', myAvailability, {
            '@type': 'Country',
            name: 'Malaysia',
            identifier: 'MY',
          }),
        ]
      : idrOffer

  const ratingSummary = product.product_rating_summary
  const aggregateRating =
    ratingSummary && ratingSummary.total_reviews > 0 && ratingSummary.avg_rating > 0
      ? {
          '@type': 'AggregateRating',
          ratingValue: Number(ratingSummary.avg_rating.toFixed(1)),
          reviewCount: ratingSummary.total_reviews,
          bestRating: 5,
          worstRating: 1,
        }
      : undefined

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    image: primaryImageUrl ? [primaryImageUrl] : [],
    description:
      product.meta_description ||
      product.short_description ||
      product.description ||
      `Beli ${product.name} dari Benangbaju.`,
    sku: variants[0]?.sku || '',
    brand: {
      '@type': 'Brand',
      name: 'Benangbaju',
    },
    offers,
    ...(aggregateRating ? { aggregateRating } : {}),
  }

  const safeJsonLd = sanitizeJsonLd(jsonLd)

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd }} />
      <ProductDetailClient product={product} relatedProductsNode={relatedNode} />
    </>
  )
}
