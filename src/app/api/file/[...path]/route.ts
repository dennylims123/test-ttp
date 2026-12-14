import { NextRequest, NextResponse } from 'next/server'
import { readLocalFile } from '@/lib/storage'

/**
 * GET /api/file/<path>
 *
 * Serves files from the local uploads/ directory.
 * Only used when Vercel Blob is NOT configured (demo mode).
 * In production with BLOB_READ_WRITE_TOKEN set, files are served directly
 * from Vercel Blob CDN URLs — this route is unused.
 *
 * Supports path traversal protection (file must be inside uploads/).
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  const { path: pathSegments } = await params
  const relativePath = pathSegments.join('/')

  const result = await readLocalFile(relativePath)
  if (!result) {
    return new NextResponse('File tidak ditemukan', { status: 404 })
  }

  return new NextResponse(result.buffer, {
    headers: {
      'Content-Type': result.contentType,
      'Content-Length': result.buffer.length.toString(),
      'Cache-Control': 'private, max-age=3600',
      'Content-Disposition': 'inline',
    },
  })
}
