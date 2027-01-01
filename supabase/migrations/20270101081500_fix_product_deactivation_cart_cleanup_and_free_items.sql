-- ==============================================================================
-- Migration: 20270101081500_fix_product_deactivation_cart_cleanup_and_free_items.sql
--
-- 1. Deactivate "Free Items" (slug = 'free-items') per owner instruction so Rp 1
--    promotional gift items are hidden from public catalog, search, and checkout.
-- 2. Purge stale cart_items pointing to inactive products or inactive variants,
--    and add automatic triggers so future product/variant deactivation always
--    cleans active shopping carts immediately.
-- 3. Harden admin_update_product RPC so removing a variant that already has
--    historical ERP / Stock Opname / Order references gracefully soft-archives
--    the variant (is_active = false, stock = 0, stock_my = 0) instead of
--    crashing the entire product update with FK constraint 23503.
-- ==============================================================================

BEGIN;

-- 1. Deactivate Free Items product
UPDATE public.products
SET is_active = false,
    is_featured = false,
    updated_at = NOW()
WHERE slug = 'free-items';

-- 2. Purge any existing cart_items belonging to inactive products or inactive variants
DELETE FROM public.cart_items ci
USING public.product_variants pv
JOIN public.products p ON p.id = pv.product_id
WHERE ci.variant_id = pv.id
  AND (p.is_active = false OR pv.is_active = false);

