/**
 * Unified storage backend — auto-detects Vercel Blob vs local filesystem.
 *
 * Production (Vercel deploy with BLOB_READ_WRITE_TOKEN set):
 *   Files go to Vercel Blob Storage with public CDN URLs.
 *
 * Local development / no-token mode:
 *   Files go to ./uploads/ on the filesystem, served via /api/file/[...path].
 *
 * The calling code stays the same — just `await uploadFile(file, path)`.
 */

import { promises as fs } from 'node:fs'
import path from 'node:path'

export interface UploadResult {
  url: string
  size: number
  /** Storage backend used — useful for debugging / UI hints. */
  backend: 'vercel-blob' | 'local'
  /** Internal path (used by DELETE on local backend; the blob URL itself for Vercel). */
  storagePath: string
}

export function hasVercelBlobToken(): boolean {
  return !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.NDPE_BLOB_READ_WRITE_TOKEN || process.env.SHP_BLOB_READ_WRITE_TOKEN)
}

/**
 * Upload a file (Blob/File/Buffer) under a logical path like `ndpe/<sid>/<ref>/<filename>`.
 * Returns the public URL + metadata.
 */
export async function uploadFile(
  file: File | Blob | Buffer,
  logicalPath: string,
  options: { contentType?: string; addRandomSuffix?: boolean } = {}
): Promise<UploadResult> {
  const size = file instanceof Blob ? file.size : (file as Buffer).length

  // Try Vercel Blob first if token present
  const blobToken = process.env.BLOB_READ_WRITE_TOKEN || process.env.NDPE_BLOB_READ_WRITE_TOKEN || process.env.SHP_BLOB_READ_WRITE_TOKEN
  if (blobToken) {
    try {
      const { put } = await import('@vercel/blob')
      const blob = await put(logicalPath, file as any, {
        access: 'public',
        addRandomSuffix: options.addRandomSuffix ?? true,
        contentType: options.contentType,
        token: blobToken,
      })
      return {
        url: blob.url,
        size,
        backend: 'vercel-blob',
        storagePath: blob.url,
      }
    } catch (e: any) {
      console.error('Vercel Blob upload failed, falling back to local:', e.message)
      // fall through to local
    }
  }

  // Detect Vercel production environment
  const isVercel = !!(process.env.VERCEL || process.env.NEXT_PUBLIC_VERCEL_URL)

  if (isVercel) {
    // On Vercel serverless, filesystem is READ-ONLY. Cannot use local FS fallback.
    // Must use Vercel Blob Storage — set BLOB_READ_WRITE_TOKEN env var.
    throw new Error(
      'Upload gagal: Server production (Vercel) membutuhkan Vercel Blob Storage untuk upload file. ' +
      'Admin harus setup Blob Storage di Vercel dashboard dan set env var BLOB_READ_WRITE_TOKEN. ' +
      'Lihat DEPLOY.md Step 5-6 untuk panduan setup.'
    )
  }

  // Local filesystem fallback (only for dev mode, NOT Vercel production)
  const uploadsRoot = path.join(process.cwd(), 'uploads')
  const fullPath = path.join(uploadsRoot, logicalPath)
  // Ensure parent dir exists
  await fs.mkdir(path.dirname(fullPath), { recursive: true })

  // Add a short random suffix to prevent filename collisions
  const ext = path.extname(logicalPath)
  const base = logicalPath.slice(0, logicalPath.length - ext.length)
  const rand = Math.random().toString(36).slice(2, 8)
  const suffixedPath = options.addRandomSuffix === false ? fullPath : `${fullPath.slice(0, -ext.length || undefined)}-${rand}${ext}`
  // Actually simpler: just append suffix before ext
  const finalPath = options.addRandomSuffix === false
    ? fullPath
    : fullPath.replace(new RegExp(`${ext.replace('.', '\\.')}$`), `-${rand}${ext}`)

  // Write file
  if (file instanceof Blob) {
    const buf = Buffer.from(await file.arrayBuffer())
    await fs.writeFile(finalPath, buf)
  } else {
    await fs.writeFile(finalPath, file as Buffer)
  }

  // Compute public URL — served via /api/file/[...path]
  const relativePath = path.relative(uploadsRoot, finalPath).split(path.sep).join('/')
  const publicUrl = `/api/file/${relativePath}`

  return {
    url: publicUrl,
    size,
    backend: 'local',
    storagePath: relativePath,
  }
}

/**
 * Delete a file from storage.
 * For Vercel Blob, we'd need the blob URL — currently we just delete the DB row
 * and let the blob be orphaned (Vercel Blob doesn't auto-delete via SDK easily
 * without the blob pathname). For local, we can directly unlink.
 */
export async function deleteFile(storagePath: string, backend: 'vercel-blob' | 'local'): Promise<void> {
  if (backend === 'local') {
    const fullPath = path.join(process.cwd(), 'uploads', storagePath)
    try {
      await fs.unlink(fullPath)
    } catch (e: any) {
      if (e.code !== 'ENOENT') throw e
      // Already deleted — fine
    }
  }
  // For Vercel Blob, deletion via SDK requires the blob pathname, not URL.
  // Skip silently — the DB row will be deleted by the caller.
}

/**
 * Read a local file from the uploads dir (used by /api/file/[...path]).
 * Returns null if file doesn't exist.
 */
export async function readLocalFile(relativePath: string): Promise<{ buffer: Buffer; contentType: string } | null> {
  const fullPath = path.join(process.cwd(), 'uploads', relativePath)
  // Prevent path traversal
  const uploadsRoot = path.join(process.cwd(), 'uploads')
  if (!fullPath.startsWith(uploadsRoot)) return null
  try {
    const buffer = await fs.readFile(fullPath)
    const ext = path.extname(fullPath).toLowerCase()
    const contentType = MIME_TYPES[ext] || 'application/octet-stream'
    return { buffer, contentType }
  } catch (e: any) {
    if (e.code === 'ENOENT') return null
    throw e
  }
}

const MIME_TYPES: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.csv': 'text/csv',
  '.txt': 'text/plain',
  '.zip': 'application/zip',
  '.shp': 'application/octet-stream',
  '.dbf': 'application/octet-stream',
  '.shx': 'application/octet-stream',
  '.prj': 'application/octet-stream',
  '.kml': 'application/vnd.google-earth.kml+xml',
  '.kmz': 'application/vnd.google-earth.kmz',
}

/**
 * Returns a diagnostic string showing the current storage backend status.
 * Useful for the admin UI to display "Mode: Vercel Blob (connected)" or
 * "Mode: Local filesystem (demo)".
 */
export function getStorageStatus(): { backend: 'vercel-blob' | 'local'; connected: boolean; message: string } {
  if (hasVercelBlobToken()) {
    return {
      backend: 'vercel-blob',
      connected: true,
      message: 'Vercel Blob Storage (production mode)',
    }
  }
  return {
    backend: 'local',
    connected: true,
    message: 'Local filesystem (demo mode — file akan hilang saat redeploy)',
  }
}
