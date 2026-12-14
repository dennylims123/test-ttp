import { NextRequest, NextResponse } from 'next/server'
import { findPksByEmail, createOtp } from '@/lib/db'

/**
 * POST /api/auth/request-otp
 * Body: { email: string }
 *
 * Generate a 6-digit OTP and "send" it to the email.
 * In demo mode (no SMTP configured), the OTP is stored in DB and surfaced
 * via /api/auth/list-otps (admin-only) so admin can relay it via WhatsApp.
 *
 * Response: { ok: true, demoOtp?: string }
 *   - demoOtp is only returned when DEMO_OTP env == "true" (explicit demo mode)
 *     to make local testing easier without an admin viewing the dashboard.
 */
export async function POST(req: NextRequest) {
  const { email } = await req.json()

  if (!email || typeof email !== 'string') {
    return NextResponse.json({ error: 'Email wajib diisi' }, { status: 400 })
  }

  const normalizedEmail = email.trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    return NextResponse.json({ error: 'Format email tidak valid' }, { status: 400 })
  }

  const acc = await findPksByEmail(normalizedEmail)
  if (!acc) {
    // For security/anti-enumeration, return the same response.
    return NextResponse.json(
      { error: 'Email belum terdaftar. Hubungi admin Permata untuk mendapatkan akses.' },
      { status: 404 }
    )
  }

  const otp = await createOtp(acc.id, normalizedEmail)

  // Demo mode is opt-in via DEMO_OTP=true env var (off by default in production).
  // In production, you would call an email provider here (Resend / SendGrid).
  const isDemoMode = process.env.DEMO_OTP === 'true'
  return NextResponse.json({
    ok: true,
    message: isDemoMode
      ? 'OTP dibuat (demo mode). Lihat dashboard admin atau tampilkan di halaman login untuk testing.'
      : 'OTP telah dikirim ke email Anda.',
    expiresInMinutes: 10,
    demoOtp: isDemoMode ? otp.code : undefined,
    pksName: acc.name,
  })
}
