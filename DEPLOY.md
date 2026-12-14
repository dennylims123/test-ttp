# Deployment Guide — Permata Group TTP & NDPE

Panduan step-by-step untuk deploy aplikasi ke **GitHub + Vercel + Turso + Vercel Blob**.

> Setelah selesai, aplikasi akan live di URL `https://<project-name>.vercel.app` dengan:
> - Database persistent (Turso)
> - File upload persistent (Vercel Blob)
> - HTTPS otomatis
> - Auto-deploy tiap `git push`

---

## Prasyarat (5 menit)

Buat 3 akun ini (semuanya gratis, sign up pakai GitHub):

1. **GitHub** — https://github.com/signup
2. **Vercel** — https://vercel.com/signup (login pakai GitHub)
3. **Turso** — https://turso.tech/signup (login pakai GitHub)

Install CLI Turso di komputer Anda:
```bash
# macOS
brew install tursodatabase/tap/turso

# Linux/WSL
curl -sSfL https://get.tur.so/install.sh | bash

# Verify
turso version
```

Login Turso:
```bash
turso auth login
```

---

## Step 1 — Push Code ke GitHub (5 menit)

### 1.1 Buat repo GitHub baru
1. Buka https://github.com/new
2. **Repository name**: `permata-ttp-ndpe`
3. **Visibility**: Private (recommended)
4. **Jangan** centang "Add a README" (sudah ada di codebase)
5. Klik **Create repository**

### 1.2 Push code lokal ke GitHub
Copy perintah dari halaman GitHub (bagian "**…or push an existing repository from the command line**"). Sesuaikan dengan username Anda:

```bash
cd /home/z/my-project/test-ttp-main

# Tambahkan remote (ganti YOUR_USERNAME)
git remote add origin https://github.com/YOUR_USERNAME/permata-ttp-ndpe.git

# Rename branch ke main (kalau masih master)
git branch -M main

# Push
git push -u origin main
```

Saat pertama push, GitHub akan minta autentikasi. Pakai Personal Access Token:
1. Buka https://github.com/settings/tokens
2. Generate new token (classic) → centang `repo` scope
3. Saat push, masukkan username + token sebagai password

---

## Step 2 — Setup Database Turso

### Pilihan A: Pakai Turso DB yang sudah ada (kalau Anda sudah pernah setup sebelumnya)

Kalau Anda sudah punya Turso DB untuk project Permata sebelumnya dan masih punya token-nya:

```bash
# 1. Cek dulu isi DB Anda (READ-ONLY, aman, tidak ubah apa-apa)
DATABASE_URL="libsql://<your-existing-db>.turso.io" \
DATABASE_AUTH_TOKEN="<your-existing-token>" \
node scripts/check-turso.mjs
```

Script ini akan menampilkan:
- Table yang sudah ada vs yang masih kurang
- Columns di pks_accounts (cek apakah sudah ada email, magic_link_token, dll)
- Jumlah rows di villages (apakah 32k desa sudah ada)
- Rekomendasi step selanjutnya

**Berdasarkan output**, jalankan salah satu:

| Kondisi DB | Yang dilakukan |
|---|---|
| Semua tabel + columns sudah ada | Langsung ke Step 4 (deploy ke Vercel) |
| Tabel ada, tapi pks_accounts kurang columns | `node scripts/migrate-add-access-keys.mjs` (pakai DB URL + token yang sama) |
| Ada tabel yang masih kurang | `node scripts/init-turso.mjs` (SAFE — pakai `CREATE TABLE IF NOT EXISTS`, tidak hapus data existing) |
| villages kosong | `node scripts/init-turso.mjs` akan auto-seed 32k desa |

Script `init-turso.mjs` cerdas:
- ✅ Tidak akan hapus villages yang sudah ada (kecuali set `FORCE_VILLAGE_RESEED=1`)
- ✅ Tidak akan drop tabel yang sudah ada
- ✅ Akan tambahkan tabel yang kurang
- ✅ Akan update/insert demo PKS accounts (ON CONFLICT DO UPDATE)

### Pilihan B: Buat Turso DB baru dari nol

```bash
# 1. Buat database
turso db create permata-ttp

# 2. Dapatkan URL database
turso db show permata-ttp --url
# Output: libsql://permata-ttp-<username>.turso.io

# 3. Buat auth token
turso db tokens create permata-ttp
# Output: eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9...

# 4. Inisialisasi schema + seed 32k villages + 3 demo PKS accounts
DATABASE_URL="libsql://permata-ttp-<username>.turso.io" \
DATABASE_AUTH_TOKEN="eyJhbGci..." \
node scripts/init-turso.mjs
```

**Simpan URL + token** — akan dipakai di Step 4.

---

## Step 3 — Setup Vercel Blob Storage (2 menit)

### 3.1 Buat Blob store
1. Login ke https://vercel.com/dashboard
2. Klik project `permata-ttp-ndpe` (akan muncul setelah Step 4)
3. Tab **Storage** → **Create Blob Store**
4. Name: `permata-blob` (atau apa saja)
5. Region: `sfo1` atau `iad1` (default, cukup cepat untuk Indonesia)
6. Klik **Create**

### 3.2 Dapatkan token
- Di halaman Blob store yang baru dibuat, klik **Copy Blob Token**
- Simpan token ini — akan dipakai di Step 4

---

## Step 4 — Deploy ke Vercel (3 menit)

