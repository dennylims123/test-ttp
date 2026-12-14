import { NextResponse } from 'next/server'
import { getClient } from '@/lib/db'
import { getSession, requireAdmin } from '@/lib/ttp/session'
import { NDPE_SECTIONS, NDPE_CHECKBOX_FIELDS } from '@/lib/ndpe/schema'
import { exportAllNdpeSubmissionsToExcel } from '@/lib/ndpe/export'

/**
 * GET /api/ndpe/export-all
 *
 * Admin-only. Exports all NDPE submissions to a single .xlsx workbook
 * with one row per submission (score, risk, status, etc.).
 */
export async function GET() {
  const session = await getSession()
  if (!requireAdmin(session)) {
    return NextResponse.json({ error: 'Hanya admin yang dapat mengekspor' }, { status: 403 })
  }

  const client = getClient()
  const subsRes = await client.execute(`
    SELECT s.*,
      (SELECT COUNT(*) FROM ndpe_documents WHERE submission_id = s.id) AS document_count
    FROM ndpe_submissions s
    ORDER BY s.updated_at DESC
  `)
  const submissions = subsRes.rows.map((r) => {
    const o: any = {}
    for (const k in r) o[k] = (r as any)[k]
    return o
  })

  // Compute score + risk for each
  const totalSections = NDPE_SECTIONS.length
  const rows = submissions.map((s: any) => {
    let filledSections = 0
    for (const section of NDPE_SECTIONS) {
      const dataFields = section.fields.filter((f) => f.type !== 'evidence-only')
      const isFilled = dataFields.some((f) => {
        const v = s[f.name]
        if (v === null || v === undefined || v === '') return false
        if (NDPE_CHECKBOX_FIELDS.includes(f.name)) {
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
    }
    const score = Math.round((filledSections / totalSections) * 100)
    let risk: 'rendah' | 'sedang' | 'tinggi' = 'tinggi'
    if (score >= 80) risk = 'rendah'
    else if (score >= 55) risk = 'sedang'
    return {
      id: s.id,
      status: s.status,
      submittedAt: s.submitted_at,
      updatedAt: s.updated_at,
      companyName: s.q02_namaPerusahaan || null,
      group: s.q03_groupPerusahaan || null,
      capacity: s.q04_kapasitasPKS || null,
      score,
      risk,
      filledSections,
      totalSections,
      documentCount: s.document_count || 0,
    }
  })

  const buf = await exportAllNdpeSubmissionsToExcel(rows)
  const dateStr = new Date().toISOString().slice(0, 10)
  const filename = `NDPE_All_Submissions_${dateStr}.xlsx`
  return new NextResponse(buf as any, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  })
}
