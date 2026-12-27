-- ============================================================================
-- Benangbaju Mini-ERP 2027 — Work & KPI Routine Tracker (Daily/Weekly/Monthly/Yearly)
-- Covers: Digital Marketing, Konten, Live, Affiliate, Ads, Website/CRM,
--         Operasional Anti-Boncos, Keuangan & Produksi
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.work_tracker_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE,
  cadence TEXT NOT NULL CHECK (cadence IN ('daily', 'weekly', 'monthly', 'yearly')),
  category TEXT NOT NULL CHECK (category IN (
    'ads', 'konten', 'live', 'affiliate', 'website_crm', 'operasional', 'keuangan_produksi'
  )),
  title TEXT NOT NULL,
  guide TEXT,
  pic_role TEXT NOT NULL DEFAULT 'Tim DM',
  target_value NUMERIC(12,2) NOT NULL DEFAULT 1,
  unit TEXT NOT NULL DEFAULT 'tugas',
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('critical', 'high', 'normal')),
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_work_tracker_templates_cadence ON public.work_tracker_templates(cadence, is_active);

CREATE TABLE IF NOT EXISTS public.work_tracker_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id UUID NOT NULL REFERENCES public.work_tracker_templates(id) ON DELETE CASCADE,
  period_key TEXT NOT NULL, -- daily: YYYY-MM-DD | weekly: YYYY-Www | monthly: YYYY-MM | yearly: YYYY
  actual_value NUMERIC(12,2) NOT NULL DEFAULT 0,
  is_done BOOLEAN NOT NULL DEFAULT false,
  notes TEXT,
  completed_at TIMESTAMPTZ,
  updated_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (template_id, period_key)
);

CREATE INDEX IF NOT EXISTS idx_work_tracker_logs_period ON public.work_tracker_logs(period_key);

-- ============================================================================
-- SEED: 33 BENANGBAJU 2027 ROUTINES (DAILY, WEEKLY, MONTHLY, YEARLY)
-- ============================================================================
INSERT INTO public.work_tracker_templates
  (code, cadence, category, title, guide, pic_role, target_value, unit, priority, sort_order)
