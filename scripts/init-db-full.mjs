// Initialize local SQLite database with the FULL production schema
// (TTP tables + NDPE tables + villages) for local demo purposes.
import { createClient } from '@libsql/client'
import { readFileSync } from 'node:fs'

const client = createClient({ url: 'file:/home/z/my-project/db/custom.db' })

const stmts = [
  // ============ TTP tables ============
  `CREATE TABLE IF NOT EXISTS pks_accounts (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    pin TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS ttp_reports (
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
  )`,
  `CREATE TABLE IF NOT EXISTS supplier_tbs (
    id TEXT PRIMARY KEY, report_id TEXT NOT NULL, section TEXT, no INTEGER,
    nama_pemasok TEXT, jenis_pemasok TEXT, jumlah_petani INTEGER, sertifikasi TEXT,
    desa TEXT, kecamatan TEXT, kabupaten TEXT, lintang TEXT, bujur TEXT,
    legalitas TEXT, luas_areal REAL, peta_kebun TEXT, volume_tbs REAL,
    msd_status TEXT, shp_link TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS agen_pengumpul (
    id TEXT PRIMARY KEY, report_id TEXT NOT NULL, no INTEGER,
    nama_agen TEXT, alamat TEXT, lintang TEXT, bujur TEXT,
    desa_sumber TEXT, volume_tbs REAL, linked_supplier_no INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS farmer (
    id TEXT PRIMARY KEY, agen_id TEXT NOT NULL, no INTEGER,
    nama TEXT, lintang TEXT, bujur TEXT, legalitas TEXT,
    desa TEXT, kecamatan TEXT, kabupaten TEXT, luas_kebun REAL, msd_status TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS villages (
    id INTEGER PRIMARY KEY,
    desa TEXT,
    full TEXT,
    msd_status TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS idx_villages_desa ON villages(desa)`,

  // ============ NDPE tables ============
  `CREATE TABLE IF NOT EXISTS ndpe_submissions (
    id TEXT PRIMARY KEY,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now')),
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
  )`,
  `CREATE TABLE IF NOT EXISTS ndpe_documents (
    id TEXT PRIMARY KEY,
    submission_id TEXT NOT NULL,
    ref TEXT NOT NULL,
    file_name TEXT,
    url TEXT,
    size INTEGER,
    created_at TEXT DEFAULT (datetime('now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_ndpe_docs_submission ON ndpe_documents(submission_id)`,
]

for (const s of stmts) {
  await client.execute(s)
  console.log('OK:', s.slice(0, 80).replace(/\n/g, ' '))
}

// ---- Seed demo PKS accounts ----
await client.execute({
  sql: `INSERT OR IGNORE INTO pks_accounts (id, name, pin) VALUES (?, ?, ?)`,
  args: ['local-1', 'PKS Demo', '1234'],
})
await client.execute({
  sql: `INSERT OR IGNORE INTO pks_accounts (id, name, pin) VALUES (?, ?, ?)`,
  args: ['local-2', 'PT Sawit Mandiri', '2345'],
})
await client.execute({
  sql: `INSERT OR IGNORE INTO pks_accounts (id, name, pin) VALUES (?, ?, ?)`,
  args: ['local-3', 'PT Permata Inti Sawit', '3456'],
})

// ---- Seed villages from public/data/villages.json ----
try {
  const villagesRaw = readFileSync('/home/z/my-project/test-ttp-main/public/data/villages.json', 'utf-8')
  const villages = JSON.parse(villagesRaw)
  console.log(`Found ${Array.isArray(villages) ? villages.length : 'non-array'} villages to seed`)
  if (Array.isArray(villages) && villages.length > 0) {
    console.log('Sample village:', JSON.stringify(villages[0]))
    let inserted = 0
    for (const v of villages) {
      const id = v.id ?? v.ID ?? inserted + 1
      const desa = v.desa ?? v.village ?? v.DESA ?? v.Village ?? ''
      const full = v.full ?? v.FULL ?? v.name ?? desa
      const msd = v.msd_status ?? v.msdStatus ?? v.MSD_STATUS ?? null
      try {
        await client.execute({
          sql: `INSERT OR REPLACE INTO villages (id, desa, full, msd_status) VALUES (?, ?, ?, ?)`,
          args: [id, desa, full, msd],
        })
        inserted++
      } catch (e) {
        // skip bad row
      }
    }
    console.log(`Inserted ${inserted} villages`)
  }
} catch (e) {
  console.log('Skip villages seed:', e.message)
}

// ---- Summary ----
for (const t of ['pks_accounts', 'ttp_reports', 'supplier_tbs', 'agen_pengumpul', 'farmer', 'villages', 'ndpe_submissions', 'ndpe_documents']) {
  try {
    const r = await client.execute(`SELECT COUNT(*) AS n FROM ${t}`)
    console.log(`${t}: ${r.rows[0].n} rows`)
  } catch (e) {
    console.log(`${t}: ERROR -> ${e.message}`)
  }
}

await client.close()
console.log('Done.')
