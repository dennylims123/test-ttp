import { NextRequest, NextResponse } from 'next/server'
import { uploadFile } from '@/lib/storage'

/**
 * POST /api/upload-shp
 *   Uploads a .zip file (SHP shapefile bundle) to storage.
 *   Auto-detects Vercel Blob (production) or local filesystem (demo).
 *
 *   Body (multipart): file, reportId, supplierNo
 */
export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData()
    const file = formData.get('file') as File | null
    const reportId = formData.get('reportId') as string | null
    const supplierNo = formData.get('supplierNo') as string | null

    if (!file) return NextResponse.json({ error: 'File tidak ditemukan' }, { status: 400 })
    if (!reportId || !supplierNo)
      return NextResponse.json({ error: 'reportId dan supplierNo wajib diisi' }, { status: 400 })

    if (!file.name.toLowerCase().endsWith('.zip'))
      return NextResponse.json({ error: 'File harus berformat .zip' }, { status: 400 })

    if (file.size > 50 * 1024 * 1024)
      return NextResponse.json({ error: `Ukuran maksimal 50MB (file: ${(file.size / 1024 / 1024).toFixed(1)}MB)` }, { status: 400 })

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 100)
    const logicalPath = `shp/${reportId}/supplier-${supplierNo}/${safeName}`

    const result = await uploadFile(file, logicalPath, {
      contentType: 'application/zip',
      addRandomSuffix: true,
    })

    return NextResponse.json({
      url: result.url,
      fileName: file.name,
      size: result.size,
      backend: result.backend,
    })
  } catch (e: any) {
    console.error('Upload SHP error:', e)
    return NextResponse.json({ error: 'Gagal upload: ' + e.message }, { status: 500 })
  }
}