-- 3. Automatic triggers to purge cart_items whenever a product or variant is deactivated
CREATE OR REPLACE FUNCTION public.cleanup_cart_on_product_deactivated()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.is_active = false AND COALESCE(OLD.is_active, true) = true THEN
    DELETE FROM public.cart_items
    WHERE variant_id IN (
      SELECT id FROM public.product_variants WHERE product_id = NEW.id
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_cleanup_cart_on_product_deactivated ON public.products;
CREATE TRIGGER trg_cleanup_cart_on_product_deactivated
  AFTER UPDATE OF is_active ON public.products
  FOR EACH ROW
  WHEN (NEW.is_active = false)
  EXECUTE FUNCTION public.cleanup_cart_on_product_deactivated();

CREATE OR REPLACE FUNCTION public.cleanup_cart_on_variant_deactivated()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.is_active = false AND COALESCE(OLD.is_active, true) = true THEN
    DELETE FROM public.cart_items WHERE variant_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_cleanup_cart_on_variant_deactivated ON public.product_variants;
CREATE TRIGGER trg_cleanup_cart_on_variant_deactivated
  AFTER UPDATE OF is_active ON public.product_variants
  FOR EACH ROW
  WHEN (NEW.is_active = false)
  EXECUTE FUNCTION public.cleanup_cart_on_variant_deactivated();

-- 4. Harden admin_update_product so variant deletion never crashes on historical FK references
CREATE OR REPLACE FUNCTION public.admin_update_product(
  p_product_id UUID,
  p_product JSONB,
  p_variants_to_upsert JSONB,
  p_variant_ids_to_delete UUID[],
  p_images_to_upsert JSONB,
  p_image_ids_to_delete UUID[],
  p_links_to_upsert JSONB,
  p_link_ids_to_delete UUID[],
  p_collections TEXT[]
) RETURNS JSONB
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_variant_idx INT;
  v_variant JSONB;
  v_variant_id UUID;
  v_del_variant_id UUID;
  v_has_history BOOLEAN;
  v_archived_count INT := 0;
  v_variant_ids UUID[] := ARRAY[]::UUID[];
  v_attr JSONB;
  v_image JSONB;
  v_resolved_variant_id UUID;
  v_link JSONB;
  v_collection_id UUID;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    RETURN jsonb_build_object('success', false, 'error', jsonb_build_object('code', '42501', 'message', 'Forbidden'));
  END IF;

  IF p_product IS NOT NULL AND p_product != '{}'::jsonb THEN
    UPDATE public.products SET
      category_id = COALESCE((p_product->>'category_id')::uuid, category_id),
      name = COALESCE(p_product->>'name', name),
      slug = COALESCE(p_product->>'slug', slug),
      description = COALESCE(p_product->>'description', description),
      short_description = COALESCE(p_product->>'short_description', short_description),
      weight_gram = COALESCE((p_product->>'weight_gram')::numeric, weight_gram),
      is_featured = COALESCE((p_product->>'is_featured')::boolean, is_featured),
      is_active = COALESCE((p_product->>'is_active')::boolean, is_active),
      meta_title = COALESCE(p_product->>'meta_title', meta_title),
      meta_description = COALESCE(p_product->>'meta_description', meta_description),
      size_guide = CASE WHEN p_product ? 'size_guide' THEN NULLIF(p_product->>'size_guide', '') ELSE size_guide END,
      size_guide_inch = CASE WHEN p_product ? 'size_guide_inch' THEN NULLIF(p_product->>'size_guide_inch', '') ELSE size_guide_inch END,
      care_guide = CASE WHEN p_product ? 'care_guide' THEN NULLIF(p_product->>'care_guide', '') ELSE care_guide END,
      hs_code = CASE WHEN p_product ? 'hs_code' THEN NULLIF(p_product->>'hs_code', '') ELSE hs_code END,
      short_description_en = CASE WHEN p_product ? 'short_description_en' THEN NULLIF(p_product->>'short_description_en', '') ELSE short_description_en END,
      description_en = CASE WHEN p_product ? 'description_en' THEN NULLIF(p_product->>'description_en', '') ELSE description_en END,
      care_guide_en = CASE WHEN p_product ? 'care_guide_en' THEN NULLIF(p_product->>'care_guide_en', '') ELSE care_guide_en END,
      updated_at = NOW()
    WHERE id = p_product_id;
  END IF;

  IF array_length(p_image_ids_to_delete, 1) > 0 THEN
    DELETE FROM public.product_images WHERE id = ANY(p_image_ids_to_delete);
  END IF;

  IF array_length(p_variant_ids_to_delete, 1) > 0 THEN
    FOREACH v_del_variant_id IN ARRAY p_variant_ids_to_delete LOOP
      DELETE FROM public.cart_items WHERE variant_id = v_del_variant_id;

      v_has_history := (
        EXISTS (SELECT 1 FROM public.order_items WHERE variant_id = v_del_variant_id)
        OR EXISTS (SELECT 1 FROM public.stock_opname_items WHERE variant_id = v_del_variant_id)
        OR EXISTS (SELECT 1 FROM public.production_batch_items WHERE variant_id = v_del_variant_id)
        OR EXISTS (SELECT 1 FROM public.offline_sale_items WHERE variant_id = v_del_variant_id)
      );

      IF v_has_history THEN
        UPDATE public.product_images SET variant_id = NULL WHERE variant_id = v_del_variant_id;
        UPDATE public.product_variants
        SET is_active = false,
            stock = 0,
            stock_my = 0
        WHERE id = v_del_variant_id
          AND product_id = p_product_id;
        v_archived_count := v_archived_count + 1;
      ELSE
        DELETE FROM public.product_variants
        WHERE id = v_del_variant_id
          AND product_id = p_product_id;
      END IF;
    END LOOP;
  END IF;

  IF array_length(p_link_ids_to_delete, 1) > 0 THEN
    DELETE FROM public.product_marketplace_links WHERE id = ANY(p_link_ids_to_delete);
  END IF;

  IF jsonb_array_length(p_variants_to_upsert) > 0 THEN
    FOR v_variant_idx IN 0 .. jsonb_array_length(p_variants_to_upsert) - 1 LOOP
      v_variant := p_variants_to_upsert->v_variant_idx;

      IF v_variant->>'id' IS NOT NULL THEN
        UPDATE public.product_variants SET
          sku = COALESCE(v_variant->>'sku', sku),
          name = COALESCE(v_variant->>'name', name),
          price = COALESCE((v_variant->>'price')::bigint, price),
          compare_price = CASE WHEN v_variant ? 'compare_price' THEN NULLIF(v_variant->>'compare_price', '')::bigint ELSE compare_price END,
          stock = COALESCE((v_variant->>'stock')::int, stock),
          price_myr = CASE WHEN v_variant ? 'price_myr' THEN NULLIF(v_variant->>'price_myr', '')::numeric(12,2) ELSE price_myr END,
          compare_price_myr = CASE WHEN v_variant ? 'compare_price_myr' THEN NULLIF(v_variant->>'compare_price_myr', '')::numeric(12,2) ELSE compare_price_myr END,
          stock_my = CASE WHEN v_variant ? 'stock_my' THEN COALESCE(NULLIF(v_variant->>'stock_my', '')::int, 0) ELSE stock_my END,
          weight_gram = CASE WHEN v_variant ? 'weight_gram' THEN NULLIF(v_variant->>'weight_gram', '')::numeric ELSE weight_gram END,
          is_active = COALESCE((v_variant->>'is_active')::boolean, is_active)
        WHERE id = (v_variant->>'id')::uuid;
        v_variant_id := (v_variant->>'id')::uuid;

        DELETE FROM public.product_variant_attrs WHERE variant_id = v_variant_id;
      ELSE
        INSERT INTO public.product_variants (
          product_id, sku, name, price, compare_price, stock,
          price_myr, compare_price_myr, stock_my,
          weight_gram, is_active
        ) VALUES (
          p_product_id,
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
      END IF;

      v_variant_ids := array_append(v_variant_ids, v_variant_id);

      IF v_variant ? 'attrs' AND jsonb_array_length(v_variant->'attrs') > 0 THEN
        FOR v_attr IN SELECT * FROM jsonb_array_elements(v_variant->'attrs') LOOP
          INSERT INTO public.product_variant_attrs (variant_id, attr_name, attr_value)
          VALUES (v_variant_id, v_attr->>'attr_name', v_attr->>'attr_value');
        END LOOP;
      END IF;
    END LOOP;
  END IF;

  IF jsonb_array_length(p_images_to_upsert) > 0 THEN
    FOR v_image IN SELECT * FROM jsonb_array_elements(p_images_to_upsert) LOOP
      v_resolved_variant_id := NULLIF(v_image->>'variant_id', '')::uuid;
      IF v_resolved_variant_id IS NULL AND v_image->>'variant_idx' IS NOT NULL THEN
        v_resolved_variant_id := v_variant_ids[(v_image->>'variant_idx')::int + 1];
      END IF;

      IF v_image->>'id' IS NOT NULL THEN
        UPDATE public.product_images SET
          variant_id = v_resolved_variant_id,
          url = COALESCE(v_image->>'url', url),
          alt_text = v_image->>'alt_text',
          is_primary = COALESCE((v_image->>'is_primary')::boolean, is_primary),
          sort_order = COALESCE((v_image->>'sort_order')::int, sort_order)
        WHERE id = (v_image->>'id')::uuid;
      ELSE
        INSERT INTO public.product_images (product_id, variant_id, url, alt_text, is_primary, sort_order)
        VALUES (
          p_product_id,
          v_resolved_variant_id,
          v_image->>'url',
          v_image->>'alt_text',
          COALESCE((v_image->>'is_primary')::boolean, false),
          COALESCE((v_image->>'sort_order')::int, 0)
        );
      END IF;
    END LOOP;
  END IF;

  IF jsonb_array_length(p_links_to_upsert) > 0 THEN
    FOR v_link IN SELECT * FROM jsonb_array_elements(p_links_to_upsert) LOOP
      IF v_link->>'id' IS NOT NULL THEN
        UPDATE public.product_marketplace_links SET
          platform = COALESCE(v_link->>'platform', platform),
          url = COALESCE(v_link->>'url', url),
          label = v_link->>'label',
          sort_order = COALESCE((v_link->>'sort_order')::int, sort_order)
        WHERE id = (v_link->>'id')::uuid;
      ELSE
        INSERT INTO public.product_marketplace_links (product_id, platform, url, label, sort_order)
        VALUES (
          p_product_id,
          v_link->>'platform',
          v_link->>'url',
          v_link->>'label',
          COALESCE((v_link->>'sort_order')::int, 0)
        );
      END IF;
    END LOOP;
  END IF;

  DELETE FROM public.collection_products WHERE product_id = p_product_id;
  IF array_length(p_collections, 1) > 0 THEN
    FOREACH v_collection_id IN ARRAY p_collections LOOP
      INSERT INTO public.collection_products (product_id, collection_id)
      VALUES (p_product_id, v_collection_id::uuid);
    END LOOP;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'data', jsonb_build_object(
      'id', p_product_id,
      'archived_variants', v_archived_count
    )
  );
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('success', false, 'error', jsonb_build_object('code', SQLSTATE, 'message', SQLERRM));
END;
$$;

COMMIT;
