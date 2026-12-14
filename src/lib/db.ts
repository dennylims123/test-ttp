/**
 * Database client layer for the TTP & NDPE app.
 *
 * Originally written for @libsql/client (Turso/SQLite), now backed by a
 * PostgreSQL (Neon) wrapper that preserves the same execute({sql, args}) /
 * batch() API. The wrapper auto-converts SQLite ? placeholders → $1, $2, ...
 * so the query code in this file (and all route handlers that call these
 * functions) does not need to change.
 *
 * DATABASE_URL selection:
 *   - postgres:// or postgresql:// → Neon PostgreSQL (production)
 *   - libsql:// or https://        → Turso (legacy)
 *   - file:                        → local SQLite (dev)
 *
 * All functions return plain objects (not Prisma model instances).
 */

import { getClient as getClientBase } from '@/lib/db-client'

// Re-export the underlying client type so existing code keeps type-checking.
// The wrapper's Client interface is structurally compatible with libsql's.
type Client = ReturnType<typeof getClientBase>

export function getClient(): Client {
  return getClientBase()
}

// ============= TYPES =============
export interface PksAccount {
  id: string
  name: string
  pin: string
  createdAt: string
  email?: string | null
  picName?: string | null
  phone?: string | null
  magicLinkToken?: string | null
}

export interface TtpReport {
  id: string
  name: string
  createdAt: string
  updatedAt: string
  pksAccountId: string | null
  status: 'DRAFT' | 'PUBLISHED'
  publishedAt: string | null
  pksName: string | null
  pksAddress: string | null
  pksLatitude: string | null
  pksLongitude: string | null
  reportDate: string | null
  periode: string | null
  totalTbs: number | null
  pengisi: string | null
  p1mProduksiTbsBersertifikat: number | null
  p1mKapasitasPks: number | null
  p1mProduksiCpo: number | null
  p1mFasilitasKernel: string | null
  p1mTotalTbs: number | null
  p1mTbsKebunInti: number | null
  p1mTbsPlasma: number | null
  p1mTbsMandiri: number | null
  p1mSistemTtp: string | null
  p1mNilaiTtp: number | null
  p1mSistemDetail: string | null
}

export interface SupplierTbs {
  id: string
  reportId: string
  section: 'internal' | 'external'
  no: number
  namaPemasok: string | null
  jenisPemasok: string | null
  jumlahPetani: number | null
  sertifikasi: string | null
  desa: string | null
  kecamatan: string | null
  kabupaten: string | null
  lintang: string | null
  bujur: string | null
  legalitas: string | null
  luasAreal: number | null
  petaKebun: string | null
  volumeTbs: number | null
}

export interface AgenPengumpul {
  id: string
  reportId: string
  no: number
  namaAgen: string | null
  alamat: string | null
  lintang: string | null
  bujur: string | null
  desaSumber: string | null
  volumeTbs: number | null
  linkedSupplierNo: number | null
}

export interface Farmer {
  id: string
  agenId: string
  no: number
  nama: string | null
  lintang: string | null
  bujur: string | null
  legalitas: string | null
  desa: string | null
  kecamatan: string | null
  kabupaten: string | null
  luasKebun: number | null
}

export interface Village {
  id: number
  desa: string
  full: string
  msd_status?: string  // 'MSD' | 'Non-MSD' | '#N/A'
}

// ============= HELPER =============
function rowToObj(row: Record<string, any>): any {
  const obj: any = {}
  for (const key in row) {
    obj[key] = row[key]
  }
  return obj
}

function rowsToObjects(rows: Record<string, any>[]): any[] {
  return rows.map(rowToObj)
}

