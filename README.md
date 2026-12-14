# Permata Group — Form TTP & Kuesioner NDPE

Aplikasi web untuk Pabrik Kelapa Sawit (PKS) di lingkungan Permata Group mengisi:
- **Form TTP** (Traceability to Plantation) — rekapan pemasok TBS + agen/pengumpul + summary
- **Kuesioner NDPE** — 53 pertanyaan compliance No Deforestation / No Peat / No Exploitation, 8 bagian

Dilengkapi dashboard admin untuk monitoring skor compliance, distribusi pemasok, dan ekspor Excel.

---

## 🚀 Quick Deploy

**Untuk panduan lengkap (GitHub + Vercel + Turso + Vercel Blob), baca [DEPLOY.md](./DEPLOY.md).**

Singkatnya:

1. **Push ke GitHub** — buat private repo `permata-ttp-ndpe`, push code ini
2. **Setup Turso** — `turso db create permata-ttp && turso db tokens create permata-ttp`
3. **Inisialisasi database** — `DATABASE_URL=... DATABASE_AUTH_TOKEN=... node scripts/init-turso.mjs`
4. **Import ke Vercel** — connect repo, set 4 env vars, deploy
5. **Setup Vercel Blob** — create blob store, copy token, set as `BLOB_READ_WRITE_TOKEN`

Selesai. URL production akan langsung jalan.

---

## ✨ Fitur

### Untuk PKS (Supplier)
- 🔐 Login via **Email + OTP** (6 digit) atau **Magic Link** (klik link → langsung masuk)
- 📝 Form TTP: 4 tab (Rekapan P1.M, List Supplier P2.A, Agen-Pengumpul P2.B, Summary)
- 📋 Kuesioner NDPE: 8 section, auto-save draft, evidence upload per pertanyaan
- 📊 Summary otomatis: total TBS, % traceability, distribusi MSD/Non-MSD
- 📤 Export Excel per laporan
- 🔒 Publish laporan (terkunci, tidak bisa diedit sampai admin buka kembali)

### Untuk Admin Permata Group
- 📊 **Dashboard TTP Analytics**: KPI cards, volume per PKS, supplier type distribution, MSD donut chart, tren 12 bulan
- 📊 **Dashboard NDPE Compliance**: KPI cards, bar chart perbandingan skor supplier, filter risiko (rendah/sedang/tinggi), section completion stats
- 👥 **Manajemen Akses PKS**: list semua PKS + email + PIC + telepon + tombol "Salin Link" magic link
- 🔑 **OTP Relay**: lihat OTP aktif yang belum di-relay ke PKS (untuk demo tanpa SMTP)
- 📤 **Export Excel**: per submission (3 sheets: Ringkasan + Kuesioner + Dokumen) atau bulk semua submission
- 🔄 **Toggle published/draft**: buka kembali laporan yang sudah dipublikasi

### Technical
- ⚡ Next.js 16 + Turbopack
- 🗄️ Turso (managed SQLite) — auto-fallback ke local SQLite untuk dev
- ☁️ Vercel Blob Storage — auto-fallback ke local filesystem untuk dev
- 🔐 httpOnly cookies, role-based access (PKS vs Admin vs Guest)
- 🎨 shadcn/ui + Tailwind CSS, palette Permata Group (teal `#083838`)
- 📊 Recharts + custom SVG charts (no chart library bloat)
- 📦 exceljs untuk Excel export (3 sheets per submission)

---

## 🛠️ Local Development

```bash
# 1. Install dependencies
npm install

# 2. Initialize local SQLite database + seed demo data + 32k villages
node scripts/init-db.mjs

# 3. Run migration to add email + OTP + magic link columns
node scripts/migrate-add-access-keys.mjs

# 4. Start dev server
npm run dev
# Open http://localhost:3000
```

**Demo accounts** (auto-seeded):
- PKS Demo: `pks.demo@permata.app` (OTP login)
- PT Sawit Mandiri: `sawit.mandiri@permata.app`
- PT Permata Inti Sawit: `permata.inti@permata.app`
- Admin: PIN `123456` (ubah via `ADMIN_PIN` env var!)

---

## 📁 Project Structure

```
src/
├── app/
│   ├── api/
│   │   ├── auth/              # OTP + magic link + admin PIN endpoints
│   │   ├── admin/analytics/   # TTP analytics aggregation
│   │   ├── ndpe/              # NDPE CRUD + analytics + export
│   │   ├── reports/[id]/      # TTP report CRUD + suppliers + agen + export
│   │   ├── upload-ndpe/       # NDPE evidence upload (auto-detect storage)
│   │   ├── upload-shp/        # SHP shapefile upload
│   │   └── file/[...path]/    # Local file serving (demo mode only)
│   ├── kuesioner/             # NDPE form + admin dashboard
│   ├── login/                 # Login page (Email OTP + Admin PIN)
│   ├── page.tsx               # Home (TTP form + admin dashboard toggle)
│   └── layout.tsx
├── components/
│   ├── ttp/                   # TTP form components
│   ├── ndpe/                  # NDPE field renderer
│   ├── ui/                    # shadcn/ui primitives
│   └── app-nav.tsx            # Role-based navigation
├── lib/
│   ├── db.ts                  # LibSQL client (Turso or local)
│   ├── storage.ts             # Auto-detect Vercel Blob vs local FS
│   ├── ttp/                   # TTP types, session, store, export
│   └── ndpe/                  # NDPE schema, db, export
└── public/
    └── data/villages.json     # 32k village master data

scripts/
├── init-db.mjs                # Local SQLite init + seed
├── init-turso.mjs             # Turso init + seed (production)
├── init-turso-schema.sql      # Turso schema SQL
├── migrate-add-access-keys.mjs # Migration: add email + OTP columns
└── seed-villages.ts           # Alternative village seeder
```

---

## 🌍 Production Checklist

- [ ] Push code ke GitHub (private repo)
- [ ] Setup Turso database + run `init-turso.mjs`
- [ ] Setup Vercel Blob store + copy token
- [ ] Import project di Vercel + set 4 env vars
- [ ] Change `ADMIN_PIN` from `123456` to secret value
- [ ] Verify deploy dengan login admin + test upload file
- [ ] (Opsional) Setup custom domain di Vercel
- [ ] (Opsional) Setup Slack/Telegram webhook untuk notifikasi submission baru

---

## 📜 License

Internal project untuk Permata Group. Tidak untuk distribusi eksternal.

## 📞 Support

Untuk pertanyaan teknis, baca [DEPLOY.md](./DEPLOY.md) terlebih dahulu. Kalau masih bingung, kontak developer.
