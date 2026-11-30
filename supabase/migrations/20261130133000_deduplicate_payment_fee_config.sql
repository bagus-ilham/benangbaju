-- ==============================================================================
-- Deduplicate payment_fee_config & enforce case-insensitive channel_code uniqueness
--
-- Fixes bug where migration 20261104162000 seeded lowercase legacy shorthand codes
-- ('qris', 'bni_va', 'alfamart', 'indomaret', 'dana', 'ovo', 'shopeepay', etc.)
-- alongside existing canonical uppercase DOKU channel codes ('QRIS',
-- 'VIRTUAL_ACCOUNT_BNI', 'ONLINE_TO_OFFLINE_ALFA', etc.), causing QRIS and other
-- payment methods to appear twice at checkout.
-- ==============================================================================

BEGIN;

-- 1. Delete legacy lowercase rows whenever their canonical DOKU counterpart already exists
DELETE FROM public.payment_fee_config legacy
USING (
  VALUES
    ('qris', 'QRIS'),
    ('bni_va', 'VIRTUAL_ACCOUNT_BNI'),
    ('bca_va', 'VIRTUAL_ACCOUNT_BCA'),
    ('mandiri_va', 'VIRTUAL_ACCOUNT_BANK_MANDIRI'),
    ('bri_va', 'VIRTUAL_ACCOUNT_BRI'),
    ('permata_va', 'VIRTUAL_ACCOUNT_BANK_PERMATA'),
    ('cimb_va', 'VIRTUAL_ACCOUNT_CIMB'),
    ('dana', 'EMONEY_DANA'),
    ('ovo', 'EMONEY_OVO'),
    ('shopeepay', 'EMONEY_SHOPEE_PAY'),
    ('shopeepay', 'EMONEY_SHOPEEPAY'),
    ('alfamart', 'ONLINE_TO_OFFLINE_ALFA'),
    ('indomaret', 'ONLINE_TO_OFFLINE_INDOMARET')
) AS alias_map(legacy_code, canonical_code)
WHERE LOWER(legacy.channel_code) = alias_map.legacy_code
  AND legacy.channel_code <> alias_map.canonical_code
  AND EXISTS (
    SELECT 1
    FROM public.payment_fee_config canonical
    WHERE UPPER(canonical.channel_code) = alias_map.canonical_code
      AND canonical.id <> legacy.id
  );

-- 2. Normalize any remaining newly-seeded lowercase VA rows to canonical DOKU codes
--    and default them to inactive so unactivated DOKU merchant channels don't appear at checkout
UPDATE public.payment_fee_config
SET
  channel_code = CASE LOWER(channel_code)
    WHEN 'bca_va' THEN 'VIRTUAL_ACCOUNT_BCA'
    WHEN 'mandiri_va' THEN 'VIRTUAL_ACCOUNT_BANK_MANDIRI'
    WHEN 'bri_va' THEN 'VIRTUAL_ACCOUNT_BRI'
    WHEN 'permata_va' THEN 'VIRTUAL_ACCOUNT_BANK_PERMATA'
    WHEN 'cimb_va' THEN 'VIRTUAL_ACCOUNT_CIMB'
    ELSE channel_code
  END,
  is_active = false,
  updated_at = NOW()
WHERE LOWER(channel_code) IN ('bca_va', 'mandiri_va', 'bri_va', 'permata_va', 'cimb_va');

-- 3. Prevent case-variant duplicates (e.g. 'qris' vs 'QRIS') permanently at DB level
CREATE UNIQUE INDEX IF NOT EXISTS idx_payment_fee_config_channel_code_lower
  ON public.payment_fee_config (LOWER(channel_code));

COMMIT;
