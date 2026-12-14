import { NextRequest, NextResponse } from 'next/server'
import { getClient } from '@/lib/db'
import { getSession, requireAdmin } from '@/lib/ttp/session'
import { NDPE_SECTIONS, NDPE_CHECKBOX_FIELDS } from '@/lib/ndpe/schema'
import { exportNdpeSubmissionToExcel } from '@/lib/ndpe/export'

/**
 * GET /api/ndpe/[id]/export
 *
 * Admin-only. Exports a single NDPE submission to a .xlsx workbook with 3 sheets:
 *  1. Ringkasan — metadata + score + section completion
 *  2. Kuesioner — full Q&A list
 *  3. Dokumen  — list of uploaded evidence files
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession()
  if (!requireAdmin(session)) {
    return NextResponse.json({ error: 'Hanya admin yang dapat mengekspor' }, { status: 403 })
  }

  const { id } = await params
  const client = getClient()

  // Fetch submission
  const subRes = await client.execute({
    sql: 'SELECT * FROM ndpe_submissions WHERE id = ?',
    args: [id],
  })
  if (subRes.rows.length === 0) {
    return NextResponse.json({ error: 'Submission tidak ditemukan' }, { status: 404 })
  }
  const submission: any = {}
  for (const k in subRes.rows[0]) submission[k] = (subRes.rows[0] as any)[k]

  // Fetch documents
  const docRes = await client.execute({
    sql: 'SELECT * FROM ndpe_documents WHERE submission_id = ? ORDER BY created_at ASC',
    args: [id],
  })
  const documents = docRes.rows.map((r) => {
    const o: any = {}
    for (const k in r) o[k] = (r as any)[k]
    return o
  })

  // Compute score + section completion
  const totalSections = NDPE_SECTIONS.length
  let filledSections = 0
  const sectionCompletion: { sectionId: number; sectionTitle: string; filled: boolean }[] = []
  for (const section of NDPE_SECTIONS) {
    const dataFields = section.fields.filter((f) => f.type !== 'evidence-only')
    const isFilled = dataFields.some((f) => {
      const v = submission[f.name]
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

  const buf = await exportNdpeSubmissionToExcel(submission, documents, {
    score,
    risk,
    filledSections,
    totalSections,
    sectionCompletion,
  })

  const company = submission.q02_namaPerusahaan || 'submission'
  const safeCompany = String(company).replace(/[^\w-]+/g, '_').slice(0, 40)
  const filename = `NDPE_${safeCompany}_${id.slice(-8)}.xlsx`
  return new NextResponse(buf as any, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  })
}
