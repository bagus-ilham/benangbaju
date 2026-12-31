-- ============================================================================
-- Benangbaju Mini-ERP 2027 — Audit Fixes, Marketplace Manual Stock Deduction,
-- & Variable Per-Item Tailoring Fees
-- ============================================================================

-- 1. Variable tailoring fee per variant/model inside a production batch
ALTER TABLE public.production_batch_items
  ADD COLUMN IF NOT EXISTS unit_tailoring_fee BIGINT NOT NULL DEFAULT 30000;

-- 2. Allow Shopee & TikTok manual sales in offline_sales for immediate stock deduction
--    plus record_cashflow flag to avoid double-counting escrow payouts
ALTER TABLE public.offline_sales
  ADD COLUMN IF NOT EXISTS record_cashflow BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE public.offline_sales
  DROP CONSTRAINT IF EXISTS offline_sales_channel_check;

ALTER TABLE public.offline_sales
  ADD CONSTRAINT offline_sales_channel_check
  CHECK (channel IN (
    'shopee_manual',
    'tiktok_manual',
    'event',
    'whatsapp',
    'reject_sale',
    'display_sale',
    'offline_direct',
    'sample'
  ));
