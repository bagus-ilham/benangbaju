-- ============================================================================
-- Benangbaju Mini-ERP 2027 — Exclude Non-Physical / Add-On Variants from
-- Physical Warehouse Count & Balance Sheet Asset Valuation
-- ============================================================================

ALTER TABLE public.product_variants
  ADD COLUMN IF NOT EXISTS exclude_from_asset BOOLEAN NOT NULL DEFAULT false;

-- Auto-flag virtual service add-on product 'customize-size' (Lingkar Dada / Panjang Baju)
-- so storefront checkout stock remains untouched while ERP Balance Sheet excludes fake garment pcs
UPDATE public.product_variants pv
SET exclude_from_asset = true
FROM public.products p
WHERE pv.product_id = p.id
  AND p.slug = 'customize-size';
