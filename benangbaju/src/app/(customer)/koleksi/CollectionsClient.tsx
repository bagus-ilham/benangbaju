'use client'

import React from 'react'
import { motion } from 'framer-motion'
import { SmartLink as Link, HandDrawnIcon } from '@/shared/components'
import Image from 'next/image'
import { PageHero, PageContainer } from '@/shared/components'
import { getProxiedImageUrl } from '@/lib/getImageUrl'
import { useMarket } from '@/shared/stores/marketStore'
import { staggerContainer, fadeUpItem } from '@/lib/motion'
import type { Collection } from '@/modules/collections/types'

interface CollectionsClientProps {
  collections: Collection[]
}

export function CollectionsClient({ collections }: CollectionsClientProps): React.JSX.Element {
  const market = useMarket()
  const isMY = market === 'MY'

  return (
    <div className="bg-brand-cream min-h-screen">
      <PageHero
        eyebrow={isMY ? 'Collections' : 'Daftar Koleksi'}
        title={isMY ? 'Curated Collections' : 'Koleksi Spesial'}
        subtitle={
          isMY
            ? 'Explore our limited editions and curated apparel series by Benangbaju.'
            : 'Jelajahi berbagai edisi dan koleksi produk kurasi premium dari Benangbaju.'
        }
        variant="dark"
      />

      <PageContainer className="pt-12 pb-20 md:pt-16 md:pb-24 page-content">
        <motion.div
          variants={staggerContainer}
          initial="hidden"
          animate="visible"
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 md:gap-6"
        >
          {collections.map((col) => (
            <motion.div key={col.id} variants={fadeUpItem}>
              <Link
                href={`/koleksi/${col.slug}`}
                className="group relative h-80 md:h-[28rem] w-full overflow-hidden bg-brand-surface/70 border border-brand-plum/10 block rounded-2xl shadow-xs hover:-translate-y-1.5 hover:shadow-[0_20px_40px_-10px_rgba(45,38,64,0.18)] transition-all duration-500"
              >
                {col.image_url ? (
                  <Image
                    src={getProxiedImageUrl(col.image_url)}
                    alt={col.name}
                    fill
                    sizes="(max-w-7xl) 33vw, 100vw"
                    className="object-cover transition-transform duration-700 group-hover:scale-110"
                  />
                ) : (
                  <div className="absolute inset-0 bg-brand-surface/60 flex items-center justify-center">
                    <span className="text-xs font-serif text-brand-plum/60">{col.name}</span>
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-brand-plum/90 via-brand-plum/25 to-transparent opacity-85 group-hover:opacity-95 transition-opacity duration-500 z-15" />

                <div className="absolute inset-0 flex flex-col items-center justify-end p-6 md:p-8 text-white text-center space-y-2.5 z-20">
                  <span className="px-2.5 py-0.5 bg-brand-gold/95 text-brand-plum rounded-full text-[9px] font-sans font-bold uppercase tracking-widest shadow-xs">
                    {isMY ? 'Curated Collection' : 'Koleksi Terpilih'}
                  </span>
                  <h2 className="text-2xl md:text-[28px] font-serif font-semibold tracking-tight leading-tight drop-shadow-xs">
                    {col.name}
                  </h2>
                  <div className="w-8 h-0.5 bg-brand-gold rounded-full group-hover:w-16 transition-all duration-500" />
                  {col.description && (
                    <p className="text-[11px] text-brand-cream/90 font-sans line-clamp-2 max-w-xs">
                      {col.description}
                    </p>
                  )}
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-sans font-bold uppercase tracking-widest text-brand-gold pt-1 opacity-85 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all">
                    <span>{isMY ? 'Explore Series' : 'Lihat Koleksi'}</span>
                    <HandDrawnIcon name="arrow-right" className="w-3 h-3 brightness-0 invert" />
                  </span>
                </div>
              </Link>
            </motion.div>
          ))}
        </motion.div>
      </PageContainer>
    </div>
  )
}
