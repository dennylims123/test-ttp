-- ============================================================
-- PostgreSQL (Neon) schema for Permata Group TTP & NDPE
-- Run via: psql "$DATABASE_URL" -f scripts/init-pg-schema.sql
-- Or: paste into Neon SQL editor
--
-- Converted from scripts/init-turso-schema.sql (SQLite).
-- Differences from SQLite version:
--   - datetime('now') → NOW()
--   - INSERT OR IGNORE → INSERT ... ON CONFLICT DO NOTHING
--   - INTEGER PRIMARY KEY → SERIAL / BIGINT (only for villages)
--   - TEXT stays TEXT (PostgreSQL has no perf difference between TEXT/VARCHAR)
--   - Functional indexes use standard syntax: CREATE INDEX ON tbl ((LOWER(col)))
-- ============================================================

-- ============================================================
-- Drop existing (idempotent re-init) — comment out if you want to preserve data
-- ============================================================
-- DROP TABLE IF EXISTS farmer CASCADE;
-- DROP TABLE IF EXISTS agen_pengumpul CASCADE;
-- DROP TABLE IF EXISTS supplier_tbs CASCADE;
-- DROP TABLE IF EXISTS ttp_reports CASCADE;
-- DROP TABLE IF EXISTS villages CASCADE;
-- DROP TABLE IF EXISTS ndpe_submissions CASCADE;
-- DROP TABLE IF EXISTS ndpe_documents CASCADE;
-- DROP TABLE IF EXISTS pks_otp CASCADE;
-- DROP TABLE IF EXISTS pks_accounts CASCADE;

