/**
 * NDPE Questionnaire — field & section configuration.
 *
 * This is the single source of truth for all 53 questions across 8 sections.
 * It drives: the form UI (field-renderer.tsx), the DB column list (db.ts),
 * and the admin dashboard summary. Adding/editing a question only requires
 * editing this file.
 *
 * Field types:
 *  - text / email / tel / number   → plain input
 *  - radio                         → single choice (data.rg options)
 *  - radio-evidence                → single choice; picking `evidenceValue`
 *                                     reveals a file upload for `evidenceRef`
 *  - checkbox                      → multi-select, stored as JSON string array
 *  - checkbox-other                → multi-select + free-text "lainnya" field
 *  - evidence-only                 → just a file upload, no yes/no question
 */

export type FieldType =
  | 'text'
  | 'email'
  | 'tel'
  | 'number'
  | 'radio'
  | 'radio-evidence'
  | 'checkbox'
  | 'checkbox-other'
  | 'evidence-only'

export interface NdpeField {
  name: string // DB column / form field name, e.g. q01_email
  qNo: number
  label: string
  hint?: string
  type: FieldType
  required?: boolean
  options?: string[] // for radio / checkbox
  evidenceValue?: string // for radio-evidence: the option that reveals the upload
  evidenceRef?: string // e.g. ev_q13
  evidenceLabel?: string
  accept?: string
  otherFieldName?: string // for checkbox-other free text field
  /** Only show this field if `dependsOn` field currently equals `dependsValue` */
  dependsOn?: string
  dependsValue?: string
}

export interface NdpeSection {
  id: number
  title: string
  subtitle: string
  icon: string // lucide-react icon name, resolved in the component
  fields: NdpeField[]
}

const DOC_ACCEPT = '.pdf,.doc,.docx,.jpg,.jpeg,.png'

