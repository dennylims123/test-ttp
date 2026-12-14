import { NextRequest, NextResponse } from 'next/server'
import { getClient } from '@/lib/db'
import { getSession, requireAdmin } from '@/lib/ttp/session'
import { randomBytes } from 'node:crypto'

/**
 * POST /api/auth/pks-accounts/bulk-import
 *
 * Admin-only. Accept a CSV file upload, parse it, insert/update PKS accounts.
 *
 * CSV format (headers — English or Indonesian, case-insensitive):
 *   name | nama_pks | nama        : Nama PKS (wajib)
 *   pin                            : PIN 4-6 digit (wajib)
 *   email                          : Email PIC (wajib)
 *   pic_name | nama_pic | pic     : Nama PIC (opsional)
 *   phone | telepon | hp          : Nomor telepon (opsional)
 *
 * Behavior:
 *   - If email already exists in DB → UPDATE (name, pin, pic_name, phone)
 *   - Else → INSERT new with auto-generated magic_link_token
 *
 * Response: { inserted, updated, errors, total }
 */
export const runtime = 'nodejs'

function normalizeHeader(h: string): string | null {
  const lower = h.toLowerCase().trim()
  if (lower === 'name' || lower === 'nama_pks' || lower === 'nama pks' || lower === 'nama') return 'name'
  if (lower === 'pin') return 'pin'
  if (lower === 'email') return 'email'
  if (lower === 'pic_name' || lower === 'pic name' || lower === 'nama_pic' || lower === 'nama pic' || lower === 'pic') return 'pic_name'
  if (lower === 'phone' || lower === 'telepon' || lower === 'no_telepon' || lower === 'no telepon' || lower === 'hp') return 'phone'
  return null
}

function parseCsv(content: string): string[][] {
  const lines: string[] = []
  let cur = ''
  let inQuotes = false
  for (let i = 0; i < content.length; i++) {
    const ch = content[i]
    if (ch === '"') {
      inQuotes = !inQuotes
      cur += ch
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && content[i + 1] === '\n') i++
      lines.push(cur)
      cur = ''
    } else {
      cur += ch
    }
  }
  if (cur.trim()) lines.push(cur)
  return lines
    .filter((l) => l.trim())
    .map((line) => {
      const fields: string[] = []
      let f = ''
      let inQ = false
      for (let i = 0; i < line.length; i++) {
        const ch = line[i]
        if (ch === '"') {
          inQ = !inQ
        } else if (ch === ',' && !inQ) {
          fields.push(f.trim().replace(/^"|"$/g, ''))
          f = ''
        } else {
          f += ch
        }
      }
      fields.push(f.trim().replace(/^"|"$/g, ''))
      return fields
    })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!requireAdmin(session)) {
    return NextResponse.json({ error: 'Hanya admin yang dapat melakukan bulk import' }, { status: 403 })
  }

  try {
    const formData = await req.formData()
    const file = formData.get('file') as File | null

    if (!file) {
      return NextResponse.json({ error: 'File CSV tidak ditemukan' }, { status: 400 })
    }

    if (!file.name.toLowerCase().endsWith('.csv')) {
      return NextResponse.json({ error: 'File harus berformat .csv' }, { status: 400 })
    }

    if (file.size > 1024 * 1024) {
      return NextResponse.json({ error: 'Ukuran maksimal 1MB' }, { status: 400 })
    }

    const content = await file.text()
    const rows = parseCsv(content)

    if (rows.length < 2) {
      return NextResponse.json({ error: 'CSV harus memiliki minimal 1 header + 1 baris data' }, { status: 400 })
    }

    // Map headers
    const headerRow = rows[0]
    const colMap: Record<string, number> = {}
    headerRow.forEach((h, idx) => {
      const n = normalizeHeader(h)
      if (n) colMap[n] = idx
    })

    if (colMap.name === undefined || colMap.pin === undefined || colMap.email === undefined) {
      return NextResponse.json({
        error: 'CSV harus memiliki header: name (atau nama_pks), pin, email',
        foundHeaders: headerRow,
      }, { status: 400 })
    }

    const client = getClient()
    const dataRows = rows.slice(1)
    const errors: { line: number; message: string }[] = []
    const seenEmails = new Set<string>()
    const validRows: any[] = []

    dataRows.forEach((row, idx) => {
      const lineNo = idx + 2
      const name = (row[colMap.name] || '').trim()
      const pin = (row[colMap.pin] || '').trim()
      const email = (row[colMap.email] || '').trim().toLowerCase()
      const picName = colMap.pic_name !== undefined ? (row[colMap.pic_name] || '').trim() : ''
      const phone = colMap.phone !== undefined ? (row[colMap.phone] || '').trim() : ''

      if (!name) {
        errors.push({ line: lineNo, message: 'name kosong' })
        return
      }
      if (!pin) {
        errors.push({ line: lineNo, message: 'pin kosong' })
        return
      }
      if (!/^\d{4,6}$/.test(pin)) {
        errors.push({ line: lineNo, message: `pin harus 4-6 digit (dapat: "${pin}")` })
        return
      }
      if (!email) {
        errors.push({ line: lineNo, message: 'email kosong' })
        return
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        errors.push({ line: lineNo, message: `format email tidak valid "${email}"` })
        return
      }
      if (seenEmails.has(email)) {
        errors.push({ line: lineNo, message: `email duplikat dalam CSV "${email}"` })
        return
      }
      seenEmails.add(email)
      validRows.push({ lineNo, name, pin, email, picName: picName || null, phone: phone || null })
    })

    // Process insert/update
    let inserted = 0
    let updated = 0
    const insertedAccounts: any[] = []

    for (const row of validRows) {
      // Check if email exists
      const existing = await client.execute({
        sql: 'SELECT id, magic_link_token FROM pks_accounts WHERE LOWER(email) = ?',
        args: [row.email],
      })

      if (existing.rows.length > 0) {
        // Update existing
        await client.execute({
          sql: `UPDATE pks_accounts
                SET name = ?, pin = ?, pic_name = ?, phone = ?
                WHERE LOWER(email) = ?`,
          args: [row.name, row.pin, row.picName, row.phone, row.email],
        })
        updated++
      } else {
        // Insert new
        const id = `pks-${randomBytes(6).toString('hex')}`
        const token = randomBytes(16).toString('hex')
        await client.execute({
          sql: `INSERT INTO pks_accounts (id, name, pin, email, pic_name, phone, magic_link_token, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
          args: [id, row.name, row.pin, row.email, row.picName, row.phone, token],
        })
        inserted++
        insertedAccounts.push({
          name: row.name,
          email: row.email,
          magicLinkToken: token,
        })
      }
    }

    return NextResponse.json({
      total: dataRows.length,
      inserted,
      updated,
      errors,
      insertedAccounts,
    })
  } catch (e: any) {
    console.error('Bulk import error:', e)
    return NextResponse.json({ error: 'Gagal import: ' + e.message }, { status: 500 })
  }
}
