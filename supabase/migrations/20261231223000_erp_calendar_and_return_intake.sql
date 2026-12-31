-- ============================================================================
-- Benangbaju Mini-ERP 2027 — Google-Calendar-Style Schedule & Return Intake Upgrade
-- 1. Upgrade return_loss_logs for Good Restock / Reject Restock / Swapped Trash / Lost
-- 2. Add calendar_events table pre-seeded with 2027 Ramadan/Lebaran, Photoshoot, Launch, Campaigns
-- ============================================================================

-- 1. UPGRADE RETURN INTAKE (Shopee / TikTok / Web Returns + Trash/Swapped Packages)
ALTER TABLE public.return_loss_logs
  ADD COLUMN IF NOT EXISTS variant_id UUID REFERENCES public.product_variants(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS restock_bucket TEXT NOT NULL DEFAULT 'none';

ALTER TABLE public.return_loss_logs
  DROP CONSTRAINT IF EXISTS return_loss_logs_loss_type_check;

ALTER TABLE public.return_loss_logs
  ADD CONSTRAINT return_loss_logs_loss_type_check
  CHECK (loss_type IN ('good_restock', 'damaged_return', 'swapped_return', 'lost_in_transit', 'rts_overdue'));

ALTER TABLE public.return_loss_logs
  DROP CONSTRAINT IF EXISTS return_loss_logs_restock_bucket_check;

ALTER TABLE public.return_loss_logs
  ADD CONSTRAINT return_loss_logs_restock_bucket_check
  CHECK (restock_bucket IN ('none', 'grade_a', 'reject'));

-- 2. CALENDAR EVENTS (Google-Calendar-style schedule integrated into Daily Tasks)
CREATE TABLE IF NOT EXISTS public.calendar_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE,
  event_date DATE NOT NULL,
  end_date DATE,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'campaign_lebaran' CHECK (category IN (
    'photoshoot', 'product_launch', 'campaign_lebaran', 'produksi',
    'event_bazar', 'konten_live', 'keuangan', 'lainnya'
  )),
  pic_role TEXT NOT NULL DEFAULT 'Owner + Tim DM',
  notes TEXT,
  is_done BOOLEAN NOT NULL DEFAULT false,
  completed_at TIMESTAMPTZ,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_calendar_events_date ON public.calendar_events(event_date);

-- Seed 2027 Key Milestones (Editable & deletable by user!)
INSERT INTO public.calendar_events
  (code, event_date, end_date, title, category, pic_role, notes)
VALUES
  -- JANUARI 2027 (Pra-Ramadan Warm-up — Target Rp55 Jt)
  ('CAL-2027-01-01', '2027-01-01', NULL, 'Promo 1.1 New Year + Setup Budget Ads W1 (Rp1,125 jt)', 'campaign_lebaran', 'Tim DM', 'Shopee 80rb/hr, TikTok 45rb/hr, Meta 35rb/hr. Jangan langsung boros di W1.'),
  ('CAL-2027-01-03', '2027-01-03', NULL, 'Stock Opname (SO) Awal 2027 & Cek Saldo 3 Dompet', 'keuangan', 'Owner + Gudang', 'Input Grade A, Reject, Sample, Display di /admin/stok-opname + Set Saldo Awal blu/BCA/ShopeePay.'),
  ('CAL-2027-01-05', '2027-01-05', NULL, 'Order Kain Ramadan (Modal Rp45 Jt) & Kirim Batch Makloon 1', 'produksi', 'Owner', 'Prioritaskan SKU Hero & ukuran best seller agar tidak kehabisan saat awal Ramadan.'),
  ('CAL-2027-01-09', '2027-01-09', NULL, 'Photoshoot & Video Studio Koleksi Pra-Ramadan / Hero SKU', 'photoshoot', 'Tim Konten / DM', 'Ambil foto katalog, detail bahan, size chart visual, + stok 15-20 klip video hook 3 detik.'),
  ('CAL-2027-01-13', '2027-01-13', NULL, 'Upload Produk Baru Koleksi Pra-Ramadan (Shopee, TikTok, Web)', 'product_launch', 'Tim DM', 'Lengkapi judul SEO, video 15 detik, paket bundling (target AOV >= Rp185rb), & kirim sample ke 5 kreator.'),
  ('CAL-2027-01-15', '2027-01-15', NULL, 'Evaluasi ROAS W1-W2 & Keputusan Scale Up Budget W3-W4', 'campaign_lebaran', 'Owner + Tim DM', 'Scale +Rp1,5-2 jt HANYA jika ROAS lolos batas target (SH 8x, TT 10x, CPAS 7x).'),
  ('CAL-2027-01-25', '2027-01-25', NULL, 'Payday Promo 25.1 + Broadcast WA Pelanggan Lama', 'konten_live', 'Tim DM + Host', 'Live marathon + flash voucher + dorong checkout Website (0% fee MP).'),
  ('CAL-2027-01-31', '2027-01-31', NULL, 'Tutup Buku P&L Januari & Kirim Laporan Modal Ayah (CSV)', 'keuangan', 'Owner', 'Upload Excel Shopee/TikTok/Meta di /admin/laba-rugi & export CSV di /admin/keuangan.'),

  -- FEBRUARI 2027 (RAMADAN ~8 Feb — Target Rp145 Jt)
  ('CAL-2027-02-02', '2027-02-02', NULL, 'Promo 2.2 + Persiapan Stok Puncak Ramadan', 'campaign_lebaran', 'Tim DM', 'Pastikan stok warna/ukuran best seller dari Batch Makloon 1 sudah masuk gudang.'),
  ('CAL-2027-02-04', '2027-02-04', NULL, 'Photoshoot Lookbook Koleksi Lebaran / Raya 2027', 'photoshoot', 'Tim Konten', 'Gunakan budget konten Rp5 jt untuk produksi foto & video Raya yang maksimal.'),
  ('CAL-2027-02-06', '2027-02-06', NULL, 'Upload Produk Baru Koleksi Raya / Lebaran 2027', 'product_launch', 'Tim DM', 'Publish serentak di Website (prioritas margin), Shopee, dan TikTok Shop + buka affiliate commission.'),
  ('CAL-2027-02-08', '2027-02-08', NULL, 'AWAL RAMADAN 2027 (~8 Feb) — Scale Up Ads Rp11 Jt & Live 140 Jam!', 'campaign_lebaran', 'Owner + Tim DM', 'Momen panen dimulai! Target 45 video + 140 jam live (sahur, siang, ngabuburit).'),
  ('CAL-2027-02-15', '2027-02-15', NULL, 'Deadline Restock Batch Makloon 2 (Kejar Puncak Lebaran)', 'produksi', 'Owner', 'Restock cepat SKU yang paling cepat laku di minggu pertama Ramadan.'),
  ('CAL-2027-02-25', '2027-02-25', NULL, 'Payday Ramadan + Sisihkan Dana THR Tim & Cek Cash Buffer', 'keuangan', 'Owner', 'Siapkan THR tim sebelum H-10 Lebaran dan cek dana escrow Shopee/TikTok.'),

  -- MARET 2027 (PUNCAK LEBARAN ~10 Mar — Target Rp190 Jt)
  ('CAL-2027-03-03', '2027-03-03', NULL, '3.3 PUNCAK BELANJA LEBARAN — Target Omzet Rp190 Jt!', 'campaign_lebaran', 'Semua Tim', 'All-out Live 150 jam + Ads Rp14 jt + kirim order cepat sebelum cutoff ekspedisi Lebaran!'),
  ('CAL-2027-03-10', '2027-03-10', '2027-03-11', 'HARI RAYA IDUL FITRI / LEBARAN 2027 (~10 Mar)', 'campaign_lebaran', 'Semua Tim', 'Selamat Idul Fitri! Pastikan pengumuman jadwal pengiriman toko terpasang di banner & auto-reply chat.'),
  ('CAL-2027-03-22', '2027-03-22', NULL, 'Photoshoot Koleksi Daily / Back to Work Pasca-Lebaran', 'photoshoot', 'Tim Konten', 'Siapkan koleksi segar untuk menjaga momentum omzet April tetap Rp75 jt+.'),
  ('CAL-2027-03-31', '2027-03-31', NULL, 'Tutup Buku Q1 + Cicilan Perdana Pelunasan Modal Ayah', 'keuangan', 'Owner', 'Alokasikan profit panen Ramadan-Lebaran untuk cicilan pengembalian modal Rp100 jt ke Ayah.'),

  -- APRIL – DESEMBER 2027 (Key Twin Dates & Seasonal Campaigns)
  ('CAL-2027-04-04', '2027-04-04', NULL, '4.4 Campaign + Upload Koleksi Daily Pasca-Lebaran', 'product_launch', 'Tim DM', 'Target omzet April Rp75 jt (Ads Rp6 jt).'),
  ('CAL-2027-05-05', '2027-05-05', NULL, '5.5 Sale + Push Promo Eksklusif Website (0% Fee MP)', 'campaign_lebaran', 'Tim DM', 'Target omzet Mei Rp80 jt.'),
  ('CAL-2027-06-06', '2027-06-06', NULL, '6.6 Mid-Year Sale & Koleksi Liburan', 'campaign_lebaran', 'Tim DM', 'Target omzet Juni Rp85 jt.'),
  ('CAL-2027-07-07', '2027-07-07', NULL, '7.7 Back to Office / Kampus Collection Launch', 'product_launch', 'Tim DM', 'Target omzet Juli Rp85 jt.'),
  ('CAL-2027-08-08', '2027-08-08', NULL, '8.8 Promo Kemerdekaan + Photoshoot Koleksi Q3', 'photoshoot', 'Tim Konten', 'Target omzet Agustus Rp85 jt.'),
  ('CAL-2027-09-09', '2027-09-09', NULL, '9.9 Super Shopping Day (Target Rp90 Jt)', 'campaign_lebaran', 'Tim DM', 'Naikkan output ke 35 video & 110 jam live.'),
  ('CAL-2027-10-10', '2027-10-10', NULL, '10.10 Launch Koleksi Baru Q4 (Target Rp90 Jt)', 'product_launch', 'Tim DM', 'Persiapan stok untuk puncak akhir tahun 11.11 & 12.12.'),
  ('CAL-2027-11-11', '2027-11-11', NULL, '11.11 Big Sale + Seeding Affiliate Akhir Tahun', 'campaign_lebaran', 'Tim DM', 'Target Rp95 jt, 40 video & 120 jam live.'),
  ('CAL-2027-12-12', '2027-12-12', NULL, '12.12 Year-End Clearance & Cuci Gudang Rijek/Display', 'campaign_lebaran', 'Owner + Tim DM', 'Target Rp105 jt + audit akhir tahun + target 100% lunas Modal Ayah!')
ON CONFLICT (code) DO NOTHING;

-- RLS Policy (Admin Only)
ALTER TABLE public.calendar_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admin full access on calendar_events" ON public.calendar_events;
CREATE POLICY "Admin full access on calendar_events"
  ON public.calendar_events FOR ALL
  USING (public.is_erp_admin())
  WITH CHECK (public.is_erp_admin());
