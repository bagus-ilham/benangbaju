# PRD — Mini-ERP Keuangan, Cashflow & Produksi Benangbaju (2027)

**Status:** Final v1.1 — Siap Eksekusi Fase 1  
**Target Stack:** Next.js App Router + Supabase Postgres + **PWA (Progressive Web App)** untuk `/admin` (1 login admin, bisa dipasang ke layar utama HP Android/iPhone)  
**Legalitas API Perseorangan:** KTP + **NIB OSS `0209260103209`** (siap daftar Shopee & TikTok API)

> Dokumen ini menyimpan rancangan lengkap Mini-ERP Benangbaju: Cashflow 3 Dompet (`blu`, `BCA`, `ShopeePay`), Tracker Pinjaman Modal Ayah Rp100 Jt (0% bunga, balik utuh 100%), Gudang Kain campuran (`Meter`/`Yard`/`Kg`) & Produksi Makloon Multi-SKU (Deposit Rp1 jt mengendap, lunas saat terima baju), Stock Opname (SO), Penjualan Offline/WA/Rijek, P&L 2025–2027, serta Panduan Pendaftaran Shopee API, TikTok API, dan Meta API (Perseorangan).

---

## 1. Tujuan Bisnis
1. **Cashflow & Saldo Riil 3 Dompet:** Pantau saldo nyata di `blu` (dana besar), `BCA` (operasional), dan `ShopeePay` (operasional), termasuk transfer antar dompet & pencairan (*payout*) marketplace.
2. **Tracker Pinjaman Modal Ayah Rp100 Jt:** Pinjaman balik utuh 100% tanpa bunga; pantau jatah per pos (Kain Rp45 jt, Makloon Rp25 jt, Deposit Rp1 jt, Aksesoris/Packing Rp5,5 jt, Konten Rp5 jt, Budget Jan Rp8,5 jt, Buffer Rp10 jt) + progres pelunasan & export laporan.
3. **Manufaktur Ringkas (`Kain → Makloon → Baju Jadi`):** Satuan kain campuran (`Meter`, `Yard` ×0,9144, `Kg`), 1 roll dibagi ke beberapa varian (`SKU + Warna + Ukuran`), deposit makloon tetap mengendap Rp1 jt, lunas langsung saat terima baju, deteksi susut/kurang pcs, hitung HPP aktual batch, dan otomatis masuk `product_variants.stock` + `stock_mutations`.
4. **Stock Opname (SO) & Penjualan Offline/WA/Rijek:** Input SO minggu depan sebagai saldo awal 2027, form cepat jual offline/WA/rijek yang memotong stok & menambah cashflow, serta Neraca Aset Owner.
5. **P&L 2025–2027 & Siap Naik ke API Otomatis:** Fase 2 pakai Upload Excel/CSV 1-klik (Shopee, TikTok, Meta) + auto order Website; Fase 3 tinggal sambungkan Shopee API, TikTok API, & Meta API ke tabel database yang sama persis.

## 2. Modul di Sidebar `/admin`
- `/admin/keuangan` — 3 Dompet (`blu`, `BCA`, `ShopeePay`), Mutasi Cashflow (`IN`/`OUT`/`TRANSFER`), Tracker Pinjaman Modal Ayah Rp100 Jt, Neraca Aset, Export Laporan.
- `/admin/produksi` — Master Konsumsi Kain per SKU, Gudang Kain (Meter/Yard/Kg → Meter), Vendor Makloon & Deposit Mengendap, Batch Produksi (1 Roll → Multi Varian), Penerimaan Parsial (Bagus vs Reject → Auto Stok).
- `/admin/stok-opname` — Form SO per Varian (`SKU + Warna + Ukuran`), hitung selisih & nilai aset stok, finalisasi ke `product_variants` + `stock_mutations`.
- `/admin/penjualan-offline` — Manajemen Event Pop-Up/Bazar (**Sewa Booth**, **Deposit Awal Event** & tombol pengembalian deposit, **Sharing Revenue % & QRIS %**, Laba Rugi per Event) + Form cepat Penjualan WA / Offline / Rijek / Sample (auto potong stok + masuk cashflow + P&L).
- **PWA Mobile Admin:** `manifest.json` + ikon Benangbaju Admin + mode layar penuh (`standalone`) + Bottom Nav Bar 5 pintasan cepat (`Kas`, `Produksi`, `Offline`, `SO`, `P&L`) agar terasa seperti aplikasi native di HP.
- `/admin/laba-rugi` — P&L 2025–2027 (seed 2025–2026 + Upload Excel 1-klik Shopee/TikTok/Meta + Auto Order Website) + KPI Tim DM & Log Retur Barang Aneh/Hilang.

