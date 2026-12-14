import { NextResponse } from 'next/server'
import { getClient } from '@/lib/db'
import { getSession, requireAdmin } from '@/lib/ttp/session'
import { NDPE_SECTIONS, NDPE_CHECKBOX_FIELDS } from '@/lib/ndpe/schema'

/**
 * GET /api/ndpe/analytics
 *
 * Admin-only. Returns analytics dashboard data for NDPE submissions:
 *  - KPI cards: total, complete, draft, avg score, high risk count, total docs
 *  - Supplier score comparison (horizontal bar chart data)
 *  - Section completion distribution
 *
 * Score = (filled sections / total sections) * 100, where a section counts as
 * "filled" when at least one of its data fields is non-null.
 *
 * Risk:
 *   - Rendah (≥80%)
 *   - Sedang (55–79%)
 *   - Tinggi (<55%)
 */
export async function GET() {
  const session = await getSession()
  if (!requireAdmin(session)) {
    return NextResponse.json({ error: 'Hanya admin yang dapat mengakses analytics' }, { status: 403 })
  }

  const client = getClient()

  // 1) Get all submissions with their data fields + doc counts
  const subsRes = await client.execute(`
    SELECT s.*,
      (SELECT COUNT(*) FROM ndpe_documents WHERE submission_id = s.id) AS document_count
    FROM ndpe_submissions s
    ORDER BY s.updated_at DESC
  `)

  const submissions = subsRes.rows.map((r) => {
    const obj: any = {}
    for (const k in r) obj[k] = (r as any)[k]
    return obj
  })

  // 2) Compute score + risk for each submission
  const totalSections = NDPE_SECTIONS.length // 8 sections (0..7)
  const supplierRows = submissions.map((s: any) => {
    // Count how many sections have at least one non-null data field
    let filledSections = 0
    const sectionCompletion: { sectionId: number; sectionTitle: string; filled: boolean }[] = []
    for (const section of NDPE_SECTIONS) {
      const dataFields = section.fields.filter((f) => f.type !== 'evidence-only')
      const isFilled = dataFields.some((f) => {
        const v = s[f.name]
        if (v === null || v === undefined || v === '') return false
        if (NDPE_CHECKBOX_FIELDS.includes(f.name)) {
          // stored as JSON string array
          try {
            const arr = typeof v === 'string' ? JSON.parse(v) : v
            return Array.isArray(arr) && arr.length > 0
          } catch {
            return false
          }
        }
        return true
      })
      if (isFilled) filledSections++
      sectionCompletion.push({
        sectionId: section.id,
        sectionTitle: section.title,
        filled: isFilled,
      })
    }
    const score = Math.round((filledSections / totalSections) * 100)
    let risk: 'rendah' | 'sedang' | 'tinggi' = 'tinggi'
    if (score >= 80) risk = 'rendah'
    else if (score >= 55) risk = 'sedang'

    return {
      id: s.id,
      status: s.status, // DRAFT | SUBMITTED
      submittedAt: s.submitted_at,
      updatedAt: s.updated_at,
      // Section 0 fields used for display
      companyName: s.q02_namaPerusahaan || null,
      group: s.q03_groupPerusahaan || null,
      capacity: s.q04_kapasitasPKS || null,
      // scores
      score,
      risk,
      filledSections,
      totalSections,
      sectionCompletion,
      documentCount: s.document_count || 0,
    }
  })

  // 3) Compute KPIs
  const total = supplierRows.length
  const submitted = supplierRows.filter((r) => r.status === 'SUBMITTED').length
  const draft = total - submitted
  const scored = supplierRows.filter((r) => r.filledSections >= 2 && r.companyName)
  const avgScore = scored.length > 0 ? Math.round(scored.reduce((a, b) => a + b.score, 0) / scored.length) : 0
  const highRisk = supplierRows.filter((r) => r.risk === 'tinggi').length
  const mediumRisk = supplierRows.filter((r) => r.risk === 'sedang').length
  const lowRisk = supplierRows.filter((r) => r.risk === 'rendah').length
  const totalDocs = supplierRows.reduce((a, b) => a + b.documentCount, 0)

  // 4) Section completion distribution (how many submissions filled each section)
  const sectionStats = NDPE_SECTIONS.map((section) => {
    const filledCount = supplierRows.filter((r) =>
      r.sectionCompletion.find((sc) => sc.sectionId === section.id)?.filled
    ).length
    return {
      sectionId: section.id,
      sectionTitle: section.title,
      icon: section.icon,
      filledCount,
      totalCount: total,
      pct: total > 0 ? Math.round((filledCount / total) * 100) : 0,
    }
  })

  return NextResponse.json({
    kpis: {
      total,
      submitted,
      draft,
      avgScore,
      highRisk,
      mediumRisk,
      lowRisk,
      totalDocs,
      scoredCount: scored.length,
    },
    suppliers: supplierRows,
    sectionStats,
    scoredSuppliers: scored, // for bar chart (only those with ≥2 sections + name)
  })
}
