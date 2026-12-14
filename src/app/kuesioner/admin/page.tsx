'use client'

import { useEffect, useState, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { AdminPinDialog } from '@/components/ttp/admin-pin-dialog'
import { Toaster } from '@/components/ui/sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  Loader2, FileText, Building2, RefreshCcw, ShieldAlert, ShieldCheck, Shield,
  TrendingUp, AlertTriangle, Search, BarChart3, Award, ChevronRight,
  Download, FileSpreadsheet, Loader,
} from 'lucide-react'
import { NDPE_SECTIONS } from '@/lib/ndpe/schema'
import { toast } from 'sonner'

interface Submission {
  id: string
  status: 'DRAFT' | 'SUBMITTED'
  updatedAt: string
  submittedAt: string | null
  companyName: string | null
  group: string | null
  capacity: string | null
  score: number
  risk: 'rendah' | 'sedang' | 'tinggi'
  filledSections: number
  totalSections: number
  sectionCompletion: { sectionId: number; sectionTitle: string; filled: boolean }[]
  documentCount: number
}

interface Kpis {
  total: number
  submitted: number
  draft: number
  avgScore: number
  highRisk: number
  mediumRisk: number
  lowRisk: number
  totalDocs: number
  scoredCount: number
}

interface SectionStat {
  sectionId: number
  sectionTitle: string
  icon: string
  filledCount: number
  totalCount: number
  pct: number
}

type RiskFilter = 'all' | 'rendah' | 'sedang' | 'tinggi'

