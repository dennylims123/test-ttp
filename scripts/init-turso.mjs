// ============================================================
// Comprehensive Turso initializer — schema + villages + demo PKS accounts
// Run with:
//   DATABASE_URL="libsql://..." DATABASE_AUTH_TOKEN="..." node scripts/init-turso.mjs
// ============================================================
import { createClient } from '@libsql/client'
import { readFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { resolve } from 'node:path'

const url = process.env.DATABASE_URL
const authToken = process.env.DATABASE_AUTH_TOKEN

if (!url || !authToken) {
  console.error('❌ Missing DATABASE_URL or DATABASE_AUTH_TOKEN env vars')
  console.error('   Example:')
  console.error('   DATABASE_URL="libsql://permata-ttp-xxx.turso.io" \\')
  console.error('   DATABASE_AUTH_TOKEN="eyJ..." \\')
  console.error('   node scripts/init-turso.mjs')
  process.exit(1)
}

if (url.startsWith('file:')) {
  console.error('❌ This script is for Turso only. For local SQLite, use scripts/init-db.mjs instead.')
  process.exit(1)
}

console.log(`🔗 Connecting to: ${url}`)
const client = createClient({ url, authToken })

function randomToken() {
  return randomBytes(16).toString('hex')
}

async function runSchema() {
  console.log('\n📦 [1/3] Creating schema...')
  const schemaPath = resolve(process.cwd(), 'scripts/init-turso-schema.sql')
  const sql = readFileSync(schemaPath, 'utf-8')

  // Split by semicolons followed by newline. Then strip leading comment lines
  // from each statement so that statements like "-- NDPE tables\nCREATE TABLE..."
  // are not skipped by the comment filter.
  const stmts = sql
    .split(/;\s*\n/)
    .map((s) => {
      // Remove leading comment lines (lines starting with --) from each statement
      return s
        .split('\n')
        .filter((line) => !line.trim().startsWith('--'))
        .join('\n')
        .trim()
    })
    .filter((s) => s.length > 0)

  let ok = 0
  let skipped = 0
  for (const stmt of stmts) {
    try {
      await client.execute(stmt)
      ok++
    } catch (e) {
      // Most "CREATE TABLE IF NOT EXISTS" errors are "table already exists" — skip silently
      if (e.message.includes('already exists')) {
        skipped++
      } else {
        console.error(`  ❌ Failed: ${stmt.slice(0, 80)}...`)
        console.error(`     Error: ${e.message}`)
      }
    }
  }
  console.log(`  ✓ ${ok} statements executed, ${skipped} skipped (already exists)`)
}

async function seedVillages() {
  console.log('\n🏘️ [2/3] Checking villages table...')

  // First, check if villages table already has data
  let existingCount = 0
  try {
    const r = await client.execute('SELECT COUNT(*) as n FROM villages')
    existingCount = r.rows[0].n
  } catch (e) {
    // Table doesn't exist yet — will be created by schema step
    console.log('  → villages table not yet populated, will seed')
  }

  if (existingCount > 0) {
    console.log(`  ✅ villages table already has ${existingCount} rows — SKIPPING seed (preserving existing data)`)
    console.log('     (Set FORCE_VILLAGE_RESEED=1 env var if you want to wipe and re-seed)')
    if (process.env.FORCE_VILLAGE_RESEED === '1') {
      console.log('     ⚠ FORCE_VILLAGE_RESEED=1 detected — wiping and re-seeding...')
    } else {
      return
    }
  }

  console.log('  Seeding villages...')
  const villagesPath = resolve(process.cwd(), 'public/data/villages.json')
  const villages = JSON.parse(readFileSync(villagesPath, 'utf-8'))
  console.log(`  Found ${villages.length} villages in source file`)

  // Clear existing (idempotent re-run) — only when we actually intend to seed
  await client.execute('DELETE FROM villages')

  const batchSize = 100
  let inserted = 0
  for (let i = 0; i < villages.length; i += batchSize) {
    const batch = villages.slice(i, i + batchSize)
    const stmts = batch.map((v) => ({
      sql: 'INSERT INTO villages (id, desa, full, msd_status) VALUES (?, ?, ?, ?)',
      args: [v.id, v.desa, v.full, v.msd_status || null],
    }))
    await client.batch(stmts, 'write')
    inserted += batch.length
    if (inserted % 2000 === 0 || inserted === villages.length) {
      console.log(`  → Inserted ${inserted}/${villages.length}`)
    }
  }
  console.log(`  ✓ All ${inserted} villages inserted`)
}

async function seedDemoPksAccounts() {
  console.log('\n🏭 [3/3] Seeding demo PKS accounts with fresh magic link tokens...')

  const demoAccounts = [
    { id: 'local-1', name: 'PKS Demo', pin: '1234', email: 'pks.demo@permata.app', pic: 'Budi Santoso', phone: '0812-1111-1111' },
    { id: 'local-2', name: 'PT Sawit Mandiri', pin: '2345', email: 'sawit.mandiri@permata.app', pic: 'Andi Wijaya', phone: '0812-2222-2222' },
    { id: 'local-3', name: 'PT Permata Inti Sawit', pin: '3456', email: 'permata.inti@permata.app', pic: 'Citra Lestari', phone: '0812-3333-3333' },
  ]

  for (const a of demoAccounts) {
    const token = randomToken()
    await client.execute({
      sql: `INSERT INTO pks_accounts (id, name, pin, email, pic_name, phone, magic_link_token)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              name=excluded.name, pin=excluded.pin, email=excluded.email,
              pic_name=excluded.pic_name, phone=excluded.phone,
              magic_link_token=excluded.magic_link_token`,
      args: [a.id, a.name, a.pin, a.email, a.pic, a.phone, token],
    })
    console.log(`  ✓ ${a.name} | ${a.email} | token: ${token.slice(0, 12)}...`)
  }
}

async function summary() {
  console.log('\n📊 Summary:')
  const tables = ['pks_accounts', 'ttp_reports', 'supplier_tbs', 'agen_pengumpul', 'farmer', 'villages', 'ndpe_submissions', 'ndpe_documents', 'pks_otp']
  for (const t of tables) {
    try {
      const r = await client.execute(`SELECT COUNT(*) as n FROM ${t}`)
      console.log(`  ${t}: ${(r.rows[0]).n}`)
    } catch (e) {
      console.log(`  ${t}: ❌ ${e.message}`)
    }
  }
}

async function main() {
  await runSchema()
  await seedVillages()
  await seedDemoPksAccounts()
  await summary()
  console.log('\n✅ Done! Database ready for production deploy.')
  console.log('   Next: set DATABASE_URL & DATABASE_AUTH_TOKEN in Vercel env vars.')
  await client.close()
}

main().catch((e) => {
  console.error('\n❌ Fatal error:', e.message)
  process.exit(1)
})