### 4.1 Import project dari GitHub
1. Buka https://vercel.com/new
2. Pilih repo `permata-ttp-ndpe` dari list GitHub
3. **Framework Preset**: Next.js (auto-detected)
4. **Root Directory**: `./` (default)
5. **Build Command**: `next build` (default)
6. **Output Directory**: `.next` (default)
7. **Jangan klik Deploy dulu!** Klik **Environment Variables** dulu.

### 4.2 Set Environment Variables
Tambahkan 4 variabel ini (klik **Add** setelah setiap variabel):

| Key | Value |
|---|---|
| `DATABASE_URL` | `libsql://permata-ttp-<username>.turso.io` (dari Step 2.2) |
| `DATABASE_AUTH_TOKEN` | `eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9...` (dari Step 2.3) |
| `ADMIN_PIN` | `123456` (ubah ke PIN rahasia Anda sebelum production!) |
| `BLOB_READ_WRITE_TOKEN` | `vercel_blob_rw_...` (dari Step 3.2) |

Centang semua environment (Production, Preview, Development) untuk setiap variabel.

### 4.3 Deploy
Klik **Deploy**. Tunggu 2-3 menit sampai build selesai.

URL aplikasi akan tersedia di:
- **Production**: `https://permata-ttp-ndpe.vercel.app` (atau nama lain kalau sudah taken)
- **Preview** (per branch): `https://permata-ttp-ndpe-git-<branch>-<username>.vercel.app`

---

## Step 5 — Verifikasi Deploy (2 menit)

1. Buka URL production
2. Login sebagai admin:
   - URL: `https://<your-app>.vercel.app/login`
   - Tab Admin → PIN: `123456` (atau yang Anda set)
3. Cek Dashboard TTP — pastikan data demo (3 TTP reports) muncul
4. Cek Dashboard Kuesioner — pastikan 5 NDPE submissions muncul
5. Login sebagai PKS Demo:
   - Email: `pks.demo@permata.app`
   - Minta OTP via dashboard admin (panel "OTP Aktif")
6. Test upload file di Kuesioner NDPE → pastikan muncul di dialog detail admin

---

## Maintenance & Updates

### Update code (auto-deploy)
```bash
# Edit file lokal, lalu:
git add .
git commit -m "feat: tambah fitur baru"
git push origin main
# Vercel auto-deploy dalam 2 menit
```

### Tambah PKS account baru
Via admin dashboard → tab "Rekap & Manajemen Akses" → akan dibuatkan fitur "Tambah PKS" (TODO). Sementara, via SQL langsung ke Turso:

```bash
turso db shell permata-ttp
sql> INSERT INTO pks_accounts (id, name, pin, email, pic_name, phone, magic_link_token)
     VALUES ('pks-xxx', 'Nama PKS Baru', '1234', 'email@pks.com', 'PIC Name', '0812xxx', lower(hex(randomblob(16))));
```

### Backup database
```bash
turso db shell permata-ttp ".dump" > backup-$(date +%Y%m%d).sql
```

### Cek logs
- Vercel dashboard → project → tab **Logs**
- Real-time logs + filter by status code, path, dll.

---

## Troubleshooting

### Build error di Vercel
- Cek **Build Logs** di Vercel dashboard
- Paling sering: env var belum diset, atau `prisma generate` gagal (postinstall hook)

### Upload file gagal di production
- Pastikan `BLOB_READ_WRITE_TOKEN` sudah diset di Vercel env vars
- Cek Vercel dashboard → Storage → Blob → apakah store sudah ter-connect ke project?

### Database connection error
- Pastikan `DATABASE_URL` format `libsql://...` (bukan `file:...`)
- Pastikan `DATABASE_AUTH_TOKEN` valid (coba regenerate via `turso db tokens create`)

### Halaman blank / 500 error
- Buka browser DevTools → Console & Network
- Cek Vercel logs untuk error stack trace
- Sering karena TypeScript error — codebase sudah set `ignoreBuildErrors: true` tapi kalau ada runtime error, akan muncul di logs

---

## Cost Estimation (free tier cukup untuk Permata Group)

| Service | Free Tier | Estimasi Penggunaan Permata |
|---|---|---|
| Vercel Hobby | 100GB bandwidth/bln, 100GB-Hours serverless execution | <10GB/bln |
| Turso Free | 9GB database, 1B row reads/bln | <100MB database, <1M reads/bln |
| Vercel Blob Free | 1GB storage, 10GB bandwidth/bln | <500MB dokumen NDPE |

**Untuk skala Permata Group (20-50 PKS, 100-200 submission/bln), semua bisa di free tier.** Upgrade ke paid plan baru perlu kalau:
- Vercel: >100GB bandwidth atau butuh custom domain enterprise
- Turso: >9GB database atau >1B reads/bln (sangat jarang)
- Blob: >1GB file storage (sangat jarang untuk dokumen NDPE)

---

## Konfigurasi Lanjutan (Opsional)

### Custom Domain
1. Vercel dashboard → project → Settings → Domains
2. Tambah domain: `permata-ttp.yourcompany.com`
3. Set DNS CNAME record ke `cname.vercel-dns.com`
4. HTTPS otomatis aktif dalam 5 menit

### Webhook untuk notifikasi Slack/Telegram
TODO — bisa ditambahkan di `src/app/api/ndpe/route.ts` setelah submit, kirim POST ke webhook URL.

### Cron job untuk laporan mingguan
Vercel mendukung cron jobs via `vercel.json`:
```json
{
  "crons": [
    { "path": "/api/cron/weekly-report", "schedule": "0 8 * * 1" }
  ]
}
```
TODO — buat endpoint yang kirim email/Slack setiap Senin pagi.