// ============= VILLAGE =============
export async function searchVillages(q: string, limit: number = 30): Promise<Village[]> {
  const client = getClient()
  // Use simple LIKE with lowercase query — SQLite LIKE is case-insensitive for ASCII
  // For non-ASCII, we search both original and lowercase
  const lowerQ = q.toLowerCase()
  const result = await client.execute({
    sql: 'SELECT id, desa, full, msd_status FROM villages WHERE desa LIKE ? OR full LIKE ? OR desa LIKE ? OR full LIKE ? ORDER BY desa ASC LIMIT ?',
    args: [`%${q}%`, `%${q}%`, `%${lowerQ}%`, `%${lowerQ}%`, limit],
  })
  return rowsToObjects(result.rows) as Village[]
}

/**
 * Batch-lookup msd_status for a list of village names.
 * Returns a Map keyed by LOWERCASED desa name → msd_status.
 * Uses a single IN-clause query instead of a per-row JOIN, which cuts Turso
 * row reads by ~N× (one villages scan per call, not one per supplier row).
 */
export async function getMsdStatusBatch(desaNames: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(desaNames.map((d) => (d || '').trim().toLowerCase()).filter(Boolean))]
  const out = new Map<string, string>()
  if (unique.length === 0) return out

  const client = getClient()
  // SQLite parameter limit is typically 999; chunk to be safe.
  const CHUNK = 500
  for (let i = 0; i < unique.length; i += CHUNK) {
    const slice = unique.slice(i, i + CHUNK)
    const placeholders = slice.map(() => '?').join(',')
    const res = await client.execute({
      sql: `SELECT desa, msd_status FROM villages WHERE LOWER(desa) IN (${placeholders})`,
      args: slice,
    })
    for (const row of res.rows) {
      const desa = String((row as any).desa || '').toLowerCase()
      const msd = (row as any).msd_status || null
      if (desa) out.set(desa, msd)
    }
  }
  return out
}

// ============= REPORTS =============
export async function listReports(): Promise<any[]> {
  const client = getClient()
  const result = await client.execute(`
    SELECT r.*,
      (SELECT COUNT(*) FROM supplier_tbs WHERE report_id = r.id) as supplier_count,
      (SELECT COUNT(*) FROM agen_pengumpul WHERE report_id = r.id) as agen_count,
      p.name as pks_account_name
    FROM ttp_reports r
    LEFT JOIN pks_accounts p ON r.pks_account_id = p.id
    ORDER BY r.updated_at DESC
  `)
  return result.rows.map((row) => {
    const obj = rowToObj(row)
    return {
      ...obj,
      _count: {
        suppliers: obj.supplier_count,
        agenPengumpul: obj.agen_count,
      },
      pksAccount: obj.pks_account_name ? { name: obj.pks_account_name } : null,
    }
  })
}

export async function getReport(id: string): Promise<any | null> {
  const client = getClient()
  const result = await client.execute({
    sql: 'SELECT * FROM ttp_reports WHERE id = ?',
    args: [id],
  })
  if (result.rows.length === 0) return null
  return rowToObj(result.rows[0])
}

export async function getReportWithRelations(id: string): Promise<any | null> {
  const client = getClient()
  const report = await getReport(id)
  if (!report) return null

  const suppliers = await client.execute({
    sql: `SELECT s.*, COALESCE(s.msd_status, v.msd_status) as msdStatus
          FROM supplier_tbs s
          LEFT JOIN villages v ON (s.msd_status IS NULL AND LOWER(s.desa) = LOWER(v.desa))
          WHERE s.report_id = ?
          ORDER BY s.section ASC, s.no ASC`,
    args: [id],
  })
  const agen = await client.execute({
    sql: 'SELECT * FROM agen_pengumpul WHERE report_id = ? ORDER BY no ASC',
    args: [id],
  })

  const agenWithFarmers = await Promise.all(
    agen.rows.map(async (a) => {
      const farmers = await client.execute({
        sql: 'SELECT f.*, v.msd_status as msdStatus FROM farmer f LEFT JOIN villages v ON LOWER(f.desa) = LOWER(v.desa) WHERE f.agen_id = ? ORDER BY f.no ASC',
        args: [(a as any).id],
      })
      return { ...rowToObj(a), farmers: rowsToObjects(farmers.rows) }
    })
  )

  return {
    ...report,
    suppliers: rowsToObjects(suppliers.rows),
    agenPengumpul: agenWithFarmers,
  }
}

