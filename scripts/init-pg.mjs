/**
 * Initialize PostgreSQL (Neon) database: create schema + seed villages + seed PKS accounts.
 *
 * Usage:
 *   DATABASE_URL="postgres://user:pass@host/db" node scripts/init-pg.mjs
 *
 * This script:
 *   1. Runs init-pg-schema.sql (creates all tables + indexes + demo PKS accounts)
 *   2. Seeds villages table from public/data/villages.json (32,237 rows)
 *   3. Verifies row counts
 *
 * Safe to re-run (uses CREATE TABLE IF NOT EXISTS + ON CONFLICT DO NOTHING).
 */
import { neon } from '@neondatabase/serverless'
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(__dirname, '..')

const connectionString = process.env.DATABASE_URL
if (!connectionString || !connectionString.startsWith('postgres')) {
  console.error('ERROR: DATABASE_URL must be a postgres:// connection string')
  console.error('Set it to your Neon connection string, e.g.:')
  console.error('  DATABASE_URL="postgres://user:pass@ep-xxx.region.aws.neon.tech/dbname?sslmode=require" node scripts/init-pg.mjs')
  process.exit(1)
}

const sql = neon(connectionString)

// ============================================================
// Step 1: Run schema
// ============================================================
console.log('━━━ Step 1: Creating schema ━━━')
const schemaSql = readFileSync(resolve(ROOT, 'scripts/init-pg-schema.sql'), 'utf-8')

// Split on semicolons, but respect string literals (naive split would break on
// TO_CHAR format strings containing semicolons — though ours don't have any).
// We split on ";\n" (semicolon + newline) which is safe for our schema file.
// IMPORTANT: strip SQL line comments (-- ...) from each block, but do NOT
// discard the whole block if it started with a comment (that bug previously
// caused CREATE TABLE for villages/pks_otp/etc. to be silently skipped).
const statements = schemaSql
  .split(/;\s*\n/)
  .map((s) => s.trim())
  .map((s) => s.replace(/^--[^\n]*\n/gm, '').trim()) // strip leading/standalone -- comments
  .map((s) => s.replace(/--[^\n]*$/gm, '').trim())   // strip trailing -- comments
  .filter((s) => s.length > 0)

for (const stmt of statements) {
  try {
    await sql.query(stmt)
    // Print first 70 chars of statement for progress
    const preview = stmt.replace(/\s+/g, ' ').slice(0, 70)
    console.log(`  ✅ ${preview}...`)
  } catch (e) {
    // "already exists" errors are OK (IF NOT EXISTS should prevent them, but
    // just in case the index exists with a different name)
    if (e.message.includes('already exists')) {
      console.log(`  ⏭️  already exists: ${stmt.slice(0, 50)}...`)
    } else {
      console.error(`  ❌ ${e.message}`)
      console.error(`     Statement: ${stmt.slice(0, 100)}...`)
    }
  }
}

// ============================================================
// Step 2: Seed villages from villages.json
// ============================================================
console.log('\n━━━ Step 2: Seeding villages ━━━')
const villagesPath = resolve(ROOT, 'public/data/villages.json')
console.log(`  Reading ${villagesPath}...`)
const villages = JSON.parse(readFileSync(villagesPath, 'utf-8'))
console.log(`  Found ${villages.length} villages`)

// Check if villages already seeded
const existing = await sql`SELECT COUNT(*)::int as cnt FROM villages`
if (existing[0].cnt > 0) {
  console.log(`  ⏭️  villages already has ${existing[0].cnt} rows — skipping seed`)
} else {
  // Batch insert using unnest for performance
  const batchSize = 1000
  let inserted = 0
  for (let i = 0; i < villages.length; i += batchSize) {
    const batch = villages.slice(i, i + batchSize)
    const ids = batch.map((v) => v.id)
    const desas = batch.map((v) => v.desa || null)
    const fulls = batch.map((v) => v.full || null)
    const msds = batch.map((v) => v.msd_status || null)

    await sql`
      INSERT INTO villages (id, desa, "full", msd_status)
      SELECT * FROM unnest(
        ${ids}::int[],
        ${desas}::text[],
        ${fulls}::text[],
        ${msds}::text[]
      )
      ON CONFLICT (id) DO NOTHING
    `
    inserted += batch.length
    if (inserted % 5000 === 0 || inserted === villages.length) {
      console.log(`  → Inserted ${inserted}/${villages.length}`)
    }
  }
  console.log(`  ✅ Inserted ${inserted} villages`)
}

// ============================================================
// Step 3: Verify
// ============================================================
console.log('\n━━━ Step 3: Verification ━━━')
const tables = ['pks_accounts', 'villages', 'ttp_reports', 'supplier_tbs', 'agen_pengumpul', 'farmer', 'ndpe_submissions', 'ndpe_documents', 'pks_otp']
for (const tbl of tables) {
  try {
    const result = await sql`SELECT COUNT(*)::int as cnt FROM ${sql.unsafe(tbl)}`
    console.log(`  ${tbl}: ${result[0].cnt} rows`)
  } catch (e) {
    console.log(`  ${tbl}: ERROR — ${e.message}`)
  }
}

console.log('\n✅ PostgreSQL initialization complete!')
console.log('\nNext steps:')
console.log('  1. Set DATABASE_URL in Vercel environment variables')
console.log('  2. Remove DATABASE_AUTH_TOKEN (not needed for PostgreSQL)')
console.log('  3. Deploy to Vercel — app will use PostgreSQL automatically')
