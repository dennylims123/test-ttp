import { getClient } from '@/lib/db'
import { generateId } from '@/lib/ttp/db-helpers'
import { NDPE_DATA_FIELDS, NDPE_CHECKBOX_FIELDS } from './schema'

function rowToObj(row: Record<string, any>): any {
  const obj: any = {}
  for (const key in row) obj[key] = row[key]
  return obj
}

/** Normalize incoming form data before it hits the DB: JSON-encode checkbox arrays. */
function normalizeForDb(data: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {}
  for (const field of NDPE_DATA_FIELDS) {
    const v = data[field]
    if (NDPE_CHECKBOX_FIELDS.includes(field)) {
      out[field] = v ? JSON.stringify(v) : null
    } else if (v === undefined || v === '') {
      out[field] = null
    } else {
      out[field] = v
    }
  }
  return out
}

/** Parse a submission row back into a form-friendly shape: JSON-decode checkbox arrays. */
export function parseSubmission(row: Record<string, any>): any {
  const obj = rowToObj(row)
  for (const field of NDPE_CHECKBOX_FIELDS) {
    if (typeof obj[field] === 'string') {
      try {
        obj[field] = JSON.parse(obj[field])
      } catch {
        obj[field] = []
      }
    } else if (!obj[field]) {
      obj[field] = []
    }
  }
  return obj
}

export async function createSubmission(data: Record<string, any>): Promise<any> {
  const client = getClient()
  const id = generateId()
  const now = new Date().toISOString()
  const normalized = normalizeForDb(data)

  const cols = ['id', 'created_at', 'updated_at', 'status', 'form_version', ...NDPE_DATA_FIELDS]
  const placeholders = cols.map(() => '?').join(', ')
  const args = [id, now, now, data.status || 'DRAFT', data.formVersion || '1.0-nextjs', ...NDPE_DATA_FIELDS.map((f) => normalized[f])]

  await client.execute({
    sql: `INSERT INTO ndpe_submissions (${cols.join(', ')}) VALUES (${placeholders})`,
    args,
  })
  return getSubmission(id)
}

export async function updateSubmission(id: string, data: Record<string, any>): Promise<any> {
  const client = getClient()
  const now = new Date().toISOString()
  const normalized = normalizeForDb(data)

  const setCols = ['updated_at = ?', 'status = ?', ...NDPE_DATA_FIELDS.map((f) => `${f} = ?`)]
  if (data.status === 'SUBMITTED') setCols.push('submitted_at = ?')
  const args: any[] = [now, data.status || 'DRAFT', ...NDPE_DATA_FIELDS.map((f) => normalized[f])]
  if (data.status === 'SUBMITTED') args.push(now)
  args.push(id)

  await client.execute({
    sql: `UPDATE ndpe_submissions SET ${setCols.join(', ')} WHERE id = ?`,
    args,
  })
  return getSubmission(id)
}

export async function getSubmission(id: string): Promise<any | null> {
  const client = getClient()
  const result = await client.execute({ sql: 'SELECT * FROM ndpe_submissions WHERE id = ?', args: [id] })
  if (result.rows.length === 0) return null

  const docs = await client.execute({
    sql: 'SELECT * FROM ndpe_documents WHERE submission_id = ? ORDER BY created_at ASC',
    args: [id],
  })
  return { ...parseSubmission(result.rows[0]), documents: docs.rows.map(rowToObj) }
}

export async function listSubmissions(): Promise<any[]> {
  const client = getClient()
  const result = await client.execute(`
    SELECT s.*, (SELECT COUNT(*) FROM ndpe_documents WHERE submission_id = s.id) as document_count
    FROM ndpe_submissions s
    ORDER BY s.updated_at DESC
  `)
  return result.rows.map((row) => {
    const obj = parseSubmission(row)
    return { ...obj, _count: { documents: obj.document_count } }
  })
}

export async function deleteSubmission(id: string): Promise<void> {
  const client = getClient()
  await client.execute({ sql: 'DELETE FROM ndpe_submissions WHERE id = ?', args: [id] })
}

// ============= DOCUMENTS =============

export async function addDocument(submissionId: string, doc: { ref: string; fileName: string; url: string; size?: number }): Promise<any> {
  const client = getClient()
  const id = generateId()
  const now = new Date().toISOString()
  await client.execute({
    sql: 'INSERT INTO ndpe_documents (id, submission_id, ref, file_name, url, size, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    args: [id, submissionId, doc.ref, doc.fileName, doc.url, doc.size ?? null, now],
  })
  return { id, submissionId, ...doc, createdAt: now }
}

export async function deleteDocument(id: string): Promise<void> {
  const client = getClient()
  await client.execute({ sql: 'DELETE FROM ndpe_documents WHERE id = ?', args: [id] })
}

export async function getDocumentsForSubmission(submissionId: string): Promise<any[]> {
  const client = getClient()
  const result = await client.execute({
    sql: 'SELECT * FROM ndpe_documents WHERE submission_id = ? ORDER BY created_at ASC',
    args: [submissionId],
  })
  return result.rows.map(rowToObj)
}
