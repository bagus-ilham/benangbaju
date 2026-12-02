// @ts-nocheck
// =============================================================
// Edge Function: doku-webhook
// Handles DOKU Jokul payment notification callbacks (HTTP POST)
// Hardened: Client-Id check, ±5m Request-Timestamp, canonical targets,
// fail-closed amount validation, and shared atomic apply_payment_sync_result RPC.
// =============================================================

import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import {
  extractDokuPaidAt,
  verifyDokuWebhookHeaders,
} from "../_shared/doku-signature.ts";

declare const Deno: any;

interface DokuNotificationPayload {
  order?: {
    invoice_number?: string;
    amount?: number | string;
    status?: string;
  };
  transaction?: {
    status?: string;
    date?: string;
  };
  qris_payment?: {
    date?: string;
  };
  virtual_account_payment?: {
    date?: string;
  };
}

const CANONICAL_EDGE_WEBHOOK_TARGETS = [
  "/functions/v1/doku-webhook",
  "/doku-webhook",
];

serve(async (req: Request) => {
  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  try {
    const secretKey = (Deno.env.get("DOKU_SECRET_KEY") ?? "").trim();
    const expectedClientId = (Deno.env.get("DOKU_CLIENT_ID") ?? "").trim();

    if (!secretKey || !expectedClientId) {
      console.error("Missing DOKU_CLIENT_ID or DOKU_SECRET_KEY environment variable");
      return new Response(
        JSON.stringify({ success: false, message: "Server configuration error" }),
        { status: 500, headers: { "Content-Type": "application/json" } }
      );
    }

    const rawBody = await req.text();
    let payload: DokuNotificationPayload;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return new Response(
        JSON.stringify({ success: false, message: "Invalid JSON payload" }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    // 1. Strict header & HMAC signature verification (Client-Id + Timestamp ±5m + canonical target)
    const verification = await verifyDokuWebhookHeaders(
      req,
      rawBody,
      expectedClientId,
      secretKey,
      CANONICAL_EDGE_WEBHOOK_TARGETS
    );

    if (!verification.valid) {
      console.error("DOKU webhook rejected:", verification.reason);
      return new Response(
        JSON.stringify({ success: false, message: "Unauthorized webhook request" }),
        { status: 401, headers: { "Content-Type": "application/json" } }
      );
    }

    const invoiceNumber =
      typeof payload.order?.invoice_number === "string"
        ? payload.order.invoice_number.trim()
        : "";
    const rawAmount = payload.order?.amount;
    const transactionStatus = String(payload.transaction?.status || "UNKNOWN").toUpperCase();
    const dokuOrderStatus = String(payload.order?.status || "UNKNOWN").toUpperCase();

    if (!invoiceNumber || rawAmount === undefined || rawAmount === null) {
      return new Response(
        JSON.stringify({ success: false, message: "Missing order parameters" }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    const webhookAmount = Number(rawAmount);
    if (!Number.isFinite(webhookAmount)) {
      return new Response(
        JSON.stringify({ success: false, message: "Invalid order amount" }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !supabaseServiceKey) {
      console.error("Missing Supabase credentials in Edge Function environment");
      return new Response(
        JSON.stringify({ success: false, message: "Server configuration error" }),
        { status: 500, headers: { "Content-Type": "application/json" } }
      );
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    const paidAt = transactionStatus === "SUCCESS" ? extractDokuPaidAt(payload) : null;

    // 2. Atomic PostgreSQL state transition + Request-Id idempotency + fail-closed amount check
    const { data: rpcResult, error: rpcError } = await supabase.rpc(
      "apply_payment_sync_result",
      {
        p_order_number: invoiceNumber,
        p_transaction_status: transactionStatus,
        p_doku_order_status: dokuOrderStatus,
        p_paid_amount: webhookAmount,
        p_paid_at: paidAt,
        p_raw_payload: payload,
        p_source: "WEBHOOK",
        p_request_id: verification.requestId ?? null,
      }
    );

    if (rpcError) {
      console.error("apply_payment_sync_result RPC error:", rpcError);
      return new Response(
        JSON.stringify({ success: false, message: "Internal server error" }),
        { status: 500, headers: { "Content-Type": "application/json" } }
      );
    }

    if (!rpcResult?.success) {
      const status =
        rpcResult?.code === "NOT_FOUND"
          ? 404
          : rpcResult?.code === "AMOUNT_MISMATCH"
          ? 400
          : 500;
      return new Response(
        JSON.stringify({
          success: false,
          message: rpcResult?.message || "Failed to process webhook",
        }),
        { status, headers: { "Content-Type": "application/json" } }
      );
    }

    if (rpcResult.is_anomaly) {
      console.error(
        `ALERT: Late DOKU SUCCESS webhook received for cancelled order ${invoiceNumber}`
      );
    }

    // 3. Invoke generate-invoice ONLY on first atomic transition to processing
    if (rpcResult.should_generate_invoice) {
      try {
        await supabase.functions.invoke("generate-invoice", {
          body: { order_number: invoiceNumber },
        });
      } catch (err) {
        console.error("Error invoking generate-invoice:", err);
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        already_processed: Boolean(rpcResult.already_processed),
        ...(rpcResult.is_anomaly
          ? { warning: "Payment SUCCESS received for a cancelled order; logged for admin review" }
          : {}),
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  } catch (error: any) {
    console.error("doku-webhook error:", error?.message || error);
    return new Response(
      JSON.stringify({ success: false, message: "Internal server error" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
});
