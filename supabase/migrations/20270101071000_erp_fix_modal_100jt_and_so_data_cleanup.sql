-- ============================================================================
-- Benangbaju Mini-ERP 2027 — Live Data Alignment:
-- 1. Fix Modal Pinjaman Ayah disbursement entry from Rp10.000.000 -> Rp100.000.000
--    and sync Rekening blu balance
-- 2. Exclude non-physical 'free-items' promo slots & virtual bundle 'oneset'
--    listings ('petals-oneset', 'oneset-pants', 'oneset-skirt') from physical
--    warehouse pcs & Balance Sheet asset valuation (keeping storefront stock intact)
-- 3. Set Hayya Paris Japan Hijab Square HPP to Rp30.000/pcs
-- ============================================================================

-- 1. Correct Modal Pinjaman Ayah cashflow entry (Rp100.000.000) & link loan_id
UPDATE public.cashflow_entries
SET
  amount = 100000000,
  loan_id = (SELECT id FROM public.investor_loans WHERE code = 'MODAL-AYAH-2027' LIMIT 1)
WHERE entry_type = 'in'
  AND category = 'Modal Pinjaman Ayah'
  AND entry_date = '2026-12-31'
  AND amount = 10000000;

UPDATE public.investor_loans
SET disbursed_at = '2026-12-31', updated_at = now()
WHERE code = 'MODAL-AYAH-2027' AND disbursed_at IS NULL;

-- Recalculate all wallet current_balances deterministically from initial_balance + cashflow_entries
UPDATE public.cash_wallets w
SET
  current_balance = w.initial_balance
    + COALESCE((
        SELECT SUM(amount) FROM public.cashflow_entries e
        WHERE (e.entry_type = 'in' AND e.wallet_id = w.id)
           OR (e.entry_type = 'transfer' AND e.target_wallet_id = w.id)
      ), 0)
    - COALESCE((
        SELECT SUM(amount) FROM public.cashflow_entries e
        WHERE e.entry_type IN ('out', 'transfer') AND e.wallet_id = w.id
      ), 0),
  updated_at = now();

-- 2. Flag 'free-items' and virtual bundle 'oneset' products (whose physical stock comes
--    from individual Baju & Celana/Rok) as exclude_from_asset = true
UPDATE public.product_variants pv
SET exclude_from_asset = true
FROM public.products p
WHERE pv.product_id = p.id
  AND p.slug IN ('free-items', 'petals-oneset', 'oneset-pants', 'oneset-skirt');

-- 3. Set Hayya Paris Japan Hijab Square HPP to Rp30.000
UPDATE public.product_variants pv
SET hpp_cost = 30000
FROM public.products p
WHERE pv.product_id = p.id
  AND p.slug = 'hayya-paris-japan-hijab-square';