## 3. Skema Database Baru (Supabase Postgres)
Menambah kolom HPP/produksi di `product_variants` (`hpp_cost`, `fabric_consumption_m`, `tailoring_cost`, `accessories_cost`) dan 10 tabel baru:
1. `cash_wallets` (`blu`, `BCA`, `ShopeePay`)
2. `cashflow_entries` (`IN`, `OUT`, `TRANSFER`, kategori, link ke batch/pinjaman/payout)
3. `investor_loans` (Pinjaman Ayah Rp100 jt, 0% bunga, alokasi pos, progres pelunasan)
4. `fabric_rolls` (Stok kain: supplier, jenis, warna, satuan beli `m`/`yard`/`kg`, total meter, sisa meter, harga/m)
5. `tailor_vendors` (Vendor makloon + saldo deposit mengendap)
6. `production_batches` (Header batch makloon, status, tagihan jahit, tanggal)
7. `production_batch_fabrics` (Roll kain & meter yang dipakai di batch)
8. `production_batch_items` (Target vs aktual bagus/reject & HPP aktual per `variant_id`)
9. `stock_opnames` & `stock_opname_items` (Audit SO per `variant_id`)
10. `offline_events` & `offline_sales` (Event bazar: sewa booth, deposit awal & status kembali, sharing revenue %, QRIS % + transaksi offline/WA/rijek)
11. `marketplace_settlements`, `ad_spends`, `marketplace_sku_mappings` (Data P&L upload/API & mapping SKU)

## 4. Roadmap Implementasi
- **Fase 1 (MVP — Siap Minggu Depan Bareng SO):** Migrasi DB + `/admin/keuangan` + `/admin/produksi` + `/admin/stok-opname` + `/admin/penjualan-offline`.
- **Fase 2 (Pertengahan Jan 2027):** Seed P&L 2025–2026 + Uploader Excel/CSV 1-klik + `/admin/laba-rugi` + KPI Tim DM & Log Retur + Export Laporan Ayah.
- **Fase 3 (Setelah Approval API Turun):** OAuth & Cron Sync Shopee In-House API, TikTok Custom App API, & Meta Marketing API + Sinkron Stok 2 Arah + Alert RTS <40 Hari.

## 5. Panduan Singkat Pendaftaran API (Perseorangan)
1. **Shopee Open Platform (`Seller In-House System`):** Daftar di `open.shopee.com` → pilih `Individual Seller` (verifikasi KTP sesuai toko) → buat App tipe `Seller In-House System` → set Redirect URL `https://<domain>/api/integrations/shopee/callback` → aktifkan scope Order, Product/Inventory, Payment/Escrow, Logistics → Authorize Shop → simpan `Partner ID` & `Partner Key`.
2. **TikTok Shop Partner Center (`Custom App`):** Pastikan punya **NIB OSS Perseorangan** (daftar gratis di `oss.go.id`) → daftar di `partner.tiktokshop.com` sebagai `TikTok Shop Seller Developer` (Indonesia) → unggah KTP + NIB → buat `Custom App` → set Redirect & Webhook URL → aktifkan scope Orders, Products/Inventory, Fulfillment, Finance, Return/Refund → Authorize toko → simpan `App Key` & `App Secret`.
3. **Meta Marketing API (`System User Token`):** Buka `developers.facebook.com` → Create App (Business) → tambahkan `Marketing API` → di `business.facebook.com/settings` buat **System User (Admin)** → Assign Assets ke 2 Ad Account (`2774938572817485` & `1380120483436828`) + App → Generate Permanent Token (`ads_read`, `read_insights`).
