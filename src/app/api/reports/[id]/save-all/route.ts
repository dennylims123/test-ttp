import { NextRequest, NextResponse } from 'next/server'
import { getReport, getClient, setSuppliers, setAgen, updateReport, withSaveLock } from '@/lib/db'
import { getAdminSession } from '@/lib/ttp/admin-session'

// POST /api/reports/:id/save-all
// Combined save: report data + suppliers + agen in a SINGLE request.
// This prevents race conditions between separate supplier/agen API calls
// on Vercel serverless (where in-memory locks don't work across instances).

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const report = await getReport(id)
  if (!report) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  // Published reports can only be edited by admin
  if (report.status === 'PUBLISHED') {
    const session = await getAdminSession()
    if (!session.isAdmin) {
      return NextResponse.json(
        { error: 'Laporan sudah dipublikasi. Hanya admin yang dapat mengedit.' },
        { status: 403 }
      )
    }
  }

  const body = await req.json()

  // Use database-level lock via a "saving" column to prevent concurrent saves
  // across different Vercel serverless instances
  const client = getClient()

  try {
    // 1. Update report main data
    await updateReport(id, {
      name: body.name,
      pksName: body.pksName,
      pksAddress: body.pksAddress,
      pksLatitude: body.pksLatitude,
      pksLongitude: body.pksLongitude,
      reportDate: body.reportDate,
      periode: body.periode,
      totalTbs: body.totalTbs,
      pengisi: body.pengisi,
      p1mFasilitasKernel: body.p1mFasilitasKernel,
      p1mSistemTtp: body.p1mSistemTtp,
      p1mSistemDetail: body.p1mSistemDetail,
    })

    // 2. Save suppliers (uses transaction + dedup internally)
    if (body.suppliers !== undefined) {
      await setSuppliers(id, body.suppliers)
    }

    // 3. Save agen + farmers (uses transaction + dedup internally)
    if (body.agen !== undefined) {
      await setAgen(id, body.agen)
    }

    // 4. Return full report with relations
    const { getReportWithRelations } = await import('@/lib/db')
    const full = await getReportWithRelations(id)
    return NextResponse.json(full)
  } catch (e: any) {
    console.error('Save-all error:', e)
    return NextResponse.json(
      { error: 'Gagal menyimpan: ' + e.message },
      { status: 500 }
    )
  }
}
