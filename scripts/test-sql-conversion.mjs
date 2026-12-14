/**
 * Test the SQL conversion logic in db-client.ts (placeholder, LIKE→ILIKE, datetime, PRAGMA).
 * Run: node /home/z/my-project/scripts/test-sql-conversion.mjs
 */

// ---- Copy of the conversion functions from src/lib/db-client.ts ----

function quoteReservedKeywords(sql) {
  const keywords = ['full']
  let result = sql
  for (const kw of keywords) {
    const re = new RegExp(`(?<![A-Za-z0-9_"])${kw}(?![A-Za-z0-9_"])`, 'gi')
    result = result.replace(re, (match, offset) => {
      let quoteCount = 0
      for (let i = 0; i < offset; i++) {
        if (result[i] === "'" && result[i - 1] !== '\\') quoteCount++
      }
      if (quoteCount % 2 === 1) return match
      return `"${match}"`
    })
  }
  return result
}

function convertPlaceholders(sql) {
  let out = ''
  let inString = false
  let paramIdx = 0
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i]
    if (ch === "'" && sql[i - 1] !== '\\') {
      inString = !inString
      out += ch
      continue
    }
    if (ch === '?' && !inString) {
      paramIdx++
      out += `$${paramIdx}`
      continue
    }
    out += ch
  }
  return out
}

function convertLikeToIlike(sql) {
  let out = ''
  let inString = false
  let i = 0
  while (i < sql.length) {
    const ch = sql[i]
    if (ch === "'" && sql[i - 1] !== '\\') {
      inString = !inString
      out += ch
      i++
      continue
    }
    if (!inString) {
      const notLike = sql.slice(i, i + 8).match(/^NOT\s+LIKE$/i)
      if (notLike) {
        out += 'NOT ILIKE'
        i += 8
        continue
      }
      const like = sql.slice(i, i + 4).match(/^LIKE$/i)
      if (like) {
        const prevChar = out[out.length - 1] || ' '
        const nextChar = sql[i + 4] || ' '
        if (/\s|\(/.test(prevChar) && /\s|'/.test(nextChar)) {
          out += 'ILIKE'
          i += 4
          continue
        }
      }
    }
    out += ch
    i++
  }
  return out
}

function normalizePgSql(sql) {
  let s = sql
  const pragmaMatch = s.match(/^PRAGMA\s+table_info\(\s*([^)]+)\s*\)/i)
  if (pragmaMatch) {
    const tbl = pragmaMatch[1].replace(/['"]/g, '')
    s = `SELECT column_name AS name, data_type AS type FROM information_schema.columns WHERE table_name = '${tbl.toLowerCase()}'`
    return s
  }
  s = s.replace(/datetime\(\s*'now'\s*\)/gi, "TO_CHAR(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"')")
  s = s.replace(/GROUP_CONCAT\(\s*([^,)]+?)\s*,\s*([^)]+?)\s*\)/gi, 'STRING_AGG(($1)::text, $2)')
  s = s.replace(/GROUP_CONCAT\(\s*([^,)]+?)\s*\)/gi, "STRING_AGG(($1)::text, ',')")
  s = quoteReservedKeywords(s)
  s = convertLikeToIlike(s)
  return s
}

function convert(sql) {
  return normalizePgSql(convertPlaceholders(sql))
}

// ---- Tests ----
let passed = 0
let failed = 0

function test(name, actual, expected) {
  if (actual === expected) {
    console.log(`  ✅ ${name}`)
    passed++
  } else {
    console.log(`  ❌ ${name}`)
    console.log(`     Expected: ${expected}`)
    console.log(`     Actual:   ${actual}`)
    failed++
  }
}

console.log('\n=== Placeholder Conversion (? → $N) ===')
test(
  'Simple SELECT with ?',
  convertPlaceholders('SELECT * FROM ttp_reports WHERE id = ?'),
  'SELECT * FROM ttp_reports WHERE id = $1'
)
test(
  'Multiple ? params',
  convertPlaceholders('INSERT INTO t (a, b, c) VALUES (?, ?, ?)'),
  'INSERT INTO t (a, b, c) VALUES ($1, $2, $3)'
)
test(
  '? inside string literal should NOT be converted',
  convertPlaceholders("SELECT * FROM t WHERE x = '?' AND y = ?"),
  "SELECT * FROM t WHERE x = '?' AND y = $1"
)
test(
  'IN clause with multiple ?',
  convertPlaceholders('SELECT * FROM t WHERE id IN (?, ?, ?)'),
  'SELECT * FROM t WHERE id IN ($1, $2, $3)'
)

