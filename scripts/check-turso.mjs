// ============================================================
// Turso DB diagnostic — non-destructive, READ-ONLY inspection
// Run with:
//   DATABASE_URL="libsql://..." DATABASE_AUTH_TOKEN="..." node scripts/check-turso.mjs
// ============================================================
import { createClient } from '@libsql/client'

const url = process.env.DATABASE_URL
const authToken = process.env.DATABASE_AUTH_TOKEN

if (!url || !authToken) {
  console.error('❌ Missing DATABASE_URL or DATABASE_AUTH_TOKEN env vars')
  process.exit(1)
}

if (url.startsWith('file:')) {
  console.error('❌ This script is for Turso only. For local SQLite, use other scripts.')
  process.exit(1)
}

console.log(`🔗 Connecting to: ${url}\n`)
const client = createClient({ url, authToken })

async function tableExists(name) {
  try {
    const r = await client.execute({
      sql: "SELECT name FROM sqlite_master WHERE type='table' AND name=?",
      args: [name],
    })
    return r.rows.length > 0
  } catch {
    return false
  }
}

async function countRows(table) {
  try {
    const r = await client.execute(`SELECT COUNT(*) as n FROM ${table}`)
    return r.rows[0].n
  } catch {
    return null
  }
}

async function listColumns(table) {
  try {
    const r = await client.execute(`PRAGMA table_info(${table})`)
    return r.rows.map((row) => row.name)
  } catch {
    return []
  }
}

async function main() {
  console.log('═══════════════════════════════════════════════════')
  console.log('  Turso DB Diagnostic — READ-ONLY inspection')
  console.log('═══════════════════════════════════════════════════\n')

  // Check all expected tables
  const expectedTables = [
    'pks_accounts',
    'ttp_reports',
    'supplier_tbs',
    'agen_pengumpul',
    'farmer',
    'villages',
    'ndpe_submissions',
    'ndpe_documents',
    'pks_otp',
  ]

  console.log('📋 TABLE STATUS:')
  console.log('─'.repeat(60))
  const tableStatus = []
  for (const t of expectedTables) {
    const exists = await tableExists(t)
    const count = exists ? await countRows(t) : null
    tableStatus.push({ name: t, exists, count })
    const status = exists ? '✅' : '❌ (missing)'
    const rows = count !== null ? `${count} rows` : ''
    console.log(`  ${status}  ${t.padEnd(20)} ${rows}`)
  }

  // Check pks_accounts columns
  console.log('\n📋 PKS_ACCOUNTS COLUMNS (need: email, magic_link_token, pic_name, phone, pin):')
  console.log('─'.repeat(60))
  if (await tableExists('pks_accounts')) {
    const cols = await listColumns('pks_accounts')
    console.log(`  Columns: ${cols.join(', ')}`)
    const required = ['id', 'name', 'pin', 'email', 'magic_link_token', 'pic_name', 'phone']
    const missing = required.filter((c) => !cols.includes(c))
    if (missing.length === 0) {
      console.log('  ✅ All required columns present')
    } else {
      console.log(`  ⚠ Missing columns: ${missing.join(', ')}`)
      console.log('     → Run: node scripts/migrate-add-access-keys.mjs')
    }
  } else {
    console.log('  ❌ pks_accounts table does not exist')
  }

  // Check villages schema
  console.log('\n📋 VILLAGES TABLE SCHEMA:')
  console.log('─'.repeat(60))
  if (await tableExists('villages')) {
    const cols = await listColumns('villages')
    console.log(`  Columns: ${cols.join(', ')}`)
    const count = await countRows('villages')
    console.log(`  Rows: ${count}`)
    if (count > 0) {
      console.log('  ✅ villages already populated — init-turso.mjs will SKIP seeding')
    } else {
      console.log('  → villages empty — init-turso.mjs will seed 32k villages')
    }
    // Sample 3 rows
    try {
      const sample = await client.execute('SELECT * FROM villages LIMIT 3')
      console.log('  Sample data:')
      for (const r of sample.rows) {
        console.log(`    - ${JSON.stringify(r)}`)
      }
    } catch (e) {
      console.log(`  (could not fetch sample: ${e.message})`)
    }
  } else {
    console.log('  ❌ villages table does not exist — will be created')
  }

  // Final recommendation
  console.log('\n═══════════════════════════════════════════════════')
  console.log('  RECOMMENDED NEXT STEPS')
  console.log('═══════════════════════════════════════════════════')
  const missingTables = tableStatus.filter((t) => !t.exists).map((t) => t.name)
  if (missingTables.length === 0 && (await tableExists('pks_accounts'))) {
    const cols = await listColumns('pks_accounts')
    const hasAllCols = ['email', 'magic_link_token', 'pic_name', 'phone'].every((c) => cols.includes(c))
    if (hasAllCols) {
      console.log('  ✅ DB looks good! All tables + columns present.')
      console.log('     → Just set DATABASE_URL & DATABASE_AUTH_TOKEN in Vercel env vars')
      console.log('     → Deploy!')
    } else {
      console.log('  ⚠ All tables exist, but pks_accounts is missing some columns.')
      console.log('     → Run: node scripts/migrate-add-access-keys.mjs')
      console.log('     → Then deploy to Vercel')
    }
  } else {
    console.log('  ⚠ Some tables are missing. Run:')
    console.log('     → node scripts/init-turso.mjs')
    console.log('     (This is SAFE — uses CREATE TABLE IF NOT EXISTS, preserves existing data)')
  }
  console.log('')

  await client.close()
}

main().catch((e) => {
  console.error('\n❌ Fatal error:', e.message)
  process.exit(1)
})
