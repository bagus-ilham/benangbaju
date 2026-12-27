-- ============================================================================
-- BENANGBAJU MINI-ERP FASE 1:
-- Cashflow 3 Dompet (blu, BCA, ShopeePay), Pinjaman Modal Ayah 100jt (0%),
-- Gudang Kain (Meter/Yard/Kg), Produksi Makloon Multi-SKU + Deposit Mengendap,
-- Stock Opname (SO), serta Event Offline (Sewa Booth, Deposit, Sharing Revenue)
-- ============================================================================

-- 1. Extend product_variants with HPP & production consumption benchmarks
ALTER TABLE public.product_variants
  ADD COLUMN IF NOT EXISTS hpp_cost BIGINT NOT NULL DEFAULT 95417,
  ADD COLUMN IF NOT EXISTS fabric_consumption_m NUMERIC(6,2) NOT NULL DEFAULT 1.50,
  ADD COLUMN IF NOT EXISTS tailoring_cost BIGINT NOT NULL DEFAULT 30000,
  ADD COLUMN IF NOT EXISTS accessories_cost BIGINT NOT NULL DEFAULT 6500;

-- Helper function for admin/staff RLS checks (idempotent)
CREATE OR REPLACE FUNCTION public.is_erp_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND COALESCE(is_active, true) = true
      AND LOWER(role) IN ('admin', 'staff')
  );
$$;

-- ============================================================================
-- 2. CASH WALLETS (3 Dompet: blu, BCA, ShopeePay)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.cash_wallets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  wallet_type TEXT NOT NULL DEFAULT 'operational'
    CHECK (wallet_type IN ('reserve', 'operational', 'cash', 'marketplace')),
  initial_balance BIGINT NOT NULL DEFAULT 0,
  current_balance BIGINT NOT NULL DEFAULT 0,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.cash_wallets (code, name, wallet_type, initial_balance, current_balance, description, sort_order)
VALUES
  ('blu', 'Rekening blu (BCA Digital)', 'reserve', 0, 0, 'Dana Besar, Modal Ayah Rp100 Jt & Cash Buffer', 1),
  ('bca', 'Rekening BCA', 'operational', 0, 0, 'Dana Operasional Utama, Beli Kain, Makloon & Payout MP', 2),
  ('shopeepay', 'ShopeePay', 'operational', 0, 0, 'Dana Operasional Cepat & Pengeluaran Harian', 3)
ON CONFLICT (code) DO NOTHING;

-- ============================================================================
-- 3. INVESTOR LOANS (Pinjaman Modal Ayah Rp100 Jt — 0% Bunga, Balik Utuh 100%)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.investor_loans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  lender_name TEXT NOT NULL,
  principal_amount BIGINT NOT NULL DEFAULT 100000000,
  repaid_amount BIGINT NOT NULL DEFAULT 0,
  interest_rate NUMERIC(5,2) NOT NULL DEFAULT 0.00,
  target_wallet_code TEXT DEFAULT 'blu',
  allocations JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('planned', 'active', 'repaid')),
  disbursed_at DATE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.investor_loans (code, lender_name, principal_amount, repaid_amount, interest_rate, target_wallet_code, allocations, status, notes)
VALUES (
  'MODAL-AYAH-2027',
  'Ayah (Pinjaman Modal 2027 — 0% Bunga)',
  100000000,
  0,
  0.00,
  'blu',
  '[
    {"key": "kain", "label": "Beli Kain / Bahan Baku", "budget": 45000000},
    {"key": "makloon", "label": "Biaya Makloon / Jahit", "budget": 25000000},
    {"key": "deposit_makloon", "label": "Deposit Makloon (Mengendap)", "budget": 1000000},
    {"key": "aksesoris_packing", "label": "Aksesoris, Label & Packing", "budget": 5500000},
    {"key": "konten", "label": "Produksi Konten Ramadan", "budget": 5000000},
    {"key": "budget_januari", "label": "Budget Jan (Ads + Sample + Opex)", "budget": 8500000},
    {"key": "buffer", "label": "Cash Buffer & Top-Up Ads Feb", "budget": 10000000}
  ]'::jsonb,
  'active',
  'Pinjaman balik utuh 100% tanpa bunga. Tanpa booth; fokus produksi Ramadan 2027 (~840 pcs Hero SKU).'
)
ON CONFLICT (code) DO NOTHING;

