import ExcelJS from 'exceljs'
import { NDPE_SECTIONS, NDPE_CHECKBOX_FIELDS } from './schema'

// Raw row shape from libsql
interface RawSubmission {
  id: string
  created_at: string
  updated_at: string
  status: string
  form_version: string
  submitted_at: string | null
  [key: string]: any
}

interface RawDocument {
  id: string
  submission_id: string
  ref: string
  file_name: string
  url: string
  size: number | null
  created_at: string
}

/**
 * Export a single NDPE submission to an Excel workbook with 3 sheets:
 *  1. "Kuesioner" — flattened Q&A, one row per question
 *  2. "Dokumen"   — list of uploaded evidence documents
 *  3. "Ringkasan" — KPI summary (score per section, total score, risk)
 */
export async function exportNdpeSubmissionToExcel(
  submission: RawSubmission,
  documents: RawDocument[],
  options: { sectionCompletion?: { sectionId: number; sectionTitle: string; filled: boolean }[]; score?: number; risk?: string; filledSections?: number; totalSections?: number } = {}
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'Permata Group — NDPE Dashboard'
  wb.created = new Date()

  const company = submission.q02_namaPerusahaan || '(tanpa nama)'
  const safeCompany = company.replace(/[^\w-]+/g, '_').slice(0, 40)
  const dateStr = new Date(submission.updated_at || submission.created_at).toISOString().slice(0, 10)

  // ===== Sheet 1: Ringkasan =====
  const summarySheet = wb.addWorksheet('Ringkasan', {
    properties: { tabColor: '083838' },
    views: [{ showGridLines: false }],
  })
  summarySheet.columns = [{ width: 32 }, { width: 60 }]

  // Title
  summarySheet.mergeCells('A1:B1')
  const titleCell = summarySheet.getCell('A1')
  titleCell.value = 'NDPE Compliance — Summary Report'
  titleCell.font = { name: 'Plus Jakarta Sans', size: 16, bold: true, color: { argb: 'FFFFFFFF' } }
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF083838' } }
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }
  summarySheet.getRow(1).height = 32

  summarySheet.getRow(2).height = 8

  // Metadata rows
  const meta: [string, string][] = [
    ['Perusahaan', company],
    ['Group', submission.q03_groupPerusahaan || '-'],
    ['Kapasitas PKS', submission.q04_kapasitasPKS || '-'],
    ['Status', submission.status === 'SUBMITTED' ? 'TERKIRIM' : 'DRAFT'],
    ['Form Version', submission.form_version || '1.0-nextjs'],
    ['Dibuat', new Date(submission.created_at).toLocaleString('id-ID')],
    ['Diperbarui', new Date(submission.updated_at).toLocaleString('id-ID')],
    ['Dikirim', submission.submitted_at ? new Date(submission.submitted_at).toLocaleString('id-ID') : '-'],
    ['Submission ID', submission.id],
  ]
  let row = 3
  for (const [label, value] of meta) {
    const c1 = summarySheet.getCell(`A${row}`)
    c1.value = label
    c1.font = { name: 'Plus Jakarta Sans', size: 10, bold: true, color: { argb: 'FF6B7C78' } }
    c1.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }

    const c2 = summarySheet.getCell(`B${row}`)
    c2.value = value
    c2.font = { name: 'Plus Jakarta Sans', size: 11, color: { argb: 'FF0F1F1A' } }
    c2.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true }
    summarySheet.getRow(row).height = 18
    row++
  }

  row++ // blank row

  // Score block
  if (options.score !== undefined) {
    const scoreHeader = summarySheet.getCell(`A${row}`)
    scoreHeader.value = 'SKOR & RISIKO'
    scoreHeader.font = { name: 'Plus Jakarta Sans', size: 10, bold: true, color: { argb: 'FFFFFFFF' } }
    scoreHeader.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0D4F4F' } }
    scoreHeader.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }
    summarySheet.mergeCells(`A${row}:B${row}`)
    summarySheet.getRow(row).height = 22
    row++

    const scoreRows: [string, string, string][] = [
      ['Skor Total', `${options.score}%`, ''],
      ['Bagian Terisi', `${options.filledSections ?? '-'}/${options.totalSections ?? '-'}`, ''],
      ['Risiko', (options.risk || '-').toUpperCase(), options.risk || ''],
    ]
    for (const [label, value, risk] of scoreRows) {
      const c1 = summarySheet.getCell(`A${row}`)
      c1.value = label
      c1.font = { name: 'Plus Jakarta Sans', size: 10, color: { argb: 'FF6B7C78' } }
      c1.alignment = { vertical: 'middle', indent: 1 }

      const c2 = summarySheet.getCell(`B${row}`)
      c2.value = value
      c2.font = { name: 'Plus Jakarta Sans', size: 11, bold: true }
      c2.alignment = { vertical: 'middle' }

      // Color-code risk row
      if (risk === 'rendah') {
        c2.font = { name: 'Plus Jakarta Sans', size: 11, bold: true, color: { argb: 'FF2D7A49' } }
      } else if (risk === 'sedang') {
        c2.font = { name: 'Plus Jakarta Sans', size: 11, bold: true, color: { argb: 'FFD97706' } }
      } else if (risk === 'tinggi') {
        c2.font = { name: 'Plus Jakarta Sans', size: 11, bold: true, color: { argb: 'FFC0392B' } }
      }
      summarySheet.getRow(row).height = 18
      row++
    }

    row++

    // Per-section breakdown
    const sectionHeader = summarySheet.getCell(`A${row}`)
    sectionHeader.value = 'PENGISIAN PER BAGIAN'
    sectionHeader.font = { name: 'Plus Jakarta Sans', size: 10, bold: true, color: { argb: 'FFFFFFFF' } }
    sectionHeader.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0D4F4F' } }
    sectionHeader.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }
    summarySheet.mergeCells(`A${row}:B${row}`)
    summarySheet.getRow(row).height = 22
    row++

    if (options.sectionCompletion && options.sectionCompletion.length > 0) {
      for (const sc of options.sectionCompletion) {
        const c1 = summarySheet.getCell(`A${row}`)
        c1.value = `${sc.sectionId}. ${sc.sectionTitle}`
        c1.font = { name: 'Plus Jakarta Sans', size: 10, color: { argb: 'FF0F1F1A' } }
        c1.alignment = { vertical: 'middle', indent: 1 }

        const c2 = summarySheet.getCell(`B${row}`)
        c2.value = sc.filled ? '✓ TERISI' : '✗ BELUM DIISI'
        c2.font = {
          name: 'Plus Jakarta Sans',
          size: 10,
          bold: true,
          color: { argb: sc.filled ? 'FF2D7A49' : 'FFC0392B' },
        }
        c2.alignment = { vertical: 'middle' }
        summarySheet.getRow(row).height = 18
        row++
      }
    } else {
      summarySheet.getCell(`A${row}`).value = '(data section completion tidak tersedia)'
      row++
    }
  }

  // ===== Sheet 2: Kuesioner =====
  const qaSheet = wb.addWorksheet('Kuesioner', {
    properties: { tabColor: '136060' },
    views: [{ showGridLines: false }],
  })
  qaSheet.columns = [
    { width: 6 },   // No
    { width: 18 },  // Section
    { width: 6 },   // Q#
    { width: 50 },  // Question
    { width: 50 },  // Answer
  ]

  // Header
  const headers = ['#', 'Bagian', 'Q', 'Pertanyaan', 'Jawaban']
  const headerRow = qaSheet.addRow(headers)
  headerRow.height = 24
  headerRow.eachCell((cell) => {
    cell.font = { name: 'Plus Jakarta Sans', size: 10, bold: true, color: { argb: 'FFFFFFFF' } }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF083838' } }
    cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }
    cell.border = { bottom: { style: 'medium', color: { argb: 'FF22A0A0' } } }
  })

  let qNo = 1
  for (const section of NDPE_SECTIONS) {
    for (const field of section.fields) {
      if (field.type === 'evidence-only') continue
      let value: any = submission[field.name]
      if (NDPE_CHECKBOX_FIELDS.includes(field.name) && value) {
        try {
          const arr = typeof value === 'string' ? JSON.parse(value) : value
          value = Array.isArray(arr) ? arr.join(', ') : value
        } catch {
          // keep raw
        }
      }
      if (value === null || value === undefined || value === '') value = '—'

      const row = qaSheet.addRow([
        qNo,
        section.title,
        `Q${field.qNo}`,
        field.label,
        String(value),
      ])
      row.height = 32
      row.getCell(1).alignment = { vertical: 'top', horizontal: 'center' }
      row.getCell(1).font = { name: 'Plus Jakarta Sans', size: 9, color: { argb: 'FF6B7C78' } }
      row.getCell(2).alignment = { vertical: 'top', wrapText: true, indent: 1 }
      row.getCell(2).font = { name: 'Plus Jakarta Sans', size: 9, color: { argb: 'FF6B7C78' } }
      row.getCell(3).alignment = { vertical: 'top', horizontal: 'center' }
      row.getCell(3).font = { name: 'Plus Jakarta Sans', size: 9, bold: true, color: { argb: 'FF0D4F4F' } }
      row.getCell(4).alignment = { vertical: 'top', wrapText: true, indent: 1 }
      row.getCell(4).font = { name: 'Plus Jakarta Sans', size: 10, color: { argb: 'FF0F1F1A' } }
      row.getCell(5).alignment = { vertical: 'top', wrapText: true, indent: 1 }
      row.getCell(5).font = { name: 'Plus Jakarta Sans', size: 10, color: { argb: 'FF0F1F1A' } }
      qNo++
    }
  }

  // Freeze header
  qaSheet.views = [{ showGridLines: false, state: 'frozen', ySplit: 1 }]

  // ===== Sheet 3: Dokumen =====
  const docSheet = wb.addWorksheet('Dokumen', {
    properties: { tabColor: '22A0A0' },
    views: [{ showGridLines: false, state: 'frozen', ySplit: 1 }],
  })
  docSheet.columns = [
    { width: 6 },   // #
    { width: 16 },  // Ref
    { width: 50 },  // File name
    { width: 14 },  // Size (KB)
    { width: 22 },  // Uploaded
  ]
  const docHeader = docSheet.addRow(['#', 'Ref', 'Nama File', 'Ukuran (KB)', 'Diunggah'])
  docHeader.height = 24
  docHeader.eachCell((cell) => {
    cell.font = { name: 'Plus Jakarta Sans', size: 10, bold: true, color: { argb: 'FFFFFFFF' } }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF083838' } }
    cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }
    cell.border = { bottom: { style: 'medium', color: { argb: 'FF22A0A0' } } }
  })
  if (documents.length === 0) {
    const r = docSheet.addRow(['—', '—', '(tidak ada dokumen terlampir)', '—', '—'])
    r.getCell(3).alignment = { indent: 1 }
    r.getCell(3).font = { name: 'Plus Jakarta Sans', size: 10, italic: true, color: { argb: 'FF6B7C78' } }
  } else {
    documents.forEach((d, i) => {
      const r = docSheet.addRow([
        i + 1,
        d.ref,
        d.file_name,
        d.size ? (d.size / 1024).toFixed(1) : '-',
        new Date(d.created_at).toLocaleString('id-ID'),
      ])
      r.height = 18
      r.getCell(1).alignment = { horizontal: 'center' }
      r.getCell(1).font = { name: 'Plus Jakarta Sans', size: 9, color: { argb: 'FF6B7C78' } }
      r.getCell(2).font = { name: 'Plus Jakarta Sans', size: 10, color: { argb: 'FF0D4F4F' } }
      r.getCell(2).alignment = { indent: 1 }
      r.getCell(3).font = { name: 'Plus Jakarta Sans', size: 10 }
      r.getCell(3).alignment = { indent: 1 }
      r.getCell(4).alignment = { horizontal: 'right' }
      r.getCell(4).font = { name: 'Plus Jakarta Sans', size: 10, color: { argb: 'FF6B7C78' } }
      r.getCell(5).alignment = { indent: 1 }
      r.getCell(5).font = { name: 'Plus Jakarta Sans', size: 9, color: { argb: 'FF6B7C78' } }
    })
  }

  return (await wb.xlsx.writeBuffer()) as Buffer
}

