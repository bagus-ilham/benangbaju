import React from 'react'
import { PageHero } from '@/shared/components/PageHero'
import { PageContainer } from '@/shared/components/PageContainer'
import { HandDrawnIcon } from '@/shared/components/HandDrawnIcon'
import type { Market } from '@/shared/stores/marketStore'

export function KontakContent({ market }: { market: Market }): React.JSX.Element {
  const isMY = market === 'MY'

  const whatsappNumber = '6285179747449'
  const whatsappMessage = encodeURIComponent(
    isMY
      ? 'Hello Benangbaju, I would like to inquire about your apparel / my order.'
      : 'Halo Benangbaju, saya ingin bertanya tentang produk / pesanan saya.'
  )
  const whatsappUrl = `https://wa.me/${whatsappNumber}?text=${whatsappMessage}`

  return (
    <div className="min-h-screen bg-brand-cream font-sans">
      <PageHero
        eyebrow={isMY ? 'Customer Care' : 'Layanan Pelanggan'}
        title={isMY ? 'Contact Us' : 'Hubungi Kami'}
        subtitle={
          isMY
            ? 'Our customer service team is ready to assist with sizing guides (CM/INCH), Malaysia shipping, and order inquiries.'
            : 'Tim customer service kami siap membantu informasi produk, panduan ukuran (CM/INCH), pengiriman domestik & Malaysia, serta kendala pesanan.'
        }
      />
      <PageContainer size="md" className="pt-12 pb-20 md:pb-24 space-y-12 page-content">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
          {/* Contact Details Card */}
          <div className="relative overflow-hidden border border-brand-plum/12 p-7 sm:p-8 space-y-6 bg-brand-card rounded-3xl shadow-[0_8px_28px_-12px_rgba(45,38,64,0.08)] animate-slide-up">
            <div className="card-accent-bar" aria-hidden="true" />
            <h2 className="font-serif text-brand-plum font-semibold text-lg tracking-tight border-b border-brand-plum/10 pb-3 pt-0.5">
              {isMY ? 'Customer Care & Operating Hours' : 'Layanan Pelanggan & Jam Operasional'}
            </h2>
            <div className="space-y-5 text-xs text-neutral-600">
              <div className="flex items-start space-x-3">
                <div className="p-2 rounded-xl bg-brand-gold/65 border border-brand-gold-stroke/60 shrink-0">
                  <HandDrawnIcon name="clock" className="h-4 w-4 text-brand-plum" />
                </div>
                <div className="space-y-1">
                  <p className="font-bold text-brand-plum">
                    {isMY ? 'Operating Hours (Dual Timezone)' : 'Jam Operasional (Dual Timezone)'}
                  </p>
                  <p className="font-medium text-neutral-700">
                    {isMY ? 'Monday – Friday: ' : 'Senin – Jumat: '}
                    <span className="font-bold text-brand-plum">08:00 – 15:00 WIB</span>{' '}
                    <span className="text-neutral-400 text-[11px]">/ 09:00 – 16:00 MYT</span>
                  </p>
                  <p className="font-medium text-neutral-700">
                    {isMY ? 'Saturday: ' : 'Sabtu: '}
                    <span className="font-bold text-brand-plum">09:00 – 14:00 WIB</span>{' '}
                    <span className="text-neutral-400 text-[11px]">/ 10:00 – 15:00 MYT</span>
                  </p>
                  <p className="text-neutral-400 text-[11px] pt-0.5">
                    {isMY
                      ? 'Sunday & Public Holidays: Closed'
                      : 'Minggu & Hari Libur Nasional: Libur'}
                  </p>
                </div>
              </div>

              <div className="flex items-start space-x-3">
                <div className="p-2 rounded-xl bg-brand-blue-soft border border-brand-blue-stroke/60 shrink-0">
                  <HandDrawnIcon name="mail" className="h-4 w-4 text-brand-plum" />
                </div>
                <div>
                  <p className="font-bold text-brand-plum mb-0.5">Email</p>
                  <a
                    href="mailto:support@benangbaju.com"
                    className="hover:underline text-brand-blue-text font-semibold hover:text-brand-plum transition"
                  >
                    support@benangbaju.com
                  </a>
                </div>
              </div>

              <div className="flex items-start space-x-3">
                <div className="p-2 rounded-xl bg-brand-gold/65 border border-brand-gold-stroke/60 shrink-0">
                  <HandDrawnIcon name="map-pin" className="h-4 w-4 text-brand-plum" />
                </div>
                <div>
                  <p className="font-bold text-brand-plum mb-0.5">
                    {isMY ? 'Atelier & Warehouse Address' : 'Lokasi Gudang & Workshop'}
                  </p>
                  <p className="text-neutral-500 leading-relaxed font-sans text-[11px]">
                    Jl. Sukajadi No. 120, Kota Bandung, Jawa Barat 40164, Indonesia
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* WhatsApp Direct Help Card */}
          <div className="relative overflow-hidden border border-brand-plum/12 p-7 sm:p-8 space-y-6 bg-brand-card rounded-3xl shadow-[0_8px_28px_-12px_rgba(45,38,64,0.08)] animate-slide-up flex flex-col justify-between">
            <div className="card-accent-bar" aria-hidden="true" />
            <div className="space-y-4 pt-0.5">
              <div className="flex items-center justify-between border-b border-brand-plum/10 pb-3">
                <h2 className="font-serif text-brand-plum font-semibold text-lg tracking-tight">
                  {isMY ? 'Instant WhatsApp Consultation' : 'Konsultasi Instan WhatsApp'}
                </h2>
                <span className="px-2.5 py-0.5 rounded-full bg-brand-blue-soft border border-brand-blue-stroke text-[9px] font-bold uppercase tracking-wider text-brand-plum">
                  Fast Reply
                </span>
              </div>
              <p className="text-xs sm:text-[13px] text-neutral-600 leading-relaxed font-sans">
                {isMY
                  ? 'Need sizing advice in inches or have questions regarding cross-border shipping to Malaysia? Chat directly with our customer support.'
                  : 'Punya pertanyaan mengenai ukuran, bahan pakaian, atau kendala pemesanan? Hubungi admin customer care kami melalui WhatsApp untuk respon cepat.'}
              </p>

              <div className="p-4 rounded-2xl bg-brand-gold/45 border border-brand-gold-stroke/60 text-[11px] text-brand-plum/85 leading-relaxed">
                {isMY
                  ? 'Tip: Share your height & weight or your order number so our team can help you right away.'
                  : 'Tips: Sertakan tinggi/berat badan untuk rekomendasi ukuran, atau nomor pesanan jika ingin dibantu pengecekan paket.'}
              </div>
            </div>

            <div className="pt-4">
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center w-full py-3.5 px-6 bg-brand-plum hover:bg-[#3B3254] text-brand-cream rounded-xl text-xs font-bold uppercase tracking-widest transition-all shadow-[0_8px_20px_-6px_rgba(45,38,64,0.35)] hover:-translate-y-0.5 gap-2"
              >
                <HandDrawnIcon name="whatsapp" className="h-4 w-4 brightness-0 invert" />
                <span>{isMY ? 'Chat on WhatsApp' : 'Hubungi via WhatsApp'}</span>
              </a>
            </div>
          </div>
        </div>
      </PageContainer>
    </div>
  )
}
