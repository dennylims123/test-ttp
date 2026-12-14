/**
 * Migration: add functional index on LOWER(villages.desa) to speed up
 * the batch msd_status lookups done by getMsdStatusBatch().
 *
 * Run once against the Turso database:
 *   node /home/z/my-project/scripts/migrate-add-villages-index.mjs
 *
 * This is a WRITE operation (DDL), which is not blocked by the Turso
 * free-tier read quota. Safe to re-run (uses IF NOT EXISTS).
 */
import { createClient } from '@libsql/client'

const url = process.env.DATABASE_URL
const authToken = process.env.DATABASE_AUTH_TOKEN

if (!url) {
  console.error('DATABASE_URL is not set. Export it from .env first:')
  console.error('  export $(grep -v "^#" .env | xargs) && node scripts/migrate-add-villages-index.mjs')
  process.exit(1)
}

const client = createClient({ url, authToken })

const statements = [
  // Functional index for LOWER(desa) — used by getMsdStatusBatch's IN(LOWER(desa)) clause.
  // Note: SQLite supports expression indexes since 3.9; Turso is on a modern SQLite.
  'CREATE INDEX IF NOT EXISTS idx_villages_desa_lower ON villages(LOWER(desa))',
  // Keep the existing plain index too (used by the LIKE-prefix search fallback in searchVillages).
  'CREATE INDEX IF NOT EXISTS idx_villages_desa ON villages(desa)',
]

for (const sql of statements) {
  try {
    await client.execute(sql)
    console.log('✅', sql)
  } catch (e) {
    console.error('❌', sql, '→', e.message)
  }
}

console.log('\nDone. Verify with:')
console.log("  SELECT name, sql FROM sqlite_master WHERE type='index' AND tbl_name='villages'")
