import React from 'react'
import Image from 'next/image'
import { PageHero } from '@/shared/components/PageHero'
import { PageContainer } from '@/shared/components/PageContainer'
import { SmartLink as Link } from '@/shared/components/SmartLink'
import { Button } from '@/shared/components/Button'
import { HandDrawnIcon } from '@/shared/components/HandDrawnIcon'
import type { Market } from '@/shared/stores/marketStore'

export function TentangContent({ market }: { market: Market }): React.JSX.Element {
  const isMY = market === 'MY'

  return (
    <div className="min-h-screen bg-brand-cream font-sans">
      <PageHero
        eyebrow={isMY ? 'Our Story & Vision' : 'Kisah & Visi'}
        title={isMY ? 'About Us' : 'Tentang Kami'}
        subtitle={
          isMY
            ? 'Discover Benangbaju, a Bandung-born apparel brand blending timeless simplicity with unique contemporary details.'
            : 'Kenali perjalanan Benangbaju sebagai brand fashion asal Bandung yang memadukan kesederhanaan dan gaya unik.'
        }
      />

      <PageContainer size="md" className="pt-12 pb-20 md:pt-16 md:pb-24 page-content">
        <div className="max-w-3xl mx-auto space-y-10">
          {/* Main Story Card */}
          <div className="relative overflow-hidden flex flex-col sm:flex-row items-center sm:items-start gap-6 p-6 sm:p-9 bg-brand-card border border-brand-plum/12 rounded-3xl shadow-[0_10px_32px_-12px_rgba(45,38,64,0.08)] animate-slide-up">
            <div className="card-accent-bar" aria-hidden="true" />
            <div className="relative w-16 h-16 shrink-0 p-3 rounded-2xl bg-brand-gold/65 border border-brand-gold-stroke/60 flex items-center justify-center">
              <div className="relative w-full h-full">
                <Image
                  src="/image/svg/logo/logo-jarum-benang.svg"
                  alt="Gulungan Benang Logo"
                  fill
                  className="object-contain"
                />
              </div>
            </div>
            <div className="space-y-4 text-sm leading-relaxed text-neutral-600">
              <p>
                {isMY ? (
                  <>
                    Founded in Bandung in 2021, Benangbaju lives by the motto{' '}
                    <span className="font-bold text-brand-plum">
                      &ldquo;Show How Really Well-Dressed You Are.&rdquo;
                    </span>{' '}
                    We exist to help you express your true individuality through pieces that are
                    thoughtfully simple yet distinctly charming.
                  </>
                ) : (
                  <>
                    Kami adalah brand fashion asal Bandung yang berdiri tahun 2021. Sesuai dengan
                    tagline kami,{' '}
                    <span className="font-bold text-brand-plum">
                      &ldquo;Show How Really Well-Dressed You Are,&rdquo;
                    </span>{' '}
                    Benangbaju hadir untuk membantu kamu menunjukkan bahwa kamu dapat
                    mengekspresikan diri lewat sepotong pakaian yang sederhana namun unik.
                  </>
                )}
              </p>
              <p className="font-accent text-lg sm:text-xl text-brand-plum pt-1">
                {isMY
                  ? 'Express your genuine personality and distinct style with creations from Benangbaju.'
                  : 'Ungkapkan kepribadian dan gaya unikmu dengan menggunakan produk dari Benangbaju.'}
              </p>
            </div>
          </div>

          {/* Atelier Highlights Strip */}
          <div className="grid grid-cols-3 gap-3 sm:gap-4">
            {[
              {
                num: '2021',
                label: isMY ? 'Born in Bandung' : 'Berdiri di Bandung',
              },
              {
                num: '100%',
                label: isMY ? 'Curated Craft' : 'Jahitan Terkurasi',
              },
              {
                num: 'ID · MY',
                label: isMY ? 'Regional Delivery' : 'Pengiriman Lintas Negara',
              },
            ].map((stat) => (
              <div
                key={stat.num}
                className="p-4 sm:p-5 bg-brand-gold/55 border border-brand-gold-stroke/60 rounded-2xl text-center space-y-1"
              >
                <span className="block text-lg sm:text-2xl font-sans font-bold text-brand-plum tracking-tight">
                  {stat.num}
                </span>
                <span className="block text-[10px] sm:text-[11px] font-sans font-semibold text-brand-plum/80 uppercase tracking-wider">
                  {stat.label}
                </span>
              </div>
            ))}
          </div>

          {/* Core Values */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="border border-brand-plum/12 p-6 md:p-8 space-y-3 bg-brand-card rounded-3xl shadow-2xs hover:shadow-md hover:-translate-y-0.5 transition-all duration-300">
              <span className="inline-block text-base font-accent font-bold text-brand-blue-text leading-none">
                {isMY ? 'Value 01' : 'Nilai 01'}
              </span>
              <h2 className="text-xl font-serif font-semibold tracking-tight text-brand-plum">
                {isMY ? 'Thoughtful Simplicity' : 'Kesederhanaan yang Bermakna'}
              </h2>
              <p className="text-xs md:text-sm text-neutral-600 leading-relaxed font-sans">
                {isMY
                  ? 'Apparel should complement your daily flow effortlessly without overcomplicating comfort.'
                  : 'Pakaian seharusnya melengkapi keseharianmu tanpa harus berlebihan, mengutamakan kenyamanan di setiap helai benang.'}
              </p>
            </div>

            <div className="border border-brand-plum/12 p-6 md:p-8 space-y-3 bg-brand-card rounded-3xl shadow-2xs hover:shadow-md hover:-translate-y-0.5 transition-all duration-300">
              <span className="inline-block text-base font-accent font-bold text-brand-blue-text leading-none">
                {isMY ? 'Value 02' : 'Nilai 02'}
              </span>
              <h2 className="text-xl font-serif font-semibold tracking-tight text-brand-plum">
                {isMY ? 'Bandung Craftsmanship' : 'Karakter Khas Bandung'}
              </h2>
              <p className="text-xs md:text-sm text-neutral-600 leading-relaxed font-sans">
                {isMY
                  ? 'Lovingly crafted in Bandung with curated fabrics and meticulous stitching to bring timeless wardrobe essentials.'
                  : 'Dibuat dengan cermat di Bandung, memadukan bahan pilihan dan detail jahitan rapi yang awet untuk dikenakan kapan pun.'}
              </p>
            </div>
          </div>

          {/* CTA */}
          <div className="pt-4 text-center">
            <Link href="/produk">
              <Button variant="cta" size="md" className="inline-flex items-center gap-2">
                <span>{isMY ? 'Explore Collection' : 'Jelajahi Koleksi Kami'}</span>
                <HandDrawnIcon name="arrow-right" className="w-3.5 h-3.5 brightness-0 invert" />
              </Button>
            </Link>
          </div>
        </div>
      </PageContainer>
    </div>
  )
}
