import { NextResponse } from 'next/server'
import { getClient } from '@/lib/db'

// POST /api/admin/migrate-ndpe — creates ndpe_submissions and ndpe_documents tables.
// TEMPORARILY PUBLIC for one-time migration — hit this once after deploy, then
// consider removing or protecting this route.

export const runtime = 'nodejs'

const NDPE_TEXT_COLUMNS = [
  'q01_email', 'q02_namaPerusahaan', 'q03_groupPerusahaan', 'q04_kapasitasPKS', 'q05_koordinatPKS',
  'q06_jumlahTBS', 'q07_produksiCPO', 'q08_produksiPK', 'q09_namaPengisi', 'q10_emailAktif', 'q11_nomorTelepon',
  'q12_kebijakanSustainability', 'q14_kodeEtikPermata', 'q16_kebijakanNDPE', 'q18_sosialisasiNDPE', 'q20_kunjunganAudit',
  'q22_kebijakanLingkungan', 'q24_cakupanLingkungan', 'q25_kebunInti',
  'q26_tahunTanam', 'q28_penilaianHCVHCS', 'q30_sistemPemantauan', 'q31_soilAssessment', 'q32_lahanGambut', 'q33_bmpGambut',
  'q34_kebijakanSosial', 'q36_kebijakanEtik', 'q38_sosialisasiSosial', 'q40_cakupanSosial', 'q41_permasalahanSosial', 'q42_programCSR',
  'q44_sistemTraceability', 'q45_tingkatTraceability', 'q46_shpFilePolygon',
  'q48_rencanaAksiNDPE', 'q50_dueDiligence', 'q51_cakupanNDPE', 'q52_laranganNKT',
  'q53_sertifikasi', 'q53_sertifikasiLainnya',
]

export async function POST() {
  const client = getClient()
  const results: string[] = []

  try {
    const submissionCols = [
      'id TEXT PRIMARY KEY',
      "created_at TEXT DEFAULT (datetime('now'))",
      "updated_at TEXT DEFAULT (datetime('now'))",
      "status TEXT DEFAULT 'DRAFT'",
      "form_version TEXT DEFAULT '1.0-nextjs'",
      'submitted_at TEXT',
      ...NDPE_TEXT_COLUMNS.map((c) => `${c} TEXT`),
    ]
    await client.execute(`CREATE TABLE IF NOT EXISTS ndpe_submissions (${submissionCols.join(', ')})`)
    results.push('ndpe_submissions ready')

    await client.execute(`CREATE TABLE IF NOT EXISTS ndpe_documents (
      id TEXT PRIMARY KEY,
      submission_id TEXT NOT NULL,
      ref TEXT NOT NULL,
      file_name TEXT,
      url TEXT,
      size INTEGER,
      created_at TEXT DEFAULT (datetime('now'))
    )`)
    results.push('ndpe_documents ready')

    await client.execute('CREATE INDEX IF NOT EXISTS idx_ndpe_documents_submission ON ndpe_documents(submission_id)')
    results.push('index ready')

    return NextResponse.json({ success: true, results })
  } catch (e: any) {
    return NextResponse.json({ success: false, error: e.message, results }, { status: 500 })
  }
}

export async function GET() {
  return POST()
}