export default function KuesionerAdminPage() {
  const router = useRouter()
  const [authed, setAuthed] = useState<boolean | null>(null)
  const [loading, setLoading] = useState(false)
  const [data, setData] = useState<{
    kpis: Kpis
    suppliers: Submission[]
    sectionStats: SectionStat[]
    scoredSuppliers: Submission[]
  } | null>(null)
  const [riskFilter, setRiskFilter] = useState<RiskFilter>('all')
  const [search, setSearch] = useState('')
  const [detail, setDetail] = useState<Submission | null>(null)
  const [detailDocs, setDetailDocs] = useState<any[] | null>(null)
  const [loadingDocs, setLoadingDocs] = useState(false)
  const [storageStatus, setStorageStatus] = useState<{ backend: string; message: string } | null>(null)
  const [exportingAll, setExportingAll] = useState(false)
  const [exportingId, setExportingId] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    try {
      const r = await fetch('/api/ndpe/analytics')
      if (!r.ok) throw new Error('Failed to load')
      setData(await r.json())
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  // Load storage status once on mount (so we can show "Local mode" / "Vercel Blob" banner)
  useEffect(() => {
    fetch('/api/storage/status')
      .then((r) => r.json())
      .then((s) => setStorageStatus({ backend: s.backend, message: s.message }))
      .catch(() => setStorageStatus({ backend: 'unknown', message: 'Tidak diketahui' }))
  }, [])

  const openDetail = async (s: Submission) => {
    setDetail(s)
    setDetailDocs(null)
    setLoadingDocs(true)
    try {
      const r = await fetch(`/api/ndpe?id=${s.id}`)
      if (r.ok) {
        const d = await r.json()
        setDetailDocs(d.documents || [])
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoadingDocs(false)
    }
  }

  const exportOne = async (s: Submission) => {
    setExportingId(s.id)
    try {
      const r = await fetch(`/api/ndpe/${s.id}/export`)
      if (!r.ok) throw new Error('Gagal mengekspor')
      const blob = await r.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      const safeName = (s.companyName || 'submission').replace(/[^\w-]+/g, '_').slice(0, 40)
      a.download = `NDPE_${safeName}_${s.id.slice(-8)}.xlsx`
      a.click()
      URL.revokeObjectURL(url)
      toast.success(`Excel "${s.companyName || 'submission'}" berhasil diunduh`)
    } catch (e: any) {
      toast.error('Gagal ekspor: ' + e.message)
    } finally {
      setExportingId(null)
    }
  }

  const exportAll = async () => {
    if (!data || data.suppliers.length === 0) {
      toast.error('Belum ada submission untuk diekspor')
      return
    }
    setExportingAll(true)
    try {
      const r = await fetch('/api/ndpe/export-all')
      if (!r.ok) throw new Error('Gagal mengekspor')
      const blob = await r.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      const dateStr = new Date().toISOString().slice(0, 10)
      a.download = `NDPE_All_Submissions_${dateStr}.xlsx`
      a.click()
      URL.revokeObjectURL(url)
      toast.success(`Berhasil ekspor ${data.suppliers.length} submission`)
    } catch (e: any) {
      toast.error('Gagal ekspor: ' + e.message)
    } finally {
      setExportingAll(false)
    }
  }

  useEffect(() => {
    ;(async () => {
      try {
        const r = await fetch('/api/auth/admin-me')
        const s = await r.json()
        const isAdmin = !!s?.isAdmin
        setAuthed(isAdmin)
        if (isAdmin) await load()
      } catch {
        setAuthed(false)
      }
    })()
  }, [])

  // Filter submissions by risk + search
  const filteredSuppliers = useMemo(() => {
    if (!data) return []
    return data.suppliers
      .filter((s) => {
        if (riskFilter !== 'all' && s.risk !== riskFilter) return false
        if (search) {
          const q = search.toLowerCase()
          return (
            (s.companyName || '').toLowerCase().includes(q) ||
            (s.group || '').toLowerCase().includes(q) ||
            s.id.toLowerCase().includes(q)
          )
        }
        return true
      })
      .sort((a, b) => b.score - a.score)
  }, [data, riskFilter, search])

  // Scored suppliers for bar chart (≥2 sections + name)
  const barData = useMemo(() => {
    if (!data) return []
    return [...data.scoredSuppliers].sort((a, b) => b.score - a.score).slice(0, 10)
  }, [data])

  if (authed === null) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (!authed) {
    // Guest → redirect to /login (admin-only login page)
    if (typeof window !== 'undefined') {
      window.location.href = '/login'
    }
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-muted-foreground">
        Mengarahkan ke halaman login admin…
      </div>
    )
  }

  if (!data) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <>
      <Toaster position="top-right" richColors />
      <div className="min-h-screen bg-[#f0f4f2]">
        {/* Hero header */}
        <div className="bg-[#083838] text-white">
          <div className="max-w-[1400px] mx-auto px-6 py-10">
            <div className="text-[10px] uppercase tracking-[0.18em] text-[#22a0a0] font-semibold mb-2">
              Sustainability · Responsible Sourcing
            </div>
            <h1 className="text-3xl font-bold mb-1">NDPE Supplier Compliance Dashboard</h1>
            <p className="text-sm text-white/70">
              Permata Group · Penilaian Mandiri Supplier 2026
            </p>
            <div className="flex items-center gap-3 mt-4 flex-wrap">
              <Button
                variant="outline"
                size="sm"
                onClick={load}
                disabled={loading}
                className="!border-white/20 !bg-white/5 !text-white hover:!bg-white/10"
              >
                {loading ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <RefreshCcw className="h-4 w-4 mr-1.5" />}
                Refresh
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={exportAll}
                disabled={exportingAll || !data || data.suppliers.length === 0}
                className="!border-permata-accent/40 !bg-permata-accent/15 !text-white hover:!bg-permata-accent/25"
              >
                {exportingAll ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <FileSpreadsheet className="h-4 w-4 mr-1.5" />}
                Export Semua ({data?.suppliers.length ?? 0})
              </Button>
              <span className="text-[11px] text-white/50">
                Diperbarui setiap halaman dibuka
              </span>
              {storageStatus && (
                <span
                  className={`text-[10px] px-2 py-1 rounded-full font-medium ml-auto ${
                    storageStatus.backend === 'vercel-blob'
                      ? 'bg-[#2d7a49]/30 text-[#d4f0de] border border-[#2d7a49]/50'
                      : 'bg-[#d97706]/20 text-[#fef3c7] border border-[#d97706]/50'
                  }`}
                  title={storageStatus.message}
                >
                  {storageStatus.backend === 'vercel-blob'
                    ? '☁ Storage: Vercel Blob (production)'
                    : '💾 Storage: Local FS (demo) — file tidak persistent'}
                </span>
              )}
            </div>
          </div>
        </div>

        <main className="max-w-[1400px] mx-auto px-6 py-6 space-y-6 -mt-4">
          {/* KPI cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <KpiCard
              label="TOTAL SUBMISSION"
              value={data.kpis.total.toString()}
              sub={`${data.kpis.submitted} lengkap · ${data.kpis.draft} belum selesai`}
              icon={FileText}
              color="#0d4f4f"
            />
            <KpiCard
              label="SKOR RATA-RATA"
              value={`${data.kpis.avgScore}%`}
              sub={`dari ${data.kpis.scoredCount} submission`}
              icon={TrendingUp}
              color="#136060"
            />
            <KpiCard
              label="RISIKO TINGGI (<55%)"
              value={data.kpis.highRisk.toString()}
              sub={data.kpis.highRisk > 0 ? 'Perlu tindak lanjut' : 'Aman'}
              icon={ShieldAlert}
              color="#c0392b"
              subColor={data.kpis.highRisk > 0 ? '#c0392b' : undefined}
            />
            <KpiCard
              label="TOTAL FILE DIUNGGAH"
              value={data.kpis.totalDocs.toString()}
              sub="Semua submission"
              icon={Award}
              color="#2d7a49"
            />
          </div>

          {/* Risk distribution chips */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs text-[#6b7c78] font-semibold uppercase tracking-wide mr-2">Filter Risiko:</span>
            <RiskChip active={riskFilter === 'all'} onClick={() => setRiskFilter('all')} color="#0d4f4f">
              Semua ({data.kpis.total})
            </RiskChip>
            <RiskChip active={riskFilter === 'rendah'} onClick={() => setRiskFilter('rendah')} color="#2d7a49">
              Rendah ≥80% ({data.kpis.lowRisk})
            </RiskChip>
            <RiskChip active={riskFilter === 'sedang'} onClick={() => setRiskFilter('sedang')} color="#d97706">
              Sedang 55–79% ({data.kpis.mediumRisk})
            </RiskChip>
            <RiskChip active={riskFilter === 'tinggi'} onClick={() => setRiskFilter('tinggi')} color="#c0392b">
              Tinggi &lt;55% ({data.kpis.highRisk})
            </RiskChip>
          </div>

          {/* Bar chart: score comparison */}
          <div className="bg-white rounded-xl border border-[#e0e8e4] p-5">
            <div className="flex items-start justify-between gap-3 mb-4 flex-wrap">
              <div>
                <h2 className="text-base font-semibold text-[#0f1f1a] flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-[#0d4f4f]" />
                  Perbandingan skor supplier
                </h2>
                <p className="text-xs text-[#6b7c78] mt-0.5">
                  Hanya submission dengan ≥2 bagian terisi dan nama perusahaan diketahui
                </p>
              </div>
              <div className="flex items-center gap-3 text-[11px]">
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#2d7a49]" />
                  <span className="text-[#6b7c78]">≥80% rendah risiko</span>
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#d97706]" />
                  <span className="text-[#6b7c78]">55–79% sedang</span>
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#c0392b]" />
                  <span className="text-[#6b7c78]">&lt;55% tinggi</span>
                </span>
              </div>
            </div>

            {barData.length === 0 ? (
              <div className="text-center py-12 text-sm text-[#6b7c78]">
                Belum ada submission dengan skor. Mintalah PKS mengisi minimal 2 bagian kuesioner.
              </div>
            ) : (
              <div className="space-y-3">
                {barData.map((s) => {
                  const color = s.risk === 'rendah' ? '#2d7a49' : s.risk === 'sedang' ? '#d97706' : '#c0392b'
                  const shortName = (s.companyName || '?').length > 30 ? (s.companyName || '').slice(0, 30) + '…' : s.companyName || '?'
                  return (
                    <div key={s.id} className="group">
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="font-medium text-[#0f1f1a] truncate pr-3" title={s.companyName || ''}>
                          {shortName}
                          <span className="text-[#6b7c78] font-normal ml-2">
                            {s.filledSections}/{s.totalSections} bagian
                          </span>
                        </span>
                        <span className="font-bold tabular-nums" style={{ color }}>
                          {s.score}%
                        </span>
                      </div>
                      <div className="h-3 bg-[#edfafa] rounded-sm overflow-hidden">
                        <div
                          className="h-full rounded-sm transition-all duration-500"
                          style={{ width: `${s.score}%`, backgroundColor: color }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Section completion distribution */}
          <div className="bg-white rounded-xl border border-[#e0e8e4] p-5">
            <h2 className="text-base font-semibold text-[#0f1f1a] mb-1">Distribusi pengisian per bagian</h2>
            <p className="text-xs text-[#6b7c78] mb-4">
              Berapa banyak submission yang sudah mengisi setiap bagian kuesioner NDPE.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {data.sectionStats.map((sec) => (
                <div key={sec.sectionId} className="flex items-center gap-3 p-2.5 rounded-md bg-[#f0f4f2]/60">
                  <div className="w-7 h-7 rounded-md bg-[#0d4f4f] text-white flex items-center justify-center text-[10px] font-bold">
                    {sec.sectionId}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-medium text-[#0f1f1a] truncate">{sec.sectionTitle}</div>
                    <div className="h-1.5 bg-[#e0e8e4] rounded-sm overflow-hidden mt-1">
                      <div
                        className="h-full bg-[#22a0a0] rounded-sm"
                        style={{ width: `${sec.pct}%` }}
                      />
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs font-bold tabular-nums text-[#0f1f1a]">{sec.pct}%</div>
                    <div className="text-[10px] text-[#6b7c78]">{sec.filledCount}/{sec.totalCount}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Supplier list with search */}
          <div className="bg-white rounded-xl border border-[#e0e8e4] p-5">
            <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
              <div>
                <h2 className="text-base font-semibold text-[#0f1f1a]">Daftar Supplier</h2>
                <p className="text-xs text-[#6b7c78] mt-0.5">
                  {filteredSuppliers.length} dari {data.suppliers.length} submission
                </p>
              </div>
              <div className="relative w-full sm:w-72">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#6b7c78]" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama atau ID..."
                  className="pl-9 h-9"
                />
              </div>
            </div>

            {filteredSuppliers.length === 0 ? (
              <div className="text-center py-12 text-sm text-[#6b7c78]">
                {loading ? 'Memuat...' : 'Tidak ada submission yang cocok dengan filter.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredSuppliers.map((s) => (
                  <SupplierCard
                    key={s.id}
                    submission={s}
                    onOpen={() => openDetail(s)}
                    onExport={() => exportOne(s)}
                    exporting={exportingId === s.id}
                  />
                ))}
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Detail dialog */}
      <Dialog open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <div className="flex items-start justify-between gap-3">
              <DialogTitle className="pr-2">{detail?.companyName || 'Detail Kuesioner'}</DialogTitle>
              {detail && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => exportOne(detail)}
                  disabled={exportingId === detail.id}
                  className="shrink-0 !border-[#2d7a49]/40 !text-[#2d7a49] hover:!bg-[#edfaf2]"
                >
                  {exportingId === detail.id ? (
                    <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5 mr-1.5" />
                  )}
                  Export Excel
                </Button>
              )}
            </div>
          </DialogHeader>
          {detail && (
            <div className="space-y-4">
              <div className="flex items-center gap-3 flex-wrap">
                <Badge
                  className={
                    detail.risk === 'rendah'
                      ? 'bg-[#d4f0de] text-[#2d7a49] border-[#2d7a49]/30'
                      : detail.risk === 'sedang'
                      ? 'bg-[#fef3c7] text-[#d97706] border-[#d97706]/30'
                      : 'bg-[#fde8e8] text-[#c0392b] border-[#c0392b]/30'
                  }
                >
                  Risiko {detail.risk} · Skor {detail.score}%
                </Badge>
                <Badge variant="outline">
                  {detail.filledSections}/{detail.totalSections} bagian terisi
                </Badge>
                <Badge variant="outline">
                  <FileText className="h-3 w-3 mr-1" />
                  {detail.documentCount} file
                </Badge>
                <Badge variant={detail.status === 'SUBMITTED' ? 'default' : 'secondary'}>
                  {detail.status === 'SUBMITTED' ? 'Terkirim' : 'Draft'}
                </Badge>
              </div>

              {detail.group && (
                <div className="text-sm">
                  <span className="text-[#6b7c78]">Group:</span>{' '}
                  <span className="font-medium">{detail.group}</span>
                  {detail.capacity && (
                    <>
                      <span className="text-[#6b7c78] ml-3">Kapasitas PKS:</span>{' '}
                      <span className="font-medium">{detail.capacity}</span>
                    </>
                  )}
                </div>
              )}

              <div>
                <h3 className="text-sm font-semibold text-[#6b7c78] uppercase tracking-wide mb-2">
                  Status pengisian per bagian
                </h3>
                <div className="space-y-1.5">
                  {detail.sectionCompletion.map((sc) => (
                    <div key={sc.sectionId} className="flex items-center gap-2 text-sm">
                      <div
                        className={`w-5 h-5 rounded-sm flex items-center justify-center text-[10px] font-bold ${
                          sc.filled ? 'bg-[#2d7a49] text-white' : 'bg-[#e0e8e4] text-[#6b7c78]'
                        }`}
                      >
                        {sc.sectionId}
                      </div>
                      <span className={sc.filled ? 'text-[#0f1f1a]' : 'text-[#6b7c78]'}>
                        {sc.sectionTitle}
                      </span>
                      {sc.filled ? (
                        <ShieldCheck className="h-3.5 w-3.5 text-[#2d7a49] ml-auto" />
                      ) : (
                        <span className="text-[10px] text-[#c0392b] ml-auto">BELUM DIISI</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Uploaded documents section */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-semibold text-[#6b7c78] uppercase tracking-wide">
                    Dokumen terlampir ({detail.documentCount})
                  </h3>
                  {storageStatus && (
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                        storageStatus.backend === 'vercel-blob'
                          ? 'bg-[#d4f0de] text-[#2d7a49]'
                          : 'bg-[#fef3c7] text-[#d97706]'
                      }`}
                      title={storageStatus.message}
                    >
                      {storageStatus.backend === 'vercel-blob' ? '☁ Vercel Blob' : '💾 Local FS'}
                    </span>
                  )}
                </div>
                {loadingDocs ? (
                  <div className="flex items-center gap-2 text-xs text-[#6b7c78] py-2">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Memuat dokumen...
                  </div>
                ) : !detailDocs || detailDocs.length === 0 ? (
                  <div className="text-xs text-[#6b7c78] py-3 italic border border-dashed border-[#e0e8e4] rounded-md px-3">
                    Belum ada dokumen terupload oleh supplier ini.
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {detailDocs.map((doc) => {
                      const fileName = doc.fileName || doc.file_name || '(tanpa nama)'
                      const docSize = doc.size ?? 0
                      const isLocal = doc.url && doc.url.startsWith('/api/file/')
                      const isExternal = doc.url && doc.url.startsWith('http')
                      const ext = String(fileName).split('.').pop()?.toLowerCase() || ''
                      const icon = FILE_ICONS[ext] || '📄'
                      return (
                        <a
                          key={doc.id}
                          href={doc.url}
                          target={isExternal ? '_blank' : undefined}
                          rel={isExternal ? 'noreferrer' : undefined}
                          download={isLocal ? fileName : undefined}
                          className="flex items-center gap-2 text-xs p-2 rounded-md border border-[#e0e8e4] hover:border-[#22a0a0] hover:bg-[#edfafa]/40 transition-colors group"
                        >
                          <span className="text-base">{icon}</span>
                          <div className="flex-1 min-w-0">
                            <div className="font-medium text-[#0f1f1a] truncate">{fileName}</div>
                            <div className="text-[10px] text-[#6b7c78]">
                              {doc.ref}
                              {docSize ? ` · ${(docSize / 1024).toFixed(1)} KB` : ''}
                              {isLocal && ' · Local'}
                              {isExternal && ' · Vercel Blob'}
                            </div>
                          </div>
                          <Download className="h-3.5 w-3.5 text-[#6b7c78] group-hover:text-[#0d4f4f] transition-colors" />
                        </a>
                      )
                    })}
                  </div>
                )}
              </div>

              <div className="text-xs text-[#6b7c78] border-t pt-3">
                {detail.submittedAt
                  ? `Dikirim ${new Date(detail.submittedAt).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}`
                  : `Diperbarui ${new Date(detail.updatedAt).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}`}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}

const FILE_ICONS: Record<string, string> = {
  pdf: '📕',
  doc: '📘',
  docx: '📘',
  xls: '📗',
  xlsx: '📗',
  csv: '📗',
  jpg: '🖼️',
  jpeg: '🖼️',
  png: '🖼️',
  gif: '🖼️',
  zip: '🗜️',
  shp: '🗺️',
  kml: '🗺️',
  kmz: '🗺️',
  txt: '📄',
}

// ============ Sub-components ============
function KpiCard({
  label,
  value,
  sub,
  icon: Icon,
  color,
  subColor,
}: {
  label: string
  value: string
  sub: string
  icon: any
  color: string
  subColor?: string
}) {
  return (
    <div className="bg-white rounded-xl border border-[#e0e8e4] p-4">
      <div className="flex items-start justify-between mb-2">
        <span className="text-[10px] font-semibold text-[#6b7c78] uppercase tracking-wide">{label}</span>
        <div className="p-1.5 rounded-md" style={{ backgroundColor: `${color}15` }}>
          <Icon className="h-3.5 w-3.5" style={{ color }} />
        </div>
      </div>
      <div className="text-2xl font-bold tabular-nums text-[#0f1f1a]">{value}</div>
      <div className="text-[11px] mt-1" style={{ color: subColor || '#6b7c78' }}>{sub}</div>
    </div>
  )
}

function RiskChip({
  active,
  onClick,
  color,
  children,
}: {
  active: boolean
  onClick: () => void
  color: string
  children: React.ReactNode
}) {
  return (
    <button
      onClick={onClick}
      className={`px-3 py-1.5 rounded-full text-[11px] font-semibold border transition-all ${
        active ? 'text-white' : 'bg-white text-[#6b7c78] border-[#e0e8e4] hover:border-[#c4d0cc]'
      }`}
      style={active ? { backgroundColor: color, borderColor: color } : undefined}
    >
      {children}
    </button>
  )
}

function SupplierCard({
  submission: s,
  onOpen,
  onExport,
  exporting,
}: {
  submission: Submission
  onOpen: () => void
  onExport: () => void
  exporting: boolean
}) {
  const color = s.risk === 'rendah' ? '#2d7a49' : s.risk === 'sedang' ? '#d97706' : '#c0392b'
  const bgTint = s.risk === 'rendah' ? '#edfaf2' : s.risk === 'sedang' ? '#fef3c7' : '#fde8e8'
  const isComplete = s.filledSections === s.totalSections
  const shortName = (s.companyName || '(tanpa nama)').length > 32
    ? (s.companyName || '').slice(0, 32) + '…'
    : s.companyName || '(tanpa nama)'

  const dateStr = s.submittedAt || s.updatedAt
  const date = new Date(dateStr)
  const dateLabel = isNaN(date.getTime())
    ? '-'
    : date.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' }) +
      ' ' +
      date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })

  return (
    <div className="bg-white border border-[#e0e8e4] rounded-lg p-4 hover:border-[#22a0a0] hover:shadow-sm transition-all group">
      <div className="flex items-start gap-3">
        {/* Score badge */}
        <div
          className="w-14 h-14 rounded-lg flex flex-col items-center justify-center text-white shrink-0"
          style={{ backgroundColor: color }}
        >
          <span className="text-lg font-bold tabular-nums leading-none">{s.score}</span>
          <span className="text-[9px] font-medium opacity-80 mt-0.5">SKOR</span>
        </div>

        <div className="flex-1 min-w-0">
          {/* Clickable header area opens detail */}
          <button
            onClick={onOpen}
            className="w-full text-left flex items-start justify-between gap-2"
          >
            <div className="min-w-0">
              <div className="font-semibold text-sm text-[#0f1f1a] truncate" title={s.companyName || ''}>
                {shortName}
              </div>
              <div className="text-xs text-[#6b7c78] truncate">
                {s.group || 'Tanpa group'}
                {s.capacity && <span> · {s.capacity}</span>}
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-[#6b7c78] group-hover:text-[#0d4f4f] transition-colors shrink-0" />
          </button>

          <div className="flex items-center gap-2 mt-3 text-[11px] flex-wrap">
            {/* Completion status */}
            {isComplete ? (
              <Badge className="bg-[#d4f0de] text-[#2d7a49] border-0 hover:bg-[#d4f0de]">
                <ShieldCheck className="h-3 w-3 mr-1" />
                LENGKAP · {s.filledSections}/{s.totalSections} bagian
              </Badge>
            ) : (
              <Badge variant="outline" className="text-[#c0392b] border-[#c0392b]/30 bg-[#fde8e8]/40">
                <AlertTriangle className="h-3 w-3 mr-1" />
                BELUM LENGKAP · {s.filledSections}/{s.totalSections} bagian
              </Badge>
            )}

            {/* Risk badge */}
            <span
              className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide"
              style={{ backgroundColor: bgTint, color }}
            >
              Risiko {s.risk}
            </span>

            {/* Document count */}
            {s.documentCount > 0 && (
              <span className="text-[#6b7c78] flex items-center gap-0.5">
                <FileText className="h-3 w-3" />
                {s.documentCount} file
              </span>
            )}

            {/* Submitted date */}
            <span className="text-[#6b7c78] ml-auto">
              {s.status === 'SUBMITTED' ? 'Dikirim' : 'Diperbarui'} {dateLabel}
            </span>
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-2 mt-3 pt-3 border-t border-[#e0e8e4]/70">
            <button
              onClick={onOpen}
              className="text-[11px] text-[#0d4f4f] hover:text-[#136060] font-semibold flex items-center gap-1 px-2 py-1 rounded hover:bg-[#edfafa] transition-colors"
            >
              <Shield className="h-3 w-3" />
              Lihat Detail
            </button>
            <button
              onClick={onExport}
              disabled={exporting}
              className="text-[11px] text-[#2d7a49] hover:text-[#1f5e36] font-semibold flex items-center gap-1 px-2 py-1 rounded hover:bg-[#edfaf2] transition-colors disabled:opacity-50 disabled:cursor-not-allowed ml-auto"
              title="Ekspor submission ini ke Excel"
            >
              {exporting ? (
                <>
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Mengekspor...
                </>
              ) : (
                <>
                  <Download className="h-3 w-3" />
                  Export Excel
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
