import { NextRequest, NextResponse } from 'next/server'
import { verifyOtp } from '@/lib/db'
import { PKS_ACCOUNT_ID_COOKIE } from '@/lib/ttp/session'

/**
 * POST /api/auth/verify-otp
 * Body: { email: string, code: string }
 *
 * Verify the OTP and set the PKS session cookie.
 */
export async function POST(req: NextRequest) {
  const { email, code } = await req.json()

  if (!email || !code) {
    return NextResponse.json({ error: 'Email dan kode OTP wajib diisi' }, { status: 400 })
  }

  const acc = await verifyOtp(email.trim().toLowerCase(), code.trim())
  if (!acc) {
    return NextResponse.json(
      { error: 'Kode OTP salah atau sudah kedaluwarsa. Minta OTP baru dan coba lagi.' },
      { status: 401 }
    )
  }

  const res = NextResponse.json({
    pksAccountId: acc.id,
    pksName: acc.name,
    pksEmail: acc.email,
  })
  res.cookies.set(PKS_ACCOUNT_ID_COOKIE, acc.id, {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 7, // 7 days
    path: '/',
  })
  return res
}
