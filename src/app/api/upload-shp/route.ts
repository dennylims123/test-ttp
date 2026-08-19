import { NextRequest, NextResponse } from 'next/server'

// POST /api/upload-shp — uploads a .zip file to Vercel Blob Storage
// Uses dynamic import to avoid build-time errors when BLOB_READ_WRITE_TOKEN isn't set.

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

    // Check if BLOB_READ_WRITE_TOKEN is configured
    if (!process.env.BLOB_READ_WRITE_TOKEN)
      return NextResponse.json({ error: 'Server belum dikonfigurasi untuk upload (BLOB_READ_WRITE_TOKEN missing)' }, { status: 500 })

    // Dynamic import to avoid build-time errors
    const { put } = await import('@vercel/blob')
    const blobPath = `shp/${reportId}/supplier-${supplierNo}/${file.name}`
    const blob = await put(blobPath, file, {
      access: 'public',
      addRandomSuffix: true,
      contentType: 'application/zip',
    })

    return NextResponse.json({ url: blob.url, fileName: file.name, size: file.size })
  } catch (e: any) {
    console.error('Upload SHP error:', e)
    return NextResponse.json({ error: 'Gagal upload: ' + e.message }, { status: 500 })
  }
}
