import { NextRequest, NextResponse } from 'next/server'
import { listPksAccountsWithAccess, updatePksContact } from '@/lib/db'
import { getSession, requireAdmin } from '@/lib/ttp/session'

/**
 * GET /api/auth/pks-accounts
 * Admin-only. Returns all PKS accounts with their contact info + magic-link token.
 *
 * PATCH /api/auth/pks-accounts
 * Body: { pksId, email?, picName?, phone? }
 * Update contact info for a PKS.
 */
export async function GET() {
  const session = await getSession()
  if (!requireAdmin(session)) {
    return NextResponse.json({ error: 'Hanya admin yang dapat melakukan aksi ini' }, { status: 403 })
  }

  const accounts = await listPksAccountsWithAccess()
  // Map snake_case → camelCase for the frontend
  return NextResponse.json({
    accounts: accounts.map((a: any) => ({
      id: a.id,
      name: a.name,
      email: a.email,
      picName: a.pic_name,
      phone: a.phone,
      magicLinkToken: a.magic_link_token,
      createdAt: a.created_at,
    })),
  })
}

export async function PATCH(req: NextRequest) {
  const session = await getSession()
  if (!requireAdmin(session)) {
    return NextResponse.json({ error: 'Hanya admin yang dapat melakukan aksi ini' }, { status: 403 })
  }

  const { pksId, email, picName, phone } = await req.json()
  if (!pksId) {
    return NextResponse.json({ error: 'pksId wajib diisi' }, { status: 400 })
  }

  await updatePksContact(pksId, { email, picName, phone })
  return NextResponse.json({ ok: true })
}
