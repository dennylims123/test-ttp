import { NextResponse } from 'next/server'
import { getClient } from '@/lib/db'
import { getSession, requireAdmin } from '@/lib/ttp/session'

/**
 * GET /api/auth/pks-accounts/export
 *
 * Admin-only. Returns all PKS accounts as CSV (download).
 * Useful for backup or for editing + re-importing via bulk-import.
 */
export async function GET() {
  const session = await getSession()
  if (!requireAdmin(session)) {
    return NextResponse.json({ error: 'Hanya admin yang dapat export' }, { status: 403 })
  }

  const client = getClient()
  const result = await client.execute(`
    SELECT id, name, pin, email, pic_name, phone, magic_link_token, created_at
    FROM pks_accounts
    ORDER BY name ASC
  `)

  const headers = ['name', 'pin', 'email', 'pic_name', 'phone']
  const lines = [headers.join(',')]
  for (const row of result.rows) {
    const r = row as any
    const csvRow = [
      escape(r.name || ''),
      escape(r.pin || ''),
      escape(r.email || ''),
      escape(r.pic_name || ''),
      escape(r.phone || ''),
    ].join(',')
    lines.push(csvRow)
  }
  const csv = lines.join('\n')

  const dateStr = new Date().toISOString().slice(0, 10)
  return new NextResponse(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="pks-accounts-${dateStr}.csv"`,
    },
  })
}

function escape(s: string): string {
  if (!s) return ''
  if (/[",\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`
  }
  return s
}
