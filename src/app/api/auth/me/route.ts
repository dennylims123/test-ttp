import { NextResponse } from 'next/server'
import { getSession } from '@/lib/ttp/session'

/**
 * GET /api/auth/me
 * Returns the current session info: { role, pksAccountId?, pksName?, pksEmail?, pksPicName?, isAdmin }
 */
export async function GET() {
  const session = await getSession()
  return NextResponse.json({
    ...session,
    isAdmin: session.role === 'admin',
    isPks: session.role === 'pks',
    isGuest: session.role === 'guest',
  })
}
