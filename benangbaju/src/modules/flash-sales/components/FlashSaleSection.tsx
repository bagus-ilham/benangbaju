'use client'

import React, { useState, useEffect, useMemo } from 'react'
import { SmartLink as Link } from '@/shared/components'
import { motion, AnimatePresence } from 'framer-motion'
import { FlashSaleDetail } from '@/modules/flash-sales/types'
import { ProductCard } from '@/modules/products/components/ProductCard'
import { ProductListItem } from '@/modules/products/types'
import {
  Button,
  PageContainer,
  SectionBandEdges,
  SectionHeader,
  type SectionEdgeStyle,
} from '@/shared/components'
import { useMarket } from '@/shared/stores/marketStore'
import { cn } from '@/lib/utils'

interface FlashSaleSectionProps {
  flashSale: FlashSaleDetail | null
  flashSales?: FlashSaleDetail[]
  isFullPage?: boolean
  topEdge?: SectionEdgeStyle
  bottomEdge?: SectionEdgeStyle
}

interface QuotaMeta {
  totalQuota: number
  totalSold: number
}

function CountdownBox({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex flex-col items-center">
      <div className="relative bg-brand-card border border-brand-plum/15 text-brand-plum px-3 py-2 rounded-xl shadow-2xs min-w-[2.75rem] h-9 flex items-center justify-center overflow-hidden">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={value}
            initial={{ y: 12, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -12, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="font-sans text-xs md:text-sm font-bold tabular-nums"
          >
            {value}
          </motion.span>
        </AnimatePresence>
      </div>
      <span className="text-[8px] font-sans font-bold uppercase tracking-wider text-brand-plum/65 mt-1">
        {label}
      </span>
    </div>
  )
}

export function FlashSaleSection({
  flashSale,
  flashSales,
  isFullPage = false,
  topEdge = 'scallop',
  bottomEdge = 'flat',
}: FlashSaleSectionProps): React.JSX.Element | null {
  const market = useMarket()
  const isMY = market === 'MY'
  const [timeLeft, setTimeLeft] = useState<{
    hours: number
    minutes: number
    seconds: number
  } | null>(null)

  const activeFlashSale = useMemo(() => {
    if (flashSales && flashSales.length > 0) {
      return (
        flashSales.find(
          (s) => !s.target_market || s.target_market === 'ALL' || s.target_market === market
        ) || null
      )
    }
    return flashSale
  }, [flashSale, flashSales, market])

  const { mappedProducts, quotaMap } = useMemo(() => {
    const qMap = new Map<string, QuotaMeta>()
    if (!activeFlashSale || !activeFlashSale.flash_sale_items) {
      return { mappedProducts: [] as ProductListItem[], quotaMap: qMap }
    }

    const productGroupMap = new Map<string, typeof activeFlashSale.flash_sale_items>()

    for (const item of activeFlashSale.flash_sale_items) {
      if (item.quota > 0 && item.sold_count >= item.quota) continue
      const prodId = item.product_variants?.products?.id
      if (!prodId) continue
      const existing = productGroupMap.get(prodId) || []
      existing.push(item)
      productGroupMap.set(prodId, existing)
    }

    const result: ProductListItem[] = []

    for (const [prodId, items] of productGroupMap.entries()) {
      if (items.length === 0) continue
      const firstItem = items[0]
      const pv = firstItem.product_variants
      const prod = pv?.products

      if (!prod) continue

      const totalQuota = items.reduce((acc, i) => acc + (Number(i.quota) || 0), 0)
      const totalSold = items.reduce((acc, i) => acc + (Number(i.sold_count) || 0), 0)
      if (totalQuota > 0) {
        qMap.set(prodId, { totalQuota, totalSold })
      }

      const images =
        prod.product_images?.map(
          (img: { url: string; alt_text?: string | null; is_primary?: boolean }, idx: number) => ({
            id: String(idx),
            url: img.url,
            alt_text: img.alt_text || prod.name,
            sort_order: idx,
            is_primary: img.is_primary ?? false,
          })
        ) || []

      const primaryImage = images.find((img) => img.is_primary)?.url || images[0]?.url || null
      const hoverImage =
        images.find((img) => !img.is_primary && img.sort_order > 0)?.url ||
        images[1]?.url ||
        primaryImage

      const variantList = items.map((item) => {
        const saleMyr =
          item.sale_price_myr != null && Number(item.sale_price_myr) > 0
            ? Number(item.sale_price_myr)
            : item.product_variants?.price_myr != null && Number(item.product_variants.price_myr) > 0
              ? Number(item.product_variants.price_myr)
              : null
        const origMyr =
          item.original_price_myr != null && Number(item.original_price_myr) > 0
            ? Number(item.original_price_myr)
            : item.product_variants?.price_myr != null && Number(item.product_variants.price_myr) > 0
              ? Number(item.product_variants.price_myr)
              : null
        return {
          id: item.product_variants?.id || '',
          sku: item.product_variants?.sku || '',
          name: item.product_variants?.name || '',
          price: Number(item.sale_price),
          compare_price: Number(item.original_price),
          price_myr: saleMyr,
          compare_price_myr: origMyr,
          stock: item.product_variants?.stock || 0,
          stock_my: item.product_variants?.stock_my ?? 0,
          weight_gram: null,
          is_active: true,
        }
      })

      const prices = items.map((i) => Number(i.sale_price))
      const comparePrices = items.map((i) => Number(i.original_price)).filter(Boolean)

      const minPrice = Math.min(...prices)
      const maxPrice = Math.max(...prices)
      const comparePrice = comparePrices.length > 0 ? Math.max(...comparePrices) : null

      const discountPercent =
        comparePrice && comparePrice > minPrice
          ? Math.round(((comparePrice - minPrice) / comparePrice) * 100)
          : null

      const myrSalePrices = variantList
        .map((v) => v.price_myr)
        .filter((p): p is number => typeof p === 'number' && p > 0)
      const myrOrigPrices = variantList
        .map((v) => v.compare_price_myr)
        .filter((p): p is number => typeof p === 'number' && p > 0)
      const minPriceMyr = myrSalePrices.length > 0 ? Math.min(...myrSalePrices) : null
      const maxPriceMyr = myrSalePrices.length > 0 ? Math.max(...myrSalePrices) : null
      const comparePriceMyr = myrOrigPrices.length > 0 ? Math.max(...myrOrigPrices) : null
      const discountPercentMyr =
        comparePriceMyr && minPriceMyr && comparePriceMyr > minPriceMyr
          ? Math.round(((comparePriceMyr - minPriceMyr) / comparePriceMyr) * 100)
          : null

      result.push({
        id: prodId,
        category_id: '',
        name: prod.name || 'Produk Flash Sale',
        slug: prod.slug || '',
        is_featured: false,
        created_at: new Date().toISOString(),
        categories: null,
        product_variants: variantList,
        product_images: images,
        minPrice,
        maxPrice,
        comparePrice,
        discountPercent,
        minPriceMyr,
        maxPriceMyr,
        comparePriceMyr,
        discountPercentMyr,
        isAvailableInMY: minPriceMyr != null && minPriceMyr > 0,
        primaryImage,
        hoverImage,
        hasMultipleColors: false,
        sizeVariants: variantList,
      })
    }

    return { mappedProducts: result, quotaMap: qMap }
  }, [activeFlashSale])

  useEffect(() => {
    if (!activeFlashSale) return

    const calculateTimeLeft = () => {
      const difference = +new Date(activeFlashSale.ends_at) - +new Date()

      if (difference <= 0) {
        setTimeLeft(null)
        return
      }

      setTimeLeft({
        hours: Math.floor(difference / (1000 * 60 * 60)),
        minutes: Math.floor((difference / 1000 / 60) % 60),
        seconds: Math.floor((difference / 1000) % 60),
      })
    }

    calculateTimeLeft()
    const timer = setInterval(calculateTimeLeft, 1000)

    return () => clearInterval(timer)
  }, [activeFlashSale])

  const visibleProducts = isMY
    ? mappedProducts.filter((p) => p.isAvailableInMY)
    : mappedProducts

  if (!activeFlashSale || !timeLeft) return null
  if (
    activeFlashSale.target_market &&
    activeFlashSale.target_market !== 'ALL' &&
    activeFlashSale.target_market !== market
  ) {
    return null
  }
  if (visibleProducts.length === 0) return null

  const formatNumber = (num: number) => String(num).padStart(2, '0')

  const displayProducts = isFullPage ? visibleProducts : visibleProducts.slice(0, 4)

  return (
    <section
      className={cn(
        'relative bg-brand-gold py-16 md:py-20 text-brand-plum',
        topEdge === 'flat' && 'border-t border-brand-gold-stroke/65',
        bottomEdge === 'flat' && 'border-b border-brand-gold-stroke/65',
        bottomEdge === 'scallop' && 'mb-6'
      )}
    >
      <SectionBandEdges
        topEdge={topEdge}
        bottomEdge={bottomEdge}
        fill="var(--color-brand-gold)"
        stroke="var(--color-brand-gold-stroke)"
        strokeOpacity={0.45}
      />

      <PageContainer className="relative z-20">
        <SectionHeader
          align="left"
          showDivider={false}
          eyebrow={isMY ? 'Limited Time Offer' : 'Penawaran Terbatas'}
          title={activeFlashSale.name || 'Flash Sale'}
          className="md:flex-row md:items-end md:justify-between md:mb-8 [&>span:first-child]:text-brand-plum [&_h2]:text-brand-plum"
        >
          <div className="flex items-center space-x-2.5 mt-4 md:mt-0">
            <span className="text-[10px] uppercase tracking-wider font-sans font-bold text-brand-plum/80 mr-1 mb-3">
              {isMY ? 'Ends In:' : 'Berakhir Dalam:'}
            </span>
            <div className="flex items-start space-x-1.5">
              <CountdownBox value={formatNumber(timeLeft.hours)} label={isMY ? 'Hrs' : 'Jam'} />
              <span className="text-brand-plum/60 font-bold pt-2">:</span>
              <CountdownBox value={formatNumber(timeLeft.minutes)} label={isMY ? 'Min' : 'Mnt'} />
              <span className="text-brand-plum/60 font-bold pt-2">:</span>
              <CountdownBox value={formatNumber(timeLeft.seconds)} label={isMY ? 'Sec' : 'Dtk'} />
            </div>
          </div>
        </SectionHeader>

        <div
          className={
            isFullPage
              ? 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 md:gap-6'
              : 'flex md:grid grid-cols-2 md:grid-cols-4 gap-x-4 gap-y-8 overflow-x-auto pb-4 md:pb-0 scrollbar-none snap-x'
          }
        >
          {displayProducts.map((product, index) => {
            const quota = quotaMap.get(product.id)
            const remaining = quota ? Math.max(0, quota.totalQuota - quota.totalSold) : null
            const soldPct =
              quota && quota.totalQuota > 0
                ? Math.min(100, Math.max(8, Math.round((quota.totalSold / quota.totalQuota) * 100)))
                : null

            return (
              <motion.div
                key={product.id}
                className={cn(
                  'flex flex-col gap-2',
                  isFullPage ? '' : 'w-[45vw] sm:w-[35vw] md:w-auto flex-shrink-0 snap-start'
                )}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.1 }}
                transition={{ duration: 0.5, delay: index * 0.08, ease: [0.16, 1, 0.3, 1] }}
              >
                <ProductCard product={product} />
                {quota && soldPct !== null && remaining !== null && (
                  <div className="px-2.5 py-1.5 bg-brand-card/90 border border-brand-plum/10 rounded-xl space-y-1">
                    <div className="flex items-center justify-between text-[9px] font-sans font-bold uppercase tracking-wider text-brand-plum">
                      <span>
                        {remaining <= 5
                          ? isMY
                            ? `Only ${remaining} left!`
                            : `Tersisa ${remaining} pcs!`
                          : isMY
                            ? `${quota.totalSold} Sold`
                            : `Terjual ${quota.totalSold} pcs`}
                      </span>
                      <span className="text-brand-sale">{soldPct}%</span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-brand-surface overflow-hidden">
                      <div
                        className="h-full rounded-full bg-brand-sale transition-all duration-500"
                        style={{ width: `${soldPct}%` }}
                      />
                    </div>
                  </div>
                )}
              </motion.div>
            )
          })}
        </div>

        {!isFullPage && visibleProducts.length > 4 && (
          <div className="flex justify-center mt-12">
            <Link href="/flash-sale">
              <Button variant="cta" size="md">
                {isMY ? 'View All Flash Sale' : 'Lihat Semua Flash Sale'}
              </Button>
            </Link>
          </div>
        )}
      </PageContainer>
    </section>
  )
}
