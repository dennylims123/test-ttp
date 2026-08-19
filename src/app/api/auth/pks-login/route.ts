import { NextRequest, NextResponse } from 'next/server'
import { findPksByPin } from '@/lib/db'
import { PKS_ACCOUNT_ID_COOKIE } from '@/lib/ttp/session'

export async function POST(req: NextRequest) {
  const { name, pin } = await req.json()

  if (!name || !pin) {
    return NextResponse.json({ error: 'Nama PKS dan PIN wajib diisi' }, { status: 400 })
  }

  // Find PKS account by PIN (then verify name match, case-insensitive)
  const acc = await findPksByPin(pin.trim())

  if (!acc || acc.name.toLowerCase() !== name.trim().toLowerCase()) {
    return NextResponse.json({ error: 'Nama PKS atau PIN salah' }, { status: 401 })
  }

  const res = NextResponse.json({
    pksAccountId: acc.id,
    pksName: acc.name,
  })
  res.cookies.set(PKS_ACCOUNT_ID_COOKIE, acc.id, {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 7, // 7 days
    path: '/',
  })
  return res
}
