-- ============================================================================
-- Benangbaju Mini-ERP 2027 — Phase 2 Migration
-- Scope: P&L 2025-2027 (Seeded Audited 24 Months), Monthly Ads/Opex,
--        DM KPI 2027 Roadmap (12 Months), Return/Loss Logs, Marketplace SKU Mapping
-- ============================================================================

-- 1. MONTHLY P&L BY CHANNEL (Shopee / TikTok / Website / Offline / Historical Combined)
CREATE TABLE IF NOT EXISTS public.monthly_pnl_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  period_ym TEXT NOT NULL, -- format 'YYYY-MM'
  channel TEXT NOT NULL CHECK (channel IN ('shopee', 'tiktok', 'website', 'offline', 'historical_combined')),
  qty_sold INTEGER NOT NULL DEFAULT 0,
  qty_refund INTEGER NOT NULL DEFAULT 0,
  gross_revenue BIGINT NOT NULL DEFAULT 0,
  marketplace_fee BIGINT NOT NULL DEFAULT 0, -- positive number representing fee deducted
  net_payout BIGINT NOT NULL DEFAULT 0,
  hpp_total BIGINT NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('seed_2025_2026', 'csv_import', 'manual', 'api_sync')),
  file_name TEXT,
  notes TEXT,
  updated_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (period_ym, channel)
);

CREATE INDEX IF NOT EXISTS idx_monthly_pnl_period ON public.monthly_pnl_records(period_ym);

-- 2. MONTHLY ADS & OPEX
CREATE TABLE IF NOT EXISTS public.monthly_ads_opex (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  period_ym TEXT NOT NULL UNIQUE, -- format 'YYYY-MM'
  shopee_ads BIGINT NOT NULL DEFAULT 0,
  meta_ads_regular BIGINT NOT NULL DEFAULT 0,
  meta_ads_cpas BIGINT NOT NULL DEFAULT 0,
  tiktok_gmv_ads BIGINT NOT NULL DEFAULT 0,
  kol_external_ads BIGINT NOT NULL DEFAULT 0,
  sample_affiliate_cost BIGINT NOT NULL DEFAULT 0,
  salaries_bonus BIGINT NOT NULL DEFAULT 0,
  asset_capex BIGINT NOT NULL DEFAULT 0,
  utilities_internet BIGINT NOT NULL DEFAULT 0,
  packaging_extra BIGINT NOT NULL DEFAULT 0,
  content_software BIGINT NOT NULL DEFAULT 0,
  event_transport BIGINT NOT NULL DEFAULT 0,
  tax_other BIGINT NOT NULL DEFAULT 0,
  shrinkage_override BIGINT NOT NULL DEFAULT 0, -- audited historical shrinkage (2025-2026) or manual adj
  notes TEXT,
  updated_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. DIGITAL MARKETING TARGETS & ACTUAL KPIs (2027 ROADMAP)
CREATE TABLE IF NOT EXISTS public.dm_monthly_targets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  period_ym TEXT NOT NULL UNIQUE,
  phase_label TEXT NOT NULL,
  target_omzet_total BIGINT NOT NULL DEFAULT 0,
  target_omzet_ads_only BIGINT NOT NULL DEFAULT 0,
  budget_ads_total BIGINT NOT NULL DEFAULT 0,
  budget_shopee_ads BIGINT NOT NULL DEFAULT 0,
  budget_tiktok_ads BIGINT NOT NULL DEFAULT 0,
  budget_meta_ads BIGINT NOT NULL DEFAULT 0,
  budget_sample_affiliate BIGINT NOT NULL DEFAULT 0,
  target_video_count INTEGER NOT NULL DEFAULT 30,
  actual_video_count INTEGER NOT NULL DEFAULT 0,
  target_live_hours INTEGER NOT NULL DEFAULT 100,
  actual_live_hours INTEGER NOT NULL DEFAULT 0,
  target_ig_posts INTEGER NOT NULL DEFAULT 20,
  actual_ig_posts INTEGER NOT NULL DEFAULT 0,
  target_affiliates_active INTEGER NOT NULL DEFAULT 15,
  actual_affiliates_active INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. RETURN & LOST PACKAGE LOGS (Shrinkage & Claim Tracker)
CREATE TABLE IF NOT EXISTS public.return_loss_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  log_date DATE NOT NULL DEFAULT CURRENT_DATE,
  period_ym TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('shopee', 'tiktok', 'website', 'offline')),
  loss_type TEXT NOT NULL CHECK (loss_type IN ('lost_in_transit', 'swapped_return', 'damaged_return', 'rts_overdue')),
  order_number TEXT,
  tracking_number TEXT,
  sku TEXT,
  product_name TEXT NOT NULL,
  qty INTEGER NOT NULL DEFAULT 1,
  hpp_loss BIGINT NOT NULL DEFAULT 95417,
  claim_status TEXT NOT NULL DEFAULT 'open' CHECK (claim_status IN ('open', 'claimed', 'reimbursed', 'written_off')),
  reimbursed_amount BIGINT NOT NULL DEFAULT 0,
  evidence_url TEXT,
  notes TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_return_loss_period ON public.return_loss_logs(period_ym);

