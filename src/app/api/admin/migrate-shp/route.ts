import { NextResponse } from 'next/server'
import { getClient } from '@/lib/db'

// POST /api/admin/migrate-shp — adds shp_link column to supplier_tbs
// TEMPORARILY PUBLIC for one-time migration.

export async function POST() {
  const client = getClient()
  try {
    const tableInfo = await client.execute("PRAGMA table_info(supplier_tbs)")
    const columns = tableInfo.rows.map((r: any) => r.name)
    if (!columns.includes('shp_link')) {
      await client.execute('ALTER TABLE supplier_tbs ADD COLUMN shp_link TEXT')
      return NextResponse.json({ success: true, message: 'Added shp_link column' })
    }
    return NextResponse.json({ success: true, message: 'shp_link already exists' })
  } catch (e: any) {
    return NextResponse.json({ success: false, error: e.message }, { status: 500 })
  }
}

export async function GET() { return POST() }
