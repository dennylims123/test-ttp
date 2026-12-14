import { NextRequest, NextResponse } from 'next/server'
import { regenerateMagicLink } from '@/lib/db'
import { getSession, requireAdmin } from '@/lib/ttp/session'

/**
 * POST /api/auth/regenerate-magic-link
 * Body: { pksId: string }
 *
 * Admin-only. Generate a new magic-link token for the given PKS.
 * Returns the new token so admin can construct a shareable URL.
 */
export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!requireAdmin(session)) {
    return NextResponse.json({ error: 'Hanya admin yang dapat melakukan aksi ini' }, { status: 403 })
  }

  const { pksId } = await req.json()
  if (!pksId) {
    return NextResponse.json({ error: 'pksId wajib diisi' }, { status: 400 })
  }

  const newToken = await regenerateMagicLink(pksId)
  const origin = req.nextUrl.origin
  const magicUrl = `${origin}/api/auth/magic-link?token=${newToken}`
  return NextResponse.json({ token: newToken, magicUrl })
}
