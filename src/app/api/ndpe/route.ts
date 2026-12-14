import { NextRequest, NextResponse } from 'next/server'
import { createSubmission, updateSubmission, getSubmission, listSubmissions } from '@/lib/ndpe/db'

export const runtime = 'nodejs'

// GET /api/ndpe            → list all submissions (admin dashboard)
// GET /api/ndpe?id=xxx     → get one submission with its documents
export async function GET(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get('id')
    if (id) {
      const submission = await getSubmission(id)
      if (!submission) return NextResponse.json({ error: 'Tidak ditemukan' }, { status: 404 })
      return NextResponse.json(submission)
    }
    const submissions = await listSubmissions()
    return NextResponse.json(submissions)
  } catch (e: any) {
    console.error('GET /api/ndpe error:', e)
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}

// POST /api/ndpe — create a new draft/submission
export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const submission = await createSubmission(body)
    return NextResponse.json(submission, { status: 201 })
  } catch (e: any) {
    console.error('POST /api/ndpe error:', e)
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}

// PATCH /api/ndpe?id=xxx — update an existing draft/submission
export async function PATCH(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get('id')
    if (!id) return NextResponse.json({ error: 'id wajib diisi' }, { status: 400 })
    const body = await req.json()
    const submission = await updateSubmission(id, body)
    return NextResponse.json(submission)
  } catch (e: any) {
    console.error('PATCH /api/ndpe error:', e)
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}
