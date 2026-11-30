'use client'

import React, { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  SmartLink as Link,
  PageHero,
  PageContainer,
  Button,
  HandDrawnIcon,
  type HandDrawnIconName,
} from '@/shared/components'
import { useMarket } from '@/shared/stores/marketStore'
import { cn } from '@/lib/utils'

export function CaraBelanjaClient(): React.JSX.Element {
  const market = useMarket()
  const isMY = market === 'MY'
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0)

  const steps: Array<{
    handDrawnName: HandDrawnIconName
    title: string
    desc: string
  }> = isMY
    ? [
        {
          handDrawnName: 'shopping-bag',
          title: 'Browse & Add to Bag',
          desc: 'Explore our apparel catalog, choose your color variant, size (check our Inch size guide), and quantity. Click "+ Add to Bag" to save.',
        },
        {
          handDrawnName: 'tag',
          title: 'Review Bag & Apply Voucher',
          desc: 'Click the shopping bag icon on the top right to view your order summary. Select or enter promo voucher codes at checkout for special discounts.',
        },
        {
          handDrawnName: 'truck',
          title: 'Enter Shipping Address & Select Courier',
          desc: 'Click "Checkout" and enter your Malaysia address (West & East Malaysia, Postcode 01000–98999). International shipping rates will be calculated by package weight.',
        },
        {
          handDrawnName: 'kancing',
          title: 'Pay Instantly via DuitNow / TNG QR',
          desc: "Review your total order cost, then proceed to payment. Pay effortlessly in Ringgit using QRIS Cross-Border via DuitNow, Touch 'n Go, or Maybank MAE.",
        },
        {
          handDrawnName: 'clipboard-list',
          title: 'Track Live Delivery & Receive Package',
          desc: 'Once payment is confirmed, your order is dispatched from our Bandung atelier. Track your international airwaybill anytime in "My Account" → "My Orders".',
        },
      ]
    : [
        {
          handDrawnName: 'shopping-bag',
          title: 'Pilih Produk & Tambahkan ke Keranjang',
          desc: 'Telusuri katalog produk kami, pilih varian warna, ukuran, dan kuantitas yang diinginkan. Tekan tombol "+ Keranjang" atau "Beli Sekarang".',
        },
        {
          handDrawnName: 'tag',
          title: 'Periksa Keranjang & Gunakan Kupon Voucher',
          desc: 'Buka keranjang belanja di kanan atas untuk melihat ringkasan pesanan. Anda juga dapat langsung mengklik tiket voucher yang tersedia di halaman checkout.',
        },
        {
          handDrawnName: 'truck',
          title: 'Isi Alamat & Pilih Kurir Pengiriman',
          desc: 'Gunakan pencarian otomatis kecamatan untuk mengisi alamat lengkap Anda dengan cepat, lalu pilih layanan ekspedisi beserta estimasi tibanya.',
        },
        {
          handDrawnName: 'kancing',
          title: 'Lakukan Pembayaran Instan (DOKU Checkout)',
          desc: 'Pilih metode pembayaran otomatis: QRIS, Virtual Account Bank (BCA, Mandiri, BNI, BRI, dll.), e-Wallet, atau Minimarket. Pembayaran terverifikasi otomatis tanpa perlu kirim bukti transfer.',
        },
        {
          handDrawnName: 'clipboard-list',
          title: 'Pantau Status & Lacak Nomor Resi',
          desc: 'Setelah pembayaran terkonfirmasi, pesanan segera dikemas dan dikirim dari Bandung. Pantau status & nomor resi kapan saja di menu "Pesanan Saya".',
        },
      ]

  const faqs = isMY
    ? [
        {
          q: 'Do I need to manually upload payment proof?',
          a: 'No. All payments via DuitNow / Cross-Border QRIS are verified automatically within seconds.',
        },
        {
          q: 'How do I choose the right size?',
          a: 'Every product detail page includes a "Size Guide" button with measurements in both Centimeters (CM) and Inches (INCH).',
        },
        {
          q: 'Can I ship to Sabah or Sarawak?',
          a: 'Yes! We ship directly from Bandung to both Peninsular (West) and East Malaysia (Postcodes 01000–98999).',
        },
      ]
    : [
        {
          q: 'Apakah saya perlu konfirmasi bukti transfer manual?',
          a: 'Tidak perlu. Seluruh metode pembayaran (QRIS, Virtual Account, E-Wallet, Minimarket) terverifikasi secara otomatis oleh sistem dalam hitungan detik.',
        },
        {
          q: 'Bagaimana cara memastikan ukuran pakaian pas?',
          a: 'Klik tombol "Panduan Ukuran" di setiap halaman detail produk untuk melihat tabel dimensi lengkap dalam satuan CM maupun INCH.',
        },
        {
          q: 'Kapan pesanan saya dikirim setelah pembayaran berhasil?',
          a: 'Pesanan yang pembayarannya terverifikasi sebelum pukul 15:00 WIB dikirim pada hari kerja yang sama dari gudang Bandung kami.',
        },
      ]

  return (
    <div className="min-h-screen bg-brand-cream font-sans">
      <PageHero
        eyebrow={isMY ? 'Shopping Guide' : 'Panduan Belanja'}
        title={isMY ? 'How to Shop' : 'Cara Belanja'}
        subtitle={
          isMY
            ? 'Shopping with Benangbaju is seamless and secure. Follow these 5 simple steps.'
            : 'Belanja di Benangbaju sangatlah praktis dan aman. Ikuti 5 langkah mudah berikut.'
        }
      />

      <PageContainer size="md" className="pt-12 pb-20 md:pt-16 md:pb-24 page-content space-y-14">
        {/* Vertical Stitch Timeline Steps */}
        <div className="relative pl-6 sm:pl-8 border-l-2 border-dashed border-brand-blue-stroke space-y-6">
          {steps.map((step, index) => (
            <div key={index} className="relative">
              {/* Step Number Node */}
              <div className="absolute -left-[37px] sm:-left-[45px] top-6 w-6 h-6 rounded-full bg-brand-plum text-brand-cream text-[11px] font-sans font-bold flex items-center justify-center ring-4 ring-brand-cream">
                {index + 1}
              </div>

              <div className="bg-brand-card border border-brand-plum/12 rounded-2xl p-5 sm:p-7 flex flex-col sm:flex-row gap-5 items-start shadow-[0_6px_24px_-12px_rgba(45,38,64,0.08)] hover:shadow-md hover:-translate-y-0.5 transition-all duration-300">
                <div className="w-11 h-11 rounded-2xl bg-brand-gold/65 border border-brand-gold-stroke/60 text-brand-plum flex items-center justify-center shrink-0">
                  <HandDrawnIcon name={step.handDrawnName} className="h-5 w-5" />
                </div>
                <div className="space-y-1.5 flex-1">
                  <h2 className="font-serif font-semibold text-base sm:text-lg tracking-tight text-brand-plum">
                    {step.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed font-sans">
                    {step.desc}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* FAQ Accordion */}
        <div className="space-y-4 pt-2">
          <div className="space-y-1">
            <span className="inline-block text-sm font-accent font-bold text-brand-blue-text">
              FAQ
            </span>
            <h2 className="text-xl font-serif font-semibold tracking-tight text-brand-plum">
              {isMY ? 'Frequently Asked Questions' : 'Pertanyaan yang Sering Diajukan'}
            </h2>
          </div>

          <div className="space-y-2.5">
            {faqs.map((faq, idx) => {
              const isOpen = openFaqIdx === idx
              return (
                <div
                  key={idx}
                  className="bg-brand-card border border-brand-plum/12 rounded-2xl overflow-hidden shadow-2xs"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                    className="w-full flex items-center justify-between px-5 py-4 text-left text-xs sm:text-sm font-sans font-semibold text-brand-plum hover:bg-brand-gold/25 transition-colors cursor-pointer gap-3"
                    aria-expanded={isOpen}
                  >
                    <span>{faq.q}</span>
                    <HandDrawnIcon
                      name="chevron-down"
                      className={cn(
                        'w-4 h-4 shrink-0 text-brand-plum/60 transition-transform duration-200',
                        isOpen && 'rotate-180 text-brand-plum'
                      )}
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        className="overflow-hidden"
                      >
                        <p className="px-5 pb-4 text-xs text-neutral-600 leading-relaxed border-t border-brand-plum/8 pt-3">
                          {faq.a}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )
            })}
          </div>
        </div>

        {/* Action Button */}
        <div className="text-center pt-2">
          <Link href="/produk">
            <Button variant="cta" size="lg" className="inline-flex items-center gap-2 font-bold">
              <span>{isMY ? 'Start Shopping Now' : 'Mulai Belanja Sekarang'}</span>
              <HandDrawnIcon name="arrow-right" className="h-4 w-4 brightness-0 invert" />
            </Button>
          </Link>
        </div>
      </PageContainer>
    </div>
  )
}
