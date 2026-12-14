# Setup PostgreSQL (Neon) — Migration Guide

Panduan ini menjelaskan cara beralih dari Turso (SQLite) ke PostgreSQL (Neon)
untuk mencegah masalah kuota read yang habis berulang kali.

## Keuntungan PostgreSQL (Neon)

| Aspek | Turso Free Tier | Neon Free Tier |
|---|---|---|
| Row reads | 1 miliar/bulan (habis cepat) | **Unlimited** |
| Storage | 9 GB | 0.5 GB (cukup untuk app ini) |
| Compute | Terbatas | 193 jam/bulan (cukup) |
| Connection | HTTP (serverless-friendly) | HTTP via Neon driver |

## Langkah-langkah Setup

### Langkah 1: Buat Akun & Database Neon

1. Buka https://neon.tech → Sign up (gratis dengan GitHub/Google)
2. Klik **"Create New Project"**
3. Isi:
   - Project name: `permata-ttp`
   - Database name: `permata` (default)
   - Region: pilih yang terdekat dengan Vercel (biasanya `AWS ap-south-1` Mumbai atau `AWS us-east-1`)
4. Klik **"Create project"**
5. Di halaman project, klik **"Connection Details"** → copy **"Connection string"**
   - Format: `postgres://user:password@ep-xxx.region.aws.neon.tech/dbname?sslmode=require`
   - Simpan string ini — Anda akan butuh di Langkah 3

### Langkah 2: Inisialisasi Schema & Seed Data

Jalankan di terminal lokal (di folder project):

```bash
# Set DATABASE_URL ke connection string Neon Anda
export DATABASE_URL="postgres://user:password@ep-xxx.region.aws.neon.tech/dbname?sslmode=require"

# Jalankan init script (membuat semua tabel + seed 32K desa + seed PKS demo)
node scripts/init-pg.mjs
```

Output yang diharapkan:
```
━━━ Step 1: Creating schema ━━━
  ✅ CREATE TABLE IF NOT EXISTS pks_accounts...
  ✅ CREATE TABLE IF NOT EXISTS ttp_reports...
  ...
━━━ Step 2: Seeding villages ━━━
  Reading public/data/villages.json...
  Found 32237 villages
  → Inserted 5000/32237
  → Inserted 10000/32237
  ...
  ✅ Inserted 32237 villages
━━━ Step 3: Verification ━━━
  pks_accounts: 3 rows
  villages: 32237 rows
  ttp_reports: 0 rows
  ...
✅ PostgreSQL initialization complete!
```

### Langkah 3: Update Vercel Environment Variables

1. Buka Vercel dashboard → Project Anda → **Settings** → **Environment Variables**
2. Update **DATABASE_URL**:
   - Ganti value lama (`libsql://...`) dengan connection string Neon
   - Format: `postgres://user:password@ep-xxx.region.aws.neon.tech/dbname?sslmode=require`
3. **Hapus** `DATABASE_AUTH_TOKEN` (tidak diperlukan untuk PostgreSQL):
   - Klik titik tiga di samping `DATABASE_AUTH_TOKEN` → Delete
4. Pastikan `ADMIN_PIN` tetap `98765` (atau PIN admin Anda)
5. Pastikan `BLOB_READ_WRITE_TOKEN` tetap ada (untuk file upload)
6. Klik **"Save"**
7. **Redeploy**: Project → Deployments → klik titik tiga di deploy terbaru → **Redeploy**

### Langkah 4: Verifikasi Aplikasi

Setelah deploy selesai (~1-2 menit):

1. Buka aplikasi Anda di Vercel
2. Login sebagai PKS (coba akun demo: `pks.demo@permata.app`)
3. Coba buat laporan TTP baru → save draft
4. Login sebagai admin (PIN `98765`) → cek analytics

Jika semua berfungsi → **migrasi selesai!** 🎉

### Langkah 5 (Opsional): Migrasi Data Lama dari Turso

Jika Anda memiliki data laporan lama di Turso yang ingin dipindahkan:

```bash
# Set semua kredensial
export TURSO_URL="libsql://ttp-form-dennylims1.aws-ap-south-1.turso.io"
export TURSO_TOKEN="eyJhbGciOiJFZERTQSIs..."  # token Turso Anda
export PG_URL="postgres://user:password@ep-xxx.region.aws.neon.tech/dbname?sslmode=require"

# Jalankan migrasi
node scripts/migrate-turso-to-pg.mjs
```

**CATATAN PENTING**: Script ini membutuhkan Turso reads yang tersedia. Jika kuota
Turso masih habis, tunggu reset bulanan (awal bulan) atau upgrade Turso sementara
untuk export data, lalu cancel upgrade setelah selesai.

## Troubleshooting

### Error: "DATABASE_URL is not set" di Vercel
→ Pastikan DATABASE_URL sudah disave di Vercel Environment Variables dan Anda
   sudah redeploy setelah perubahan.

### Error: "password authentication failed"
→ Cek connection string Neon — password ada setelah `postgres://user:` dan
   sebelum `@`. Pastikan tidak ada karakter yang ter-truncate.

### Error: "sslmode=require" tidak dikenali
→ Neon memerlukan SSL. Pastikan connection string Anda berakhiran
   `?sslmode=require` atau tambahkan jika belum ada.

### Aplikasi masih pakai Turso
→ Wrapper auto-detect dari DATABASE_URL scheme. Pastikan DATABASE_URL di Vercel
   dimulai dengan `postgres://` (bukan `libsql://`).

### Build error: "Cannot find module @neondatabase/serverless"
→ Modul ini sudah ditambahkan ke package.json. Pastikan `npm install` sudah
   dijalankan di Vercel (otomatis saat deploy).
