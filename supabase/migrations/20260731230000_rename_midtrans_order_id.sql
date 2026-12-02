-- Migration to rename midtrans_* columns to gateway_* for DOKU migration (idempotent)
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'midtrans_order_id'
    ) AND NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'gateway_order_id'
    ) THEN
        ALTER TABLE public.orders RENAME COLUMN midtrans_order_id TO gateway_order_id;
    END IF;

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
