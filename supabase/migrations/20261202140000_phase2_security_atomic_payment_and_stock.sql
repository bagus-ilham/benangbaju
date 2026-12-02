-- ==============================================================================
-- Migration: 20261202140000_phase2_security_atomic_payment_and_stock.sql
-- Phase 2 Audit Remediation (Items #1, #2, #4, #6, #7, #8, #12, #15)
--
-- 1. Idempotently align payments & payment_logs gateway columns + unique indexes
-- 2. Atomic RPC apply_payment_sync_result (service_role only, FOR UPDATE locks,
--    fail-closed amount check, anti-race cancelled guard, idempotent notifications)
-- 3. Atomic RPCs admin_force_cancel_order & admin_process_return_request
--    (FOR UPDATE locks on orders/returns/variants, atomic stock restoration)
-- 4. Atomic RPC admin_quick_update_variant_stock (with stock_mutations & admin logs)
-- 5. Per-user review_helpful_votes table + transactional submit_product_review RPC
-- 6. REVOKE / auth.uid() guards on cancel_expired_pending_orders & lazy_cancel_expired_orders
-- 7. Harden RLS policies on product_reviews, payment_fee_config, carts, cart_items, search_logs
-- ==============================================================================

BEGIN;

-- ------------------------------------------------------------------------------
-- 1. Align payments & payment_logs columns idempotently + idempotency indexes
-- ------------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'payments' AND column_name = 'midtrans_order_id'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'payments' AND column_name = 'gateway_order_id'
  ) THEN
    ALTER TABLE public.payments RENAME COLUMN midtrans_order_id TO gateway_order_id;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'payments' AND column_name = 'midtrans_transaction_id'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'payments' AND column_name = 'gateway_transaction_id'
  ) THEN
    ALTER TABLE public.payments RENAME COLUMN midtrans_transaction_id TO gateway_transaction_id;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'payments' AND column_name = 'midtrans_response'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'payments' AND column_name = 'gateway_response'
  ) THEN
    ALTER TABLE public.payments RENAME COLUMN midtrans_response TO gateway_response;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'payment_logs' AND column_name = 'midtrans_order_id'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'payment_logs' AND column_name = 'gateway_order_id'
  ) THEN
    ALTER TABLE public.payment_logs RENAME COLUMN midtrans_order_id TO gateway_order_id;
  END IF;
END $$;

ALTER TABLE public.payment_logs
  ADD COLUMN IF NOT EXISTS request_id VARCHAR(150);

-- Safely deduplicate any historical duplicate (gateway_order_id, event_type) rows (keep newest)
DELETE FROM public.payment_logs a
USING public.payment_logs b
WHERE a.gateway_order_id IS NOT NULL
  AND a.gateway_order_id = b.gateway_order_id
  AND a.event_type = b.event_type
  AND (
    a.created_at < b.created_at
    OR (a.created_at = b.created_at AND a.id < b.id)
  );

CREATE UNIQUE INDEX IF NOT EXISTS idx_payment_logs_gateway_event_uniq
  ON public.payment_logs (gateway_order_id, event_type)
  WHERE gateway_order_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_payment_logs_request_id_uniq
  ON public.payment_logs (request_id)
  WHERE request_id IS NOT NULL;

