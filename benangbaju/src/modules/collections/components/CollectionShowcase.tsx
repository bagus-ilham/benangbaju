'use client'

import React, { useRef } from 'react'
import Image from 'next/image'
import { motion } from 'framer-motion'
import { Collection } from '@/modules/collections/types'
import { ProductListItem } from '@/modules/products/types'
import {
  SmartLink as Link,
  HandDrawnIcon,
  SectionBandEdges,
  type SectionEdgeStyle,
} from '@/shared/components'
import { ProductCard } from '@/modules/products/components/ProductCard'
import { cn } from '@/lib/utils'
import { getProxiedImageUrl } from '@/lib/getImageUrl'
import { EASE_PREMIUM } from '@/lib/motion'
import { useMarket } from '@/shared/stores/marketStore'

interface CollectionShowcaseProps {
  collection: Collection
  products: ProductListItem[]
  index?: number
  topEdge?: SectionEdgeStyle
  bottomEdge?: SectionEdgeStyle
}

export function CollectionShowcase({
  collection,
  products,
  index = 0,
  topEdge,
  bottomEdge,
}: CollectionShowcaseProps): React.JSX.Element | null {
  const market = useMarket()
  const isMY = market === 'MY'
  const visibleProducts = (isMY ? products.filter((p) => p.isAvailableInMY) : products).slice(0, 4)
  const sliderRef = useRef<HTMLDivElement>(null)

  if (isMY && visibleProducts.length === 0) return null
  const isReversed = index % 2 === 1
  const resolvedTopEdge: SectionEdgeStyle = topEdge ?? 'flat'
  const resolvedBottomEdge: SectionEdgeStyle = bottomEdge ?? 'flat'
  const bgColor = isReversed ? 'bg-brand-blue-soft' : 'bg-brand-gold'
  const flatBorderColor = isReversed ? 'border-brand-blue-stroke/45' : 'border-brand-gold-stroke/55'
  const scallopFill = isReversed ? 'var(--color-brand-blue-soft)' : 'var(--color-brand-gold)'
  const scallopStroke = isReversed ? 'var(--color-brand-blue-stroke)' : 'var(--color-brand-gold-stroke)'
  const textColor = 'text-brand-plum'
  const textMuted = 'text-brand-plum/80'

  const scrollSlider = (direction: 'left' | 'right') => {
    if (sliderRef.current) {
      sliderRef.current.scrollBy({
        left: direction === 'left' ? -280 : 280,
        behavior: 'smooth',
      })
    }
  }

  return (
    <section
      className={cn(
        'relative w-full transition-colors duration-500',
        bgColor,
        resolvedTopEdge === 'flat' && ['border-t', flatBorderColor],
        resolvedBottomEdge === 'scallop' && 'mb-6'
      )}
    >
      <SectionBandEdges
        topEdge={resolvedTopEdge}
        bottomEdge={resolvedBottomEdge}
        fill={scallopFill}
        stroke={scallopStroke}
        strokeOpacity={0.45}
      />
      <div className="relative w-full overflow-hidden">
        <div
          className={cn(
            'relative z-10 flex flex-col lg:flex-row min-h-[600px] lg:h-[780px]',
            isReversed && 'lg:flex-row-reverse'
          )}
        >
          {/* Image Section with Scroll Reveal */}
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.7, ease: EASE_PREMIUM }}
            className="relative w-full lg:w-1/2 h-[400px] lg:h-full shrink-0 overflow-hidden"
          >
            {collection.image_url ? (
              <Image
                src={getProxiedImageUrl(collection.image_url)}
                alt={collection.name}
                fill
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="object-cover transition-transform duration-700 hover:scale-105"
                priority={index === 0}
              />
            ) : (
              <div className="w-full h-full bg-neutral-200 flex items-center justify-center">
                <span className="text-neutral-500 uppercase tracking-widest">{collection.name}</span>
              </div>
            )}
          </motion.div>

          {/* Content & Products Section */}
          <div className="flex flex-col justify-between w-full lg:w-1/2 py-12 lg:py-16 px-6 lg:px-14 overflow-hidden">
            {/* Top Text */}
            <motion.div
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.6, ease: EASE_PREMIUM }}
              className="max-w-xl mb-10"
            >
              <span className="inline-block text-sm font-accent font-bold text-brand-blue-text mb-1.5">
                {isMY ? 'Curated Series' : 'Edisi Kurasi'}
              </span>
              <h2
                className={cn(
                  'text-3xl md:text-4xl lg:text-5xl font-display font-semibold tracking-tight mb-4 transition-colors duration-500',
                  textColor
                )}
              >
                {collection.name}
              </h2>
              <div className="stitch-divider mb-5 max-w-[200px]" />
              {collection.description && (
                <p
                  className={cn(
                    'font-sans text-sm md:text-base leading-relaxed mb-7 transition-colors duration-500',
                    textMuted
                  )}
                >
                  {collection.description}
                </p>
              )}
              <div className="flex items-center justify-between gap-4">
                <Link
                  href={`/koleksi/${collection.slug}`}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-brand-plum hover:bg-[#3B3254] text-brand-cream font-heading font-bold uppercase tracking-wider text-[10px] transition-all shadow-xs group"
                >
                  <span>
                    {isMY ? `Explore ${collection.name}` : `Jelajahi ${collection.name}`}
                  </span>
                  <HandDrawnIcon
                    name="arrow-right"
                    className="w-3.5 h-3.5 brightness-0 invert transition-transform group-hover:translate-x-0.5"
                  />
                </Link>

                {visibleProducts.length > 2 && (
                  <div className="hidden sm:flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => scrollSlider('left')}
                      className="w-9 h-9 rounded-full bg-brand-card border border-brand-plum/15 flex items-center justify-center text-brand-plum hover:bg-brand-plum hover:text-brand-cream transition-colors shadow-2xs cursor-pointer group"
                      aria-label={isMY ? 'Scroll Left' : 'Geser Kiri'}
                    >
                      <HandDrawnIcon
                        name="chevron-left"
                        className="w-4 h-4 group-hover:brightness-0 group-hover:invert"
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollSlider('right')}
                      className="w-9 h-9 rounded-full bg-brand-card border border-brand-plum/15 flex items-center justify-center text-brand-plum hover:bg-brand-plum hover:text-brand-cream transition-colors shadow-2xs cursor-pointer group"
                      aria-label={isMY ? 'Scroll Right' : 'Geser Kanan'}
                    >
                      <HandDrawnIcon
                        name="chevron-right"
                        className="w-4 h-4 group-hover:brightness-0 group-hover:invert"
                      />
                    </button>
                  </div>
                )}
              </div>
            </motion.div>

            {/* Bottom Products Slider — clean card proportion without double wrapper frame */}
            <div className="relative w-full mt-auto">
              <div
                ref={sliderRef}
                className="flex gap-4 md:gap-5 overflow-x-auto snap-x snap-mandatory scrollbar-none pb-3 pt-1.5 px-0.5"
              >
                {visibleProducts.map((product) => (
                  <div key={product.id} className="w-[200px] md:w-[235px] shrink-0 snap-start">
                    <ProductCard product={product} />
                  </div>
                ))}

                {/* "View More" card at the end */}
                {visibleProducts.length > 0 && (
                  <div className="w-[170px] md:w-[200px] shrink-0 snap-start flex items-center justify-center">
                    <Link
                      href={`/koleksi/${collection.slug}`}
                      className="flex flex-col items-center justify-center gap-3 h-full w-full py-16 px-4 rounded-2xl bg-brand-card/70 hover:bg-brand-card border border-dashed border-brand-plum/20 hover:border-brand-plum/40 text-brand-plum transition-all group"
                    >
                      <div className="p-3.5 rounded-full bg-brand-plum text-brand-cream group-hover:scale-110 transition-transform shadow-sm">
                        <HandDrawnIcon name="arrow-right" className="w-4 h-4 brightness-0 invert" />
                      </div>
                      <span className="font-semibold text-xs uppercase tracking-wider">
                        {isMY ? 'View All' : 'Lihat Semua'}
                      </span>
                    </Link>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