/**
 * Export ALL submissions to a single Excel workbook — one sheet "Semua Submission"
 * with one row per submission, key KPIs, and score.
 * Used for the dashboard "Export All" button.
 */
export async function exportAllNdpeSubmissionsToExcel(submissions: any[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'Permata Group — NDPE Dashboard'
  wb.created = new Date()

  const sheet = wb.addWorksheet('Semua Submission', {
    properties: { tabColor: '083838' },
    views: [{ showGridLines: false, state: 'frozen', ySplit: 1, xSplit: 0 }],
  })

  sheet.columns = [
    { width: 6, key: 'no' },
    { width: 32, key: 'company' },
    { width: 22, key: 'group' },
    { width: 16, key: 'capacity' },
    { width: 12, key: 'status' },
    { width: 10, key: 'score' },
    { width: 10, key: 'filled' },
    { width: 12, key: 'risk' },
    { width: 10, key: 'docs' },
    { width: 22, key: 'submittedAt' },
    { width: 22, key: 'updatedAt' },
    { width: 28, key: 'id' },
  ]

  const headers = [
    '#',
    'Perusahaan',
    'Group',
    'Kapasitas PKS',
    'Status',
    'Skor',
    'Bagian',
    'Risiko',
    'Dokumen',
    'Dikirim',
    'Diperbarui',
    'Submission ID',
  ]
  const headerRow = sheet.addRow(headers)
  headerRow.height = 26
  headerRow.eachCell((cell) => {
    cell.font = { name: 'Plus Jakarta Sans', size: 10, bold: true, color: { argb: 'FFFFFFFF' } }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF083838' } }
    cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }
    cell.border = { bottom: { style: 'medium', color: { argb: 'FF22A0A0' } } }
  })

  submissions.forEach((s, i) => {
    const r = sheet.addRow({
      no: i + 1,
      company: s.companyName || '(tanpa nama)',
      group: s.group || '-',
      capacity: s.capacity || '-',
      status: s.status === 'SUBMITTED' ? 'TERKIRIM' : 'DRAFT',
      score: `${s.score}%`,
      filled: `${s.filledSections}/${s.totalSections}`,
      risk: (s.risk || '-').toUpperCase(),
      docs: s.documentCount || 0,
      submittedAt: s.submittedAt ? new Date(s.submittedAt).toLocaleString('id-ID') : '-',
      updatedAt: new Date(s.updatedAt).toLocaleString('id-ID'),
      id: s.id,
    })
    r.height = 20
    // Risk color
    const riskCell = r.getCell(8)
    if (s.risk === 'rendah') {
      riskCell.font = { name: 'Plus Jakarta Sans', size: 10, bold: true, color: { argb: 'FF2D7A49' } }
    } else if (s.risk === 'sedang') {
      riskCell.font = { name: 'Plus Jakarta Sans', size: 10, bold: true, color: { argb: 'FFD97706' } }
    } else if (s.risk === 'tinggi') {
      riskCell.font = { name: 'Plus Jakarta Sans', size: 10, bold: true, color: { argb: 'FFC0392B' } }
    }
    r.eachCell((cell, colNumber) => {
      cell.alignment = { vertical: 'middle', indent: colNumber > 1 ? 1 : 0, horizontal: colNumber === 1 ? 'center' : 'left' }
      // Only set default font if the cell doesn't already have one (e.g. risk cell)
      const existingFont = cell.font
      if (!existingFont || !existingFont.name) {
        cell.font = { name: 'Plus Jakarta Sans', size: 10, color: { argb: 'FF0F1F1A' } }
      }
    })
  })

  return (await wb.xlsx.writeBuffer()) as Buffer
}
