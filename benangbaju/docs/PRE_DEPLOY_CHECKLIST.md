# Pre-Deployment Checklist

Gunakan daftar periksa ini sebelum melakukan deployment ke environment produksi (Production) untuk memastikan tidak ada konfigurasi, keamanan, atau migrasi yang tertinggal.

## 1. Database & Migrations

- [ ] Seluruh file migrasi di `supabase/migrations/` telah dijalankan secara berurutan di staging dan production.
- [ ] Tipe TypeScript Supabase di dalam aplikasi (`src/shared/types/database.ts`) sudah sinkron dengan skema DB production terbaru.
- [ ] RLS (Row Level Security) aktif di semua tabel publik (`profiles`, `orders`, `cart_items`, `checkout_locks`, `return_requests`, `product_reviews`, `payment_fee_config`, `review_helpful_votes`).
- [ ] Secret `reconcile_cron_secret` dan `reconcile_endpoint_url` tersedia di Supabase Vault serta jadwal `pg_cron` (`reconcile-pending-orders`, `cleanup-rate-limit-logs`) berstatus aktif.
- [ ] Supabase Backup Policy (PITR) sudah diatur minimal 7 hari (Wajib untuk Rollback Policy).

## 2. Environment Variables (Vercel & Supabase Edge Functions)

Pastikan semua _environment variables_ berikut terisi dengan nilai _production_:

- [ ] `NEXT_PUBLIC_SUPABASE_URL` & `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- [ ] `SUPABASE_SERVICE_ROLE_KEY` (Wajib untuk Rate Limit, `create_order` RPC, dan rekonsiliasi pembayaran)
- [ ] `DOKU_CLIENT_ID` & `DOKU_SECRET_KEY` (Production Key di Vercel **dan** Supabase Edge Function Secrets)
- [ ] `DOKU_ENVIRONMENT=production` & `DOKU_API_URL=https://api.doku.com`
- [ ] `NEXT_PUBLIC_DOKU_CHECKOUT_JS_URL=https://jokul.doku.com/jokul-checkout-js/v1/jokul-checkout-1.0.0.js`
- [ ] `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`
- [ ] `ERP_API_KEY` (Secret unik untuk sinkronisasi inventory `/api/v1/inventory/sync`)
- [ ] `RESEND_API_KEY` & `RESEND_FROM_EMAIL` (di Supabase Edge Function Secrets)
- [ ] `RECONCILE_CRON_SECRET` (di Supabase Edge Function Secrets, sama persis dengan Vault `reconcile_cron_secret`)
- [ ] `NEXT_PUBLIC_APP_URL` & `NEXT_PUBLIC_BASE_URL` (Domain kanonik produksi, misal `https://www.benangbaju.com`)
- [ ] `GEMINI_API_KEY` (Opsional, untuk fitur auto-translate deskripsi produk EN/MY)

## 3. Security & CI/CD

- [ ] Uji coba login dan registrasi berjalan normal (sinkronisasi email Auth ke Profiles bekerja).
- [ ] Uji coba transaksi (Checkout IDR & Malaysia QRIS) menghasilkan nominal DOKU yang persis sama dengan ringkasan Checkout.
- [ ] Jalankan `npm run typecheck` dan pastikan 0 error.
- [ ] Jalankan `npm run lint` dan pastikan 0 error.
- [ ] Jalankan `npm run test:coverage` dan pastikan seluruh unit test PASS.
- [ ] Jalankan `npm audit --omit=dev` dan pastikan tidak ada celah Critical/High terbuka.
- [ ] Jalankan `npm run build` dan pastikan seluruh rute build tanpa error.

## 4. Third-Party Integrations

- [ ] Notification/Webhook URL di dashboard DOKU Jokul Production telah diarahkan ke endpoint resmi (`/api/v1/payments/doku-webhook` atau `/functions/v1/doku-webhook`) dengan `DOKU_CLIENT_ID` dan `DOKU_SECRET_KEY` yang sinkron.
- [ ] Seluruh Supabase Edge Functions (`doku-webhook`, `generate-payment`, `check-payment-status`, `reconcile-pending-orders`, `generate-invoice`, `send-email`) telah di-deploy ulang ke versi terbaru.
- [ ] Jika URL WhatsApp berubah, update konfigurasi `NEXT_PUBLIC_SOCIAL_WHATSAPP`.
