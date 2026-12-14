import { NextResponse } from 'next/server'
import { PKS_ACCOUNT_ID_COOKIE } from '@/lib/ttp/session'

/**
 * POST /api/auth/logout-pks
 * Clears the PKS session cookie and returns to /login.
 */
export async function POST() {
  const res = NextResponse.json({ ok: true })
  res.cookies.set(PKS_ACCOUNT_ID_COOKIE, '', { maxAge: 0, path: '/' })
  return res
}
