/**
 * PostgreSQL (Neon) database client — libsql-compatible API wrapper.
 *
 * Why: The app was originally written for @libsql/client (Turso/SQLite). This
 * wrapper preserves the libsql API surface so the rest of the codebase
 * (src/lib/db.ts, route handlers, etc.) does NOT need to change its query
 * style. Only this file knows about PostgreSQL under the hood.
 *
 * API compatibility:
 *   - client.execute(sql: string)                    → rows[]
 *   - client.execute({ sql, args })                  → { rows, ... }
 *   - client.batch(stmts: [{sql,args}], mode?)       → results[]
 *
 * Internally:
 *   - Uses @neondatabase/serverless HTTP driver (works on Vercel serverless)
 *   - Auto-converts SQLite ? placeholders → PostgreSQL $1, $2, ...
 *   - Returns { rows } shape identical to libsql's ResultSet
 *
 * Connection: reads DATABASE_URL (postgres://...). If the URL starts with
 * libsql:// or file:, falls back to @libsql/client (local dev / Turso).
 */

import { neon, type NeonQueryFunction } from '@neondatabase/serverless'

export interface ResultSet {
  rows: Record<string, any>[]
  /** Number of affected rows (libsql calls this `rowsAffected`). */
  rowsAffected?: number
  lastInsertRowid?: any
  columns?: string[]
}

export interface Stmt {
  sql: string
  args?: any[]
}

interface Client {
  execute(sqlOrStmt: string | Stmt): Promise<ResultSet>
  batch(stmts: Stmt[], _mode?: string): Promise<ResultSet[]>
}

let _pgClient: Client | null = null
let _libsqlClient: Client | null = null

/**
 * Convert a SQLite-style SQL string (? placeholders) to PostgreSQL ($1, $2, ...).
 * Skips ? inside single-quoted string literals.
 */
function convertPlaceholders(sql: string): string {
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

/**
 * PostgreSQL-specific SQL fixups applied AFTER placeholder conversion.
 * Handles common SQLite-isms that would otherwise break on PostgreSQL.
 */
function normalizePgSql(sql: string): string {
  let s = sql

  // PRAGMA table_info(tbl) → SELECT from information_schema (returns compatible shape)
  // libsql returns rows like { name, type, ... }; we emulate with just { name, type }
  const pragmaMatch = s.match(/^PRAGMA\s+table_info\(\s*([^)]+)\s*\)/i)
  if (pragmaMatch) {
    const tbl = pragmaMatch[1].replace(/['"]/g, '')
    s = `SELECT column_name AS name, data_type AS type FROM information_schema.columns WHERE table_name = '${tbl.toLowerCase()}'`
    return s
  }

  // datetime('now') → ISO 8601 UTC timestamp string (matches SQLite's default output)
  s = s.replace(/datetime\(\s*'now'\s*\)/gi, "TO_CHAR(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"')")

  // GROUP_CONCAT(x) → STRING_AGG(x::text, ',')
  // GROUP_CONCAT(x, sep) → STRING_AGG(x::text, sep)
  s = s.replace(/GROUP_CONCAT\(\s*([^,)]+?)\s*,\s*([^)]+?)\s*\)/gi, 'STRING_AGG(($1)::text, $2)')
  s = s.replace(/GROUP_CONCAT\(\s*([^,)]+?)\s*\)/gi, "STRING_AGG(($1)::text, ',')")

  // Quote PostgreSQL reserved keywords used as column names.
  // In our schema, `full` is a column in the villages table (holds the full
  // hierarchical name). `FULL` is reserved in PostgreSQL (FULL JOIN) but valid
  // in SQLite, so bare `full` identifiers must be quoted as `"full"`.
  // Safe because we never use FULL JOIN in our queries.
  s = quoteReservedKeywords(s)

  // LIKE → ILIKE (SQLite LIKE is case-insensitive for ASCII; PostgreSQL LIKE is case-sensitive).
  // Must run BEFORE placeholder conversion has already happened — this operates on the
  // post-placeholder SQL. Use word boundaries to avoid matching "LIKE" inside string literals.
  // Handle: NOT LIKE → NOT ILIKE, LIKE → ILIKE
  // We need to be careful not to match "LIKE" inside single-quoted strings.
  s = convertLikeToIlike(s)

  return s
}

