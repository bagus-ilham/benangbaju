import React from 'react'
import { PageHero } from '@/shared/components/PageHero'
import { PageContainer } from '@/shared/components/PageContainer'
import { HandDrawnIcon } from '@/shared/components/HandDrawnIcon'
import { MarketFlagIcon } from '@/shared/components/MarketSwitcher'
import type { Market } from '@/shared/stores/marketStore'

export function PengirimanContent({ market }: { market: Market }): React.JSX.Element {
  const isMY = market === 'MY'

  const domesticPartners = [
    {
      name: 'JNE (Reguler / Oke / Yes)',
      area: isMY ? 'All Indonesia' : 'Seluruh Indonesia',
      timeline: isMY
        ? '1 – 3 business days (YES), 2 – 5 business days (REG)'
        : '1 – 3 hari kerja (YES), 2 – 5 hari kerja (REG)',
    },
    {
      name: 'J&T Express',
      area: isMY ? 'All Indonesia' : 'Seluruh Indonesia',
      timeline: isMY ? '2 – 4 business days' : '2 – 4 hari kerja',
    },
    {
      name: 'SiCepat (Reg / Best)',
      area: isMY ? 'All Indonesia' : 'Seluruh Indonesia',
      timeline: isMY
        ? '1 – 3 business days (BEST), 2 – 4 business days (REG)'
        : '1 – 3 hari kerja (BEST), 2 – 4 hari kerja (REG)',
    },
    {
      name: 'POS Indonesia',
      area: isMY ? 'All Indonesia & Remote Areas' : 'Seluruh Indonesia & Daerah Pelosok',
      timeline: isMY ? '3 – 7 business days' : '3 – 7 hari kerja',
    },
  ]

  const internationalPartners = [
    {
      name: 'Ninja Van International (West Malaysia)',
      area: isMY
        ? 'Peninsular Malaysia (Postcodes 01000–86999)'
        : 'Semenanjung Malaysia (Poskod 01000–86999)',
      timeline: isMY
        ? '3 – 7 business days (Cross-border Air Freight)'
        : '3 – 7 hari kerja (Cross-border Air Freight)',
    },
    {
      name: 'Lion Parcel INTERPACK (West & East Malaysia)',
      area: isMY
        ? 'All Malaysia (Postcodes 01000–98999)'
        : 'Seluruh Malaysia (Poskod 01000–98999)',
      timeline: isMY
        ? '3 – 7 days (West) / 7 – 14 days (East)'
        : '3 – 7 hari (Barat) / 7 – 14 hari (Timur)',
    },
    {
      name: 'International Air Express (East Malaysia)',
      area: isMY
        ? 'Sabah, Sarawak & WP Labuan (Postcodes 87000–98999)'
        : 'Sabah, Sarawak & WP Labuan (Poskod 87000–98999)',
      timeline: isMY
        ? '7 – 14 business days (Cross-border Air)'
        : '7 – 14 hari kerja (Cross-border Air)',
    },
  ]

  return (
    <div className="min-h-screen bg-brand-cream font-sans">
      <PageHero
        eyebrow={isMY ? 'Logistics & Delivery' : 'Logistik & Pengiriman'}
        title={isMY ? 'Shipping Information' : 'Informasi Pengiriman'}
        subtitle={
          isMY
            ? 'Policies, delivery schedules, and courier partners for domestic Indonesia & international Malaysia.'
            : 'Kebijakan, jadwal, dan mitra ekspedisi pengiriman domestik Indonesia & internasional Malaysia.'
        }
      />
      <PageContainer size="md" className="pt-12 pb-20 md:pb-24 page-content">
        <div className="max-w-3xl mx-auto space-y-12">
          {/* Delivery Terms Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            <div className="border border-brand-plum/12 p-6 space-y-3 bg-brand-card rounded-2xl shadow-2xs hover:shadow-md hover:-translate-y-0.5 transition-all duration-300">
              <div className="p-2.5 bg-brand-blue-soft border border-brand-blue-stroke/60 w-max rounded-xl">
                <HandDrawnIcon name="package" className="h-4 w-4" />
              </div>
              <h2 className="font-serif text-brand-plum font-semibold text-base tracking-tight">
                {isMY ? 'Weight Calculation' : 'Perhitungan Berat'}
              </h2>
              <p className="text-xs text-neutral-600 leading-relaxed">
                {isMY
                  ? 'Product weight is calculated in grams. Total parcel weight is rounded up to the nearest 1,000 grams (1 kg) in accordance with domestic and export courier regulations.'
                  : 'Berat produk dihitung dalam satuan gram. Total berat pesanan akan dibulatkan ke atas per 1.000 gram (1 kg) sesuai regulasi ekspedisi rekanan domestik maupun ekspor.'}
              </p>
            </div>

            <div className="border border-brand-plum/12 p-6 rounded-2xl space-y-3 bg-brand-card shadow-2xs hover:shadow-md hover:-translate-y-0.5 transition-all duration-300">
              <div className="p-2.5 bg-brand-gold/70 border border-brand-gold-stroke/60 rounded-xl w-max">
                <HandDrawnIcon name="hanger" className="h-4 w-4" />
              </div>
              <h2 className="font-serif text-brand-plum font-semibold text-base tracking-tight">
                {isMY ? 'Dispatch Schedule' : 'Jadwal Kirim'}
              </h2>
              <p className="text-xs text-neutral-600 leading-relaxed">
                {isMY
                  ? 'Orders with verified payment before 16:00 MYT (15:00 WIB) are dispatched on the same business day. Orders placed after this cutoff are handed over to couriers on the next working day.'
                  : 'Pesanan dengan pembayaran terverifikasi sebelum pukul 15:00 WIB (16:00 MYT) diproses pada hari kerja yang sama. Setelah jam tersebut, paket diserahkan ke kurir pada hari kerja berikutnya.'}
              </p>
            </div>

            <div className="border border-brand-plum/12 p-6 rounded-2xl space-y-3 bg-brand-card shadow-2xs hover:shadow-md hover:-translate-y-0.5 transition-all duration-300">
              <div className="p-2.5 bg-brand-blue-soft border border-brand-blue-stroke/60 rounded-xl w-max">
                <HandDrawnIcon name="clothes" className="h-4 w-4" />
              </div>
              <h2 className="font-serif text-brand-plum font-semibold text-base tracking-tight">
                {isMY ? 'Transit Guarantee' : 'Garansi Asuransi'}
              </h2>
              <p className="text-xs text-neutral-600 leading-relaxed">
                {isMY
                  ? 'Every parcel is covered by courier delivery guarantees. In the unlikely event of parcel loss in transit, a replacement or full resolution will be provided.'
                  : 'Setiap pengiriman paket dilindungi jaminan ekspedisi. Apabila paket terbukti hilang dalam perjalanan, kami akan mengirimkan paket pengganti atau memberikan solusi terbaik.'}
              </p>
            </div>
          </div>

          {/* Domestic Courier Section */}
          <div className="space-y-4 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-lg font-semibold tracking-tight text-brand-plum flex items-center gap-2">
                <MarketFlagIcon market="ID" className="w-5 h-5" />
                <span>
                  {isMY
                    ? 'Domestic Delivery Partners (Indonesia)'
                    : 'Mitra Ekspedisi Domestik (Indonesia)'}
                </span>
              </h2>
              <span className="text-[10px] font-bold text-brand-plum bg-brand-gold/65 border border-brand-gold-stroke/60 px-2.5 py-1 rounded-full uppercase tracking-wider">
                {isMY ? 'Bandung Warehouse (40164)' : 'Gudang Bandung (40164)'}
              </span>
            </div>

            <div className="border border-brand-plum/12 overflow-x-auto rounded-2xl bg-brand-card shadow-2xs">
              <table className="w-full text-left border-collapse text-xs font-sans">
                <thead>
                  <tr className="bg-brand-gold/55 border-b border-brand-plum/10 text-brand-plum font-bold uppercase tracking-wider text-[10px]">
                    <th className="p-4">{isMY ? 'Courier' : 'Ekspedisi'}</th>
                    <th className="p-4">{isMY ? 'Coverage Area' : 'Cakupan Wilayah'}</th>
                    <th className="p-4">
                      {isMY ? 'Estimated Delivery Time (ETD)' : 'Estimasi Pengiriman (ETD)'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-plum/8 font-medium text-neutral-600">
                  {domesticPartners.map((partner, idx) => (
                    <tr key={idx} className="hover:bg-brand-cream/60 transition-colors">
                      <td className="p-4 font-bold text-brand-plum">{partner.name}</td>
                      <td className="p-4">{partner.area}</td>
                      <td className="p-4">{partner.timeline}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* International Courier Section */}
          <div className="space-y-4 pt-4 border-t border-brand-plum/10">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-lg font-semibold tracking-tight text-brand-plum flex items-center gap-2">
                <MarketFlagIcon market="MY" className="w-5 h-5" />
                <span>
                  {isMY
                    ? 'International Shipping: Peninsular & East Malaysia'
                    : 'Pengiriman Internasional: Seluruh Malaysia (Barat & Timur)'}
                </span>
              </h2>
              <span className="text-[10px] font-bold text-brand-plum bg-brand-blue-soft border border-brand-blue-stroke px-2.5 py-1 rounded-full uppercase tracking-wider">
                {isMY ? 'Official Export' : 'Ekspor Resmi'}
              </span>
            </div>

            <div className="border border-brand-blue-stroke/80 overflow-x-auto rounded-2xl bg-brand-card shadow-2xs">
              <table className="w-full text-left border-collapse text-xs font-sans">
                <thead>
                  <tr className="bg-brand-blue-soft/75 border-b border-brand-blue-stroke/70 text-brand-plum font-bold uppercase tracking-wider text-[10px]">
                    <th className="p-4">{isMY ? 'Courier Service' : 'Layanan Ekspedisi'}</th>
                    <th className="p-4">{isMY ? 'Postcode Coverage' : 'Cakupan Poskod'}</th>
                    <th className="p-4">
                      {isMY ? 'Estimated Delivery Time (ETD)' : 'Estimasi Waktu Tiba (ETD)'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-plum/8 font-medium text-neutral-600">
                  {internationalPartners.map((partner, idx) => (
                    <tr key={idx} className="hover:bg-brand-blue-soft/25 transition-colors">
                      <td className="p-4 font-bold text-brand-plum">{partner.name}</td>
                      <td className="p-4">{partner.area}</td>
                      <td className="p-4">{partner.timeline}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* International Shipping Details Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="p-5 bg-brand-card border border-brand-plum/12 rounded-2xl space-y-2 shadow-2xs">
                <h3 className="font-bold text-xs text-brand-plum uppercase tracking-wider flex items-center gap-1.5">
                  <HandDrawnIcon name="map-pin" className="h-3.5 w-3.5 text-brand-plum" />
                  <span>
                    {isMY
                      ? '16 Malaysian States & Federal Territories'
                      : 'Cakupan 16 Negeri & Wilayah Persekutuan'}
                  </span>
                </h3>
                <p className="text-[11px] text-neutral-600 leading-relaxed font-sans">
                  {isMY
                    ? 'Serving Peninsular Malaysia (West: postcodes 01000–86999) as well as Sabah, Sarawak, and Federal Territory of Labuan (East: postcodes 87000–98999). P.O. Box addresses are not supported by international air couriers.'
                    : 'Melayani Semenanjung Malaysia (Barat: poskod 01000–86999) serta Sabah, Sarawak, dan Wilayah Persekutuan Labuan (Timur: poskod 87000–98999). Alamat P.O. Box tidak didukung oleh kurir udara internasional.'}
                </p>
              </div>

              <div className="p-5 bg-brand-card border border-brand-plum/12 rounded-2xl space-y-2 shadow-2xs">
                <h3 className="font-bold text-xs text-brand-plum uppercase tracking-wider flex items-center gap-1.5">
                  <HandDrawnIcon name="package" className="h-3.5 w-3.5 text-brand-plum" />
                  <span>
                    {isMY ? 'Shipping Rates & Weight Limits' : 'Ongkos Kirim & Batas Berat'}
                  </span>
                </h3>
                <p className="text-[11px] text-neutral-600 leading-relaxed font-sans">
                  {isMY
                    ? 'International shipping rates are automatically calculated per 1 kg (1,000 grams). The maximum weight limit per export parcel is 30,000 grams (30 kg) per order, with automated multi-AWB support if oversized orders require multiple packages.'
                    : 'Ongkos kirim internasional dihitung otomatis berdasarkan kelipatan berat per 1 kg (1.000 gram). Batas bobot maksimal untuk pesanan kargo ekspor adalah 30.000 gram (30 kg) per transaksi, dengan dukungan multi-resi (multi-AWB) otomatis apabila paket besar dibagi menjadi beberapa koli.'}
                </p>
              </div>

              <div className="p-5 bg-brand-card border border-brand-plum/12 rounded-2xl space-y-2 shadow-2xs">
                <h3 className="font-bold text-xs text-brand-plum uppercase tracking-wider flex items-center gap-1.5">
                  <HandDrawnIcon name="clipboard-list" className="h-3.5 w-3.5 text-brand-plum" />
                  <span>
                    {isMY
                      ? 'Customs Duties & Taxes (DDU / De Minimis)'
                      : 'Bea Masuk & Pajak (DDU / De Minimis)'}
                  </span>
                </h3>
                <p className="text-[11px] text-neutral-600 leading-relaxed font-sans">
                  {isMY
                    ? 'Parcels are delivered under Delivered Duty Unpaid (DDU) terms. In accordance with Royal Malaysian Customs Department (JKDM) regulations, imported goods with CIF value ≤ RM 500 are exempt from import duties (De Minimis). If orders exceed RM 500, import taxes (SST/LVG) and customs administrative fees are the responsibility of the recipient.'
                    : 'Pengiriman menggunakan skema Delivered Duty Unpaid (DDU). Sesuai regulasi Kastam Diraja Malaysia (JKDM), paket barang impor bernilai CIF ≤ RM 500 bebas bea masuk (De Minimis). Jika pesanan melebihi RM 500, pajak impor (SST/LVG) atau biaya administrasi pabean menjadi tanggung jawab penerima.'}
                </p>
              </div>

              <div className="p-5 bg-brand-card border border-brand-plum/12 rounded-2xl space-y-2 shadow-2xs">
                <h3 className="font-bold text-xs text-brand-plum uppercase tracking-wider flex items-center gap-1.5">
                  <HandDrawnIcon name="sparkles" className="h-3.5 w-3.5 text-brand-plum" />
                  <span>
                    {isMY
                      ? 'Multi-AWB Tracking & Official Export Documents'
                      : 'Pelacakan Multi-AWB & Dokumen Ekspor'}
                  </span>
                </h3>
                <p className="text-[11px] text-neutral-600 leading-relaxed font-sans">
                  {isMY
                    ? 'Every parcel is accompanied by an official Commercial Invoice and Packing List with textile HS codes. International tracking numbers can be traced directly via Ninja Van / Lion Parcel through your order detail page.'
                    : 'Setiap paket dilengkapi Commercial Invoice dan Packing List resmi dengan kode HS tekstil. Nomor resi pelacakan internasional dapat dilacak langsung melalui portal Ninja Van / Lion Parcel pada halaman detail pesanan Anda.'}
                </p>
              </div>
            </div>
          </div>

          {/* Tracking Note */}
          <div className="p-5 bg-brand-gold/45 border border-brand-gold-stroke/60 rounded-2xl text-xs text-brand-plum leading-relaxed">
            <div className="flex items-start space-x-2.5">
              <HandDrawnIcon name="map-pin" className="h-4 w-4 shrink-0 mt-0.5 text-brand-plum" />
              <p>
                <span className="font-bold">
                  {isMY ? 'Tracking Notice: ' : 'Catatan Pelacakan: '}
                </span>
                {isMY
                  ? 'Air Waybill (AWB) numbers are automatically updated in your order history within 24 hours after courier pickup from our warehouse. You will also receive real-time email and web notifications.'
                  : 'Nomor Resi (AWB) akan diperbarui secara otomatis di halaman riwayat pesanan Anda selambat-lambatnya 1x24 jam setelah kurir melakukan pick-up paket dari gudang kami. Anda juga akan mendapatkan notifikasi status pengiriman langsung di web dan email Anda.'}
              </p>
            </div>
          </div>

          {/* Philosophy Footer quote */}
          <div className="border-t border-brand-plum/10 pt-8 text-center text-xl text-brand-plum/85 font-accent">
            &ldquo;From Bandung to Malaysia — crafted with care, delivered with love.&rdquo;
          </div>
        </div>
      </PageContainer>
    </div>
  )
}