-- ------------------------------------------------------------------------------
-- 2. Atomic RPC: apply_payment_sync_result (Shared by Webhook, Sync, & Cron)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.apply_payment_sync_result(
  p_order_number TEXT,
  p_transaction_status TEXT,
  p_doku_order_status TEXT DEFAULT 'UNKNOWN',
  p_paid_amount NUMERIC DEFAULT NULL,
  p_paid_at TIMESTAMPTZ DEFAULT NULL,
  p_raw_payload JSONB DEFAULT '{}'::jsonb,
  p_source TEXT DEFAULT 'SYNC',
  p_request_id TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order RECORD;
  v_payment RECORD;
  v_country VARCHAR(2);
  v_is_malaysia BOOLEAN := false;
  v_tx_status TEXT := UPPER(TRIM(COALESCE(p_transaction_status, 'UNKNOWN')));
  v_ord_status TEXT := UPPER(TRIM(COALESCE(p_doku_order_status, 'UNKNOWN')));
  v_source TEXT := UPPER(TRIM(COALESCE(p_source, 'SYNC')));
  v_is_terminal BOOLEAN := false;
  v_new_order_status TEXT;
  v_payment_status TEXT;
  v_final_order_status TEXT;
  v_final_payment_status TEXT;
  v_final_paid_at TIMESTAMPTZ;
  v_transitioned BOOLEAN := false;
  v_should_generate_invoice BOOLEAN := false;
  v_is_anomaly BOOLEAN := false;
  v_already_processed BOOLEAN := false;
  v_merged_gateway JSONB;
  v_event_type TEXT;
  v_payload_key TEXT;
BEGIN
  -- 1. Lock order row first (serializes concurrent webhooks, polling, cron, and cancel_order)
  SELECT o.id, o.order_number, o.user_id, o.status, o.total_amount, o.country_code,
         os.country_code AS shipping_country_code
  INTO v_order
  FROM public.orders o
  LEFT JOIN public.order_shipping os ON os.order_id = o.id
  WHERE o.order_number = TRIM(p_order_number)
  FOR UPDATE OF o;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'code', 'NOT_FOUND',
      'message', 'Pesanan tidak ditemukan di database'
    );
  END IF;

  -- Lock payment record if exists
  SELECT id, status, gateway_response, paid_at
  INTO v_payment
  FROM public.payments
  WHERE order_id = v_order.id
  FOR UPDATE;

  -- 2. Request-ID idempotency guard (prevents duplicate webhook replays)
  IF p_request_id IS NOT NULL AND TRIM(p_request_id) <> '' THEN
    IF EXISTS (SELECT 1 FROM public.payment_logs WHERE request_id = TRIM(p_request_id)) THEN
      RETURN jsonb_build_object(
        'success', true,
        'order_number', v_order.order_number,
        'order_status', v_order.status,
        'payment_status', COALESCE(v_payment.status, 'pending'),
        'paid_at', v_payment.paid_at,
        'transitioned', false,
        'should_generate_invoice', false,
        'is_anomaly', false,
        'already_processed', true
      );
    END IF;
  END IF;

  -- 3. Fail-closed amount verification on SUCCESS
  IF v_tx_status = 'SUCCESS' THEN
    IF p_paid_amount IS NULL OR ABS(p_paid_amount - v_order.total_amount::NUMERIC) > 1 THEN
      RETURN jsonb_build_object(
        'success', false,
        'code', 'AMOUNT_MISMATCH',
        'message', 'Nominal pembayaran dari DOKU kosong atau tidak sesuai dengan total pesanan'
      );
    END IF;
  END IF;

  v_country := UPPER(COALESCE(v_order.shipping_country_code, v_order.country_code, 'ID'));
  v_is_malaysia := (v_country = 'MY');
  v_is_terminal := v_order.status IN ('processing', 'shipped', 'completed', 'cancelled');

  v_new_order_status := v_order.status;
  v_payment_status := COALESCE(v_payment.status, 'pending');

  IF v_tx_status = 'SUCCESS' THEN
    v_new_order_status := 'processing';
    v_payment_status := 'success';
  ELSIF v_tx_status = 'FAILED' THEN
    v_new_order_status := 'cancelled';
    v_payment_status := 'failed';
  ELSIF v_tx_status = 'EXPIRED' OR v_ord_status = 'ORDER_EXPIRED' THEN
    v_new_order_status := 'cancelled';
    v_payment_status := 'expired';
  END IF;

  -- Merge gateway_response metadata without clobbering original checkout URL
  v_payload_key := CASE
    WHEN v_source = 'WEBHOOK' THEN 'webhook'
    WHEN v_source = 'RECONCILE' THEN 'reconcile_check'
    ELSE 'status_check'
  END;

  IF v_payment.gateway_response IS NOT NULL THEN
    v_merged_gateway := v_payment.gateway_response || jsonb_build_object(v_payload_key, COALESCE(p_raw_payload, '{}'::jsonb));
  ELSE
    v_merged_gateway := jsonb_build_object(v_payload_key, COALESCE(p_raw_payload, '{}'::jsonb));
  END IF;

  v_final_order_status := v_order.status;
  v_final_payment_status := COALESCE(v_payment.status, v_payment_status);
  v_final_paid_at := v_payment.paid_at;

  -- 4. Late SUCCESS on already-cancelled order: NEVER flip cancelled back to processing!
  IF v_tx_status = 'SUCCESS' AND v_order.status = 'cancelled' THEN
    v_is_anomaly := true;
    IF v_payment.id IS NOT NULL THEN
      UPDATE public.payments
      SET gateway_response = v_merged_gateway,
          updated_at = now()
      WHERE id = v_payment.id;
    END IF;

    INSERT INTO public.payment_logs (gateway_order_id, event_type, raw_payload, payment_id, request_id)
    VALUES (
      v_order.order_number,
      CASE WHEN v_source = 'WEBHOOK' THEN 'LATE_WEBHOOK_SUCCESS_ON_CANCELLED' ELSE 'SYNC_SUCCESS_ON_CANCELLED' END,
      p_raw_payload,
      v_payment.id,
      NULLIF(TRIM(COALESCE(p_request_id, '')), '')
    )
    ON CONFLICT DO NOTHING;

    RETURN jsonb_build_object(
      'success', true,
      'order_number', v_order.order_number,
      'order_status', 'cancelled',
      'payment_status', v_final_payment_status,
      'paid_at', v_final_paid_at,
      'transitioned', false,
      'should_generate_invoice', false,
      'is_anomaly', true,
      'already_processed', false
    );
  END IF;

  -- 5. Already paid / fulfilled terminal state
  IF v_order.status IN ('processing', 'shipped', 'completed') THEN
    v_already_processed := true;
    IF v_payment.id IS NOT NULL THEN
      UPDATE public.payments
      SET gateway_response = v_merged_gateway,
          updated_at = now()
      WHERE id = v_payment.id;
    END IF;

    INSERT INTO public.payment_logs (gateway_order_id, event_type, raw_payload, payment_id, request_id)
    VALUES (
      v_order.order_number,
      v_source || '_' || v_tx_status,
      p_raw_payload,
      v_payment.id,
      NULLIF(TRIM(COALESCE(p_request_id, '')), '')
    )
    ON CONFLICT DO NOTHING;

    RETURN jsonb_build_object(
      'success', true,
      'order_number', v_order.order_number,
      'order_status', v_order.status,
      'payment_status', v_final_payment_status,
      'paid_at', v_final_paid_at,
      'transitioned', false,
      'should_generate_invoice', false,
      'is_anomaly', false,
      'already_processed', true
    );
  END IF;

  -- 6. Pending order transitions (protected by FOR UPDATE lock above)
  IF v_order.status = 'pending_payment' AND v_new_order_status = 'processing' THEN
    v_final_order_status := 'processing';
    v_final_payment_status := 'success';
    v_final_paid_at := COALESCE(v_payment.paid_at, p_paid_at, now());
    v_transitioned := true;
    v_should_generate_invoice := true;

    IF v_payment.id IS NOT NULL THEN
      UPDATE public.payments
      SET status = 'success',
          paid_at = v_final_paid_at,
          gateway_response = v_merged_gateway,
          updated_at = now()
      WHERE id = v_payment.id;
    END IF;

    UPDATE public.orders
    SET status = 'processing',
        updated_at = now()
    WHERE id = v_order.id
      AND status = 'pending_payment';

    INSERT INTO public.notifications (user_id, type, title, message, data)
    VALUES (
      v_order.user_id,
      'payment_success',
      CASE WHEN v_is_malaysia THEN 'Payment Successful!' ELSE 'Pembayaran Berhasil!' END,
      CASE WHEN v_is_malaysia
        THEN 'Payment for order #' || v_order.order_number || ' has been verified. Your order is now being prepared for international dispatch.'
        ELSE 'Pembayaran untuk pesanan ' || v_order.order_number || ' berhasil diverifikasi. Pesanan Anda sedang diproses.'
      END,
      jsonb_build_object(
        'order_id', v_order.id,
        'order_number', v_order.order_number,
        'country_code', v_country
      )
    );

  ELSIF v_order.status = 'pending_payment' AND v_new_order_status = 'cancelled' THEN
    v_final_order_status := 'cancelled';
    v_final_payment_status := v_payment_status;
    v_transitioned := true;

    IF v_payment.id IS NOT NULL THEN
      UPDATE public.payments
      SET status = v_payment_status,
          gateway_response = v_merged_gateway,
          updated_at = now()
      WHERE id = v_payment.id;
    END IF;

    PERFORM public.cancel_order(
      v_order.id,
      CASE WHEN v_payment_status = 'expired'
        THEN 'Pembayaran kedaluwarsa (' || v_source || ' DOKU)'
        ELSE 'Pembayaran gagal (' || v_source || ' DOKU)'
      END
    );

  ELSE
    -- Still pending: only refresh gateway_response metadata
    IF v_payment.id IS NOT NULL THEN
      UPDATE public.payments
      SET gateway_response = v_merged_gateway,
          updated_at = now()
      WHERE id = v_payment.id;
    END IF;
  END IF;

  -- 7. Record audit log idempotently
  v_event_type := CASE
    WHEN v_source = 'WEBHOOK' THEN v_tx_status
    ELSE v_source || '_' || v_tx_status
  END;

  INSERT INTO public.payment_logs (gateway_order_id, event_type, raw_payload, payment_id, request_id)
  VALUES (
    v_order.order_number,
    v_event_type,
    p_raw_payload,
    v_payment.id,
    NULLIF(TRIM(COALESCE(p_request_id, '')), '')
  )
  ON CONFLICT DO NOTHING;

  RETURN jsonb_build_object(
    'success', true,
    'order_number', v_order.order_number,
    'order_status', v_final_order_status,
    'payment_status', v_final_payment_status,
    'paid_at', v_final_paid_at,
    'transitioned', v_transitioned,
    'should_generate_invoice', v_should_generate_invoice,
    'is_anomaly', v_is_anomaly,
    'already_processed', v_already_processed
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.apply_payment_sync_result(
  TEXT, TEXT, TEXT, NUMERIC, TIMESTAMPTZ, JSONB, TEXT, TEXT
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_payment_sync_result(
  TEXT, TEXT, TEXT, NUMERIC, TIMESTAMPTZ, JSONB, TEXT, TEXT
) TO service_role;

-- ------------------------------------------------------------------------------
-- 3. Atomic RPC: admin_force_cancel_order (Fixes non-atomic JS stock restore)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_force_cancel_order(
  p_order_id UUID,
  p_cancel_reason TEXT DEFAULT 'Dibatalkan oleh Admin'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order RECORD;
  v_item RECORD;
  v_market VARCHAR(2);
  v_curr_stock INT;
  v_deleted_usages INT := 0;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    RETURN jsonb_build_object('success', false, 'code', 'FORBIDDEN', 'message', 'Akses admin diperlukan');
  END IF;

  -- Lock order row to serialize concurrent admin cancel clicks
  SELECT o.*, os.country_code AS shipping_country_code
  INTO v_order
  FROM public.orders o
  LEFT JOIN public.order_shipping os ON os.order_id = o.id
  WHERE o.id = p_order_id
  FOR UPDATE OF o;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'code', 'ORDER_NOT_FOUND', 'message', 'Pesanan tidak ditemukan');
  END IF;

  IF v_order.status IN ('cancelled', 'completed', 'refunded') THEN
    RETURN jsonb_build_object(
      'success', false,
      'code', 'INVALID_STATE',
      'message', 'Invalid state transition: Cannot change status from ' || v_order.status || ' to cancelled'
    );
  END IF;

  -- Pending orders use canonical cancel_order RPC
  IF v_order.status = 'pending_payment' THEN
    RETURN public.cancel_order(p_order_id, COALESCE(p_cancel_reason, 'Dibatalkan oleh Admin'));
  END IF;

  v_market := CASE
    WHEN UPPER(COALESCE(v_order.country_code, v_order.shipping_country_code, 'ID')) = 'MY' THEN 'MY'
    ELSE 'ID'
  END;

  -- Lock product_variants in deterministic order to avoid deadlocks with create_order
  FOR v_item IN
    SELECT oi.id, oi.variant_id, oi.quantity, oi.flash_sale_item_id,
           pv.stock AS current_stock_id, pv.stock_my AS current_stock_my
    FROM public.order_items oi
    JOIN public.product_variants pv ON pv.id = oi.variant_id
    WHERE oi.order_id = p_order_id
    ORDER BY oi.variant_id ASC
    FOR UPDATE OF pv
  LOOP
    IF v_market = 'MY' THEN
      v_curr_stock := COALESCE(v_item.current_stock_my, 0);
      UPDATE public.product_variants
      SET stock_my = COALESCE(stock_my, 0) + v_item.quantity
      WHERE id = v_item.variant_id;
    ELSE
      v_curr_stock := COALESCE(v_item.current_stock_id, 0);
      UPDATE public.product_variants
      SET stock = COALESCE(stock, 0) + v_item.quantity
      WHERE id = v_item.variant_id;
    END IF;

    INSERT INTO public.stock_mutations (variant_id, order_item_id, type, qty, qty_before, qty_after, note, market)
    VALUES (
      v_item.variant_id,
      v_item.id,
      'released',
      v_item.quantity,
      v_curr_stock,
      v_curr_stock + v_item.quantity,
      COALESCE(p_cancel_reason, 'Pembatalan pesanan oleh Admin'),
      v_market
    );

    IF v_item.flash_sale_item_id IS NOT NULL THEN
      UPDATE public.flash_sale_items
      SET sold_count = GREATEST(COALESCE(sold_count, 0) - v_item.quantity, 0)
      WHERE id = v_item.flash_sale_item_id;
    END IF;
  END LOOP;

  UPDATE public.orders
  SET status = 'cancelled',
      cancel_reason = COALESCE(p_cancel_reason, 'Dibatalkan oleh Admin'),
      cancelled_at = now(),
      updated_at = now()
  WHERE id = p_order_id;

  IF v_order.voucher_id IS NOT NULL THEN
    WITH deleted AS (
      DELETE FROM public.voucher_usages WHERE order_id = p_order_id RETURNING id
    )
    SELECT COUNT(*) INTO v_deleted_usages FROM deleted;

    IF v_deleted_usages > 0 THEN
      UPDATE public.vouchers
      SET used_count = GREATEST(COALESCE(used_count, 0) - v_deleted_usages, 0)
      WHERE id = v_order.voucher_id;
    END IF;
  END IF;

  IF auth.uid() IS NOT NULL THEN
    INSERT INTO public.admin_activity_logs (admin_id, action, resource_type, resource_id, new_data)
    VALUES (
      auth.uid(),
      'cancel',
      'order',
      p_order_id::TEXT,
      jsonb_build_object('reason', p_cancel_reason, 'previous_status', v_order.status, 'market', v_market)
    );
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'data', jsonb_build_object('order_id', p_order_id, 'order_number', v_order.order_number, 'status', 'cancelled')
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_force_cancel_order(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_force_cancel_order(UUID, TEXT) TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 4. Atomic RPC: admin_process_return_request (Prevents double stock restore)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_process_return_request(
  p_request_id UUID,
  p_status TEXT,
  p_admin_notes TEXT DEFAULT NULL,
  p_refund_amount BIGINT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_return RECORD;
  v_item RECORD;
  v_market VARCHAR(2);
  v_already_restored BOOLEAN;
  v_should_restore BOOLEAN;
  v_curr_stock INT;
  v_restored_count INT := 0;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    RETURN jsonb_build_object('success', false, 'code', 'FORBIDDEN', 'message', 'Akses admin diperlukan');
  END IF;

  IF p_status NOT IN ('pending', 'approved', 'rejected', 'completed') THEN
    RETURN jsonb_build_object('success', false, 'code', 'VALIDATION_ERROR', 'message', 'Status retur tidak valid');
  END IF;

  -- Lock return_request row so concurrent admin clicks cannot both restore stock
  SELECT rr.*, o.country_code AS order_country_code, os.country_code AS shipping_country_code
  INTO v_return
  FROM public.return_requests rr
  JOIN public.orders o ON o.id = rr.order_id
  LEFT JOIN public.order_shipping os ON os.order_id = o.id
  WHERE rr.id = p_request_id
  FOR UPDATE OF rr;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'code', 'NOT_FOUND', 'message', 'Pengajuan retur tidak ditemukan');
  END IF;

  v_already_restored := v_return.status IN ('approved', 'completed');
  v_should_restore := (NOT v_already_restored) AND p_status IN ('approved', 'completed');

  UPDATE public.return_requests
  SET status = p_status,
      admin_notes = COALESCE(p_admin_notes, admin_notes),
      refund_amount = COALESCE(p_refund_amount, refund_amount),
      approved_at = CASE WHEN p_status = 'approved' AND v_return.status <> 'approved' THEN now() ELSE approved_at END,
      rejected_at = CASE WHEN p_status = 'rejected' THEN now() ELSE rejected_at END,
      completed_at = CASE WHEN p_status = 'completed' THEN now() ELSE completed_at END,
      refund_transferred_at = CASE WHEN p_status = 'completed' THEN now() ELSE refund_transferred_at END,
      updated_at = now()
  WHERE id = p_request_id;

  IF v_should_restore THEN
    v_market := CASE
      WHEN UPPER(COALESCE(v_return.order_country_code, v_return.shipping_country_code, 'ID')) = 'MY' THEN 'MY'
      ELSE 'ID'
    END;

    FOR v_item IN
      SELECT ri.order_item_id, ri.quantity, oi.variant_id,
             pv.stock AS current_stock_id, pv.stock_my AS current_stock_my
      FROM public.return_items ri
      JOIN public.order_items oi ON oi.id = ri.order_item_id
      JOIN public.product_variants pv ON pv.id = oi.variant_id
      WHERE ri.return_request_id = p_request_id
        AND ri.quantity > 0
      ORDER BY oi.variant_id ASC
      FOR UPDATE OF pv
    LOOP
      IF v_market = 'MY' THEN
        v_curr_stock := COALESCE(v_item.current_stock_my, 0);
        UPDATE public.product_variants
        SET stock_my = COALESCE(stock_my, 0) + v_item.quantity
        WHERE id = v_item.variant_id;
      ELSE
        v_curr_stock := COALESCE(v_item.current_stock_id, 0);
        UPDATE public.product_variants
        SET stock = COALESCE(stock, 0) + v_item.quantity
        WHERE id = v_item.variant_id;
      END IF;

      INSERT INTO public.stock_mutations (variant_id, order_item_id, type, qty, qty_before, qty_after, note, market)
      VALUES (
        v_item.variant_id,
        v_item.order_item_id,
        'released',
        v_item.quantity,
        v_curr_stock,
        v_curr_stock + v_item.quantity,
        'Restorasi stok retur (' || p_request_id::TEXT || ')',
        v_market
      );

      v_restored_count := v_restored_count + 1;
    END LOOP;
  END IF;

  IF auth.uid() IS NOT NULL THEN
    INSERT INTO public.admin_activity_logs (admin_id, action, resource_type, resource_id, new_data)
    VALUES (
      auth.uid(),
      'update',
      'return_request',
      p_request_id::TEXT,
      jsonb_build_object('status', p_status, 'refund_amount', p_refund_amount, 'restored_items', v_restored_count)
    );
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'data', jsonb_build_object(
      'request_id', p_request_id,
      'status', p_status,
      'restored_items', v_restored_count
    )
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_process_return_request(UUID, TEXT, TEXT, BIGINT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_process_return_request(UUID, TEXT, TEXT, BIGINT) TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 5. Atomic RPC: admin_quick_update_variant_stock (With Audit Trail)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_quick_update_variant_stock(
  p_variant_id UUID,
  p_new_stock INT,
  p_market VARCHAR DEFAULT 'ID'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_variant RECORD;
  v_market VARCHAR(2) := CASE WHEN UPPER(TRIM(COALESCE(p_market, 'ID'))) = 'MY' THEN 'MY' ELSE 'ID' END;
  v_safe_stock INT := GREATEST(0, COALESCE(p_new_stock, 0));
  v_old_stock INT;
  v_delta INT;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    RETURN jsonb_build_object('success', false, 'code', 'FORBIDDEN', 'message', 'Akses admin diperlukan');
  END IF;

  SELECT id, stock, stock_my
  INTO v_variant
  FROM public.product_variants
  WHERE id = p_variant_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'code', 'NOT_FOUND', 'message', 'Varian produk tidak ditemukan');
  END IF;

  IF v_market = 'MY' THEN
    v_old_stock := COALESCE(v_variant.stock_my, 0);
    UPDATE public.product_variants SET stock_my = v_safe_stock WHERE id = p_variant_id;
  ELSE
    v_old_stock := COALESCE(v_variant.stock, 0);
    UPDATE public.product_variants SET stock = v_safe_stock WHERE id = p_variant_id;
  END IF;

  v_delta := v_safe_stock - v_old_stock;

  IF v_delta <> 0 THEN
    INSERT INTO public.stock_mutations (variant_id, type, qty, qty_before, qty_after, note, market)
    VALUES (
      p_variant_id,
      'adjustment',
      ABS(v_delta),
      v_old_stock,
      v_safe_stock,
      'Quick stock update oleh Admin (' || v_market || ')',
      v_market
    );
  END IF;

  IF auth.uid() IS NOT NULL THEN
    INSERT INTO public.admin_activity_logs (admin_id, action, resource_type, resource_id, old_data, new_data)
    VALUES (
      auth.uid(),
      'update',
      'product_variant',
      p_variant_id::TEXT,
      jsonb_build_object('stock', v_old_stock, 'market', v_market),
      jsonb_build_object('stock', v_safe_stock, 'market', v_market)
    );
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'data', jsonb_build_object('old_stock', v_old_stock, 'new_stock', v_safe_stock, 'market', v_market)
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_quick_update_variant_stock(UUID, INT, VARCHAR) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_quick_update_variant_stock(UUID, INT, VARCHAR) TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 6. Per-User Review Helpful Votes + Transactional submit_product_review RPC
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.review_helpful_votes (
  review_id UUID NOT NULL REFERENCES public.product_reviews(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (review_id, user_id)
);

ALTER TABLE public.review_helpful_votes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_review_helpful_votes_own" ON public.review_helpful_votes;
CREATE POLICY "select_review_helpful_votes_own" ON public.review_helpful_votes
  FOR SELECT USING (auth.uid() = user_id OR public.is_admin());

CREATE OR REPLACE FUNCTION public.increment_review_helpful(p_review_id UUID)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_inserted_id UUID;
  v_new_count INT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.product_reviews WHERE id = p_review_id AND status = 'approved'
  ) THEN
    RAISE EXCEPTION 'Review not found or not approved';
  END IF;

  INSERT INTO public.review_helpful_votes (review_id, user_id)
  VALUES (p_review_id, auth.uid())
  ON CONFLICT (review_id, user_id) DO NOTHING
  RETURNING review_id INTO v_inserted_id;

  IF v_inserted_id IS NOT NULL THEN
    UPDATE public.product_reviews
    SET helpful_count = COALESCE(helpful_count, 0) + 1
    WHERE id = p_review_id
    RETURNING helpful_count INTO v_new_count;
  ELSE
    SELECT helpful_count INTO v_new_count
    FROM public.product_reviews
    WHERE id = p_review_id;
  END IF;

  RETURN COALESCE(v_new_count, 0);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.increment_review_helpful(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.increment_review_helpful(UUID) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.submit_product_review(
  p_order_item_id UUID,
  p_product_id UUID,
  p_variant_id UUID,
  p_rating SMALLINT,
  p_title TEXT,
  p_body TEXT,
  p_is_anonymous BOOLEAN DEFAULT false,
  p_media_urls TEXT[] DEFAULT ARRAY[]::TEXT[]
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_review public.product_reviews%ROWTYPE;
  v_url TEXT;
  v_idx INT := 0;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('success', false, 'code', 'UNAUTHORIZED', 'message', 'Unauthorized');
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.order_items oi
    JOIN public.orders o ON o.id = oi.order_id
    LEFT JOIN public.product_variants pv ON pv.id = oi.variant_id
    WHERE oi.id = p_order_item_id
      AND o.user_id = v_uid
      AND o.status = 'completed'
      AND (pv.product_id IS NULL OR pv.product_id = p_product_id)
  ) THEN
    RETURN jsonb_build_object(
      'success', false,
      'code', 'VALIDATION_ERROR',
      'message', 'Item pesanan tidak valid atau pesanan belum berstatus selesai'
    );
  END IF;

  INSERT INTO public.product_reviews (
    order_item_id, product_id, variant_id, user_id, rating, title, body,
    is_anonymous, status, is_verified_purchase, is_pinned, helpful_count
  ) VALUES (
    p_order_item_id, p_product_id, p_variant_id, v_uid, p_rating, NULLIF(TRIM(COALESCE(p_title, '')), ''),
    TRIM(p_body), COALESCE(p_is_anonymous, false), 'pending', true, false, 0
  )
  RETURNING * INTO v_review;

  IF p_media_urls IS NOT NULL AND array_length(p_media_urls, 1) > 0 THEN
    FOREACH v_url IN ARRAY p_media_urls LOOP
      INSERT INTO public.review_media (review_id, url, type, sort_order)
      VALUES (
        v_review.id,
        v_url,
        CASE WHEN LOWER(v_url) LIKE '%.mp4' OR LOWER(v_url) LIKE '%.mov' THEN 'video' ELSE 'image' END,
        v_idx
      );
      v_idx := v_idx + 1;
    END LOOP;
  END IF;

  RETURN jsonb_build_object('success', true, 'data', to_jsonb(v_review));
EXCEPTION WHEN unique_violation THEN
  RETURN jsonb_build_object('success', false, 'code', 'DUPLICATE_REVIEW', 'message', 'Ulasan untuk item pesanan ini sudah pernah dikirim');
WHEN OTHERS THEN
  RETURN jsonb_build_object('success', false, 'code', 'INTERNAL_ERROR', 'message', 'Gagal mengirim ulasan');
END;
$$;

REVOKE EXECUTE ON FUNCTION public.submit_product_review(
  UUID, UUID, UUID, SMALLINT, TEXT, TEXT, BOOLEAN, TEXT[]
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_product_review(
  UUID, UUID, UUID, SMALLINT, TEXT, TEXT, BOOLEAN, TEXT[]
) TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 7. REVOKE & auth.uid() Guards on Reconciliation / Expiry RPCs (Item #7)
-- ------------------------------------------------------------------------------
REVOKE EXECUTE ON FUNCTION public.cancel_expired_pending_orders() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_expired_pending_orders() TO service_role;

CREATE OR REPLACE FUNCTION public.lazy_cancel_expired_orders(
  p_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order RECORD;
  v_cancelled_count INT := 0;
  v_result JSONB;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF p_user_id <> auth.uid() AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  FOR v_order IN
    SELECT o.id, o.order_number
    FROM public.orders o
    WHERE o.user_id = p_user_id
      AND o.status = 'pending_payment'
      AND o.created_at < NOW() - INTERVAL '24 hours'
      AND (
        NOT EXISTS (
          SELECT 1
          FROM public.payments p
          WHERE p.order_id = o.id
            AND p.gateway_response IS NOT NULL
        )
        OR EXISTS (
          SELECT 1
          FROM public.payments p
          WHERE p.order_id = o.id
            AND p.status IN ('expired', 'failed')
        )
      )
    FOR UPDATE OF o SKIP LOCKED
  LOOP
    v_result := public.cancel_order(
      v_order.id,
      'Otomatis dibatalkan - pembayaran melewati batas waktu'
    );
    IF (v_result->>'success')::BOOLEAN THEN
      v_cancelled_count := v_cancelled_count + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'success', true,
    'data', jsonb_build_object(
      'cancelled_count', v_cancelled_count
    )
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.lazy_cancel_expired_orders(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lazy_cancel_expired_orders(UUID) TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 8. Tighten RLS: product_reviews, payment_fee_config, carts, cart_items, search_logs (Item #8)
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "insert_product_reviews_auth" ON public.product_reviews;
CREATE POLICY "insert_product_reviews_auth" ON public.product_reviews
  FOR INSERT WITH CHECK (
    auth.uid() = user_id
    AND status = 'pending'
    AND COALESCE(is_pinned, false) = false
    AND COALESCE(helpful_count, 0) = 0
    AND order_item_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.order_items oi
      JOIN public.orders o ON o.id = oi.order_id
      LEFT JOIN public.product_variants pv ON pv.id = oi.variant_id
      WHERE oi.id = product_reviews.order_item_id
        AND o.user_id = auth.uid()
        AND o.status = 'completed'
        AND (pv.product_id IS NULL OR pv.product_id = product_reviews.product_id)
    )
  );

DROP POLICY IF EXISTS "Payment fee configs are editable by admins" ON public.payment_fee_config;
CREATE POLICY "Payment fee configs are editable by admins"
  ON public.payment_fee_config FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "insert_carts_auth" ON public.carts;
CREATE POLICY "insert_carts_auth" ON public.carts
  FOR INSERT WITH CHECK (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "select_cart_items_own" ON public.cart_items;
DROP POLICY IF EXISTS "insert_cart_items_own" ON public.cart_items;
DROP POLICY IF EXISTS "update_cart_items_own" ON public.cart_items;
DROP POLICY IF EXISTS "delete_cart_items_own" ON public.cart_items;

CREATE POLICY "select_cart_items_own" ON public.cart_items
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.carts WHERE carts.id = cart_items.cart_id AND carts.user_id = auth.uid())
    OR public.is_admin()
  );

CREATE POLICY "insert_cart_items_own" ON public.cart_items
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM public.carts WHERE carts.id = cart_items.cart_id AND carts.user_id = auth.uid())
    OR public.is_admin()
  );

CREATE POLICY "update_cart_items_own" ON public.cart_items
  FOR UPDATE USING (
    EXISTS (SELECT 1 FROM public.carts WHERE carts.id = cart_items.cart_id AND carts.user_id = auth.uid())
    OR public.is_admin()
  );

CREATE POLICY "delete_cart_items_own" ON public.cart_items
  FOR DELETE USING (
    EXISTS (SELECT 1 FROM public.carts WHERE carts.id = cart_items.cart_id AND carts.user_id = auth.uid())
    OR public.is_admin()
  );

-- Search logging was disabled in application code to prevent DB bloat; close anonymous inserts too
DROP POLICY IF EXISTS "insert_search_logs_public" ON public.search_logs;

COMMIT;