/**
 * Convert SQL LIKE → ILIKE (case-insensitive) outside of string literals.
 * Handles "NOT LIKE" → "NOT ILIKE" and "LIKE" → "ILIKE".
 */
function convertLikeToIlike(sql: string): string {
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
      // Check for "NOT LIKE" (case-insensitive, word-boundary)
      const notLike = sql.slice(i, i + 8).match(/^NOT\s+LIKE$/i)
      if (notLike) {
        out += 'NOT ILIKE'
        i += 8
        // Skip trailing space if any (will be picked up next iteration)
        continue
      }
      // Check for "LIKE" (case-insensitive, word-boundary)
      const like = sql.slice(i, i + 4).match(/^LIKE$/i)
      if (like) {
        // Verify word boundary: previous char must be whitespace or ( and next char must be space or '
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

/**
 * Quote PostgreSQL reserved keywords used as bare identifiers.
 *
 * Our `villages` table has a column named `full` (holds the full hierarchical
 * name like "Desa, Kecamatan, Kabupaten, Provinsi"). `FULL` is a reserved
 * keyword in PostgreSQL (used in FULL JOIN), so a bare `full` identifier breaks
 * the parser. We wrap bare `full` occurrences in double quotes → `"full"`.
 *
 * Only matches bare identifiers OUTSIDE string literals, and only when surrounded
 * by SQL-identifier boundaries (whitespace, comma, paren, dot, =, etc.) so it
 * won't touch `full` inside string literals or as part of a longer identifier
 * (e.g. `full_text`, `p1m_full`) — those need the word boundary on both sides.
 */
function quoteReservedKeywords(sql: string): string {
  // Reserved keywords in our schema that we use as column names.
  // `full` is the main one; `user`, `end`, `year` are not present in our queries.
  const keywords = ['full']
  let result = sql
  for (const kw of keywords) {
    // Word-boundary regex; case-insensitive.
    // Boundary chars we accept on either side: anything that's not [A-Za-z0-9_"]
    // This means `full` preceded/followed by space, comma, paren, dot, =, etc. gets quoted,
    // but `full_text`, `"full"`, `p1m_full` are left alone.
    const re = new RegExp(`(?<![A-Za-z0-9_"])${kw}(?![A-Za-z0-9_"])`, 'gi')
    result = result.replace(re, (match, offset) => {
      // Check we're not inside a single-quoted string literal.
      // Count unescaped single quotes before this position — if odd, we're in a string.
      let quoteCount = 0
      for (let i = 0; i < offset; i++) {
        if (result[i] === "'" && result[i - 1] !== '\\') quoteCount++
      }
      if (quoteCount % 2 === 1) return match // inside string — leave alone
      return `"${match}"`
    })
  }
  return result
}

function getPgClient(): Client {
  if (_pgClient) return _pgClient
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set. For PostgreSQL, use a postgres:// connection string.')
  }
  // Neon HTTP query function (tagged-template by default, but also supports sql.query(string, params))
  const sql: NeonQueryFunction<false, true> = neon(connectionString, {
    arrayMode: false,
    fullResults: true,
  })

  _pgClient = {
    async execute(sqlOrStmt: string | Stmt): Promise<ResultSet> {
      let sqlStr: string
      let args: any[]
      if (typeof sqlOrStmt === 'string') {
        sqlStr = sqlOrStmt
        args = []
      } else {
        sqlStr = sqlOrStmt.sql
        args = sqlOrStmt.args ?? []
      }
      const pgSql = normalizePgSql(convertPlaceholders(sqlStr))
      // Neon's sql.query() supports $1, $2 placeholders + params array.
      // fullResults:true returns { rows, fields, command, rowCount }.
      const result = await (sql as any).query(pgSql, args)
      return {
        rows: result.rows || [],
        rowsAffected: typeof result.rowCount === 'number' ? result.rowCount : 0,
        columns: (result.fields || []).map((f: any) => f.name),
      }
    },

    async batch(stmts: Stmt[], _mode?: string): Promise<ResultSet[]> {
      // Neon HTTP driver does not support multi-statement transactions in a single
      // round-trip the way libsql does. Execute sequentially — semantically equivalent
      // for our usage (we only use batch() for bulk INSERTs of villages/PKS data).
      const results: ResultSet[] = []
      for (const stmt of stmts) {
        const r = await _pgClient!.execute(stmt)
        results.push(r)
      }
      return results
    },
  }
  return _pgClient
}

async function getLibsqlClient(): Promise<Client> {
  if (_libsqlClient) return _libsqlClient
  const { createClient } = await import('@libsql/client')
  const url = process.env.DATABASE_URL!
  const authToken = process.env.DATABASE_AUTH_TOKEN
  let inner
  if (url.startsWith('libsql://') || url.startsWith('https://')) {
    inner = createClient({ url, authToken })
  } else {
    inner = createClient({ url })
  }
  _libsqlClient = {
    async execute(sqlOrStmt: string | Stmt): Promise<ResultSet> {
      const r = await inner.execute(sqlOrStmt as any)
      return r as unknown as ResultSet
    },
    async batch(stmts: Stmt[], mode?: string): Promise<ResultSet[]> {
      const r = await inner.batch(stmts as any, mode as any)
      return r as unknown as ResultSet[]
    },
  }
  return _libsqlClient
}

/**
 * Get the database client. Auto-detects PostgreSQL vs libsql based on DATABASE_URL scheme:
 *   - postgres:// or postgresql:// → Neon PostgreSQL (HTTP driver, sync init)
 *   - libsql:// or https:// or file: → libsql (Turso / local SQLite, sync createClient)
 *
 * Always synchronous: libsql's createClient() is itself sync; we just lazy-import
 * the module on first call (the dynamic import returns a promise, but we resolve
 * it eagerly via top-level await on module load).
 */
export function getClient(): Client {
  const url = process.env.DATABASE_URL
  if (!url) {
    throw new Error('DATABASE_URL is not set')
  }
  if (url.startsWith('postgres://') || url.startsWith('postgresql://')) {
    return getPgClient()
  }
  // libsql path — client must already be initialized (we kick off init at module load).
  if (_libsqlClient) return _libsqlClient
  // Fall through to sync init via createClient (the dynamic import in
  // getLibsqlClient is only needed once; subsequent calls hit the cache).
  // To keep getClient() sync, we use the sync createClient directly here.
  return getLibsqlClientSync()
}

/**
 * Async variant — use in scripts/tests where you can await initialization.
 * For route handlers, getClient() (sync) is fine because libsql's createClient
 * is itself synchronous.
 */
export async function getClientAsync(): Promise<Client> {
  const url = process.env.DATABASE_URL
  if (!url) {
    throw new Error('DATABASE_URL is not set')
  }
  if (url.startsWith('postgres://') || url.startsWith('postgresql://')) {
    return getPgClient()
  }
  return getLibsqlClient()
}

/** Synchronous libsql init — createClient() does not do I/O, so this is safe. */
function getLibsqlClientSync(): Client {
  if (_libsqlClient) return _libsqlClient
  // We require synchronously via a small indirection: createClient is sync,
  // but we want to lazy-load @libsql/client only when needed (so PostgreSQL
  // deployments don't pay the import cost).
  // Use Node's require for sync import — works in Next.js server runtime.
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { createClient } = require('@libsql/client') as typeof import('@libsql/client')
  const url = process.env.DATABASE_URL!
  const authToken = process.env.DATABASE_AUTH_TOKEN
  let inner
  if (url.startsWith('libsql://') || url.startsWith('https://')) {
    inner = createClient({ url, authToken })
  } else {
    inner = createClient({ url })
  }
  _libsqlClient = {
    execute(sqlOrStmt: string | Stmt): Promise<ResultSet> {
      return inner.execute(sqlOrStmt as any) as Promise<ResultSet>
    },
    batch(stmts: Stmt[], mode?: string): Promise<ResultSet[]> {
      return inner.batch(stmts as any, mode as any) as Promise<ResultSet[]>
    },
  }
  return _libsqlClient
}
