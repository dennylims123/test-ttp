// ============================================================
// Bulk import PKS accounts from CSV file
// ============================================================
// Usage:
//   node scripts/bulk-import-pks.mjs path/to/pks.csv
//
// Or with Turso env vars:
//   DATABASE_URL="libsql://..." DATABASE_AUTH_TOKEN="..." \
//   node scripts/bulk-import-pks.mjs path/to/pks.csv
//
// CSV format (headers can be English or Indonesian, case-insensitive):
//   name,nama_pks:           Nama PKS (wajib)
//   pin:                     PIN 4-6 digit (wajib)
//   email:                   Email PIC (wajib)
//   pic_name,nama_pic:       Nama PIC (opsional)
//   phone,telepon:           Nomor telepon (opsional)
//
// Example CSV:
//   name,pin,email,pic_name,phone
//   PT Sawit Sejahtera,4567,denny@sawitsejahtera.com,Denny Lims,0812-4444-5555
//   PT Karya Sawit Abadi,5678,rudi@karyasawit.com,Rudi Hartono,0813-6666-7777
// ============================================================
import { createClient } from '@libsql/client'
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

// ----- Args validation -----
const csvPath = process.argv[2]
if (!csvPath) {
  console.error('❌ Usage: node scripts/bulk-import-pks.mjs <path-to-csv>')
  console.error('   Example: node scripts/bulk-import-pks.mjs scripts/sample-pks.csv')
  process.exit(1)
}

// ----- DB connection -----
const dbUrl = process.env.DATABASE_URL || 'file:/home/z/my-project/db/custom.db'
const dbAuthToken = process.env.DATABASE_AUTH_TOKEN || ''
const client = createClient(dbUrl.startsWith('file:') ? { url: dbUrl } : { url: dbUrl, authToken: dbAuthToken })
console.log(`🔗 Connecting to: ${dbUrl}`)

// ----- Helpers -----
function randomToken() {
  return randomBytes(16).toString('hex')
}