export const NDPE_SECTIONS: NdpeSection[] = [
  {
    id: 0,
    title: 'Informasi Supplier',
    subtitle: 'Mohon untuk memberikan informasi terkait PKS / Perusahaan',
    icon: 'Factory',
    fields: [
      { name: 'q01_email', qNo: 1, label: 'Email', type: 'email', required: true },
      { name: 'q02_namaPerusahaan', qNo: 2, label: 'Nama Perusahaan', type: 'text', required: true },
      { name: 'q03_groupPerusahaan', qNo: 3, label: 'Group Perusahaan', hint: 'Tulis "Tidak" jika tidak memiliki Group', type: 'text', required: true },
      { name: 'q04_kapasitasPKS', qNo: 4, label: 'Kapasitas PKS', hint: 'contoh: 60 Ton/Jam', type: 'text', required: true },
      { name: 'q05_koordinatPKS', qNo: 5, label: 'Titik Koordinat PKS', hint: 'Cth: 1.123456, 98.123456', type: 'text', required: true },
      { name: 'q06_jumlahTBS', qNo: 6, label: 'Jumlah TBS Diolah (Ton)', hint: 'Periode 1 Jan - 31 Des 2025', type: 'number', required: true },
      { name: 'q07_produksiCPO', qNo: 7, label: 'Produksi CPO (Ton)', hint: 'Periode 1 Jan - 31 Des 2025', type: 'number', required: true },
      { name: 'q08_produksiPK', qNo: 8, label: 'Produksi PK (Ton)', hint: 'Periode 1 Jan - 31 Des 2025', type: 'number', required: true },
      { name: 'q09_namaPengisi', qNo: 9, label: 'Nama Pengisi', type: 'text', required: true },
      { name: 'q10_emailAktif', qNo: 10, label: 'Email Aktif', type: 'email', required: true },
      { name: 'q11_nomorTelepon', qNo: 11, label: 'Nomor Telepon', type: 'tel', required: true },
    ],
  },
  {
    id: 1,
    title: 'Kebijakan Sustainability & NDPE',
    subtitle: 'Kebijakan Keberlanjutan dan NDPE Perusahaan',
    icon: 'ShieldCheck',
    fields: [
      { name: 'q12_kebijakanSustainability', qNo: 12, label: 'Apakah perusahaan memiliki Kebijakan Sustainability?', type: 'radio-evidence', required: true, options: ['Ya', 'Tidak'], evidenceValue: 'Ya', evidenceRef: 'ev_q13', evidenceLabel: 'Dokumen Kebijakan Sustainability', accept: DOC_ACCEPT },
      { name: 'q14_kodeEtikPermata', qNo: 14, label: 'Telah Membaca dan Bersedia Mengikuti Kode Etik Permata Group?', type: 'radio-evidence', required: true, options: ['Ya (Upload Dokumen)', 'Tidak'], evidenceValue: 'Ya (Upload Dokumen)', evidenceRef: 'ev_q15', evidenceLabel: 'Kode Etik Ditandatangani', accept: DOC_ACCEPT },
      { name: 'q16_kebijakanNDPE', qNo: 16, label: 'Apakah Perusahaan telah memiliki Kebijakan NDPE?', type: 'radio-evidence', required: true, options: ['Ya', 'Tidak'], evidenceValue: 'Ya', evidenceRef: 'ev_q17', evidenceLabel: 'Dokumen Kebijakan NDPE', accept: DOC_ACCEPT },
      { name: 'q18_sosialisasiNDPE', qNo: 18, label: 'Apakah Kebijakan NDPE disosialisasikan secara internal?', type: 'radio-evidence', required: true, options: ['Ya', 'Tidak'], evidenceValue: 'Ya', evidenceRef: 'ev_q19', evidenceLabel: 'Dokumentasi Sosialisasi Internal', accept: DOC_ACCEPT },
      {
        name: 'q20_kunjunganAudit', qNo: 20, label: 'Kunjungan / Audit / Pelatihan terkait NDPE', type: 'checkbox', required: true,
        options: [
          'Tidak Pernah',
          'Sosialisasi oleh Buyer',
          'Sosialisasi oleh Permata Group',
          'Audit NDPE Oleh Buyer Lain',
          'Audit NDPE oleh Permata Group',
          'Sudah memiliki Kebijakan NDPE dan sosialisasi',
          'Pelatihan Sustainability/NDPE',
        ],
      },
    ],
  },
  {
    id: 2,
    title: 'Kebijakan Lingkungan',
    subtitle: 'Kebijakan dan cakupan lingkungan perusahaan',
    icon: 'Leaf',
    fields: [
      { name: 'q22_kebijakanLingkungan', qNo: 22, label: 'Apakah Perusahaan memiliki Kebijakan Lingkungan?', type: 'radio-evidence', required: true, options: ['Ya (Upload Dokumen)', 'Tidak'], evidenceValue: 'Ya (Upload Dokumen)', evidenceRef: 'ev_q23', evidenceLabel: 'Dokumen Kebijakan Lingkungan', accept: DOC_ACCEPT },
      {
        name: 'q24_cakupanLingkungan', qNo: 24, label: 'Cakupan kebijakan lingkungan', type: 'checkbox', required: true,
        options: ['Perlindungan Hutan', 'Tidak Membuka Lahan Berhutan', 'Zero Burning', 'Tidak pengembangan baru lahan gambut', 'Pengurangan Emisi GRK'],
      },
      { name: 'q25_kebunInti', qNo: 25, label: 'Apakah Perusahaan memiliki Kebun Inti?', hint: 'Ya lanjut ke Kebun Inti. Tidak langsung ke Kebijakan Sosial.', type: 'radio', required: true, options: ['Ya', 'Tidak'] },
    ],
  },
  {
    id: 3,
    title: 'Kebun Inti',
    subtitle: 'Jika Perusahaan memiliki Kebun Inti',
    icon: 'TreePine',
    fields: [
      { name: 'q26_tahunTanam', qNo: 26, label: 'Tahun tanam Kelapa Sawit?', hint: 'Bukan tahun replanting', type: 'text', dependsOn: 'q25_kebunInti', dependsValue: 'Ya' },
      { name: 'ev_q27', qNo: 27, label: 'Peta Kebun (Areal Statement)', type: 'evidence-only', evidenceRef: 'ev_q27', accept: '.shp,.dbf,.shx,.prj,.kml,.kmz,.zip,.pdf,.jpg,.jpeg,.png', dependsOn: 'q25_kebunInti', dependsValue: 'Ya' },
      { name: 'q28_penilaianHCVHCS', qNo: 28, label: 'Sudah Melakukan Penilaian HCV HCS?', type: 'radio-evidence', options: ['Sudah (Upload Dokumen)', 'Belum'], evidenceValue: 'Sudah (Upload Dokumen)', evidenceRef: 'ev_q29', evidenceLabel: 'Dokumen Penilaian HCV HCS', accept: DOC_ACCEPT, dependsOn: 'q25_kebunInti', dependsValue: 'Ya' },
      { name: 'q30_sistemPemantauan', qNo: 30, label: 'Sistem pemantauan/monitoring berkala untuk:', type: 'checkbox', options: ['Deforestasi', 'HCV HCS', 'Titik Api', 'Tidak Ada'], dependsOn: 'q25_kebunInti', dependsValue: 'Ya' },
      { name: 'q31_soilAssessment', qNo: 31, label: 'Apakah perusahaan telah melakukan Soil Assessment?', type: 'radio', options: ['Ya', 'Tidak'], dependsOn: 'q25_kebunInti', dependsValue: 'Ya' },
      { name: 'q32_lahanGambut', qNo: 32, label: 'Apakah terdapat lahan gambut di dalam konsesi?', type: 'radio', options: ['Ya', 'Tidak'], dependsOn: 'q25_kebunInti', dependsValue: 'Ya' },
      { name: 'q33_bmpGambut', qNo: 33, label: 'Jika ada gambut, apakah sudah menerapkan BMP dan pemantauan?', type: 'radio', options: ['Ya', 'Tidak', 'Tidak memiliki Gambut'], dependsOn: 'q25_kebunInti', dependsValue: 'Ya' },
    ],
  },
  {
    id: 4,
    title: 'Kebijakan Sosial, TK, Etik',
    subtitle: 'Kebijakan sosial, tenaga kerja, dan etik perusahaan',
    icon: 'Users',
    fields: [
      { name: 'q34_kebijakanSosial', qNo: 34, label: 'Apakah memiliki Kebijakan Sosial dan Tenaga Kerja?', type: 'radio-evidence', required: true, options: ['Ya', 'Tidak'], evidenceValue: 'Ya', evidenceRef: 'ev_q35', evidenceLabel: 'Dokumen Kebijakan Sosial dan TK', accept: DOC_ACCEPT },
      { name: 'q36_kebijakanEtik', qNo: 36, label: 'Apakah memiliki Kebijakan Etik dan Integritas?', type: 'radio-evidence', required: true, options: ['Ya', 'Tidak'], evidenceValue: 'Ya', evidenceRef: 'ev_q37', evidenceLabel: 'Dokumen Kebijakan Etik', accept: DOC_ACCEPT },
      { name: 'q38_sosialisasiSosial', qNo: 38, label: 'Apakah Kebijakan Sosial disosialisasikan dan bersifat publik?', type: 'radio-evidence', required: true, options: ['Ya (Upload Dokumen)', 'Tidak'], evidenceValue: 'Ya (Upload Dokumen)', evidenceRef: 'ev_q39', evidenceLabel: 'Berita Acara Sosialisasi', accept: DOC_ACCEPT },
      {
        name: 'q40_cakupanSosial', qNo: 40, label: 'Apakah mencakup poin berikut?', type: 'checkbox', required: true,
        options: [
          'Larangan Pekerja Anak',
          'Larangan Kerja Paksa',
          'Mengutamakan K3',
          'Kebebasan Berserikat',
          'Melarang Diskriminasi',
          'Upah layak',
          'Sistem Keluhan Internal',
          'PADIATAPA/FPIC',
          'Hak Masyarakat Adat',
        ],
      },
      { name: 'q41_permasalahanSosial', qNo: 41, label: 'Pernah mengalami permasalahan sosial/TK dalam 1 tahun terakhir?', type: 'radio', required: true, options: ['Ya', 'Tidak'] },
      { name: 'q42_programCSR', qNo: 42, label: 'Apakah ada program CSR bagi masyarakat?', type: 'radio-evidence', required: true, options: ['Ya (Upload Dokumen)', 'Tidak'], evidenceValue: 'Ya (Upload Dokumen)', evidenceRef: 'ev_q43', evidenceLabel: 'Dokumentasi CSR', accept: DOC_ACCEPT },
    ],
  },
  {
    id: 5,
    title: 'Traceability',
    subtitle: 'Sistem keterlacakan bahan baku',
    icon: 'Route',
    fields: [
      { name: 'q44_sistemTraceability', qNo: 44, label: 'Apakah memiliki sistem Traceability atas Bahan Baku?', hint: 'Tidak: pertanyaan tingkat traceability tidak perlu diisi.', type: 'radio', required: true, options: ['Ya', 'Tidak'] },
      { name: 'q45_tingkatTraceability', qNo: 45, label: 'Sejauh mana Traceability yang dilaksanakan?', type: 'checkbox', options: ['Hingga Level Polygon', 'Titik Koordinat', 'Tingkat Desa'], dependsOn: 'q44_sistemTraceability', dependsValue: 'Ya' },
      { name: 'q46_shpFilePolygon', qNo: 46, label: 'Jika level Polygon, apakah SHP File dapat diberikan?', type: 'radio', required: true, options: ['Ya', 'Tidak'] },
      { name: 'ev_q47', qNo: 47, label: 'Data Kebun Supplier TBS Eksternal', type: 'evidence-only', evidenceRef: 'ev_q47', accept: '.shp,.dbf,.shx,.prj,.kml,.kmz,.zip,.xlsx,.xls,.csv,.pdf' },
    ],
  },
  {
    id: 6,
    title: 'Implementasi NDPE',
    subtitle: 'Rencana aksi, due diligence, larangan penerimaan',
    icon: 'ClipboardCheck',
    fields: [
      { name: 'q48_rencanaAksiNDPE', qNo: 48, label: 'Apakah memiliki rencana aksi Implementasi NDPE?', type: 'radio-evidence', required: true, options: ['Ya (Upload Dokumentasi)', 'Tidak'], evidenceValue: 'Ya (Upload Dokumentasi)', evidenceRef: 'ev_q49', evidenceLabel: 'Dokumen Rencana Aksi NDPE (SPK Penerimaan TBS, Timebound Plan, dll)', accept: DOC_ACCEPT },
      { name: 'q50_dueDiligence', qNo: 50, label: 'Apakah melakukan Due Diligence untuk pemasok baru?', type: 'radio', required: true, options: ['Ya', 'Tidak'] },
      { name: 'q51_cakupanNDPE', qNo: 51, label: 'Cakupan implementasi NDPE:', type: 'checkbox', required: true, options: ['No Deforestation (Cut-off 31 Des 2015)', 'No Peat', 'No Exploitation', 'Belum memiliki Implementasi NDPE'] },
      { name: 'q52_laranganNKT', qNo: 52, label: 'Apakah memiliki larangan menerima buah dari area NKT/SKT, kawasan lindung, atau area yang dibakar/ditebang?', type: 'radio', required: true, options: ['Ya', 'Tidak'] },
    ],
  },
  {
    id: 7,
    title: 'Sertifikasi',
    subtitle: 'Sertifikasi yang dimiliki perusahaan',
    icon: 'Award',
    fields: [
      {
        name: 'q53_sertifikasi', qNo: 53, label: 'Apakah Perusahaan memiliki Sertifikasi?', type: 'checkbox-other', required: true,
        options: ['RSPO', 'ISPO', 'ISCC', 'ISO 9001', 'ISO 14001', 'GMP', 'SMK3', 'HALAL', 'PROPER', 'BELUM ADA SERTIFIKASI'],
        otherFieldName: 'q53_sertifikasiLainnya',
      },
      { name: 'ev_q54', qNo: 54, label: 'Upload Dokumen Sertifikasi', type: 'evidence-only', evidenceRef: 'ev_q54', accept: DOC_ACCEPT },
    ],
  },
]

/** Flat list of every real data field (excludes evidence-only pseudo-fields) */
export const NDPE_DATA_FIELDS: string[] = NDPE_SECTIONS.flatMap((s) =>
  s.fields.filter((f) => f.type !== 'evidence-only').flatMap((f) => (f.otherFieldName ? [f.name, f.otherFieldName] : [f.name]))
)

/** Fields whose values are stored as JSON-encoded string arrays */
export const NDPE_CHECKBOX_FIELDS: string[] = NDPE_SECTIONS.flatMap((s) =>
  s.fields.filter((f) => f.type === 'checkbox' || f.type === 'checkbox-other').map((f) => f.name)
)

/** All evidence refs across the whole questionnaire, with their accepted file types */
export const NDPE_EVIDENCE_REFS: { ref: string; label: string; accept: string }[] = NDPE_SECTIONS.flatMap((s) =>
  s.fields
    .filter((f) => f.evidenceRef)
    .map((f) => ({ ref: f.evidenceRef as string, label: f.evidenceLabel || f.label, accept: f.accept || DOC_ACCEPT }))
)
