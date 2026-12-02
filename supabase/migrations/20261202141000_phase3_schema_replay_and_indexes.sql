-- ==============================================================================
-- Migration: 20261202141000_phase3_schema_replay_and_indexes.sql
-- Phase 3 & 4 DB Optimizations (Audit Items #7, #15, #19, #30)
--
-- 1. Bilingual search_vector on products (ID + EN) + pg_trgm extension
-- 2. Composite indexes on orders, order_shipping, redirects for hot paths
-- 3. Explicit admin guard inside admin_create_product & admin_create_flash_sale
-- 4. SQL voucher_usage aggregation inside get_analytics_data (eliminates JS scan)
-- 5. Remove hardcoded Supabase project-ref URL fallback in trigger_reconcile_pending_orders
-- ==============================================================================

BEGIN;

-- ------------------------------------------------------------------------------
-- 1. Bilingual Product Full-Text Search (ID + EN) & pg_trgm
-- ------------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS pg_trgm;

ALTER TABLE public.products DROP COLUMN IF EXISTS search_vector;

ALTER TABLE public.products ADD COLUMN search_vector TSVECTOR
  GENERATED ALWAYS AS (
    setweight(to_tsvector('indonesian', COALESCE(name, '')), 'A') ||
    setweight(to_tsvector('simple', COALESCE(name, '')), 'A') ||
    setweight(to_tsvector('indonesian', COALESCE(short_description, '')), 'B') ||
    setweight(to_tsvector('english', COALESCE(short_description_en, '')), 'B') ||
    setweight(to_tsvector('indonesian', COALESCE(description, '')), 'C') ||
    setweight(to_tsvector('english', COALESCE(description_en, '')), 'C')
  ) STORED;

CREATE INDEX IF NOT EXISTS idx_products_search_vector
  ON public.products USING GIN(search_vector);

CREATE INDEX IF NOT EXISTS idx_products_name_trgm
  ON public.products USING GIN(name gin_trgm_ops);

-- ------------------------------------------------------------------------------
-- 2. Composite & Partial Indexes for Orders, Shipping, Redirects (Item #19)
-- ------------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_orders_user_status_created
  ON public.orders (user_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_status_created
  ON public.orders (status, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_orders_country_created
  ON public.orders (country_code, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_voucher_id
  ON public.orders (voucher_id)
  WHERE voucher_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_order_shipping_country_code
  ON public.order_shipping (country_code);

CREATE INDEX IF NOT EXISTS idx_order_shipping_recipient_trgm
  ON public.order_shipping USING GIN(recipient_name gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_redirects_active_from_path
  ON public.redirects (from_path)
  WHERE is_active = true;

-- ------------------------------------------------------------------------------
-- 3. Explicit Admin Guard inside admin_create_product & admin_create_flash_sale
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_create_product(
  p_product jsonb,
  p_variants jsonb,
  p_images jsonb,
  p_links jsonb,
  p_collections text[]
) RETURNS jsonb
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_product_id uuid;
  v_variant_idx int;
  v_variant jsonb;
  v_variant_id uuid;
  v_variant_ids uuid[];
  v_attr jsonb;
  v_image jsonb;
  v_link jsonb;
  v_collection_id uuid;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    RETURN jsonb_build_object('success', false, 'error', jsonb_build_object('code', '42501', 'message', 'Forbidden'));
  END IF;

  INSERT INTO public.products (
    category_id, name, slug, description, short_description, weight_gram,
    is_featured, is_active, meta_title, meta_description, size_guide, size_guide_inch, care_guide, hs_code,
    short_description_en, description_en, care_guide_en
  ) VALUES (
    (p_product->>'category_id')::uuid,
    p_product->>'name',
    p_product->>'slug',
    p_product->>'description',
    p_product->>'short_description',
    (p_product->>'weight_gram')::numeric,
    COALESCE((p_product->>'is_featured')::boolean, false),
    COALESCE((p_product->>'is_active')::boolean, true),
    p_product->>'meta_title',
    p_product->>'meta_description',
    NULLIF(p_product->>'size_guide', ''),
    NULLIF(p_product->>'size_guide_inch', ''),
    NULLIF(p_product->>'care_guide', ''),
    NULLIF(p_product->>'hs_code', ''),
    NULLIF(p_product->>'short_description_en', ''),
    NULLIF(p_product->>'description_en', ''),
    NULLIF(p_product->>'care_guide_en', '')
  ) RETURNING id INTO v_product_id;

  IF jsonb_array_length(p_variants) > 0 THEN
    FOR v_variant_idx IN 0 .. jsonb_array_length(p_variants) - 1 LOOP
      v_variant := p_variants->v_variant_idx;

      INSERT INTO public.product_variants (
        product_id, sku, name, price, compare_price, stock,
        price_myr, compare_price_myr, stock_my,
        weight_gram, is_active
      ) VALUES (
        v_product_id,
        v_variant->>'sku',
        v_variant->>'name',
        (v_variant->>'price')::bigint,
        NULLIF(v_variant->>'compare_price', '')::bigint,
        COALESCE((v_variant->>'stock')::int, 0),
        NULLIF(v_variant->>'price_myr', '')::numeric(12,2),
        NULLIF(v_variant->>'compare_price_myr', '')::numeric(12,2),
        COALESCE(NULLIF(v_variant->>'stock_my', '')::int, 0),
        NULLIF(v_variant->>'weight_gram', '')::numeric,
        COALESCE((v_variant->>'is_active')::boolean, true)
      ) RETURNING id INTO v_variant_id;

      v_variant_ids := array_append(v_variant_ids, v_variant_id);

      IF v_variant ? 'attrs' AND jsonb_array_length(v_variant->'attrs') > 0 THEN
        FOR v_attr IN SELECT * FROM jsonb_array_elements(v_variant->'attrs') LOOP
          INSERT INTO public.product_variant_attrs (variant_id, attr_name, attr_value)
          VALUES (v_variant_id, v_attr->>'attr_name', v_attr->>'attr_value');
        END LOOP;
      END IF;
    END LOOP;
  END IF;

  IF jsonb_array_length(p_images) > 0 THEN
    FOR v_image IN SELECT * FROM jsonb_array_elements(p_images) LOOP
      INSERT INTO public.product_images (product_id, variant_id, url, alt_text, is_primary, sort_order)
      VALUES (
        v_product_id,
        CASE WHEN v_image->>'variant_idx' IS NOT NULL THEN v_variant_ids[(v_image->>'variant_idx')::int + 1] ELSE NULL END,
        v_image->>'url',
        v_image->>'alt_text',
        COALESCE((v_image->>'is_primary')::boolean, false),
        COALESCE((v_image->>'sort_order')::int, 0)
      );
    END LOOP;
  END IF;

  IF jsonb_array_length(p_links) > 0 THEN
    FOR v_link IN SELECT * FROM jsonb_array_elements(p_links) LOOP
      INSERT INTO public.product_marketplace_links (product_id, platform, url, label, sort_order)
      VALUES (
        v_product_id,
        v_link->>'platform',
        v_link->>'url',
        v_link->>'label',
        COALESCE((v_link->>'sort_order')::int, 0)
      );
    END LOOP;
  END IF;

  IF array_length(p_collections, 1) > 0 THEN
    FOREACH v_collection_id IN ARRAY p_collections LOOP
      INSERT INTO public.collection_products (product_id, collection_id)
      VALUES (v_product_id, v_collection_id::uuid);
    END LOOP;
  END IF;

  RETURN jsonb_build_object('success', true, 'data', jsonb_build_object('id', v_product_id));
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('success', false, 'error', jsonb_build_object('code', SQLSTATE, 'message', SQLERRM));
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_create_flash_sale(
  p_flash_sale jsonb,
  p_items jsonb
) RETURNS jsonb
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_flash_sale_id uuid;
  v_item jsonb;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    RETURN jsonb_build_object('success', false, 'error', jsonb_build_object('code', '42501', 'message', 'Forbidden'));
  END IF;

  INSERT INTO public.flash_sales (
    name, description, banner_url, starts_at, ends_at, is_active, target_market
  ) VALUES (
    p_flash_sale->>'name',
    p_flash_sale->>'description',
    p_flash_sale->>'banner_url',
    (p_flash_sale->>'starts_at')::timestamptz,
    (p_flash_sale->>'ends_at')::timestamptz,
    COALESCE((p_flash_sale->>'is_active')::boolean, true),
    COALESCE(NULLIF(p_flash_sale->>'target_market', ''), 'ALL')
  ) RETURNING id INTO v_flash_sale_id;

  IF jsonb_array_length(p_items) > 0 THEN
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
      INSERT INTO public.flash_sale_items (
        flash_sale_id, variant_id, original_price, sale_price,
        original_price_myr, sale_price_myr, quota, sold_count
      ) VALUES (
        v_flash_sale_id,
        (v_item->>'variant_id')::uuid,
        COALESCE(NULLIF(v_item->>'original_price', '')::numeric, 0),
        COALESCE(NULLIF(v_item->>'sale_price', '')::numeric, 0),
        NULLIF(v_item->>'original_price_myr', '')::numeric(12,2),
        NULLIF(v_item->>'sale_price_myr', '')::numeric(12,2),
        COALESCE((v_item->>'quota')::int, 0),
        COALESCE((v_item->>'sold_count')::int, 0)
      );
    END LOOP;
  END IF;

  RETURN jsonb_build_object('success', true, 'data', jsonb_build_object('id', v_flash_sale_id));
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('success', false, 'error', jsonb_build_object('code', SQLSTATE, 'message', SQLERRM));
END;
$$;

-- ------------------------------------------------------------------------------
-- 4. SQL voucher_usage aggregation in get_analytics_data (avoids unpaginated JS scan)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_analytics_data(
  p_start_date TIMESTAMPTZ,
  p_country_code VARCHAR DEFAULT 'ALL'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_revenue_trends JSONB;
  v_top_products JSONB;
  v_voucher_usage JSONB;
  v_total_revenue BIGINT;
  v_total_orders BIGINT;
  v_country_breakdown JSONB;
  v_filter_country VARCHAR;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: Admin access required';
  END IF;

  v_filter_country := UPPER(TRIM(COALESCE(p_country_code, 'ALL')));

  SELECT COALESCE(SUM(o.total_amount), 0), COUNT(*)
  INTO v_total_revenue, v_total_orders
  FROM public.orders o
  WHERE o.status IN ('paid', 'processing', 'shipped', 'delivered', 'completed')
    AND o.created_at >= p_start_date
    AND (v_filter_country = 'ALL' OR COALESCE(o.country_code, 'ID') = v_filter_country);

  SELECT COALESCE(jsonb_agg(jsonb_build_object('date', daily.d, 'revenue', daily.rev)), '[]'::jsonb)
  INTO v_revenue_trends
  FROM (
    SELECT TO_CHAR(o.created_at, 'YYYY-MM-DD') AS d, COALESCE(SUM(o.total_amount), 0) AS rev
    FROM public.orders o
    WHERE o.status IN ('paid', 'processing', 'shipped', 'delivered', 'completed')
      AND o.created_at >= p_start_date
      AND (v_filter_country = 'ALL' OR COALESCE(o.country_code, 'ID') = v_filter_country)
    GROUP BY TO_CHAR(o.created_at, 'YYYY-MM-DD')
    ORDER BY d ASC
  ) daily;

  SELECT COALESCE(jsonb_agg(jsonb_build_object('name', tp.product_name, 'quantity', tp.total_qty, 'revenue', tp.total_rev)), '[]'::jsonb)
  INTO v_top_products
  FROM (
    SELECT oi.product_name, SUM(oi.quantity) AS total_qty, SUM(oi.subtotal) AS total_rev
    FROM public.order_items oi
    JOIN public.orders o ON o.id = oi.order_id
    WHERE o.status IN ('paid', 'processing', 'shipped', 'delivered', 'completed')
      AND o.created_at >= p_start_date
      AND (v_filter_country = 'ALL' OR COALESCE(o.country_code, 'ID') = v_filter_country)
    GROUP BY oi.product_name
    ORDER BY total_qty DESC
    LIMIT 5
  ) tp;

  SELECT COALESCE(jsonb_agg(jsonb_build_object('code', vu.v_code, 'count', vu.v_cnt, 'totalDiscount', vu.v_disc)), '[]'::jsonb)
  INTO v_voucher_usage
  FROM (
    SELECT COALESCE(v.code, o.voucher_id::TEXT) AS v_code,
           COUNT(*) AS v_cnt,
           COALESCE(SUM(o.discount_amount), 0) AS v_disc
    FROM public.orders o
    LEFT JOIN public.vouchers v ON v.id = o.voucher_id
    WHERE o.status IN ('paid', 'processing', 'shipped', 'delivered', 'completed')
      AND o.created_at >= p_start_date
      AND o.voucher_id IS NOT NULL
      AND o.discount_amount > 0
      AND (v_filter_country = 'ALL' OR COALESCE(o.country_code, 'ID') = v_filter_country)
    GROUP BY COALESCE(v.code, o.voucher_id::TEXT)
    ORDER BY v_cnt DESC
    LIMIT 50
  ) vu;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'country_code', cb.c_code,
    'orders_count', cb.c_orders,
    'revenue', cb.c_revenue,
    'revenue_myr', cb.c_revenue_myr
  )), '[]'::jsonb)
  INTO v_country_breakdown
  FROM (
    SELECT
      COALESCE(o.country_code, os.country_code, 'ID') AS c_code,
      COUNT(DISTINCT o.id) AS c_orders,
      COALESCE(SUM(o.total_amount), 0) AS c_revenue,
      COALESCE(SUM(o.total_myr), 0) AS c_revenue_myr
    FROM public.orders o
    LEFT JOIN public.order_shipping os ON os.order_id = o.id
    WHERE o.status IN ('paid', 'processing', 'shipped', 'delivered', 'completed')
      AND o.created_at >= p_start_date
    GROUP BY COALESCE(o.country_code, os.country_code, 'ID')
    ORDER BY c_code ASC
  ) cb;

  RETURN jsonb_build_object(
    'revenue_trends', v_revenue_trends,
    'top_products', v_top_products,
    'voucher_usage', v_voucher_usage,
    'total_revenue', v_total_revenue,
    'total_orders', v_total_orders,
    'country_breakdown', v_country_breakdown
  );
END;
$$;

-- ------------------------------------------------------------------------------
-- 5. Remove hardcoded production project ref URL from trigger_reconcile_pending_orders
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.trigger_reconcile_pending_orders()
RETURNS JSONB AS $$
DECLARE
  v_pending_count INT := 0;
  v_cron_secret TEXT;
  v_endpoint_url TEXT;
  v_request_id BIGINT;
BEGIN
  SELECT COUNT(*) INTO v_pending_count
  FROM public.orders
  WHERE status = 'pending_payment'
    AND created_at < NOW() - INTERVAL '2 minutes';

  IF v_pending_count = 0 THEN
    RETURN jsonb_build_object('success', true, 'skipped', true, 'pending_count', 0);
  END IF;

  SELECT decrypted_secret INTO v_cron_secret
  FROM vault.decrypted_secrets
  WHERE name = 'reconcile_cron_secret'
  LIMIT 1;

  SELECT decrypted_secret INTO v_endpoint_url
  FROM vault.decrypted_secrets
  WHERE name = 'reconcile_endpoint_url'
  LIMIT 1;

  IF v_cron_secret IS NULL OR length(trim(v_cron_secret)) = 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Missing reconcile_cron_secret in vault.decrypted_secrets');
  END IF;

  IF v_endpoint_url IS NULL OR length(trim(v_endpoint_url)) = 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Missing reconcile_endpoint_url in vault.decrypted_secrets');
  END IF;

  SELECT net.http_post(
    url := trim(v_endpoint_url),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', trim(v_cron_secret)
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 15000
  ) INTO v_request_id;

  RETURN jsonb_build_object(
    'success', true,
    'pending_count', v_pending_count,
    'request_id', v_request_id
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions, vault;

REVOKE ALL ON FUNCTION public.trigger_reconcile_pending_orders() FROM PUBLIC, anon, authenticated;

COMMIT;
