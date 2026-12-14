/**
 * Live integration test: verify the db-client wrapper works against Neon.
 * Uses @neondatabase/serverless directly + replicates the wrapper's conversion
 * logic to confirm end-to-end behavior.
 *
 * Usage: DATABASE_URL="postgres://..." node scripts/test-neon-live.mjs
 */
import { neon } from '@neondatabase/serverless'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)

const connectionString = process.env.DATABASE_URL
if (!connectionString?.startsWith('postgres')) {
  console.error('ERROR: DATABASE_URL must be a postgres:// string')
  process.exit(1)
}

const sql = neon(connectionString, { arrayMode: false, fullResults: true })

// ===== Wrapper logic (mirrors src/lib/db-client.ts) =====
function convertPlaceholders(s) {
  let out = '', inStr = false, idx = 0
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (c === "'" && s[i - 1] !== '\\') { inStr = !inStr; out += c; continue }
    if (c === '?' && !inStr) { idx++; out += `$${idx}`; continue }
    out += c
  }
  return out
}
function quoteReservedKeywords(sqlStr) {
  const keywords = ['full']
  let result = sqlStr
  for (const kw of keywords) {
    const re = new RegExp(`(?<![A-Za-z0-9_"])${kw}(?![A-Za-z0-9_"])`, 'gi')
    result = result.replace(re, (match, offset) => {
      let qc = 0
      for (let i = 0; i < offset; i++) if (result[i] === "'" && result[i - 1] !== '\\') qc++
      if (qc % 2 === 1) return match
      return `"${match}"`
    })
  }
  return result
}
function convertLikeToIlike(s) {
  let out = '', inStr = false, i = 0
  while (i < s.length) {
    const ch = s[i]
    if (ch === "'" && s[i - 1] !== '\\') { inStr = !inStr; out += ch; i++; continue }
    if (!inStr) {
      if (s.slice(i, i + 8).match(/^NOT\s+LIKE$/i)) { out += 'NOT ILIKE'; i += 8; continue }
      if (s.slice(i, i + 4).match(/^LIKE$/i)) {
        const prev = out[out.length - 1] || ' '
        const next = s[i + 4] || ' '
        if (/\s|\(/.test(prev) && /\s|'/.test(next)) { out += 'ILIKE'; i += 4; continue }
      }
    }
    out += ch; i++
  }
  return out
}
function normalizePgSql(s) {
  const pm = s.match(/^PRAGMA\s+table_info\(\s*([^)]+)\s*\)/i)
  if (pm) {
    const tbl = pm[1].replace(/['"]/g, '')
    return `SELECT column_name AS name, data_type AS type FROM information_schema.columns WHERE table_name = '${tbl.toLowerCase()}'`
  }
  s = s.replace(/datetime\(\s*'now'\s*\)/gi, "TO_CHAR(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"')")
  s = s.replace(/GROUP_CONCAT\(\s*([^,)]+?)\s*,\s*([^)]+?)\s*\)/gi, 'STRING_AGG(($1)::text, $2)')
  s = s.replace(/GROUP_CONCAT\(\s*([^,)]+?)\s*\)/gi, "STRING_AGG(($1)::text, ',')")
  s = quoteReservedKeywords(s)
  s = convertLikeToIlike(s)
  return s
}
async function execute(sqlOrStmt) {
  let sqlStr, args
  if (typeof sqlOrStmt === 'string') { sqlStr = sqlOrStmt; args = [] }
  else { sqlStr = sqlOrStmt.sql; args = sqlOrStmt.args ?? [] }
  const pgSql = normalizePgSql(convertPlaceholders(sqlStr))
  const result = await sql.query(pgSql, args)
  return { rows: result.rows || [], rowsAffected: result.rowCount || 0 }
}

// ===== Tests =====
let passed = 0, failed = 0
async function test(name, fn) {
  try {
    await fn()
    console.log(`  ✅ ${name}`)
    passed++
  } catch (e) {
    console.log(`  ❌ ${name}`)
    console.log(`     ${e.message}`)
    failed++
  }
}

console.log('\n━━━ Live Integration Test: db-client wrapper vs Neon ━━━\n')

await test('SELECT version()', async () => {
  const r = await execute('SELECT version() as v')
  if (!r.rows[0]?.v) throw new Error('no version returned')
  console.log(`     PG version: ${r.rows[0].v.slice(0, 50)}...`)
})

await test('SELECT with ? placeholder auto-conversion', async () => {
  const r = await execute({ sql: 'SELECT ?::int as x', args: [42] })
  if (r.rows[0]?.x !== 42) throw new Error(`expected 42, got ${r.rows[0]?.x}`)
})

await test('Village autocomplete (full keyword + LIKE)', async () => {
  const r = await execute({
    sql: 'SELECT id, desa, full, msd_status FROM villages WHERE desa LIKE ? OR full LIKE ? ORDER BY desa ASC LIMIT ?',
    args: ['%sawah%', '%sawah%', 5],
  })
  if (r.rows.length === 0) throw new Error('no villages matched')
  console.log(`     Found ${r.rows.length} villages matching "sawah"`)
  console.log(`     Sample: ${r.rows[0].desa} | ${(r.rows[0].full || '').slice(0, 60)}`)
})

await test('Count villages = 32237', async () => {
  const r = await execute('SELECT COUNT(*) as cnt FROM villages')
  const count = Number(r.rows[0].cnt)
  if (count !== 32237) throw new Error(`expected 32237, got ${count}`)
  console.log(`     ${count} villages in database`)
})

await test('PKS accounts seeded (3 demo accounts)', async () => {
  const r = await execute('SELECT id, name, pin, email FROM pks_accounts ORDER BY id')
  if (r.rows.length < 3) throw new Error(`expected >=3, got ${r.rows.length}`)
  console.log(`     ${r.rows.length} PKS accounts:`)
  for (const row of r.rows) console.log(`       ${row.id}: ${row.name} (${row.email})`)
})

await test('PRAGMA table_info(villages) emulation', async () => {
  const r = await execute('PRAGMA table_info(villages)')
  if (!Array.isArray(r.rows) || r.rows.length === 0) throw new Error('no rows returned')
  const cols = r.rows.map((row) => row.name)
  if (!cols.includes('full')) throw new Error(`full column missing: ${cols}`)
  console.log(`     Columns: ${cols.join(', ')}`)
})

await test('datetime(\'now\') conversion in SELECT', async () => {
  const r = await execute({ sql: "SELECT datetime('now') as now_ts", args: [] })
  if (!r.rows[0]?.now_ts) throw new Error('no timestamp returned')
  console.log(`     Now: ${r.rows[0].now_ts}`)
})

await test('LOWER(desa) IN clause (functional index path)', async () => {
  const r = await execute({
    sql: 'SELECT desa, msd_status FROM villages WHERE LOWER(desa) IN (?, ?) LIMIT 5',
    args: ['sawah besar', 'sawah kecil'],
  })
  console.log(`     Matched ${r.rows.length} villages`)
})

await test('Empty table query (ttp_reports)', async () => {
  const r = await execute('SELECT id, name, status FROM ttp_reports ORDER BY created_at DESC LIMIT 10')
  if (!Array.isArray(r.rows)) throw new Error('rows is not array')
  console.log(`     ttp_reports has ${r.rows.length} rows (expected 0 on fresh DB)`)
})

await test('NOT LIKE → NOT ILIKE', async () => {
  const r = await execute({
    sql: 'SELECT COUNT(*) as cnt FROM villages WHERE desa NOT LIKE ?',
    args: ['%xxx%'],
  })
  if (Number(r.rows[0].cnt) !== 32237) throw new Error(`expected 32237, got ${r.rows[0].cnt}`)
  console.log(`     NOT ILIKE matched all 32237 villages (no village contains 'xxx')`)
})

console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed > 0 ? 1 : 0)
