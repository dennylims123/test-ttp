import { NextResponse } from 'next/server'
import { listActiveOtps } from '@/lib/db'
import { getSession, requireAdmin } from '@/lib/ttp/session'

/**
 * GET /api/auth/list-otps
 *
 * Admin-only. Returns all active (unused, unexpired) OTPs so admin can
 * relay them to PKS via WhatsApp/phone — useful in demo mode without SMTP,
 * and in production as a fallback when email delivery fails.
 */
export async function GET() {
  const session = await getSession()
  if (!requireAdmin(session)) {
    return NextResponse.json({ error: 'Hanya admin yang dapat melakukan aksi ini' }, { status: 403 })
  }

  const otps = await listActiveOtps()
  return NextResponse.json({ otps })
}
