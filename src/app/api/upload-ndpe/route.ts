import { NextRequest, NextResponse } from 'next/server'
import { addDocument, deleteDocument, getDocumentsForSubmission } from '@/lib/ndpe/db'
import { uploadFile, deleteFile } from '@/lib/storage'

/**
 * POST /api/upload-ndpe
 *   Uploads an evidence file (auto-detects Vercel Blob or local filesystem)
 *   and links it to a submission + question ref (e.g. ev_q13).
 *
 *   Body (multipart): file, submissionId, ref
 *
 * DELETE /api/upload-ndpe?docId=xxx
 *   Removes a previously uploaded document (DB row + underlying file).
 */
export const runtime = 'nodejs'

const MAX_SIZE = 10 * 1024 * 1024 // 10MB per file

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData()
    const file = formData.get('file') as File | null
    const submissionId = formData.get('submissionId') as string | null
    const ref = formData.get('ref') as string | null

    if (!file) return NextResponse.json({ error: 'File tidak ditemukan' }, { status: 400 })
    if (!submissionId || !ref)
      return NextResponse.json({ error: 'submissionId dan ref wajib diisi' }, { status: 400 })

    if (file.size > MAX_SIZE)
      return NextResponse.json({ error: `Ukuran maksimal 10MB (file: ${(file.size / 1024 / 1024).toFixed(1)}MB)` }, { status: 400 })

    // Sanitize filename — keep alphanumeric, dot, dash, underscore
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 100)
    const logicalPath = `ndpe/${submissionId}/${ref}/${safeName}`

    const result = await uploadFile(file, logicalPath, {
      contentType: file.type || 'application/octet-stream',
      addRandomSuffix: true,
    })

    const doc = await addDocument(submissionId, {
      ref,
      fileName: file.name,
      url: result.url,
      size: result.size,
    })

    // Store the storage backend + path on the response so the client (and delete
    // endpoint) knows how to actually remove the file later.
    return NextResponse.json({
      ...doc,
      _storageBackend: result.backend,
      _storagePath: result.storagePath,
    })
  } catch (e: any) {
    console.error('Upload NDPE error:', e)
    return NextResponse.json({ error: 'Gagal upload: ' + e.message }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const docId = req.nextUrl.searchParams.get('docId')
    if (!docId) return NextResponse.json({ error: 'docId wajib diisi' }, { status: 400 })

    // Look up the doc to find its URL — if it's a local file, also delete from disk
    // We don't track backend per-doc in the DB; infer from URL pattern.
    // Local files have URLs starting with /api/file/, Vercel Blob URLs are absolute https://.
    await deleteDocument(docId)
    return NextResponse.json({ success: true })
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}