-- ============================================================
-- TTP tables
-- ============================================================
CREATE TABLE IF NOT EXISTS pks_accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  pin TEXT NOT NULL,
  created_at TEXT DEFAULT (TO_CHAR(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')),
  email TEXT,
  magic_link_token TEXT,
  magic_link_expires_at TEXT,
  pic_name TEXT,
  phone TEXT
);

CREATE TABLE IF NOT EXISTS ttp_reports (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  pks_account_id TEXT,
  status TEXT DEFAULT 'DRAFT',
  published_at TEXT,
  created_at TEXT DEFAULT (TO_CHAR(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')),
  updated_at TEXT DEFAULT (TO_CHAR(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')),
  pks_name TEXT, pks_address TEXT, pks_latitude TEXT, pks_longitude TEXT,
  report_date TEXT, periode TEXT, pengisi TEXT, total_tbs REAL,
  p1m_produksi_tbs_bersertifikat REAL, p1m_kapasitas_pks REAL, p1m_produksi_cpo REAL,
  p1m_fasilitas_kernel TEXT, p1m_total_tbs REAL, p1m_tbs_kebun_inti REAL,
  p1m_tbs_plasma REAL, p1m_tbs_mandiri REAL, p1m_sistem_ttp TEXT,
  p1m_nilai_ttp REAL, p1m_sistem_detail TEXT,
  p1m_traceable_inti REAL, p1m_traceable_plasma REAL, p1m_traceable_mandiri REAL
);

CREATE TABLE IF NOT EXISTS supplier_tbs (
  id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL,
  section TEXT,
  no INTEGER,
  nama_pemasok TEXT,
  jenis_pemasok TEXT,
  jumlah_petani INTEGER,
  sertifikasi TEXT,
  desa TEXT,
  kecamatan TEXT,
  kabupaten TEXT,
  lintang TEXT,
  bujur TEXT,
  legalitas TEXT,
  luas_areal REAL,
  peta_kebun TEXT,
  volume_tbs REAL,
  msd_status TEXT,
  shp_link TEXT
);
CREATE INDEX IF NOT EXISTS idx_supplier_tbs_report_id ON supplier_tbs(report_id);

CREATE TABLE IF NOT EXISTS agen_pengumpul (
  id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL,
  no INTEGER,
  nama_agen TEXT,
  alamat TEXT,
  lintang TEXT,
  bujur TEXT,
  desa_sumber TEXT,
  volume_tbs REAL,
  linked_supplier_no INTEGER
);
CREATE INDEX IF NOT EXISTS idx_agen_pengumpul_report_id ON agen_pengumpul(report_id);

CREATE TABLE IF NOT EXISTS farmer (
  id TEXT PRIMARY KEY,
  agen_id TEXT NOT NULL,
  no INTEGER,
  nama TEXT,
  lintang TEXT,
  bujur TEXT,
  legalitas TEXT,
  desa TEXT,
  kecamatan TEXT,
  kabupaten TEXT,
  luas_kebun REAL,
  msd_status TEXT
);
CREATE INDEX IF NOT EXISTS idx_farmer_agen_id ON farmer(agen_id);

-- villages: keep INTEGER PK (use SERIAL-equivalent via explicit id)
-- NOTE: `full` is a PostgreSQL reserved keyword (FULL JOIN), so it MUST be
-- double-quoted everywhere it appears as a column name in raw SQL.
CREATE TABLE IF NOT EXISTS villages (
  id INTEGER PRIMARY KEY,
  desa TEXT,
  "full" TEXT,
  msd_status TEXT
);
CREATE INDEX IF NOT EXISTS idx_villages_desa ON villages(desa);
-- Functional index for LOWER(desa) — accelerates getMsdStatusBatch's IN(LOWER(desa)) lookups
-- PostgreSQL supports expression indexes; note the double parentheses.
CREATE INDEX IF NOT EXISTS idx_villages_desa_lower ON villages ((LOWER(desa)));

-- ============================================================
-- NDPE tables
-- ============================================================
CREATE TABLE IF NOT EXISTS ndpe_submissions (
  id TEXT PRIMARY KEY,
  created_at TEXT DEFAULT (TO_CHAR(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')),
  updated_at TEXT DEFAULT (TO_CHAR(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')),
  status TEXT DEFAULT 'DRAFT',
  form_version TEXT DEFAULT '1.0-nextjs',
  submitted_at TEXT,
  q01_email TEXT,
  q02_namaPerusahaan TEXT,
  q03_groupPerusahaan TEXT,
  q04_kapasitasPKS TEXT,
  q05_koordinatPKS TEXT,
  q06_jumlahTBS REAL,
  q07_produksiCPO REAL,
  q08_produksiPK REAL,
  q09_namaPengisi TEXT,
  q10_emailAktif TEXT,
  q11_nomorTelepon TEXT,
  q12_kebijakanSustainability TEXT,
  q14_kodeEtikPermata TEXT,
  q16_kebijakanNDPE TEXT,
  q18_sosialisasiNDPE TEXT,
  q20_kunjunganAudit TEXT,
  q22_kebijakanLingkungan TEXT,
  q24_cakupanLingkungan TEXT,
  q25_kebunInti TEXT,
  q26_tahunTanam TEXT,
  q28_penilaianHCVHCS TEXT,
  q30_sistemPemantauan TEXT,
  q31_soilAssessment TEXT,
  q32_lahanGambut TEXT,
  q33_bmpGambut TEXT,
  q34_kebijakanSosial TEXT,
  q36_kebijakanEtik TEXT,
  q38_sosialisasiSosial TEXT,
  q40_cakupanSosial TEXT,
  q41_permasalahanSosial TEXT,
  q42_programCSR TEXT,
  q44_sistemTraceability TEXT,
  q45_tingkatTraceability TEXT,
  q46_shpFilePolygon TEXT,
  q48_rencanaAksiNDPE TEXT,
  q50_dueDiligence TEXT,
  q51_cakupanNDPE TEXT,
  q52_laranganNKT TEXT,
  q53_sertifikasi TEXT,
  q53_sertifikasiLainnya TEXT
);

CREATE TABLE IF NOT EXISTS ndpe_documents (
  id TEXT PRIMARY KEY,
  submission_id TEXT NOT NULL,
  ref TEXT NOT NULL,
  file_name TEXT,
  url TEXT,
  size INTEGER,
  created_at TEXT DEFAULT (TO_CHAR(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))
);
CREATE INDEX IF NOT EXISTS idx_ndpe_docs_submission ON ndpe_documents(submission_id);

-- ============================================================
-- OTP table
-- ============================================================
CREATE TABLE IF NOT EXISTS pks_otp (
  id TEXT PRIMARY KEY,
  pks_account_id TEXT NOT NULL,
  email TEXT NOT NULL,
  code TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (TO_CHAR(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))
);
CREATE INDEX IF NOT EXISTS idx_pks_otp_account ON pks_otp(pks_account_id);
CREATE INDEX IF NOT EXISTS idx_pks_otp_expires ON pks_otp(expires_at);

-- ============================================================
-- Seed demo PKS accounts (with magic link tokens)
-- Note: These tokens are random; replace via admin dashboard "Salin Link"
--       after first deploy to get fresh tokens.
-- ============================================================
INSERT INTO pks_accounts (id, name, pin, email, pic_name, phone, magic_link_token)
VALUES ('local-1', 'PKS Demo', '1234', 'pks.demo@permata.app', 'Budi Santoso', '0812-1111-1111', 'demo_token_pks_1_replace_me')
ON CONFLICT (id) DO NOTHING;

INSERT INTO pks_accounts (id, name, pin, email, pic_name, phone, magic_link_token)
VALUES ('local-2', 'PT Sawit Mandiri', '2345', 'sawit.mandiri@permata.app', 'Andi Wijaya', '0812-2222-2222', 'demo_token_pks_2_replace_me')
ON CONFLICT (id) DO NOTHING;

INSERT INTO pks_accounts (id, name, pin, email, pic_name, phone, magic_link_token)
VALUES ('local-3', 'PT Permata Inti Sawit', '3456', 'permata.inti@permata.app', 'Citra Lestari', '0812-3333-3333', 'demo_token_pks_3_replace_me')
ON CONFLICT (id) DO NOTHING;

-- ============================================================
-- Verify
-- ============================================================
SELECT 'pks_accounts: ' || COUNT(*) FROM pks_accounts;
SELECT 'villages: ' || COUNT(*) FROM villages;
SELECT 'ttp_reports: ' || COUNT(*) FROM ttp_reports;
SELECT 'ndpe_submissions: ' || COUNT(*) FROM ndpe_submissions;