function parseCsv(content) {
  // Simple CSV parser — handles quoted fields with commas
  const lines = []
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
  return lines.filter((l) => l.trim()).map((line) => {
    // Split by comma, respecting quotes
    const fields = []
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

function normalizeHeader(h) {
  const lower = h.toLowerCase().trim()
  if (lower === 'name' || lower === 'nama_pks' || lower === 'nama pks' || lower === 'nama') return 'name'
  if (lower === 'pin') return 'pin'
  if (lower === 'email') return 'email'
  if (lower === 'pic_name' || lower === 'pic name' || lower === 'nama_pic' || lower === 'nama pic' || lower === 'pic') return 'pic_name'
  if (lower === 'phone' || lower === 'telepon' || lower === 'no_telepon' || lower === 'no telepon' || lower === 'hp') return 'phone'
  return null
}

// ----- Main -----
async function main() {
  // Read CSV file
  const csvPathResolved = resolve(process.cwd(), csvPath)
  console.log(`📄 Reading CSV: ${csvPathResolved}`)
  let csvContent
  try {
    csvContent = readFileSync(csvPathResolved, 'utf-8')
  } catch (e) {
    console.error(`❌ Cannot read file: ${e.message}`)
    process.exit(1)
  }

  // Parse
  const rows = parseCsv(csvContent)
  if (rows.length < 2) {
    console.error('❌ CSV must have at least 1 header row + 1 data row')
    process.exit(1)
  }

  // Map headers
  const headerRow = rows[0]
  const colMap = {} // column index → normalized name
  headerRow.forEach((h, idx) => {
    const n = normalizeHeader(h)
    if (n) colMap[n] = idx
  })

  if (colMap.name === undefined || colMap.pin === undefined || colMap.email === undefined) {
    console.error('❌ CSV must have at least these headers: name (or nama_pks), pin, email')
    console.error(`   Found headers: ${headerRow.join(', ')}`)
    console.error('   Valid alternatives:')
    console.error('     - name | nama_pks | nama')
    console.error('     - pin')
    console.error('     - email')
    console.error('     - pic_name | nama_pic | pic (optional)')
    console.error('     - phone | telepon | hp (optional)')
    process.exit(1)
  }

  console.log(`✅ Headers mapped: name(col ${colMap.name}), pin(col ${colMap.pin}), email(col ${colMap.email})`)
  if (colMap.pic_name !== undefined) console.log(`   pic_name(col ${colMap.pic_name})`)
  if (colMap.phone !== undefined) console.log(`   phone(col ${colMap.phone})`)

  // Parse data rows
  const dataRows = rows.slice(1)
  console.log(`\n📋 Found ${dataRows.length} data rows to import\n`)

  const toInsert = []
  const errors = []
  const seenEmails = new Set()

  dataRows.forEach((row, idx) => {
    const lineNo = idx + 2 // +2 because row 1 is header, 1-indexed
    const name = (row[colMap.name] || '').trim()
    const pin = (row[colMap.pin] || '').trim()
    const email = (row[colMap.email] || '').trim().toLowerCase()
    const picName = colMap.pic_name !== undefined ? (row[colMap.pic_name] || '').trim() : ''
    const phone = colMap.phone !== undefined ? (row[colMap.phone] || '').trim() : ''

    // Validation
    if (!name) {
      errors.push(`Line ${lineNo}: name is empty`)
      return
    }
    if (!pin) {
      errors.push(`Line ${lineNo}: pin is empty`)
      return
    }
    if (!/^\d{4,6}$/.test(pin)) {
      errors.push(`Line ${lineNo}: pin must be 4-6 digits (got: "${pin}")`)
      return
    }
    if (!email) {
      errors.push(`Line ${lineNo}: email is empty`)
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.push(`Line ${lineNo}: invalid email format "${email}"`)
      return
    }
    if (seenEmails.has(email)) {
      errors.push(`Line ${lineNo}: duplicate email "${email}" within CSV`)
      return
    }
    seenEmails.add(email)

    toInsert.push({
      lineNo,
      name,
      pin,
      email,
      picName: picName || null,
      phone: phone || null,
    })
  })

  // Show validation errors
  if (errors.length > 0) {
    console.error(`❌ ${errors.length} validation error(s):\n`)
    errors.forEach((e) => console.error(`  ${e}`))
    console.error(`\n⚠ ${toInsert.length} valid rows will still be imported.`)
    if (toInsert.length === 0) {
      console.error('No valid rows to import. Aborting.')
      process.exit(1)
    }
  }

  // Check for existing emails in DB
  console.log(`\n🔍 Checking for existing emails in database...`)
  const existingEmails = new Set()
  for (const row of toInsert) {
    try {
      const r = await client.execute({
        sql: 'SELECT id FROM pks_accounts WHERE LOWER(email) = ?',
        args: [row.email],
      })
      if (r.rows.length > 0) {
        existingEmails.add(row.email)
      }
    } catch (e) {
      // ignore
    }
  }

  let skippedExisting = 0
  let inserted = 0
  let updated = 0

  console.log(`\n📝 Inserting ${toInsert.length} PKS accounts...\n`)

  for (const row of toInsert) {
    const token = randomToken()
    const id = `pks-${randomBytes(6).toString('hex')}`

    if (existingEmails.has(row.email)) {
      // Update existing
      try {
        await client.execute({
          sql: `UPDATE pks_accounts
                SET name = ?, pin = ?, pic_name = ?, phone = ?
                WHERE LOWER(email) = ?`,
          args: [row.name, row.pin, row.picName, row.phone, row.email],
        })
        updated++
        console.log(`  🔄 Updated: ${row.name} (${row.email})`)
      } catch (e) {
        console.error(`  ❌ Failed to update line ${row.lineNo} (${row.email}): ${e.message}`)
      }
    } else {
      // Insert new
      try {
        await client.execute({
          sql: `INSERT INTO pks_accounts (id, name, pin, email, pic_name, phone, magic_link_token, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
          args: [id, row.name, row.pin, row.email, row.picName, row.phone, token],
        })
        inserted++
        console.log(`  ✅ Inserted: ${row.name} (${row.email}) | token: ${token.slice(0, 12)}...`)
      } catch (e) {
        console.error(`  ❌ Failed to insert line ${row.lineNo} (${row.email}): ${e.message}`)
      }
    }
  }

  // Summary
  console.log(`\n${'═'.repeat(60)}`)
  console.log(`  IMPORT SUMMARY`)
  console.log(`${'═'.repeat(60)}`)
  console.log(`  Total rows in CSV:   ${dataRows.length}`)
  console.log(`  Valid rows:          ${toInsert.length}`)
  console.log(`  Validation errors:   ${errors.length}`)
  console.log(`  Inserted (new):      ${inserted}`)
  console.log(`  Updated (existing):  ${updated}`)
  console.log(`  Skipped (errors):    ${dataRows.length - toInsert.length}`)
  console.log(`${'═'.repeat(60)}`)

  if (inserted > 0) {
    console.log(`\n💡 Next steps:`)
    console.log(`   1. Login as admin to your deployed app`)
    console.log(`   2. Dashboard TTP → tab "Rekap & Manajemen Akses"`)
    console.log(`   3. Scroll to "Manajemen Akses PKS" panel`)
    console.log(`   4. Click "Salin Link" per supplier → send to PIC via WhatsApp`)
  }

  await client.close()
  console.log('\n✅ Done.')
}

main().catch((e) => {
  console.error('\n❌ Fatal error:', e.message)
  process.exit(1)
})
