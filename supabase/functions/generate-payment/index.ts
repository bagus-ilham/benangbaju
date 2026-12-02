// @ts-nocheck
// supabase/functions/generate-payment/index.ts

import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import {
  generateDokuSignature,
  getCanonicalAppUrl,
  getDokuApiUrl,
  getDokuTimestamp,
} from "../_shared/doku-signature.ts";
import { getCorsHeaders } from "../_shared/cors.ts";

serve(async (req: Request) => {
  const corsHeaders = getCorsHeaders(req);

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    const authHeader = (req.headers.get('Authorization') ?? '').trim();
    if (!authHeader.startsWith('Bearer ')) {
      return new Response(
        JSON.stringify({ success: false, message: 'Unauthorized' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 401 }
      );
    }

    const { data: { user }, error: userError } = await supabaseClient.auth.getUser(
      authHeader.slice(7).trim()
    );

    if (userError || !user) {
      return new Response(
        JSON.stringify({ success: false, message: 'Unauthorized' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 401 }
      );
    }

    const body = await req.json();
    const { order_number } = body;

    if (!order_number) {
      throw new Error('order_number is required');
    }

    // Ambil data order
    const { data: order, error: orderError } = await supabaseClient
      .from('orders')
      .select('*, order_shipping(*), profiles:user_id(name, email)')
      .eq('order_number', order_number)
      .single();

    if (orderError || !order) {
      throw new Error('Order not found');
    }

    if (order.user_id !== user.id) {
      throw new Error('Unauthorized');
    }

    if (order.status !== 'pending_payment') {
      throw new Error('Pesanan tidak dalam status menunggu pembayaran');
    }

    const shipping = Array.isArray(order.order_shipping) ? order.order_shipping[0] : order.order_shipping;
    const profile = Array.isArray(order.profiles) ? order.profiles[0] : order.profiles;
    const isMalaysia = shipping?.country_code === 'MY';

    // Normalisasi dan mapping payment_channel ke DOKU payment_method_types
    const normalizeChannelToDoku = (channel: string | null | undefined): string[] | undefined => {
      if (isMalaysia) {
        return ['QRIS'];
      }

      if (!channel) return undefined;
      const normalized = channel.trim().toUpperCase();
      
      const mapping: Record<string, string[]> = {
        // Direct DOKU channel codes (from payment_fee_config table)
        QRIS: ['QRIS'],
        VIRTUAL_ACCOUNT_BNI: ['VIRTUAL_ACCOUNT_BNI'],
        VIRTUAL_ACCOUNT_DOKU: ['VIRTUAL_ACCOUNT_DOKU'],
        VIRTUAL_ACCOUNT_BCA: ['VIRTUAL_ACCOUNT_BCA'],
        VIRTUAL_ACCOUNT_BANK_MANDIRI: ['VIRTUAL_ACCOUNT_BANK_MANDIRI'],
        VIRTUAL_ACCOUNT_MANDIRI: ['VIRTUAL_ACCOUNT_BANK_MANDIRI'],
        VIRTUAL_ACCOUNT_BRI: ['VIRTUAL_ACCOUNT_BRI'],
        VIRTUAL_ACCOUNT_BANK_PERMATA: ['VIRTUAL_ACCOUNT_BANK_PERMATA'],
        VIRTUAL_ACCOUNT_PERMATA: ['VIRTUAL_ACCOUNT_BANK_PERMATA'],
        VIRTUAL_ACCOUNT_CIMB: ['VIRTUAL_ACCOUNT_CIMB'],
        ONLINE_TO_OFFLINE_ALFA: ['ONLINE_TO_OFFLINE_ALFA'],
        ONLINE_TO_OFFLINE_ALFAMART: ['ONLINE_TO_OFFLINE_ALFA'],
        ONLINE_TO_OFFLINE_INDOMARET: ['ONLINE_TO_OFFLINE_INDOMARET'],
        EMONEY_DOKU: ['EMONEY_DOKU'],
        EMONEY_DANA: ['EMONEY_DANA'],
        EMONEY_OVO: ['EMONEY_OVO'],
        EMONEY_SHOPEEPAY: ['EMONEY_SHOPEEPAY'],
        EMONEY_SHOPEE_PAY: ['EMONEY_SHOPEEPAY'],

        // Legacy / frontend shorthand names
        BCA_VA: ['VIRTUAL_ACCOUNT_BCA'],
        MANDIRI_VA: ['VIRTUAL_ACCOUNT_BANK_MANDIRI'],
        BNI_VA: ['VIRTUAL_ACCOUNT_BNI'],
        BRI_VA: ['VIRTUAL_ACCOUNT_BRI'],
        PERMATA_VA: ['VIRTUAL_ACCOUNT_BANK_PERMATA'],
        CIMB_VA: ['VIRTUAL_ACCOUNT_CIMB'],
        DOKU_VA: ['VIRTUAL_ACCOUNT_DOKU'],
        DANA: ['EMONEY_DANA'],
        OVO: ['EMONEY_OVO'],
        SHOPEEPAY: ['EMONEY_SHOPEEPAY'],
        ALFAMART: ['ONLINE_TO_OFFLINE_ALFA'],
        ALFA: ['ONLINE_TO_OFFLINE_ALFA'],
        INDOMARET: ['ONLINE_TO_OFFLINE_INDOMARET'],
      };

      if (mapping[normalized]) {
        return mapping[normalized];
      }

      if (
        normalized.startsWith('VIRTUAL_ACCOUNT_') ||
        normalized.startsWith('EMONEY_') ||
        normalized.startsWith('ONLINE_TO_OFFLINE_')
      ) {
        return [normalized];
      }

      return undefined;
    };

    const paymentMethods = normalizeChannelToDoku(order.payment_channel);

    // Limit check for QRIS transaction (Rp 10.000.000)
    if (
      (isMalaysia || paymentMethods?.includes('QRIS') || order.payment_channel?.toUpperCase() === 'QRIS') &&
      Number(order.total_amount) > 10000000
    ) {
      throw new Error('Total transaksi melebihi batas regulasi pembayaran QRIS (maksimal Rp 10.000.000)');
    }

    // 1. Check if a valid, non-expired payment URL already exists for this order with matching payment method
    const { data: existingPayment } = await supabaseClient
      .from('payments')
      .select('gateway_response, updated_at, status')
      .eq('order_id', order.id)
      .maybeSingle();

    if (
      existingPayment?.status === 'pending' &&
      existingPayment?.gateway_response?.response?.payment?.url
    ) {
      const existingMethods: string[] =
        existingPayment.gateway_response.response.payment.payment_method_types || [];

      // Check if cached payment method types exactly match the requested methods
      const isMethodMatching =
        !paymentMethods ||
        (Array.isArray(existingMethods) &&
          existingMethods.length === paymentMethods.length &&
          paymentMethods.every((m) => existingMethods.includes(m)));

      // Verify cached DOKU payment URL has not expired (50-minute safety window / expired_date check)
      const rawExpired = existingPayment.gateway_response.response.payment.expired_date;
      let isNotExpired = false;
      if (typeof rawExpired === 'string' && rawExpired.length === 14 && /^\d{14}$/.test(rawExpired)) {
        // DOKU format: YYYYMMDDHHmmss (UTC)
        const iso = `${rawExpired.slice(0, 4)}-${rawExpired.slice(4, 6)}-${rawExpired.slice(6, 8)}T${rawExpired.slice(8, 10)}:${rawExpired.slice(10, 12)}:${rawExpired.slice(12, 14)}Z`;
        isNotExpired = new Date(iso).getTime() > Date.now() + 2 * 60 * 1000;
      } else if (existingPayment.updated_at) {
        isNotExpired = Date.now() - new Date(existingPayment.updated_at).getTime() < 50 * 60 * 1000;
      }

      if (isMethodMatching && isNotExpired) {
        const existingUrl = existingPayment.gateway_response.response.payment.url;
        const existingToken = existingPayment.gateway_response.response.payment.token_id || '';
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              token: existingToken,
              redirect_url: existingUrl,
            },
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
        );
      }
    }

    // Persiapan parameter DOKU
    const clientId = (Deno.env.get('DOKU_CLIENT_ID') ?? '').trim();
    const secretKey = (Deno.env.get('DOKU_SECRET_KEY') ?? '').trim();
    const dokuEndpoint = getDokuApiUrl();
    const requestTarget = '/checkout/v1/payment';

    if (!clientId || !secretKey) {
      throw new Error('DOKU_CLIENT_ID / DOKU_SECRET_KEY belum dikonfigurasi di Supabase Edge Function Secrets');
    }
    
    // Always use a unique UUID for DOKU Request-Id to prevent "REQUEST ID ALREADY USED" errors
    const requestId = crypto.randomUUID();
    const requestTimestamp = getDokuTimestamp();

    // Hitung dueDate dalam menit (misal 60 menit)
    const paymentDueDate = 60;

    // Canonical merchant return URLs so DOKU redirects customer right back to payment verification page
    const appUrl = getCanonicalAppUrl();
    const encodedOrderNumber = encodeURIComponent(String(order.order_number));
    const callbackUrl = `${appUrl}/pesanan/${encodedOrderNumber}?verifying=1`;
    const callbackUrlCancel = `${appUrl}/pesanan/${encodedOrderNumber}`;

    // Normalisasi nomor telepon
    let customerPhone = String(shipping?.phone || '08123456789').replace(/[^\d+]/g, '');
    if (isMalaysia && !customerPhone.startsWith('+60') && !customerPhone.startsWith('60')) {
      if (customerPhone.startsWith('0')) {
        customerPhone = '+60' + customerPhone.slice(1);
      } else {
        customerPhone = '+60' + customerPhone;
      }
    }

    const dokuPayload: any = {
      order: {
        amount: Math.round(Number(order.total_amount)),
        invoice_number: String(order.order_number),
        currency: 'IDR',
        callback_url: callbackUrl,
        callback_url_cancel: callbackUrlCancel,
        auto_redirect: true,
      },
      payment: {
        payment_due_date: paymentDueDate,
        ...(paymentMethods ? { payment_method_types: paymentMethods } : {}),
      },
      customer: {
        id: String(user.id),
        name: String(profile?.name || shipping?.recipient_name || 'Customer'),
        email: String(profile?.email || 'customer@example.com'),
        phone: customerPhone,
        country: isMalaysia ? 'MY' : 'ID',
        address: shipping?.full_address || undefined,
        postcode: shipping?.postal_code || undefined,
      }
    };

    const signature = await generateDokuSignature(
      clientId,
      secretKey,
      requestId,
      requestTimestamp,
      requestTarget,
      dokuPayload
    );

    const dokuResponse = await fetch(`${dokuEndpoint}${requestTarget}`, {
      method: 'POST',
      headers: {
        'Client-Id': clientId,
        'Request-Id': requestId,
        'Request-Timestamp': requestTimestamp,
        'Signature': signature,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(dokuPayload)
    });

    const dokuResText = await dokuResponse.text();
    let dokuData: any = {};
    try {
      dokuData = JSON.parse(dokuResText);
    } catch {
      dokuData = { raw: dokuResText };
    }

    if (!dokuResponse.ok || !dokuData.response || !dokuData.response.payment || !dokuData.response.payment.url) {
      console.error('DOKU Error Status:', dokuResponse.status, dokuData);
      const errDetail = dokuData?.error?.message || dokuData?.message || (typeof dokuData === 'object' ? JSON.stringify(dokuData) : dokuResText);
      throw new Error(`DOKU Error (${dokuResponse.status}): ${errDetail}`);
    }

    const paymentUrl = dokuData.response.payment.url;
    const paymentInstructions = {
      checkout_url: paymentUrl,
      ...(dokuData.response?.payment || {}),
      ...(dokuData.virtual_account_info || {}),
      ...(dokuData.online_to_offline_info || {}),
      ...(dokuData.qris_info || {}),
    };

    // Upsert gateway reference di tabel payments (mencegah duplicate row pada retry)
    const { error: insertError } = await supabaseClient
      .from('payments')
      .upsert(
        {
          order_id: order.id,
          gateway_order_id: order.order_number,
          amount: order.total_amount,
          payment_fee: order.payment_fee || 0,
          payment_channel: order.payment_channel || null,
          payment_instructions: paymentInstructions,
          status: 'pending',
          gateway_response: dokuData,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'order_id' }
      );

    if (insertError) {
      console.error('Insert payment error:', insertError);
    }

    return new Response(
      JSON.stringify({
        success: true,
        data: {
          token: dokuData.response.payment.token_id || '', 
          redirect_url: paymentUrl
        }
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
    );

  } catch (error: any) {
    console.error('Error generating payment:', error.message);
    return new Response(
      JSON.stringify({ success: false, message: error.message }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
    );
  }
});
