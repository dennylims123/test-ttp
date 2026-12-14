/**
 * Test Neon PostgreSQL connection.
 * Usage: DATABASE_URL="postgres://..." node scripts/test-neon-connection.mjs
 */
import { neon } from '@neondatabase/serverless'

const connectionString = process.env.DATABASE_URL
if (!connectionString) {
  console.error('ERROR: DATABASE_URL not set')
  process.exit(1)
}

console.log('Testing connection to Neon...')
console.log('Host:', connectionString.replace(/^[^@]+@/, '').replace(/\/.*$/, ''))

try {
  const sql = neon(connectionString)

  // Test 1: simple SELECT
  const version = await sql`SELECT version()`
  console.log('✅ Connection OK')
  console.log('   PostgreSQL version:', version[0].version.slice(0, 60))

  // Test 2: current database
  const db = await sql`SELECT current_database() as db, current_user as user`
  console.log('   Database:', db[0].db)
  console.log('   User:', db[0].user)

  // Test 3: list existing tables
  const tables = await sql`
    SELECT table_name FROM information_schema.tables
    WHERE table_schema = 'public'
    ORDER BY table_name
  `
  console.log('   Existing tables:', tables.length === 0 ? '(none — schema not yet created)' : tables.map(t => t.table_name).join(', '))

  console.log('\n✅ All connection tests passed — ready for schema initialization')
} catch (e) {
  console.error('❌ Connection failed:', e.message)
  if (e.message.includes('channel_binding')) {
    console.error('\nTip: try removing "channel_binding=require" from the connection string')
  }
  if (e.message.includes('password')) {
    console.error('\nTip: check the password in the connection string')
  }
  process.exit(1)
}