VALUES
  -- HARIAN (DAILY)
  ('D-KONTEN-TT', 'daily', 'konten',
   'Upload 1 Video TikTok (Keranjang Kuning & Edukasi)',
   '60% try-on Hero SKU, 25% mix-match/styling, 15% BTS/review. Wajib hook kuat 3 detik pertama!',
   'Tim Konten / DM', 1, 'Video', 'critical', 10),
  ('D-KONTEN-SH', 'daily', 'konten',
   'Upload 1 Shopee Video (Keranjang Oranye)',
   'Upload ulang video TikTok/Reels tanpa watermark. Traffic gratis + voucher Shopee Video!',
   'Tim Konten / DM', 1, 'Video', 'high', 20),
  ('D-KONTEN-IGS', 'daily', 'konten',
   'Posting IG Story Harian + Stiker Link Shopee/Web',
   'Min. 2-3 Story/hari wajib pakai stiker link, poll OOTD, restock alert, atau BTS packing.',
   'Admin Sosmed', 3, 'Story', 'high', 30),
  ('D-LIVE-MAIN', 'daily', 'live',
   'Sesi Live TikTok / Shopee (Paralel 2 HP)',
   'Prime time 11.00-13.30 atau 19.00-21.30. Pin produk hero + aktifkan flash voucher live.',
   'Host Live', 2.5, 'Jam', 'critical', 40),
  ('D-ADS-CHECK', 'daily', 'ads',
   'Cek ROAS, CTR & Spend Iklan Harian (Shopee / TikTok / Meta)',
   'Cut iklan jika 3 hari berturut di bawah BEP ROAS (SH 5x, TT 8.2x, CPAS 5x, Web 2.5x) atau CTR < 2.5% SH / < 1.5% TT.',
   'Tim DM', 1, 'Cek', 'critical', 50),
  ('D-AFF-FU', 'daily', 'affiliate',
   'Follow-up Kreator & Cek Pengajuan Sample Masuk',
   'Follow-up kreator yang sudah terima sample agar tayang tepat waktu (target rasio sample->tayang >= 80%).',
   'Admin Affiliate', 5, 'Kreator', 'normal', 60),
  ('D-OPS-CHAT', 'daily', 'operasional',
   'Fast Response Chat (< 15 Menit) & Jaga Rating >= 4.8',
   'Response rate >= 90% jam 09.00-21.00. Fast response menaikkan konversi hingga +30%.',
   'Admin CS', 1, 'Cek', 'high', 70),
  ('D-OPS-UNBOX', 'daily', 'operasional',
   'Rekam Video Unboxing Semua Paket Retur Masuk',
   'Wajib video unboxing resi utuh untuk bukti klaim jika barang ditukar barang aneh/bekas.',
   'Gudang', 1, 'Cek', 'high', 80),
  ('D-FIN-LOG', 'daily', 'keuangan_produksi',
   'Catat Mutasi Kas & Penjualan Offline/WA Hari Ini',
   'Input mutasi kas blu/BCA/ShopeePay di /admin/keuangan & transaksi WA/event di /admin/penjualan-offline.',
   'Owner / Admin', 1, 'Log', 'high', 90),

  -- MINGGUAN (WEEKLY)
  ('W-ADS-RELEASE', 'weekly', 'ads',
   'Evaluasi Rilis Budget Iklan Mingguan (W1-W4)',
   'Jan W1: Rp1.125.000 (~Rp160rb/hr: SH 80rb, TT 45rb, Meta 35rb). Scale up W3-W4 HANYA JIKA ROAS W1-W2 lolos target!',
   'Tim DM + Owner', 1, 'Evaluasi', 'critical', 10),
  ('W-KONTEN-REELS', 'weekly', 'konten',
   'Upload 5 IG Reels (Repurpose TikTok Non-Watermark)',
   'Upload ulang video TikTok tanpa watermark + audio tren IG + CTA ke Shopee & Website.',
   'Tim Konten / DM', 5, 'Reels', 'high', 20),
  ('W-KONTEN-FEED', 'weekly', 'konten',
   'Upload 3 IG Feed / Carousel (Lookbook & Detail Bahan)',
   'Foto katalog rapi, detail bahan katun/pleats, size chart visual, & testimoni pembeli real.',
   'Tim Konten / DM', 3, 'Post', 'normal', 30),
  ('W-AFF-OUTREACH', 'weekly', 'affiliate',
   'Outreach 25 Kreator Affiliate Baru (Target Collaboration)',
   'Undang 25 kreator/minggu via Target Collaboration. Prioritaskan kreator fashion hijab/daily wear aktif.',
   'Admin Affiliate', 25, 'Undangan', 'high', 40),
  ('W-CRM-WA', 'weekly', 'website_crm',
   'Broadcast WA ke Database Pelanggan Lama',
   '1x/minggu: New Arrival, Pre-Ramadan Lookbook, Restock Best Seller, atau Payday Promo ke eks pembeli.',
   'Admin CS / DM', 1, 'Broadcast', 'high', 50),
  ('W-CRM-WEBCTA', 'weekly', 'website_crm',
   'Buat 2 Konten / Story CTA Khusus Website (0% Fee MP)',
   'Dorong pembeli ke web benangbaju lewat benefit eksklusif: free gift, potongan Rp15rb, atau produk khusus web.',
   'Tim DM', 2, 'Konten', 'high', 60),
  ('W-ADS-LISTING', 'weekly', 'ads',
   'Optimasi Listing & Bundling Top SKU (Naikkan AOV >= Rp185rb)',
   'Audit judul SEO, foto cover cerah, video 15 detik, size chart jelas, & aktifkan Paket Diskon/Bundling.',
   'Tim DM', 4, 'SKU', 'normal', 70),
  ('W-OPS-RTS', 'weekly', 'operasional',
   'Audit Resi RTS Setiap Jumat (Anti Paket Hilang >40 Hari)',
   'Cek seluruh paket gagal kirim/RTS di TikTok & Shopee. Catat & klaim di Tab Log Retur agar 0 paket expired!',
   'Gudang + DM', 1, 'Audit', 'critical', 80),
  ('W-PROD-CHECK', 'weekly', 'keuangan_produksi',
   'Cek Progres Batch Makloon & Stok Warna/Ukuran Best Seller',
   'Pantau jadwal selesai jahit di /admin/produksi & pastikan SKU Hero tidak kehabisan ukuran sebelum scale ads.',
   'Owner / Produksi', 1, 'Cek', 'high', 90),

  -- BULANAN (MONTHLY)
  ('M-KONTEN-VID', 'monthly', 'konten',
   'Capai Target 30 Video TikTok & 30 Shopee Video',
   'Jan & Apr-Agu: 30 vid/bln | Feb-Mar (Ramadan/Lebaran): 45 vid/bln | Sep-Okt: 35 | Nov-Des: 40.',
   'Tim Konten / DM', 30, 'Video', 'critical', 10),
  ('M-LIVE-HOURS', 'monthly', 'live',
   'Capai Target 100 Jam Live (60 Jam TikTok + 40 Jam Shopee)',
   'Jan & Apr-Agu: 100 jam | Feb-Mar Ramadan/Lebaran: 140-150 jam. Gunakan 2 HP paralel untuk efisiensi.',
   'Host Live', 100, 'Jam', 'critical', 20),
  ('M-AFF-LIVE', 'monthly', 'affiliate',
   'Capai Minimal 15 Video Affiliate Tayang / Bulan',
   'Evaluasi konversi kreator & jaga budget sample sesuai jatah bulanan (Jan Rp500rb = 5 pcs Hero).',
   'Admin Affiliate', 15, 'Video', 'high', 30),
  ('M-WEB-ORDER', 'monthly', 'website_crm',
   'Capai 1.000 Pengunjung Web & 15+ Order Website',
   'Pantau klik link bio/story IG (>= 500 klik/bln) & Conversion Rate web >= 1.5% (target Rp3 jt+ di Jan).',
   'Tim DM', 15, 'Order', 'high', 40),
  ('M-FIN-PNL', 'monthly', 'keuangan_produksi',
   'Tutup Buku P&L: Upload Excel Shopee, TikTok & CSV Meta',
   'Upload 1-klik di /admin/laba-rugi -> cek Take Rate, Blended ROAS, Opex, dan Laba Bersih Riil.',
   'Owner', 3, 'File', 'critical', 50),
  ('M-FIN-AYAH', 'monthly', 'keuangan_produksi',
   'Export & Kirim Laporan Bulanan Modal Rp100 Jt ke Ayah',
   'Download CSV Laporan Ayah dari /admin/keuangan -> kirim update Kas 3 Dompet, Aset Stok, & progres cicilan.',
   'Owner', 1, 'Laporan', 'critical', 60),
  ('M-FIN-SO', 'monthly', 'keuangan_produksi',
   'Stock Opname (SO) Bulanan & Rekonsiliasi Saldo 3 Dompet',
   'Finalisasi SO fisik di /admin/stok-opname & cocokkan saldo sistem vs saldo riil blu, BCA, ShopeePay.',
   'Owner + Gudang', 1, 'SO', 'high', 70),
  ('M-ADS-FUNNEL', 'monthly', 'ads',
   'Review Funnel Toko (CR >= 2.5% & AOV >= Rp185rb)',
   'Evaluasi SKU pemenang vs SKU boncos iklan, lalu siapkan tema campaign & koleksi bulan berikutnya.',
   'Tim DM + Owner', 1, 'Review', 'high', 80),
  ('M-OPS-REFUND', 'monthly', 'operasional',
   'Audit Refund Rate (TikTok < 8%, Shopee < 2%) & Klaim Hilang',
   'Pastikan semua klaim ekspedisi cair & cek akar masalah retur (ukuran, foto warna, atau kualitas jahitan).',
   'Gudang + CS', 1, 'Audit', 'normal', 90),

  -- TAHUNAN (YEARLY 2027)
  ('Y-OMZET-2027', 'yearly', 'ads',
   'Capai Target Omzet Tahunan 2027 Rp1,18 Miliar (+46% YoY)',
   'Rebound dari Rp811 jt (2026). Fokus puncak Feb (Rp145 jt) & Mar Lebaran (Rp190 jt), stabil Rp80-105 jt/bln Apr-Des.',
   'Owner + Tim DM', 1180, 'Juta Rp', 'critical', 10),
  ('Y-LOAN-AYAH', 'yearly', 'keuangan_produksi',
   'Pelunasan 100% Pinjaman Modal Ayah (Rp100 Juta)',
   'Balik utuh 100% tanpa bunga. Cicil bertahap mulai pasca-panen Ramadan/Lebaran di /admin/keuangan.',
   'Owner', 100, 'Juta Rp', 'critical', 20),
  ('Y-PROFIT-2027', 'yearly', 'keuangan_produksi',
   'Capai Laba Bersih Riil 2027 >= Rp155 Juta',
   'Berbalik profit dari -Rp36,66 jt (2026) lewat perbaikan margin 25-27%, kontrol iklan (Blended ROAS >= 13x), & nol kebocoran.',
   'Owner', 155, 'Juta Rp', 'critical', 30),
  ('Y-CONTENT-2027', 'yearly', 'konten',
   'Total Output 420 Video & 1.380 Jam Live Sepanjang 2027',
   'Bangun mesin traffic organik + live yang kuat agar toko tidak tergantung 100% pada iklan berbayar.',
   'Tim Konten + Host', 420, 'Video', 'high', 40),
  ('Y-WEB-OFFLINE', 'yearly', 'website_crm',
   'Perbesar Porsi Channel Margin Tinggi (Website 0% Fee & Event Bazar)',
   'Dorong repeat order via Website & ikuti event bazar terukur profitnya di /admin/penjualan-offline.',
   'Owner + Tim DM', 12, 'Bulan', 'high', 50),
  ('Y-API-PHASE3', 'yearly', 'operasional',
   'Go-Live Integrasi API Penuh (Shopee, TikTok & Meta Ads)',
   'Selesaikan approval Shopee In-House (KTP), TikTok Custom App (NIB 0209260103209), & Meta System User Token.',
   'Owner / Dev', 3, 'API', 'normal', 60)
ON CONFLICT (code) DO NOTHING;

-- ============================================================================
-- RLS POLICIES (Admin Only)
-- ============================================================================
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['work_tracker_templates', 'work_tracker_logs']
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "Admin full access on %s" ON public.%I', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY "Admin full access on %s" ON public.%I FOR ALL USING (public.is_erp_admin()) WITH CHECK (public.is_erp_admin())',
      tbl, tbl
    );
  END LOOP;
END $$;
