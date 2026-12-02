// @ts-nocheck
// supabase/functions/check-payment-status/index.ts

import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import {
  extractDokuPaidAt,
  generateDokuSignature,
  getDokuApiUrl,
  getDokuTimestamp,
} from "../_shared/doku-signature.ts";
import { getCorsHeaders } from "../_shared/cors.ts";

declare const Deno: any;

serve(async (req: Request) => {
  const corsHeaders = getCorsHeaders(req);

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    const authHeader = (req.headers.get("Authorization") ?? "").trim();
    if (!authHeader.startsWith("Bearer ")) {
      return new Response(
        JSON.stringify({ success: false, message: "Unauthorized" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 401 }
      );
    }

    const { data: { user }, error: userError } = await supabaseClient.auth.getUser(
      authHeader.slice(7).trim()
    );

    if (userError || !user) {
      return new Response(
        JSON.stringify({ success: false, message: "Unauthorized" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 401 }
      );
    }

    const body = await req.json();
    const orderNumber = typeof body?.order_number === "string" ? body.order_number.trim() : "";

    if (!orderNumber) {
      throw new Error("order_number is required");
    }

    const { data: order, error: orderError } = await supabaseClient
      .from("orders")
      .select("id, order_number, user_id, status, total_amount")
      .eq("order_number", orderNumber)
      .single();

    if (orderError || !order) {
      throw new Error("Order not found");
    }

    if (order.user_id !== user.id) {
      const { data: callerProfile } = await supabaseClient
        .from("profiles")
        .select("role, is_active")
        .eq("id", user.id)
        .maybeSingle();

      const callerRole = callerProfile?.role?.toLowerCase();
      if (callerProfile?.is_active === false || (callerRole !== "admin" && callerRole !== "staff")) {
        return new Response(
          JSON.stringify({ success: false, message: "Forbidden" }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 403 }
        );
      }
    }

    // DOKU Check Status API with 10s AbortController timeout
    const clientId = (Deno.env.get("DOKU_CLIENT_ID") ?? "").trim();
    const secretKey = (Deno.env.get("DOKU_SECRET_KEY") ?? "").trim();
    const dokuEndpoint = getDokuApiUrl();
    const requestTarget = `/orders/v1/status/${orderNumber}`;
    const requestId = crypto.randomUUID();
    const requestTimestamp = getDokuTimestamp();

    const signature = await generateDokuSignature(
      clientId,
      secretKey,
      requestId,
      requestTimestamp,
      requestTarget,
      null
    );

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    let dokuResponse: Response;
    try {
      dokuResponse = await fetch(`${dokuEndpoint}${requestTarget}`, {
        method: "GET",
        headers: {
          "Client-Id": clientId,
          "Request-Id": requestId,
          "Request-Timestamp": requestTimestamp,
          Signature: signature,
        },
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }

    const dokuData = await dokuResponse.json().catch(() => ({}));

    if (!dokuResponse.ok) {
      throw new Error(
        dokuData?.error?.message ||
          dokuData?.message ||
          `DOKU status check failed (${dokuResponse.status})`
      );
    }

    const transactionStatus = String(dokuData.transaction?.status || "UNKNOWN").toUpperCase();
    const dokuOrderStatus = String(dokuData.order?.status || "UNKNOWN").toUpperCase();
    const dokuAmount =
      dokuData.order?.amount !== null && dokuData.order?.amount !== undefined
        ? Number(dokuData.order.amount)
        : null;

    // Fail-closed amount verification on SUCCESS
    if (
      transactionStatus === "SUCCESS" &&
      (dokuAmount === null || !Number.isFinite(dokuAmount) || Math.abs(dokuAmount - Number(order.total_amount)) > 1)
    ) {
      throw new Error("Nominal pembayaran DOKU kosong atau tidak sesuai dengan total pesanan");
    }

    const paidDate = transactionStatus === "SUCCESS" ? extractDokuPaidAt(dokuData) : null;

    // Atomic state update via shared PostgreSQL RPC
    const { data: rpcResult, error: rpcError } = await supabaseClient.rpc(
      "apply_payment_sync_result",
      {
        p_order_number: orderNumber,
        p_transaction_status: transactionStatus,
        p_doku_order_status: dokuOrderStatus,
        p_paid_amount: dokuAmount,
        p_paid_at: paidDate,
        p_raw_payload: dokuData,
        p_source: "SYNC",
        p_request_id: null,
      }
    );

    if (rpcError || !rpcResult?.success) {
      throw new Error(rpcResult?.message || rpcError?.message || "Gagal memperbarui status pesanan");
    }

    if (rpcResult.should_generate_invoice) {
      try {
        await supabaseClient.functions.invoke("generate-invoice", {
          body: { order_number: orderNumber },
        });
      } catch (err) {
        console.error("Error invoking generate-invoice from check-payment-status:", err);
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        data: {
          order_status: rpcResult.order_status,
          payment_status: rpcResult.payment_status,
          transaction_status: dokuData.transaction?.status || "UNKNOWN",
          ...(rpcResult.is_anomaly
            ? {
                warning: `PERHATIAN: Pembayaran tercatat LUNAS di DOKU (${paidDate}), namun pesanan berstatus dibatalkan di database. Hubungi admin untuk pemulihan pesanan.`,
              }
            : {}),
        },
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 }
    );
  } catch (error: any) {
    console.error("Error checking payment status:", error?.message || error);
    return new Response(
      JSON.stringify({ success: false, message: error?.message || "Gagal mengecek status pembayaran" }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 400 }
    );
  }
});
