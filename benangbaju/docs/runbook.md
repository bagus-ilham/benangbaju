# Benangbaju Incident Runbook & Disaster Recovery

## 1. Overview

Dokumen ini berisi panduan penanganan insiden operasional, prosedur pemulihan bencana (DR), dan eskalasi.

## 2. Common Alerts & Runbooks

### 2.1 Webhook Payment Mismatch (DOKU)

- **Symptom**: User sudah membayar namun pesanan masih berstatus `pending_payment`. `payment_logs` tidak mencatat webhook sukses.
- **Action**:
  1. Periksa dashboard DOKU Jokul untuk memastikan transaksi berstatus `SUCCESS`.
  2. Gunakan tombol sinkronisasi pembayaran di Admin Dashboard atau tunggu cron `reconcile-pending-orders` (berjalan otomatis setiap 5 menit via `pg_cron` + Edge Function `reconcile-pending-orders`).
  3. Periksa log Supabase Edge Function `doku-webhook` & `reconcile-pending-orders`, serta Vercel Logs untuk `/api/v1/payments/doku-webhook`.
  4. Jika terjadi anomali `LATE_WEBHOOK_SUCCESS_ON_CANCELLED` atau `SYNC_SUCCESS_ON_CANCELLED` di tabel `payment_logs`, tangani manual (proses ulang stok atau refund ke pelanggan).

### 2.2 Rate Limit Triggered Terlalu Sering

- **Symptom**: HTTP 429 meningkat di `/api/v1/*`.
- **Action**:
  1. Periksa tabel `rate_limit_logs` dan identifikasi `ip_address` paling banyak di-_block_.
  2. Bila terdeteksi _scraping_ atau DDoS, blokir IP di layer CDN (misal Cloudflare).
  3. Sesuaikan parameter p_max_requests pada fungsi RPC `check_rate_limit` bila limit terlalu agresif.

### 2.3 Cart Tidak Tersinkronisasi

- **Symptom**: User kehilangan isi keranjang setelah pembayaran gagal.
- **Action**:
  1. Keranjang diganti lewat transaksi RPC `replace_cart_items`. Pastikan transaksi sukses di database.
  2. Data dapat direstorasi via `Point-in-Time Recovery` (PITR) Supabase bila rusak masif.

## 3. Disaster Recovery (Database & Edge)

### 3.1 Point-in-Time Recovery (PITR)

- **Symptom**: Data korup akibat salah rilis migrasi (misal: cart terhapus permanen atau kolom ter-drop).
- **Action**:
  1. Akses Supabase Dashboard -> Database -> Backups.
  2. Pilih "Restore to specific point in time".
  3. Masukkan timestamp sebelum insiden terjadi.
  4. Periksa log _migration_ untuk menemukan penyebab dan _revert_ kode yang relevan.

### 3.2 Rollback Aplikasi (Vercel) & Kebijakan Down Migrations

- **Rollback Aplikasi (Vercel)**: Buka Vercel Dashboard -> Deployments -> pilih deployment stabil terakhir -> klik `...` -> **Promote to Production** (RTO ~15–30 menit).
- **Kebijakan Database**: Kami **TIDAK** menggunakan _down migrations_ (misalnya `supabase migration down`). _Down migrations_ berisiko tinggi menghapus data transaksi pelanggan secara tidak sengaja.
- **Strategi Rollback Database**: Jika terjadi kegagalan skema di produksi, rollback **wajib** dilakukan menggunakan Supabase PITR (Point-in-Time Recovery) atau migrasi perbaikan _forward-only_.
- **Prasyarat**: Pastikan Supabase Backup Policy di _dashboard_ diatur minimal **7 hari PITR aktif** untuk _environment_ produksi.

### 3.3 Migrasi Skema Darurat

Gunakan file migrasi hotfix baru di `supabase/migrations/` (`supabase db push`) untuk memperbaiki masalah secara _forward-only_ (tanpa menghapus tabel/data lama), lalu catat perubahannya di `CHANGELOG.md`.

## 4. Escalation

- Level 1: Backend Engineer On-call
- Level 2: Tech Lead / DevOps
- Level 3: CTO (Bila kerugian finansial terindikasi, ex: manipulasi diskon Voucher / TOCTOU bypass).
