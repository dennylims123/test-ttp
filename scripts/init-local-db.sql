-- Minimal local SQLite schema (mirrors Turso production schema)
CREATE TABLE IF NOT EXISTS pks_accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  pin TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS ttp_reports (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  pks_account_id TEXT,
  status TEXT DEFAULT 'DRAFT',
  published_at TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now')),
  pks_name TEXT, pks_address TEXT, pks_latitude TEXT, pks_longitude TEXT,
  report_date TEXT, periode TEXT, pengisi TEXT, total_tbs REAL,
  p1m_produksi_tbs_bersertifikat REAL, p1m_kapasitas_pks REAL, p1m_produksi_cpo REAL,
  p1m_fasilitas_kernel TEXT, p1m_total_tbs REAL, p1m_tbs_kebun_inti REAL,
  p1m_tbs_plasma REAL, p1m_tbs_mandiri REAL, p1m_sistem_ttp TEXT,
  p1m_nilai_ttp REAL, p1m_sistem_detail TEXT,
  p1m_traceable_inti REAL, p1m_traceable_plasma REAL, p1m_traceable_mandiri REAL
);
CREATE TABLE IF NOT EXISTS suppliers_tbs (
  id TEXT PRIMARY KEY, report_id TEXT NOT NULL, section TEXT, no INTEGER,
  nama_pemasok TEXT, jenis_pemasok TEXT, jumlah_petani INTEGER, sertifikasi TEXT,
  desa TEXT, kecamatan TEXT, kabupaten TEXT, lintang TEXT, bujur TEXT,
  legalitas TEXT, luas_areal REAL, peta_kebun TEXT, volume_tbs REAL,
  msd_status TEXT, shp_link TEXT
);
CREATE TABLE IF NOT EXISTS agen_pengumpul (
  id TEXT PRIMARY KEY, report_id TEXT NOT NULL, no INTEGER,
  nama_agen TEXT, alamat TEXT, lintang TEXT, bujur TEXT,
  desa_sumber TEXT, volume_tbs REAL, linked_supplier_no INTEGER
);
CREATE TABLE IF NOT EXISTS farmers (
  id TEXT PRIMARY KEY, agen_id TEXT NOT NULL, no INTEGER,
  nama TEXT, lintang TEXT, bujur TEXT, legalitas TEXT,
  desa TEXT, kecamatan TEXT, kabupaten TEXT, luas_kebun REAL, msd_status TEXT
);
CREATE TABLE IF NOT EXISTS villages (
  id INTEGER PRIMARY KEY, province TEXT, regency TEXT, district TEXT,
  village TEXT, msd_status TEXT, ssd_status TEXT
);
INSERT OR IGNORE INTO pks_accounts (id, name, pin) VALUES ('local-1', 'PKS Demo', '1234');
