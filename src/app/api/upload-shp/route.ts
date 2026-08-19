import { NextRequest, NextResponse } from 'next/server'

// POST /api/upload-shp — uploads a .zip file to Vercel Blob Storage
// Uses dynamic import to avoid build-time errors when BLOB token isn't set.
// Reads BLOB token from either:
//   - BLOB_READ_WRITE_TOKEN (default, no prefix)
//   - SHP_BLOB_READ_WRITE_TOKEN (when prefix 'SHP' was used during Blob Store connection)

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

    // Validate file type — must be .zip
    if (!file.name.toLowerCase().endsWith('.zip'))
      return NextResponse.json({ error: 'File harus berformat .zip' }, { status: 400 })

    // Validate file size — max 50MB
    if (file.size > 50 * 1024 * 1024)
      return NextResponse.json({ error: `Ukuran maksimal 50MB (file: ${(file.size / 1024 / 1024).toFixed(1)}MB)` }, { status: 400 })

    // Resolve blob token — support both prefixed (SHP_) and default (no prefix)
    const blobToken = process.env.SHP_BLOB_READ_WRITE_TOKEN || process.env.BLOB_READ_WRITE_TOKEN
    if (!blobToken)
      return NextResponse.json(
        { error: 'Server belum dikonfigurasi untuk upload (BLOB_READ_WRITE_TOKEN atau SHP_BLOB_READ_WRITE_TOKEN missing)' },
        { status: 500 }
      )

    // Dynamic import to avoid build-time errors
    const { put } = await import('@vercel/blob')
    const blobPath = `shp/${reportId}/supplier-${supplierNo}/${file.name}`
    const blob = await put(blobPath, file, {
      access: 'public',
      addRandomSuffix: true,
      contentType: 'application/zip',
      token: blobToken,
    })

    return NextResponse.json({ url: blob.url, fileName: file.name, size: file.size })
  } catch (e: any) {
    console.error('Upload SHP error:', e)
    return NextResponse.json({ error: 'Gagal upload: ' + e.message }, { status: 500 })
  }
}