export async function createReport(data: any, opts: { skipFetch?: boolean } = {}): Promise<TtpReport> {
  const client = getClient()
  const id = generateCuid()
  const now = new Date().toISOString()
  await client.execute({
    sql: `INSERT INTO ttp_reports (
      id, name, created_at, updated_at, pks_account_id, status,
      pks_name, pks_address, pks_latitude, pks_longitude, report_date, periode, total_tbs, pengisi,
      p1m_produksi_tbs_bersertifikat, p1m_kapasitas_pks, p1m_produksi_cpo, p1m_fasilitas_kernel,
      p1m_total_tbs, p1m_tbs_kebun_inti, p1m_tbs_plasma, p1m_tbs_mandiri,
      p1m_sistem_ttp, p1m_nilai_ttp, p1m_sistem_detail
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      id, data.name || `Laporan TTP - ${new Date().toLocaleDateString('id-ID')}`, now, now,
      data.pksAccountId || null, data.status || 'DRAFT',
      data.pksName || null, data.pksAddress || null, data.pksLatitude || null,
      data.pksLongitude || null, data.reportDate || null, data.periode || null,
      data.totalTbs ?? null, data.pengisi || null,
      data.p1mProduksiTbsBersertifikat ?? null, data.p1mKapasitasPks ?? null,
      data.p1mProduksiCpo ?? null, data.p1mFasilitasKernel || null,
      data.p1mTotalTbs ?? null, data.p1mTbsKebunInti ?? null, data.p1mTbsPlasma ?? null,
      data.p1mTbsMandiri ?? null, data.p1mSistemTtp || null, data.p1mNilaiTtp ?? null,
      data.p1mSistemDetail || null,
    ],
  })
  // Skip the confirmation SELECT — caller only needs the id for draft saves.
  // This removes one read operation per save, which matters on Turso free tier.
  if (opts.skipFetch) {
    return { id, updatedAt: now, createdAt: now } as unknown as TtpReport
  }
  return getReport(id) as Promise<TtpReport>
}

export async function updateReport(id: string, data: any, opts: { skipFetch?: boolean } = {}): Promise<TtpReport> {
  const client = getClient()
  const now = new Date().toISOString()
  await client.execute({
    sql: `UPDATE ttp_reports SET
      name = ?, updated_at = ?,
      pks_name = ?, pks_address = ?, pks_latitude = ?, pks_longitude = ?,
      report_date = ?, periode = ?, total_tbs = ?, pengisi = ?,
      p1m_produksi_tbs_bersertifikat = ?, p1m_kapasitas_pks = ?, p1m_produksi_cpo = ?,
      p1m_fasilitas_kernel = ?, p1m_total_tbs = ?, p1m_tbs_kebun_inti = ?,
      p1m_tbs_plasma = ?, p1m_tbs_mandiri = ?, p1m_sistem_ttp = ?,
      p1m_nilai_ttp = ?, p1m_sistem_detail = ?
    WHERE id = ?`,
    args: [
      data.name, now,
      data.pksName ?? null, data.pksAddress ?? null, data.pksLatitude ?? null,
      data.pksLongitude ?? null, data.reportDate ?? null, data.periode ?? null,
      data.totalTbs ?? null, data.pengisi ?? null,
      data.p1mProduksiTbsBersertifikat ?? null, data.p1mKapasitasPks ?? null,
      data.p1mProduksiCpo ?? null, data.p1mFasilitasKernel ?? null,
      data.p1mTotalTbs ?? null, data.p1mTbsKebunInti ?? null, data.p1mTbsPlasma ?? null,
      data.p1mTbsMandiri ?? null, data.p1mSistemTtp ?? null, data.p1mNilaiTtp ?? null,
      data.p1mSistemDetail ?? null,
      id,
    ],
  })
  // Skip the confirmation SELECT on draft saves — saves 1 read per save.
  if (opts.skipFetch) {
    return { id, updatedAt: now } as unknown as TtpReport
  }
  return getReport(id) as Promise<TtpReport>
}

export async function deleteReport(id: string): Promise<void> {
  const client = getClient()
  await client.execute({ sql: 'DELETE FROM ttp_reports WHERE id = ?', args: [id] })
}

export async function publishReport(id: string): Promise<void> {
  const client = getClient()
  await client.execute({
    sql: "UPDATE ttp_reports SET status = 'PUBLISHED', published_at = ?, updated_at = ? WHERE id = ?",
    args: [new Date().toISOString(), new Date().toISOString(), id],
  })
}

export async function unpublishReport(id: string): Promise<void> {
  const client = getClient()
  await client.execute({
    sql: "UPDATE ttp_reports SET status = 'DRAFT', published_at = NULL, updated_at = ? WHERE id = ?",
    args: [new Date().toISOString(), id],
  })
}

// ============= SUPPLIERS =============
export async function getSuppliers(reportId: string): Promise<SupplierTbs[]> {
  const client = getClient()
  // Read msd_status directly from supplier_tbs (cached at save time).
  // Fallback to villages JOIN only for rows saved before the cache column was populated.
  const result = await client.execute({
    sql: `SELECT s.*, COALESCE(s.msd_status, v.msd_status) as msdStatus
          FROM supplier_tbs s
          LEFT JOIN villages v ON (s.msd_status IS NULL AND LOWER(s.desa) = LOWER(v.desa))
          WHERE s.report_id = ?
          ORDER BY s.section ASC, s.no ASC`,
    args: [reportId],
  })
  return rowsToObjects(result.rows) as SupplierTbs[]
}

export async function setSuppliers(
  reportId: string,
  suppliers: any[],
  opts: { skipFetch?: boolean } = {}
): Promise<SupplierTbs[]> {
  const client = getClient()
  await client.execute({ sql: 'DELETE FROM supplier_tbs WHERE report_id = ?', args: [reportId] })

  // Deduplicate by (section + no) to prevent duplicates from race conditions
  const seen = new Set<string>()
  const deduped = suppliers.filter((s) => {
    const key = `${s.section}-${s.no}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })

  // Batch-resolve msd_status from villages ONCE (not per-row JOIN).
  // This is the main Turso read-quota fix: previously each save triggered
  // N row reads against villages at read time; now it's one batched IN() lookup.
  const desaNames = deduped.map((s) => s.desa).filter(Boolean)
  const msdMap = await getMsdStatusBatch(desaNames)

  for (const [idx, s] of deduped.entries()) {
    const id = generateCuid()
    const cachedMsd = s.desa ? msdMap.get(String(s.desa).trim().toLowerCase()) ?? null : null
    await client.execute({
      sql: `INSERT INTO supplier_tbs (
        id, report_id, section, no, nama_pemasok, jenis_pemasok, jumlah_petani,
        sertifikasi, desa, kecamatan, kabupaten, lintang, bujur, legalitas,
        luas_areal, peta_kebun, volume_tbs, msd_status, shp_link
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        id, reportId, s.section, s.no ?? idx + 1, s.namaPemasok || null,
        s.jenisPemasok || null, s.jumlahPetani ?? null, s.sertifikasi || null,
        s.desa || null, s.kecamatan || null, s.kabupaten || null,
        s.lintang || null, s.bujur || null, s.legalitas || null,
        s.luasAreal ?? null, s.petaKebun || null, s.volumeTbs ?? null,
        cachedMsd, s.shpLink || null,
      ],
    })
  }
  // Skip the confirmation SELECT on draft saves — saves one read per save.
  if (opts.skipFetch) return [] as SupplierTbs[]
  return getSuppliers(reportId)
}

// ============= AGEN & FARMERS =============
export async function getAgenWithFarmers(reportId: string): Promise<any[]> {
  const client = getClient()
  const agen = await client.execute({
    sql: 'SELECT * FROM agen_pengumpul WHERE report_id = ? ORDER BY no ASC',
    args: [reportId],
  })
  return Promise.all(
    agen.rows.map(async (a) => {
      const farmers = await client.execute({
        sql: 'SELECT f.*, v.msd_status as msdStatus FROM farmer f LEFT JOIN villages v ON LOWER(f.desa) = LOWER(v.desa) WHERE f.agen_id = ? ORDER BY f.no ASC',
        args: [(a as any).id],
      })
      return { ...rowToObj(a), farmers: rowsToObjects(farmers.rows) }
    })
  )
}

export async function setAgen(
  reportId: string,
  agenList: any[],
  opts: { skipFetch?: boolean } = {}
): Promise<any[]> {
  const client = getClient()
  // Delete existing (cascade will delete farmers too — but libsql doesn't enforce FK cascade by default)
  const existingAgen = await client.execute({
    sql: 'SELECT id FROM agen_pengumpul WHERE report_id = ?',
    args: [reportId],
  })
  for (const a of existingAgen.rows) {
    await client.execute({ sql: 'DELETE FROM farmer WHERE agen_id = ?', args: [(a as any).id] })
  }
  await client.execute({ sql: 'DELETE FROM agen_pengumpul WHERE report_id = ?', args: [reportId] })

  for (const [idx, a] of agenList.entries()) {
    const agenId = generateCuid()
    await client.execute({
      sql: `INSERT INTO agen_pengumpul (
        id, report_id, no, nama_agen, alamat, lintang, bujur, desa_sumber,
        volume_tbs, linked_supplier_no
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        agenId, reportId, a.no ?? idx + 1, a.namaAgen || null, a.alamat || null,
        a.lintang || null, a.bujur || null, a.desaSumber || null,
        a.volumeTbs ?? null, a.linkedSupplierNo ?? null,
      ],
    })
    const farmers = a.farmers || []
    for (const [fIdx, f] of farmers.entries()) {
      const farmerId = generateCuid()
      await client.execute({
        sql: `INSERT INTO farmer (
          id, agen_id, no, nama, lintang, bujur, legalitas, desa, kecamatan, kabupaten, luas_kebun
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          farmerId, agenId, f.no ?? fIdx + 1, f.nama || null,
          f.lintang || null, f.bujur || null, f.legalitas || null,
          f.desa || null, f.kecamatan || null, f.kabupaten || null,
          f.luasKebun ?? null,
        ],
      })
    }
  }
  // Skip the confirmation SELECT on draft saves — saves a Turso read per save.
  if (opts.skipFetch) return []
  return getAgenWithFarmers(reportId)
}

// ============= ADMIN STATS =============
export async function getAdminReportsWithStats(filter?: {
  status?: string
  q?: string
}): Promise<any[]> {
  const client = getClient()
  let sql = `
    SELECT r.*,
      (SELECT COUNT(*) FROM supplier_tbs WHERE report_id = r.id) as supplier_count,
      (SELECT COUNT(*) FROM agen_pengumpul WHERE report_id = r.id) as agen_count,
      p.name as pks_account_name
    FROM ttp_reports r
    LEFT JOIN pks_accounts p ON r.pks_account_id = p.id
  `
  const args: any[] = []
  const conditions: string[] = []
  if (filter?.status) {
    conditions.push('r.status = ?')
    args.push(filter.status)
  }
  if (filter?.q) {
    conditions.push('(r.name LIKE ? OR r.pks_name LIKE ? OR p.name LIKE ?)')
    args.push(`%${filter.q}%`, `%${filter.q}%`, `%${filter.q}%`)
  }
  if (conditions.length > 0) {
    sql += ' WHERE ' + conditions.join(' AND ')
  }
  sql += ' ORDER BY r.updated_at DESC'

  const result = await client.execute({ sql, args })
  const reports: any[] = []
  for (const row of result.rows) {
    const obj = rowToObj(row)
    // Get supplier stats
    const suppliers = await client.execute({
      sql: 'SELECT section, volume_tbs, sertifikasi FROM supplier_tbs WHERE report_id = ?',
      args: [obj.id],
    })
    let totalVolume = 0
    let traceableVolume = 0
    let internalVolume = 0
    let externalVolume = 0
    for (const s of suppliers.rows) {
      const vol = (s as any).volume_tbs || 0
      totalVolume += vol
      // All registered suppliers with volume > 0 are traceable
      if (vol > 0) traceableVolume += vol
      if ((s as any).section === 'internal') internalVolume += vol
      else externalVolume += vol
    }
    reports.push({
      ...obj,
      pksAccount: obj.pks_account_name ? { name: obj.pks_account_name } : null,
      stats: {
        totalVolume,
        internalVolume,
        externalVolume,
        ttpPct: totalVolume > 0 ? traceableVolume / totalVolume : 0,
        supplierCount: obj.supplier_count,
        agenCount: obj.agen_count,
      },
    })
  }
  return reports
}

// ============= PKS ACCOUNTS =============
export async function findPksByName(name: string): Promise<PksAccount | null> {
  const client = getClient()
  const result = await client.execute({
    sql: 'SELECT * FROM pks_accounts WHERE LOWER(name) = LOWER(?) LIMIT 1',
    args: [name.trim()],
  })
  if (result.rows.length === 0) return null
  return rowToObj(result.rows[0]) as PksAccount
}

export async function findPksByPin(pin: string): Promise<PksAccount | null> {
  const client = getClient()
  const result = await client.execute({
    sql: 'SELECT * FROM pks_accounts WHERE pin = ? LIMIT 1',
    args: [pin.trim()],
  })
  if (result.rows.length === 0) return null
  return rowToObj(result.rows[0]) as PksAccount
}

export async function findPksById(id: string): Promise<PksAccount | null> {
  const client = getClient()
  const result = await client.execute({
    sql: 'SELECT * FROM pks_accounts WHERE id = ? LIMIT 1',
    args: [id],
  })
  if (result.rows.length === 0) return null
  return rowToObj(result.rows[0]) as PksAccount
}

// ============= PKS ACCOUNTS — EMAIL / OTP / MAGIC LINK =============
export async function findPksByEmail(email: string): Promise<PksAccount | null> {
  const client = getClient()
  const result = await client.execute({
    sql: 'SELECT * FROM pks_accounts WHERE LOWER(email) = LOWER(?) LIMIT 1',
    args: [email.trim()],
  })
  if (result.rows.length === 0) return null
  return rowToObj(result.rows[0]) as PksAccount
}

export async function findPksByMagicToken(token: string): Promise<PksAccount | null> {
  const client = getClient()
  const result = await client.execute({
    sql: 'SELECT * FROM pks_accounts WHERE magic_link_token = ? LIMIT 1',
    args: [token.trim()],
  })
  if (result.rows.length === 0) return null
  return rowToObj(result.rows[0]) as PksAccount
}

export async function listPksAccountsWithAccess(): Promise<any[]> {
  const client = getClient()
  const result = await client.execute(`
    SELECT id, name, email, pic_name, phone, magic_link_token, created_at
    FROM pks_accounts
    ORDER BY name ASC
  `)
  return result.rows.map(rowToObj)
}

export async function regenerateMagicLink(id: string): Promise<string> {
  const client = getClient()
  const token = randomHexToken(16)
  await client.execute({
    sql: 'UPDATE pks_accounts SET magic_link_token = ? WHERE id = ?',
    args: [token, id],
  })
  return token
}

export async function updatePksContact(id: string, data: { email?: string; picName?: string; phone?: string }): Promise<void> {
  const client = getClient()
  const sets: string[] = []
  const args: any[] = []
  if (data.email !== undefined) {
    sets.push('email = ?')
    args.push(data.email.trim() || null)
  }
  if (data.picName !== undefined) {
    sets.push('pic_name = ?')
    args.push(data.picName?.trim() || null)
  }
  if (data.phone !== undefined) {
    sets.push('phone = ?')
    args.push(data.phone?.trim() || null)
  }
  if (sets.length === 0) return
  args.push(id)
  await client.execute({ sql: `UPDATE pks_accounts SET ${sets.join(', ')} WHERE id = ?`, args })
}

// ============= OTP =============
export interface PksOtp {
  id: string
  pksAccountId: string
  email: string
  code: string
  expiresAt: string
  used: number
  createdAt: string
}

const OTP_TTL_MINUTES = 10

export async function createOtp(pksAccountId: string, email: string): Promise<PksOtp> {
  const client = getClient()
  const id = generateCuid()
  const code = String(Math.floor(100000 + Math.random() * 900000))
  const now = new Date()
  const expiresAt = new Date(now.getTime() + OTP_TTL_MINUTES * 60 * 1000).toISOString()
  await client.execute({
    sql: `INSERT INTO pks_otp (id, pks_account_id, email, code, expires_at, used, created_at)
          VALUES (?, ?, ?, ?, ?, 0, ?)`,
    args: [id, pksAccountId, email.toLowerCase(), code, expiresAt, now.toISOString()],
  })
  return {
    id,
    pksAccountId,
    email: email.toLowerCase(),
    code,
    expiresAt,
    used: 0,
    createdAt: now.toISOString(),
  }
}

export async function verifyOtp(email: string, code: string): Promise<PksAccount | null> {
  const client = getClient()
  // Find the most recent unused, unexpired OTP for this email
  const result = await client.execute({
    sql: `SELECT * FROM pks_otp
          WHERE LOWER(email) = LOWER(?) AND code = ? AND used = 0 AND expires_at > ?
          ORDER BY created_at DESC LIMIT 1`,
    args: [email.trim(), code.trim(), new Date().toISOString()],
  })
  if (result.rows.length === 0) return null
  const otp = rowToObj(result.rows[0])
  // Mark as used
  await client.execute({ sql: 'UPDATE pks_otp SET used = 1 WHERE id = ?', args: [otp.id] })
  // Return the PKS account (handle both snake_case from libsql)
  const pksId = otp.pks_account_id ?? otp.pksAccountId
  if (!pksId) return null
  return findPksById(pksId)
}

export async function listActiveOtps(): Promise<any[]> {
  const client = getClient()
  const result = await client.execute({
    sql: `SELECT o.*, p.name AS pks_name
          FROM pks_otp o
          LEFT JOIN pks_accounts p ON o.pks_account_id = p.id
          WHERE o.used = 0 AND o.expires_at > ?
          ORDER BY o.created_at DESC
          LIMIT 20`,
    args: [new Date().toISOString()],
  })
  return result.rows.map(rowToObj)
}

// ============= UTIL =============
function randomHexToken(bytes: number): string {
  let s = ''
  const chars = '0123456789abcdef'
  for (let i = 0; i < bytes * 2; i++) {
    s += chars[Math.floor(Math.random() * chars.length)]
  }
  return s
}

function generateCuid(): string {
  // Simple CUID-like ID generator (no dependency needed)
  const timestamp = Date.now().toString(36)
  const random = Math.random().toString(36).slice(2, 10)
  const counter = Math.random().toString(36).slice(2, 6)
  return `c${timestamp}${random}${counter}`.slice(0, 24)
}

// Keep the `db` export for backward compatibility (not used anymore)
export const db = {
  // Marker to indicate this is the new direct client, not Prisma
  _isDirectClient: true,
}