-- ============================================================================
-- 4. CASHFLOW ENTRIES (IN / OUT / TRANSFER)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.cashflow_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_date DATE NOT NULL DEFAULT CURRENT_DATE,
  entry_type TEXT NOT NULL CHECK (entry_type IN ('in', 'out', 'transfer')),
  wallet_id UUID NOT NULL REFERENCES public.cash_wallets(id) ON DELETE RESTRICT,
  target_wallet_id UUID REFERENCES public.cash_wallets(id) ON DELETE RESTRICT,
  category TEXT NOT NULL,
  amount BIGINT NOT NULL CHECK (amount > 0),
  loan_id UUID REFERENCES public.investor_loans(id) ON DELETE SET NULL,
  loan_bucket TEXT,
  reference_type TEXT,
  reference_id UUID,
  description TEXT NOT NULL,
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cashflow_entries_date ON public.cashflow_entries(entry_date DESC);
CREATE INDEX IF NOT EXISTS idx_cashflow_entries_wallet ON public.cashflow_entries(wallet_id);
CREATE INDEX IF NOT EXISTS idx_cashflow_entries_loan ON public.cashflow_entries(loan_id, loan_bucket);
CREATE INDEX IF NOT EXISTS idx_cashflow_entries_ref ON public.cashflow_entries(reference_type, reference_id);

-- ============================================================================
-- 5. FABRIC ROLLS (Gudang Kain: Meter / Yard / Kg -> auto Meter)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.fabric_rolls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  roll_code TEXT NOT NULL UNIQUE,
  supplier_name TEXT NOT NULL,
  fabric_type TEXT NOT NULL,
  color_name TEXT NOT NULL,
  purchase_unit TEXT NOT NULL CHECK (purchase_unit IN ('meter', 'yard', 'kg')),
  purchase_qty NUMERIC(10,2) NOT NULL CHECK (purchase_qty > 0),
  meters_per_kg NUMERIC(6,2),
  total_meters NUMERIC(10,2) NOT NULL CHECK (total_meters > 0),
  remaining_meters NUMERIC(10,2) NOT NULL CHECK (remaining_meters >= 0),
  total_cost BIGINT NOT NULL CHECK (total_cost >= 0),
  cost_per_meter BIGINT NOT NULL DEFAULT 0,
  wallet_id UUID REFERENCES public.cash_wallets(id) ON DELETE SET NULL,
  loan_id UUID REFERENCES public.investor_loans(id) ON DELETE SET NULL,
  purchased_at DATE NOT NULL DEFAULT CURRENT_DATE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_fabric_rolls_remaining ON public.fabric_rolls(remaining_meters DESC);

