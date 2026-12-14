import { NextRequest, NextResponse } from 'next/server'
import { findPksByMagicToken } from '@/lib/db'
import { PKS_ACCOUNT_ID_COOKIE } from '@/lib/ttp/session'

/**
 * GET /api/auth/magic-link?token=XXX
 *
 * Auto-login via magic link. Admin can share this URL with PKS as a fallback
 * when PKS can't receive emails. Token is per-PKS, regenerable by admin.
 *
 * Sets the session cookie and redirects to /.
 */
export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get('token')
  if (!token) {
    return NextResponse.json({ error: 'Token tidak boleh kosong' }, { status: 400 })
  }

  const acc = await findPksByMagicToken(token.trim())
  if (!acc) {
    return NextResponse.redirect(new URL('/login?error=invalid-token', req.url))
  }

  const res = NextResponse.redirect(new URL('/', req.url))
  res.cookies.set(PKS_ACCOUNT_ID_COOKIE, acc.id, {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 7,
    path: '/',
  })
  return res
}
