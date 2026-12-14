import { NextResponse } from 'next/server'
import { getClient } from '@/lib/db'
import { getSession, requireAdmin } from '@/lib/ttp/session'

/**
 * GET /api/admin/analytics
 *
 * Admin-only. Returns analytics dashboard data for TTP reports:
 *  - KPI cards: total reports, published, draft, total volume, avg TTP%, total suppliers
 *  - Volume by PKS (horizontal bar chart)
 *  - Supplier type distribution (donut chart)
 *  - MSD distribution (stacked bar)
 *  - Recent reports list
 */
export async function GET() {
  const session = await getSession()
  if (!requireAdmin(session)) {
    return NextResponse.json({ error: 'Hanya admin yang dapat mengakses analytics' }, { status: 403 })
  }

  const client = getClient()

  // 1) Reports with their stats
  const reportsRes = await client.execute(`
    SELECT r.*,
      (SELECT COUNT(*) FROM supplier_tbs WHERE report_id = r.id) AS supplier_count,
      (SELECT COUNT(*) FROM agen_pengumpul WHERE report_id = r.id) AS agen_count,
      p.name AS pks_account_name
    FROM ttp_reports r
    LEFT JOIN pks_accounts p ON r.pks_account_id = p.id
    ORDER BY r.updated_at DESC
  `)
  const reports = reportsRes.rows.map((r) => {
    const o: any = {}
    for (const k in r) o[k] = (r as any)[k]
    return o
  })

  // 2) For each report, compute volume breakdown
  // NOTE: msd_status is now read from supplier_tbs directly (cached at save time),
  // avoiding the LEFT JOIN villages that was burning the Turso read quota.
  const reportsWithStats: any[] = []
  for (const r of reports) {
    const suppliersRes = await client.execute({
      sql: `SELECT section, jenis_pemasok, volume_tbs, sertifikasi, desa, msd_status
            FROM supplier_tbs
            WHERE report_id = ?`,
      args: [r.id],
    })
    let totalVolume = 0
    let internalVolume = 0
    let externalVolume = 0
    let traceableVolume = 0
    const supplierTypes: Record<string, number> = {}
    const msdBuckets: { msd: number; nonMsd: number; na: number } = { msd: 0, nonMsd: 0, na: 0 }

    for (const s of suppliersRes.rows) {
      const sr: any = s
      const vol = Number(sr.volume_tbs) || 0
      totalVolume += vol
      if (vol > 0) traceableVolume += vol
      if (sr.section === 'internal') internalVolume += vol
      else externalVolume += vol
      const jenis = sr.jenis_pemasok || 'Tidak Diketahui'
      supplierTypes[jenis] = (supplierTypes[jenis] || 0) + 1
      const msd = (sr.msd_status || '').toUpperCase()
      if (msd === 'MSD') msdBuckets.msd += 1
      else if (msd === 'NON-MSD' || msd === 'NON MSD') msdBuckets.nonMsd += 1
      else msdBuckets.na += 1
    }

    reportsWithStats.push({
      id: r.id,
      name: r.name,
      pksName: r.pks_name || r.pks_account_name || 'Tanpa Nama',
      pksAccountName: r.pks_account_name || null,
      status: r.status,
      publishedAt: r.published_at,
      updatedAt: r.updated_at,
      periode: r.periode,
      reportDate: r.report_date,
      supplierCount: r.supplier_count,
      agenCount: r.agen_count,
      totalVolume,
      internalVolume,
      externalVolume,
      traceableVolume,
      ttpPct: totalVolume > 0 ? traceableVolume / totalVolume : 0,
      supplierTypes,
      msd: msdBuckets,
    })
  }

  // 3) Aggregate KPIs
  const total = reportsWithStats.length
  const published = reportsWithStats.filter((r) => r.status === 'PUBLISHED').length
  const draft = total - published
  const publishedReports = reportsWithStats.filter((r) => r.status === 'PUBLISHED')
  const totalVolume = publishedReports.reduce((a, b) => a + b.totalVolume, 0)
  const totalSuppliers = reportsWithStats.reduce((a, b) => a + b.supplierCount, 0)
  const totalAgen = reportsWithStats.reduce((a, b) => a + b.agenCount, 0)
  const avgTtpPct =
    publishedReports.length > 0
      ? publishedReports.reduce((a, b) => a + b.ttpPct, 0) / publishedReports.length
      : 0

  // 4) Volume by PKS (top 10)
  const volumeByPks = [...reportsWithStats]
    .sort((a, b) => b.totalVolume - a.totalVolume)
    .slice(0, 10)
    .map((r) => ({
      pksName: r.pksName,
      volume: r.totalVolume,
      supplierCount: r.supplierCount,
      status: r.status,
    }))

  // 5) Supplier type distribution (aggregate across all reports)
  const aggregateSupplierTypes: Record<string, number> = {}
  const aggregateMsd = { msd: 0, nonMsd: 0, na: 0 }
  for (const r of reportsWithStats) {
    for (const [k, v] of Object.entries(r.supplierTypes as Record<string, number>)) {
      aggregateSupplierTypes[k] = (aggregateSupplierTypes[k] || 0) + v
    }
    aggregateMsd.msd += r.msd.msd
    aggregateMsd.nonMsd += r.msd.nonMsd
    aggregateMsd.na += r.msd.na
  }
  const supplierTypeList = Object.entries(aggregateSupplierTypes)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)

  // 6) Volume by supplier section (internal vs external)
  const internalVolume = publishedReports.reduce((a, b) => a + b.internalVolume, 0)
  const externalVolume = publishedReports.reduce((a, b) => a + b.externalVolume, 0)

  // 7) Reports published over time (last 12 months)
  const now = new Date()
  const monthsBuckets: { month: string; count: number; volume: number }[] = []
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    const label = d.toLocaleDateString('id-ID', { month: 'short', year: '2-digit' })
    monthsBuckets.push({ month: label, count: 0, volume: 0 })
  }
  for (const r of reportsWithStats) {
    const d = r.publishedAt ? new Date(r.publishedAt) : new Date(r.updatedAt)
    if (isNaN(d.getTime())) continue
    const monthDiff = (now.getFullYear() - d.getFullYear()) * 12 + (now.getMonth() - d.getMonth())
    if (monthDiff >= 0 && monthDiff < 12) {
      const idx = 11 - monthDiff
      monthsBuckets[idx].count += 1
      monthsBuckets[idx].volume += r.totalVolume
    }
  }

  return NextResponse.json({
    kpis: {
      total,
      published,
      draft,
      totalVolume,
      totalSuppliers,
      totalAgen,
      avgTtpPct,
      internalVolume,
      externalVolume,
    },
    volumeByPks,
    supplierTypeList,
    msdDistribution: aggregateMsd,
    monthlyTrend: monthsBuckets,
    reports: reportsWithStats,
  })
}
