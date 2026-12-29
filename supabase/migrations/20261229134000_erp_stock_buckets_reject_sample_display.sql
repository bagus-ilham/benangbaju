-- ============================================================================
-- Benangbaju Mini-ERP 2027 — 4 Stock Buckets (Grade A, Reject/Grade B, Sample, Display)
-- Storefront website ONLY reads product_variants.stock (Grade A).
-- Neraca Aset ONLY values Grade A (Reject/Sample/Display tracked as separate pcs, HPP Rp0).
-- ============================================================================

-- 1. Add 3 non-storefront stock bucket columns to product_variants
ALTER TABLE public.product_variants
  ADD COLUMN IF NOT EXISTS stock_reject INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS stock_sample INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS stock_display INTEGER NOT NULL DEFAULT 0;

-- 2. Track synced reject qty on production_batch_items (for safe partial QC receipt)
ALTER TABLE public.production_batch_items
  ADD COLUMN IF NOT EXISTS qty_reject_synced_to_stock INTEGER NOT NULL DEFAULT 0;

-- 3. Record all 4 physical stock buckets in stock_opname_items
ALTER TABLE public.stock_opname_items
  ADD COLUMN IF NOT EXISTS physical_reject INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS physical_sample INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS physical_display INTEGER NOT NULL DEFAULT 0;

-- 4. Track source stock bucket & allow display_sale channel in offline_sales
ALTER TABLE public.offline_sales
  ADD COLUMN IF NOT EXISTS stock_bucket TEXT NOT NULL DEFAULT 'grade_a';

ALTER TABLE public.offline_sales
  DROP CONSTRAINT IF EXISTS offline_sales_channel_check;

ALTER TABLE public.offline_sales
  ADD CONSTRAINT offline_sales_channel_check
  CHECK (channel IN ('event', 'whatsapp', 'reject_sale', 'display_sale', 'offline_direct', 'sample'));

ALTER TABLE public.offline_sales
  DROP CONSTRAINT IF EXISTS offline_sales_stock_bucket_check;

ALTER TABLE public.offline_sales
  ADD CONSTRAINT offline_sales_stock_bucket_check
  CHECK (stock_bucket IN ('grade_a', 'reject', 'sample', 'display'));