-- ============================================================================
-- 6. TAILOR VENDORS (Vendor Makloon + Deposit Mengendap Rp1 Jt)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.tailor_vendors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  phone TEXT,
  address TEXT,
  deposit_balance BIGINT NOT NULL DEFAULT 0,
  default_fee_per_pcs BIGINT NOT NULL DEFAULT 30000,
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 7. PRODUCTION BATCHES (1 Roll -> Multi SKU + Warna + Ukuran)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.production_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_code TEXT NOT NULL UNIQUE,
  vendor_id UUID NOT NULL REFERENCES public.tailor_vendors(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'cutting'
    CHECK (status IN ('planned', 'cutting', 'sewing', 'qc', 'completed', 'cancelled')),
  sent_at DATE NOT NULL DEFAULT CURRENT_DATE,
  expected_done_at DATE,
  completed_at DATE,
  total_fabric_meters NUMERIC(10,2) NOT NULL DEFAULT 0,
  total_fabric_cost BIGINT NOT NULL DEFAULT 0,
  tailoring_fee_total BIGINT NOT NULL DEFAULT 0,
  accessories_fee_total BIGINT NOT NULL DEFAULT 0,
  is_paid BOOLEAN NOT NULL DEFAULT false,
  payment_wallet_id UUID REFERENCES public.cash_wallets(id) ON DELETE SET NULL,
  paid_at DATE,
  loan_id UUID REFERENCES public.investor_loans(id) ON DELETE SET NULL,
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.production_batch_fabrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id UUID NOT NULL REFERENCES public.production_batches(id) ON DELETE CASCADE,
  fabric_roll_id UUID NOT NULL REFERENCES public.fabric_rolls(id) ON DELETE RESTRICT,
  meters_used NUMERIC(10,2) NOT NULL CHECK (meters_used > 0),
  meters_returned NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (meters_returned >= 0),
  cost_allocated BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.production_batch_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id UUID NOT NULL REFERENCES public.production_batches(id) ON DELETE CASCADE,
  variant_id UUID NOT NULL REFERENCES public.product_variants(id) ON DELETE RESTRICT,
  consumption_m_per_pcs NUMERIC(6,2) NOT NULL DEFAULT 1.50,
  qty_target INTEGER NOT NULL CHECK (qty_target > 0),
  qty_good INTEGER NOT NULL DEFAULT 0 CHECK (qty_good >= 0),
  qty_reject INTEGER NOT NULL DEFAULT 0 CHECK (qty_reject >= 0),
  qty_synced_to_stock INTEGER NOT NULL DEFAULT 0 CHECK (qty_synced_to_stock >= 0),
  hpp_actual_per_pcs BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_prod_batches_status ON public.production_batches(status);
CREATE INDEX IF NOT EXISTS idx_prod_batch_items_batch ON public.production_batch_items(batch_id);

-- ============================================================================
-- 8. STOCK OPNAMES (SO Awal 2027 & Audit Berkala per Varian)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.stock_opnames (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  opname_code TEXT NOT NULL UNIQUE,
  counted_at DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL DEFAULT 'finalized' CHECK (status IN ('draft', 'finalized')),
  total_variants INTEGER NOT NULL DEFAULT 0,
  total_physical_qty INTEGER NOT NULL DEFAULT 0,
  total_diff_qty INTEGER NOT NULL DEFAULT 0,
  total_asset_value BIGINT NOT NULL DEFAULT 0,
  total_diff_value BIGINT NOT NULL DEFAULT 0,
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.stock_opname_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  opname_id UUID NOT NULL REFERENCES public.stock_opnames(id) ON DELETE CASCADE,
  variant_id UUID NOT NULL REFERENCES public.product_variants(id) ON DELETE RESTRICT,
  sku TEXT NOT NULL,
  product_name TEXT NOT NULL,
  variant_name TEXT NOT NULL,
  system_stock INTEGER NOT NULL,
  physical_stock INTEGER NOT NULL,
  diff_qty INTEGER NOT NULL,
  unit_hpp BIGINT NOT NULL DEFAULT 95417,
  diff_value BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 9. OFFLINE EVENTS (Sewa Booth, Deposit Awal & Sharing Revenue) & OFFLINE SALES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.offline_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  location TEXT,
  start_date DATE NOT NULL DEFAULT CURRENT_DATE,
  end_date DATE,
  booth_rent_cost BIGINT NOT NULL DEFAULT 0,
  deposit_amount BIGINT NOT NULL DEFAULT 0,
  deposit_status TEXT NOT NULL DEFAULT 'none' CHECK (deposit_status IN ('none', 'held', 'returned')),
  deposit_wallet_id UUID REFERENCES public.cash_wallets(id) ON DELETE SET NULL,
  deposit_returned_wallet_id UUID REFERENCES public.cash_wallets(id) ON DELETE SET NULL,
  deposit_returned_at DATE,
  sharing_revenue_pct NUMERIC(5,2) NOT NULL DEFAULT 0.00,
  qris_fee_pct NUMERIC(5,2) NOT NULL DEFAULT 0.70,
  other_cost BIGINT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('upcoming', 'active', 'completed')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.offline_sales (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_code TEXT NOT NULL UNIQUE,
  sale_date DATE NOT NULL DEFAULT CURRENT_DATE,
  channel TEXT NOT NULL CHECK (channel IN ('event', 'whatsapp', 'reject_sale', 'offline_direct', 'sample')),
  event_id UUID REFERENCES public.offline_events(id) ON DELETE SET NULL,
  wallet_id UUID REFERENCES public.cash_wallets(id) ON DELETE SET NULL,
  customer_name TEXT,
  gross_amount BIGINT NOT NULL DEFAULT 0,
  discount_amount BIGINT NOT NULL DEFAULT 0,
  sharing_fee_pct NUMERIC(5,2) NOT NULL DEFAULT 0.00,
  sharing_fee_amount BIGINT NOT NULL DEFAULT 0,
  qris_fee_pct NUMERIC(5,2) NOT NULL DEFAULT 0.00,
  qris_fee_amount BIGINT NOT NULL DEFAULT 0,
  net_amount BIGINT NOT NULL DEFAULT 0,
  total_hpp BIGINT NOT NULL DEFAULT 0,
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.offline_sale_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id UUID NOT NULL REFERENCES public.offline_sales(id) ON DELETE CASCADE,
  variant_id UUID NOT NULL REFERENCES public.product_variants(id) ON DELETE RESTRICT,
  sku TEXT NOT NULL,
  product_name TEXT NOT NULL,
  variant_name TEXT NOT NULL,
  qty INTEGER NOT NULL CHECK (qty > 0),
  unit_price BIGINT NOT NULL CHECK (unit_price >= 0),
  unit_hpp BIGINT NOT NULL DEFAULT 95417,
  subtotal BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_offline_sales_date ON public.offline_sales(sale_date DESC);
CREATE INDEX IF NOT EXISTS idx_offline_sales_event ON public.offline_sales(event_id);

-- ============================================================================
-- 10. ROW LEVEL SECURITY (Admin-Only Policies for All ERP Tables)
-- ============================================================================
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'cash_wallets',
    'investor_loans',
    'cashflow_entries',
    'fabric_rolls',
    'tailor_vendors',
    'production_batches',
    'production_batch_fabrics',
    'production_batch_items',
    'stock_opnames',
    'stock_opname_items',
    'offline_events',
    'offline_sales',
    'offline_sale_items'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "Admin full access on %s" ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY "Admin full access on %s" ON public.%I FOR ALL TO authenticated USING (public.is_erp_admin()) WITH CHECK (public.is_erp_admin());',
      tbl, tbl
    );
  END LOOP;
END $$;