-- 5. MARKETPLACE SKU MAPPINGS (Foundation for Phase 3 Shopee & TikTok API Sync)
CREATE TABLE IF NOT EXISTS public.marketplace_sku_mappings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  channel TEXT NOT NULL CHECK (channel IN ('shopee', 'tiktok')),
  external_item_id TEXT,
  external_sku TEXT NOT NULL,
  external_variant_name TEXT,
  variant_id UUID REFERENCES public.product_variants(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (channel, external_sku)
);

-- ============================================================================
-- SEED 1: AUDITED 24-MONTH HISTORICAL P&L (JAN 2025 – DES 2026)
-- Exact match to Benangbaju audited Google Sheet (2025: +Rp82.405.194 | 2026: -Rp36.663.774)
-- ============================================================================
INSERT INTO public.monthly_pnl_records
  (period_ym, channel, qty_sold, qty_refund, gross_revenue, marketplace_fee, net_payout, hpp_total, source, notes)
VALUES
  ('2025-01', 'historical_combined',  259,  1,  38188975,  6445711,  31743264,  23542214, 'seed_2025_2026', 'Audit 2025-2026'),
  ('2025-02', 'historical_combined',  369,  6,  56804300, 11032963,  45771337,  34135776, 'seed_2025_2026', 'Audit 2025-2026'),
  ('2025-03', 'historical_combined', 1207, 17, 199535314, 37520367, 162014947, 112153735, 'seed_2025_2026', 'Puncak Ramadan 2025'),
  ('2025-04', 'historical_combined', 1161, 15, 186024812, 38934080, 147090732, 108005658, 'seed_2025_2026', 'Audit 2025-2026'),
  ('2025-05', 'historical_combined', 1202, 11, 187729923, 43406922, 144323001, 111384217, 'seed_2025_2026', 'Audit 2025-2026'),
  ('2025-06', 'historical_combined',  850, 17, 135829712, 30947067, 104882645,  78687473, 'seed_2025_2026', 'Audit 2025-2026'),
  ('2025-07', 'historical_combined',  623, 22, 103229413, 26389928,  76839485,  57583877, 'seed_2025_2026', 'Audit 2025-2026'),
  ('2025-08', 'historical_combined',  602, 20,  98399356, 24819635,  73579721,  55481053, 'seed_2025_2026', 'Audit 2025-2026'),
  ('2025-09', 'historical_combined',  641, 28, 107636570, 27088971,  80547599,  59610658, 'seed_2025_2026', 'Audit 2025-2026'),
  ('2025-10', 'historical_combined',  629, 60, 106431739, 28062091,  78369648,  58342861, 'seed_2025_2026', 'Audit 2025-2026'),
  ('2025-11', 'historical_combined',  670, 40, 110179166, 30723679,  79455487,  61926644, 'seed_2025_2026', 'Audit 2025-2026'),
  ('2025-12', 'historical_combined',  712, 40, 117028882, 32982025,  84046857,  65779584, 'seed_2025_2026', 'Audit 2025-2026'),
  ('2026-01', 'historical_combined',  513, 28,  86909613, 24194803,  62714810,  46640576, 'seed_2025_2026', 'Audit 2025-2026'),
  ('2026-02', 'historical_combined',  611, 24,  97572664, 27458414,  70114250,  55756091, 'seed_2025_2026', 'Audit 2025-2026'),
  ('2026-03', 'historical_combined', 1155, 65, 194662900, 54407731, 140255169, 108164341, 'seed_2025_2026', 'Puncak Ramadan 2026'),
  ('2026-04', 'historical_combined',  524, 29,  88649296, 24307145,  64342151,  48167480, 'seed_2025_2026', 'Audit 2025-2026'),
  ('2026-05', 'historical_combined',  442, 48,  74490903, 19017493,  55473410,  40704419, 'seed_2025_2026', 'Audit 2025-2026'),
  ('2026-06', 'historical_combined',  330, 71,  57186076, 16017222,  41168854,  30521143, 'seed_2025_2026', 'Audit 2025-2026'),
  ('2026-07', 'historical_combined',  274, 82,  47447770, 12385153,  35062617,  25218295, 'seed_2025_2026', 'Audit 2025-2026'),
  ('2026-08', 'historical_combined',  294, 33,  50069263, 13644493,  36424770,  26581304, 'seed_2025_2026', 'Audit 2025-2026'),
  ('2026-09', 'historical_combined',  219, 38,  34561076,  9341802,  25219274,  20051564, 'seed_2025_2026', 'Audit 2025-2026'),
  ('2026-10', 'historical_combined',  218, 22,  36205542, 10552845,  25652697,  20719630, 'seed_2025_2026', 'Audit 2025-2026'),
  ('2026-11', 'historical_combined',  148,  8,  24617593,  6493306,  18124287,  13994946, 'seed_2025_2026', 'Audit 2025-2026'),
  ('2026-12', 'historical_combined',  111, 19,  18500188,  5035842,  13464346,  10498955, 'seed_2025_2026', 'Audit s.d. 22 Des 2026')
