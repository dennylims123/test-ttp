// Migration: add Email + OTP + Magic Link support to pks_accounts.
// Works on BOTH local SQLite and Turso (auto-detects from env vars).
// Run with:
//   DATABASE_URL="libsql://..." DATABASE_AUTH_TOKEN="..." node scripts/migrate-add-access-keys.mjs
// Or for local:
//   node scripts/migrate-add-access-keys.mjs  (uses default local DB path)
import { createClient } from '@libsql/client'
import { randomBytes } from 'node:crypto'

const dbUrl = process.env.DATABASE_URL || 'file:/home/z/my-project/db/custom.db'
const dbAuthToken = process.env.DATABASE_AUTH_TOKEN || ''
const client = createClient(dbUrl.startsWith('file:') ? { url: dbUrl } : { url: dbUrl, authToken: dbAuthToken })

console.log(`🔗 Connecting to: ${dbUrl}`)

function generateMagicToken() {
  return randomBytes(16).toString('hex')
}

async function columnExists(table, col) {
  const r = await client.execute(`PRAGMA table_info(${table})`)
  return r.rows.some((row) => row.name === col)
}

async function tableExists(name) {
  const r = await client.execute({
    sql: `SELECT name FROM sqlite_master WHERE type='table' AND name=?`,
    args: [name],
  })
  return r.rows.length > 0
}

console.log('=== Migration: add Email + OTP + Magic Link ===')

const cols = [
  { name: 'email', type: 'TEXT' },
  { name: 'magic_link_token', type: 'TEXT' },
  { name: 'magic_link_expires_at', type: 'TEXT' },
  { name: 'pic_name', type: 'TEXT' },
  { name: 'phone', type: 'TEXT' },
]

for (const c of cols) {
  if (!(await columnExists('pks_accounts', c.name))) {
    await client.execute(`ALTER TABLE pks_accounts ADD COLUMN ${c.name} ${c.type}`)
    console.log(`Added column: pks_accounts.${c.name}`)
  } else {
    console.log(`Column already exists: pks_accounts.${c.name}`)
  }
}

if (!(await tableExists('pks_otp'))) {
  await client.execute(`
    CREATE TABLE pks_otp (
      id TEXT PRIMARY KEY,
      pks_account_id TEXT NOT NULL,
      email TEXT NOT NULL,
      code TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    )
  `)
  await client.execute(`CREATE INDEX IF NOT EXISTS idx_pks_otp_account ON pks_otp(pks_account_id)`)
  await client.execute(`CREATE INDEX IF NOT EXISTS idx_pks_otp_expires ON pks_otp(expires_at)`)
  console.log('Created table: pks_otp')
} else {
  console.log('Table already exists: pks_otp')
}

const demoAccounts = [
  { id: 'local-1', name: 'PKS Demo', email: 'pks.demo@permata.app', pic: 'Budi Santoso', phone: '0812-1111-1111' },
  { id: 'local-2', name: 'PT Sawit Mandiri', email: 'sawit.mandiri@permata.app', pic: 'Andi Wijaya', phone: '0812-2222-2222' },
  { id: 'local-3', name: 'PT Permata Inti Sawit', email: 'permata.inti@permata.app', pic: 'Citra Lestari', phone: '0812-3333-3333' },
]

for (const a of demoAccounts) {
  const token = generateMagicToken()
  await client.execute({
    sql: `UPDATE pks_accounts SET email = ?, pic_name = ?, phone = ?, magic_link_token = ? WHERE id = ? AND magic_link_token IS NULL`,
    args: [a.email, a.pic, a.phone, token, a.id],
  })
  console.log(`Backfilled ${a.name}: email=${a.email}, token=${token.slice(0, 8)}...`)
}

const all = await client.execute('SELECT id, name, pin, email, pic_name, phone, magic_link_token FROM pks_accounts')
console.log('\nFinal pks_accounts:')
for (const r of all.rows) {
  const a = r
  console.log(`  - ${a.name} | pin=${a.pin} | email=${a.email} | pic=${a.pic_name} | token=${(a.magic_link_token || '').slice(0, 12)}...`)
}

await client.close()
console.log('\nDone.')