console.log('\n=== LIKE → ILIKE ===')
test(
  'Simple LIKE',
  convertLikeToIlike("SELECT * FROM t WHERE name LIKE '%abc%'"),
  "SELECT * FROM t WHERE name ILIKE '%abc%'"
)
test(
  'NOT LIKE → NOT ILIKE',
  convertLikeToIlike("SELECT * FROM t WHERE name NOT LIKE '%abc%'"),
  "SELECT * FROM t WHERE name NOT ILIKE '%abc%'"
)
test(
  'LIKE inside string literal should NOT be converted',
  convertLikeToIlike("SELECT 'I LIKE pie' AS msg FROM t WHERE x LIKE ?"),
  "SELECT 'I LIKE pie' AS msg FROM t WHERE x ILIKE ?"
)
test(
  'Multiple LIKE in same query',
  convertLikeToIlike("SELECT * FROM t WHERE a LIKE ? OR b LIKE ?"),
  "SELECT * FROM t WHERE a ILIKE ? OR b ILIKE ?"
)

console.log('\n=== datetime(\'now\') ===')
test(
  'datetime in DEFAULT clause',
  normalizePgSql("created_at TEXT DEFAULT (datetime('now'))"),
  "created_at TEXT DEFAULT (TO_CHAR(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"'))"
)

console.log('\n=== PRAGMA table_info ===')
test(
  'PRAGMA conversion',
  normalizePgSql('PRAGMA table_info(villages)'),
  "SELECT column_name AS name, data_type AS type FROM information_schema.columns WHERE table_name = 'villages'"
)

console.log('\n=== GROUP_CONCAT ===')
test(
  'GROUP_CONCAT without separator',
  normalizePgSql('SELECT GROUP_CONCAT(name) FROM t'),
  "SELECT STRING_AGG((name)::text, ',') FROM t"
)

console.log('\n=== Reserved keyword quoting (full → "full") ===')
test(
  'SELECT with bare full column',
  quoteReservedKeywords('SELECT id, desa, full, msd_status FROM villages'),
  'SELECT id, desa, "full", msd_status FROM villages'
)
test(
  'full in WHERE clause',
  quoteReservedKeywords('SELECT * FROM villages WHERE full = ?'),
  'SELECT * FROM villages WHERE "full" = ?'
)
test(
  'full inside string literal NOT quoted',
  quoteReservedKeywords("SELECT 'the full text' AS msg, full FROM villages"),
  "SELECT 'the full text' AS msg, \"full\" FROM villages"
)
test(
  'full_text NOT touched (word boundary)',
  quoteReservedKeywords('SELECT full_text, fullness, full FROM t'),
  'SELECT full_text, fullness, "full" FROM t'
)
test(
  'already-quoted full NOT double-quoted',
  quoteReservedKeywords('SELECT id, "full" FROM villages'),
  'SELECT id, "full" FROM villages'
)
test(
  'full in INSERT column list',
  quoteReservedKeywords('INSERT INTO villages (id, desa, full, msd_status) VALUES (?, ?, ?, ?)'),
  'INSERT INTO villages (id, desa, "full", msd_status) VALUES (?, ?, ?, ?)'
)

console.log('\n=== Full conversion (placeholder + LIKE + datetime + keyword) ===')
test(
  'Village search query (LIKE + full)',
  convert("SELECT id, desa, full, msd_status FROM villages WHERE desa LIKE ? OR full LIKE ? ORDER BY desa ASC LIMIT ?"),
  "SELECT id, desa, \"full\", msd_status FROM villages WHERE desa ILIKE $1 OR \"full\" ILIKE $2 ORDER BY desa ASC LIMIT $3"
)
test(
  'Report search with LIKE',
  convert('SELECT * FROM ttp_reports r LEFT JOIN pks_accounts p ON r.pks_account_id = p.id WHERE (r.name LIKE ? OR r.pks_name LIKE ? OR p.name LIKE ?)'),
  'SELECT * FROM ttp_reports r LEFT JOIN pks_accounts p ON r.pks_account_id = p.id WHERE (r.name ILIKE $1 OR r.pks_name ILIKE $2 OR p.name ILIKE $3)'
)

console.log('\n=== Edge cases ===')
test(
  'Query with no placeholders or LIKE',
  convert('SELECT COUNT(*) as cnt FROM villages'),
  'SELECT COUNT(*) as cnt FROM villages'
)
test(
  'INSERT with datetime and ?',
  convert("INSERT INTO pks_otp (id, code, created_at) VALUES (?, ?, datetime('now'))"),
  "INSERT INTO pks_otp (id, code, created_at) VALUES ($1, $2, TO_CHAR(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"'))"
)

console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed > 0 ? 1 : 0)