ON CONFLICT (period_ym, channel) DO NOTHING;

-- ============================================================================
-- SEED 2: AUDITED 24-MONTH ADS, OPEX & SHRINKAGE (JAN 2025 – DES 2026)
-- ============================================================================
INSERT INTO public.monthly_ads_opex
  (period_ym, shopee_ads, meta_ads_regular, meta_ads_cpas, tiktok_gmv_ads, kol_external_ads, sample_affiliate_cost,
   salaries_bonus, asset_capex, utilities_internet, packaging_extra, content_software, event_transport, tax_other, shrinkage_override)
VALUES
  ('2025-01',  700410,       0,       0,       0, 0,  206196,  3622920,       0, 255000, 0, 0,  196000, 0,       0),
  ('2025-02',  555000,  108665,       0,       0, 0,  283421,  3619854,       0, 255000, 0, 0,       0, 0,       0),
  ('2025-03', 1631700,       0,       0,       0, 0, 1365227,  9039319, 4535000, 255000, 0, 0,  691500, 0,       0),
  ('2025-04', 3293500,       0,       0,       0, 0,  812165, 12815644,  975845, 255000, 0, 0,  541400, 0,       0),
  ('2025-05', 3473000, 1828461,       0,       0, 0,  650414, 11436341, 1797503, 255000, 0, 0,  587000, 0,       0),
  ('2025-06', 3578500, 3275528,       0,       0, 0, 1499443, 10185395,  284905, 255000, 0, 0,  350000, 0,       0),
  ('2025-07', 3691500, 1786231,       0,       0, 0, 1083705,  8009426,  918411, 255000, 0, 0, 1400000, 0,       0),
  ('2025-08', 4240500, 1593762,       0, 1577145, 0, 1415951,  6025992, 2370811, 255000, 0, 0,  300000, 0,       0),
  ('2025-09', 3796500, 1540031,       0, 2749160, 0, 2469847,  8037337,       0, 255000, 0, 0,  585000, 0,       0),
  ('2025-10', 4074000, 1646232,       0, 2719495, 0, 3413145,  4152863,  644473, 255000, 0, 0,  630000, 0,       0),
  ('2025-11', 4383850, 2285748,       0, 2379185, 0, 1773005,  4383448,  917875, 255000, 0, 0,  330000, 0,  667921),
  ('2025-12', 4642000, 1337514,       0, 4346246, 0, 2082461,  6960133,  514029, 255000, 0, 0,  649000, 0, 4101592),
  ('2026-01', 4723250, 1012485,       0, 3780558, 0, 1213835,  6539690,  899400, 255000, 0, 0,  647500, 0, 3449965),
  ('2026-02', 3494300, 1092558,       0, 3020567, 0,  811971,  5106190,  547500, 255000, 0, 0,  185000, 0, 2823919),
  ('2026-03', 2551000, 1257299,       0, 3284010, 0, 1102340,  6739319,       0, 255000, 0, 0,  600000, 0, 1364556),
  ('2026-04', 2800000, 1556253,       0, 3447398, 0, 1196141, 10515644,       0, 255000, 0, 0,  600000, 0, 1191092),
  ('2026-05', 3525000, 1582648,       0, 3495583, 0,  699274,  9136341,       0, 280000, 0, 0,  600000, 0, 1272803),
  ('2026-06', 2524999, 1120921,       0, 3353061, 0,  723183,  7885395,       0, 280000, 0, 0,  600000, 0, 3106621),
  ('2026-07', 2598685,  995356,       0, 3416582, 0,  299334,  5709426,       0, 280000, 0, 0,  600000, 0,  381669),
  ('2026-08', 3140250, 1017337,       0, 3005175, 0,  362207,  3725992,       0, 280000, 0, 0,  600000, 0,  381669),
  ('2026-09', 1797066, 1126956,       0, 1301922, 0,  241980,  5737337,       0, 280000, 0, 0,  600000, 0,  381669),
  ('2026-10', 2497500, 1148149,       0,  444000, 0,  305478,  2500000,       0, 280000, 0, 0,  600000, 0,  381669),
  ('2026-11', 1526250,  252490,       0,  666000, 0,  433545,  2500000,       0, 280000, 0, 0,  600000, 0,  381669),
  ('2026-12',  956653,  250031,       0,  777000, 0,   99381,  2500000,       0, 280000, 0, 0,  600000, 0,  381669)
