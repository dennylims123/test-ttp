import { cookies } from 'next/headers'
import { findPksById } from '@/lib/db'

export const ADMIN_PIN_COOKIE = 'ttp_admin_pin'
export const PKS_ACCOUNT_ID_COOKIE = 'ttp_pks_id'

// Admin PIN — read from env or fallback to a default for dev.
// In production, set ADMIN_PIN in .env (Vercel Environment Variables).
const DEFAULT_ADMIN_PIN = '98765'

export function getAdminPin(): string {
  return process.env.ADMIN_PIN || DEFAULT_ADMIN_PIN
}

export interface SessionInfo {
  role: 'admin' | 'pks' | 'guest'
  pksAccountId?: string
  pksName?: string
  pksEmail?: string | null
  pksPicName?: string | null
}

export async function getSession(): Promise<SessionInfo> {
  const cookieStore = await cookies()
  const adminPin = cookieStore.get(ADMIN_PIN_COOKIE)?.value
  const pksAccountId = cookieStore.get(PKS_ACCOUNT_ID_COOKIE)?.value

  if (adminPin && adminPin === getAdminPin()) {
    return { role: 'admin' }
  }

  if (pksAccountId) {
    const acc = await findPksById(pksAccountId)
    if (acc) {
      // Account row is snake_case from DB; map to camelCase for session
      const picName = (acc as any).pic_name ?? acc.picName ?? null
      const email = (acc as any).email ?? acc.email ?? null
      return {
        role: 'pks',
        pksAccountId: acc.id,
        pksName: acc.name,
        pksEmail: email,
        pksPicName: picName,
      }
    }
  }

  return { role: 'guest' }
}

/**
 * Resolve which report IDs the current session can access.
 * - admin: all reports
 * - pks: only their own reports (matching pksAccountId)
 * - guest: none
 */
export function getReportFilter(session: SessionInfo): { pksAccountId?: string } {
  if (session.role === 'admin') return {} // all
  if (session.role === 'pks' && session.pksAccountId) {
    return { pksAccountId: session.pksAccountId }
  }
  return { pksAccountId: '__none__' } // guest sees nothing
}

/** True only when the session is admin (used by route guards). */
export function requireAdmin(session: SessionInfo): boolean {
  return session.role === 'admin'
}

/** True only when the session is a logged-in PKS (used by route guards). */
export function requirePks(session: SessionInfo): boolean {
  return session.role === 'pks'
}
