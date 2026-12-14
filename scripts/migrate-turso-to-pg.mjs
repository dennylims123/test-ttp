/**
 * Migrate data from Turso (SQLite) to PostgreSQL (Neon).
 *
 * Usage:
 *   TURSO_URL="libsql://..." TURSO_TOKEN="..." \
 *   PG_URL="postgres://..." \
 *   node scripts/migrate-turso-to-pg.mjs
 *
 * This script:
 *   1. Reads all tables from Turso (ttp_reports, supplier_tbs, agen_pengumpul,
 *      farmer, ndpe_submissions, ndpe_documents, pks_accounts, pks_otp)
 *   2. Inserts them into PostgreSQL (ON CONFLICT DO NOTHING — preserves existing)
 *
 * NOTE: villages table is seeded separately by init-pg.mjs (from villages.json).
 *
 * IMPORTANT: Turso reads must be available (quota not exhausted). If you see
 * "reads are blocked", wait for monthly quota reset or temporarily upgrade.
 */
import { createClient as createLibsqlClient } from '@libsql/client'
import { neon } from '@neondatabase/serverless'

const tursoUrl = process.env.TURSO_URL
const tursoToken = process.env.TURSO_TOKEN
const pgUrl = process.env.PG_URL

if (!tursoUrl || !tursoToken) {
  console.error('ERROR: TURSO_URL and TURSO_TOKEN must be set')
  process.exit(1)
}
if (!pgUrl) {
  console.error('ERROR: PG_URL must be set (postgres:// connection string)')
  process.exit(1)
}

const turso = createLibsqlClient({ url: tursoUrl, authToken: tursoToken })
const pg = neon(pgUrl)

// Tables to migrate (in dependency order — parents before children)
const TABLES = [
  { name: 'pks_accounts', pk: 'id' },
  { name: 'ttp_reports', pk: 'id' },
  { name: 'supplier_tbs', pk: 'id' },
  { name: 'agen_pengumpul', pk: 'id' },
  { name: 'farmer', pk: 'id' },
  { name: 'ndpe_submissions', pk: 'id' },
  { name: 'ndpe_documents', pk: 'id' },
  { name: 'pks_otp', pk: 'id' },
]

console.log('━━━ Turso → PostgreSQL Migration ━━━\n')

let totalMigrated = 0

for (const { name, pk } of TABLES) {
  console.log(`--- ${name} ---`)

  // Step 1: Read from Turso
  let rows
  try {
    const result = await turso.execute(`SELECT * FROM ${name}`)
    rows = result.rows
    console.log(`  Turso: ${rows.length} rows`)
  } catch (e) {
    if (e.message.includes('no such table')) {
      console.log(`  ⏭️  Table doesn't exist in Turso — skipping`)
      continue
    }
    console.error(`  ❌ Turso read error: ${e.message}`)
    continue
  }

  if (rows.length === 0) {
    console.log(`  ⏭️  Empty — skipping`)
    continue
  }

  // Step 2: Get column names from first row
  const columns = Object.keys(rows[0])
  console.log(`  Columns: ${columns.join(', ')}`)

  // Step 3: Insert into PostgreSQL in batches
  const batchSize = 500
  let inserted = 0
  let skipped = 0

  for (let i = 0; i < rows.length; i += batchSize) {
    const batch = rows.slice(i, i + batchSize)

    // Build INSERT with ON CONFLICT DO NOTHING
    // Use parameterized query: INSERT INTO tbl (col1, col2) VALUES ($1, $2), ($3, $4), ...
    const placeholders = []
    const values = []
    let paramIdx = 1
    for (const row of batch) {
      const rowPlaceholders = []
      for (const col of columns) {
        rowPlaceholders.push(`$${paramIdx}`)
        values.push(row[col] ?? null)
        paramIdx++
      }
      placeholders.push(`(${rowPlaceholders.join(', ')})`)
    }

    const colList = columns.map((c) => `"${c}"`).join(', ')
    const sqlStr = `INSERT INTO ${name} (${colList}) VALUES ${placeholders.join(', ')} ON CONFLICT (${pk}) DO NOTHING`

    try {
      const result = await pg.query(sqlStr, values)
      // Neon fullResults returns rowCount for INSERT
      const affected = result.rowCount || 0
      inserted += affected
      skipped += batch.length - affected
    } catch (e) {
      console.error(`  ❌ Batch ${i / batchSize + 1} error: ${e.message}`)
      // Try row-by-row for this batch to identify bad rows
      console.log(`  → Retrying batch row-by-row...`)
      for (const row of batch) {
        try {
          const singlePlaceholders = columns.map((_, idx) => `$${idx + 1}`).join(', ')
          const singleValues = columns.map((c) => row[c] ?? null)
          const singleSql = `INSERT INTO ${name} (${colList}) VALUES (${singlePlaceholders}) ON CONFLICT (${pk}) DO NOTHING`
          await pg.query(singleSql, singleValues)
          inserted++
        } catch (e2) {
          console.error(`    Row error: ${e2.message}`)
        }
      }
    }
  }

  console.log(`  ✅ Inserted: ${inserted}, Skipped (conflict): ${skipped}`)
  totalMigrated += inserted
}

console.log(`\n━━━ Migration Complete ━━━`)
console.log(`Total rows migrated: ${totalMigrated}`)
console.log(`\nNote: villages table was NOT migrated (seeded from villages.json via init-pg.mjs)`)