ON CONFLICT (period_ym) DO NOTHING;

-- ============================================================================
-- SEED 3: 12-MONTH 2027 DIGITAL MARKETING ROADMAP (TARGET RP1,18 M)
-- ============================================================================
INSERT INTO public.dm_monthly_targets
  (period_ym, phase_label, target_omzet_total, target_omzet_ads_only, budget_ads_total,
   budget_shopee_ads, budget_tiktok_ads, budget_meta_ads, budget_sample_affiliate,
   target_video_count, target_live_hours, target_ig_posts, target_affiliates_active)
VALUES
  ('2027-01', 'Pra-Ramadan Warm-up & Naik Harga',     55000000,  36750000,  4500000, 2250000, 1260000,  990000,  500000, 30, 100, 20, 15),
  ('2027-02', 'RAMADAN (~8 Feb) — Scale Up!',        145000000,  95000000, 11000000, 5500000, 3080000, 2420000, 1500000, 45, 140, 28, 30),
  ('2027-03', 'PUNCAK LEBARAN (~10 Mar) — Panen!',   190000000, 125000000, 14000000, 7000000, 3920000, 3080000, 1000000, 45, 150, 28, 35),
  ('2027-04', 'Pasca-Lebaran & Koleksi Daily',        75000000,  49000000,  6000000, 3000000, 1680000, 1320000,  500000, 30, 100, 20, 15),
  ('2027-05', 'Steady Growth + Push Website',         80000000,  52000000,  6250000, 3125000, 1750000, 1375000,  750000, 30, 100, 20, 18),
  ('2027-06', 'Mid-Year Sale (6.6) & Liburan',        85000000,  55000000,  6500000, 3250000, 1820000, 1430000,  750000, 30, 100, 20, 18),
  ('2027-07', 'Back to Office / Kampus Collection',   85000000,  55000000,  6500000, 3250000, 1820000, 1430000,  750000, 30, 100, 20, 18),
  ('2027-08', 'Promo Kemerdekaan (8.8)',              85000000,  55000000,  6500000, 3250000, 1820000, 1430000,  750000, 30, 100, 20, 18),
  ('2027-09', '9.9 Super Shopping Day',               90000000,  58500000,  7000000, 3500000, 1960000, 1540000,  750000, 35, 110, 22, 20),
  ('2027-10', '10.10 + Launch Koleksi Baru',          90000000,  58500000,  7000000, 3500000, 1960000, 1540000,  750000, 35, 110, 22, 20),
  ('2027-11', '11.11 Big Sale + Seeding Akhir Thn',   95000000,  62000000,  7500000, 3750000, 2100000, 1650000, 1000000, 40, 120, 24, 25),
  ('2027-12', '12.12 + Year-End Clearance',          105000000,  68000000,  8000000, 4000000, 2240000, 1760000,  750000, 40, 120, 24, 25)
ON CONFLICT (period_ym) DO NOTHING;

-- ============================================================================
-- RLS POLICIES (Admin Only — Reuses public.is_erp_admin() from Phase 1)
-- ============================================================================
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'monthly_pnl_records',
    'monthly_ads_opex',
    'dm_monthly_targets',
    'return_loss_logs',
    'marketplace_sku_mappings'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "Admin full access on %s" ON public.%I', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY "Admin full access on %s" ON public.%I FOR ALL USING (public.is_erp_admin()) WITH CHECK (public.is_erp_admin())',
      tbl, tbl
    );
  END LOOP;
END $$;
