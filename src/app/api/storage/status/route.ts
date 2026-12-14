import { NextResponse } from 'next/server'
import { getStorageStatus } from '@/lib/storage'

/**
 * GET /api/storage/status
 *
 * Returns the current storage backend (Vercel Blob or local filesystem).
 * Used by the admin UI to show a banner indicating demo vs production mode.
 */
export async function GET() {
  return NextResponse.json(getStorageStatus())
}
