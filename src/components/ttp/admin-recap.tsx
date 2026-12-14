'use client'

import { useEffect, useState, useCallback } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Download, RefreshCw, Lock, Unlock, Eye, Factory, TrendingUp, BarChart3, Layers, Trash2, KeyRound, Copy, RefreshCcw, AlertCircle, Mail, User as UserIcon, Phone, Upload, FileSpreadsheet } from 'lucide-react'
import { toast } from 'sonner'
import { BulkImportPksDialog } from './bulk-import-pks-dialog'

interface AdminReport {
  id: string
  name: string
  status: 'DRAFT' | 'PUBLISHED'
  publishedAt: string | null
  updatedAt: string
  pksName: string | null
  periode: string | null
  pksAccount: { name: string } | null
  stats: {
    totalVolume: number
    internalVolume: number
    externalVolume: number
    ttpPct: number
    supplierCount: number
    agenCount: number
  }
  msdDistribution?: {
    msd: number
    nonMsd: number
    na: number
    unmatched: number
  }
}

type SortKey = 'updatedAt' | 'pksName' | 'totalVolume' | 'ttpPct' | 'status'

interface Props {
  onOpenReport: (id: string) => void
}

export function AdminRecap({ onOpenReport }: Props) {
  const [reports, setReports] = useState<AdminReport[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'DRAFT' | 'PUBLISHED'>('ALL')
  const [sortKey, setSortKey] = useState<SortKey>('updatedAt')
  const [sortAsc, setSortAsc] = useState(false)

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (statusFilter !== 'ALL') params.set('status', statusFilter)
      if (search) params.set('q', search)
      const r = await fetch(`/api/admin/reports?${params}`)
      if (!r.ok) throw new Error('Failed to load')
      const data = await r.json()
      setReports(data)
    } catch (e: any) {
      toast.error('Gagal memuat laporan: ' + e.message)
    } finally {
      setLoading(false)
    }
  }, [statusFilter, search])

  useEffect(() => {
    refresh()
  }, [refresh])

  const sorted = [...reports].sort((a, b) => {
    let av: any, bv: any
    switch (sortKey) {
      case 'pksName':
        av = (a.pksAccount?.name || a.pksName || '').toLowerCase()
        bv = (b.pksAccount?.name || b.pksName || '').toLowerCase()
        break
      case 'totalVolume':
        av = a.stats.totalVolume
        bv = b.stats.totalVolume
        break
      case 'ttpPct':
        av = a.stats.ttpPct
        bv = b.stats.ttpPct
        break
      case 'status':
        av = a.status
        bv = b.status
        break
      case 'updatedAt':
      default:
        av = new Date(a.updatedAt).getTime()
        bv = new Date(b.updatedAt).getTime()
        break
    }
    if (av < bv) return sortAsc ? -1 : 1
    if (av > bv) return sortAsc ? 1 : -1
    return 0
  })

  const toggleSort = (k: SortKey) => {
    if (sortKey === k) setSortAsc(!sortAsc)
    else {
      setSortKey(k)
      setSortAsc(true)
    }
  }

  const rejectReport = async (id: string, name: string) => {
    if (!confirm(`Buka kembali laporan "${name}" ke status DRAFT? PKS dapat mengedit kembali.`)) return
    try {
      const r = await fetch(`/api/reports/${id}/publish`, { method: 'DELETE' })
      if (!r.ok) throw new Error('Failed')
      toast.success('Laporan dibuka kembali ke DRAFT')
      refresh()
    } catch (e: any) {
      toast.error('Gagal: ' + e.message)
    }
  }

  const deleteReport = async (id: string, name: string, status: string) => {
    const statusLabel = status === 'PUBLISHED' ? 'yang sudah dipublikasi' : 'draft'
    if (
      !confirm(
        `Hapus laporan ${statusLabel} "${name}"?\n\nTindakan ini tidak dapat dibatalkan. Semua data pemasok, agen, dan petani akan dihapus permanen.`
      )
    )
      return
    try {
      const r = await fetch(`/api/reports/${id}`, { method: 'DELETE' })
      if (!r.ok) {
        const d = await r.json()
        throw new Error(d.error || 'Failed')
      }
      toast.success('Laporan dihapus permanen')
      refresh()
    } catch (e: any) {
      toast.error('Gagal menghapus: ' + e.message)
    }
  }

  const exportReport = async (id: string, name: string) => {
    try {
      const r = await fetch(`/api/reports/${id}/export`)
      if (!r.ok) throw new Error('Export failed')
      const blob = await r.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${name || 'TTP'}.xlsx`
      a.click()
      URL.revokeObjectURL(url)
      toast.success('Excel diunduh')
    } catch (e: any) {
      toast.error('Gagal ekspor: ' + e.message)
    }
  }

  // Aggregate stats
  const totalPublished = reports.filter((r) => r.status === 'PUBLISHED').length
  const totalDraft = reports.filter((r) => r.status === 'DRAFT').length
  const totalVolume = reports
    .filter((r) => r.status === 'PUBLISHED')
    .reduce((acc, r) => acc + r.stats.totalVolume, 0)
  const avgTtp =
    reports.filter((r) => r.status === 'PUBLISHED').length > 0
      ? reports.filter((r) => r.status === 'PUBLISHED').reduce((acc, r) => acc + r.stats.ttpPct, 0) /
        reports.filter((r) => r.status === 'PUBLISHED').length
      : 0

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-xl font-semibold flex items-center gap-2">
            <BarChart3 className="h-5 w-5" />
            Rekap Laporan TTP
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            Daftar semua laporan TTP dari seluruh PKS. Klik baris untuk melihat detail, atau
            kelola status publikasi.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={refresh} disabled={loading}>
          <RefreshCw className={`h-4 w-4 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard label="Total Laporan" value={reports.length.toString()} icon={Layers} />
        <StatCard label="Sudah Dipublikasi" value={totalPublished.toString()} icon={Lock} color="permata" />
        <StatCard label="Masih Draft" value={totalDraft.toString()} icon={Unlock} color="amber" />
        <StatCard label="Total Volume (Publik)" value={`${totalVolume.toLocaleString('id-ID', { maximumFractionDigits: 0 })} ton`} icon={Factory} />
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="pt-5">
          <div className="flex items-center gap-3 flex-wrap">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama PKS atau laporan..."
              className="max-w-xs"
            />
            <Select value={statusFilter} onValueChange={(v: any) => setStatusFilter(v)}>
              <SelectTrigger className="w-[180px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Semua Status</SelectItem>
                <SelectItem value="PUBLISHED">Sudah Dipublikasi</SelectItem>
                <SelectItem value="DRAFT">Draft</SelectItem>
              </SelectContent>
            </Select>
            <div className="text-xs text-muted-foreground ml-auto">
              {sorted.length} laporan
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Reports table */}
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="cursor-pointer select-none" onClick={() => toggleSort('pksName')}>
                  PKS / Nama Laporan {sortKey === 'pksName' && (sortAsc ? '↑' : '↓')}
                </TableHead>
                <TableHead>Periode</TableHead>
                <TableHead className="cursor-pointer select-none" onClick={() => toggleSort('status')}>
                  Status {sortKey === 'status' && (sortAsc ? '↑' : '↓')}
                </TableHead>
                <TableHead className="text-right cursor-pointer select-none" onClick={() => toggleSort('totalVolume')}>
                  Total TBS (ton) {sortKey === 'totalVolume' && (sortAsc ? '↑' : '↓')}
                </TableHead>
                <TableHead className="text-right">% TTP</TableHead>
                <TableHead className="text-center">Pemasok</TableHead>
                <TableHead className="text-center">Agen</TableHead>
                <TableHead className="text-center">MSD / Non-MSD / N/A</TableHead>
                <TableHead className="cursor-pointer select-none" onClick={() => toggleSort('updatedAt')}>
                  Tanggal Submit {sortKey === 'updatedAt' && (sortAsc ? '↑' : '↓')}
                </TableHead>
                <TableHead className="text-right">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sorted.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="text-center text-muted-foreground py-8">
                    {loading ? 'Memuat...' : 'Tidak ada laporan'}
                  </TableCell>
                </TableRow>
              ) : (
                sorted.map((r) => (
                  <TableRow
                    key={r.id}
                    className="cursor-pointer hover:bg-muted/40"
                    onClick={() => onOpenReport(r.id)}
                  >
                    <TableCell>
                      <div className="font-medium">{r.pksAccount?.name || r.pksName || '—'}</div>
                      <div className="text-xs text-muted-foreground">{r.name}</div>
                    </TableCell>
                    <TableCell className="text-xs">{r.periode || '—'}</TableCell>
                    <TableCell>
                      {r.status === 'PUBLISHED' ? (
                        <Badge className="bg-permata-accent/20 text-permata-accent hover:bg-permata-accent/30">
                          <Lock className="h-3 w-3 mr-1" />
                          Dipublikasi
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-amber-700 border-amber-300">
                          <Unlock className="h-3 w-3 mr-1" />
                          Draft
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {r.stats.totalVolume.toLocaleString('id-ID', { maximumFractionDigits: 0 })}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      <span
                        className={
                          r.stats.ttpPct >= 0.95
                            ? 'text-permata-accent font-medium'
                            : r.stats.ttpPct >= 0.5
                            ? 'text-amber-600 font-medium'
                            : 'text-rose-600 font-medium'
                        }
                      >
                        {(r.stats.ttpPct * 100).toFixed(1)}%
                      </span>
                    </TableCell>
                    <TableCell className="text-center tabular-nums">{r.stats.supplierCount}</TableCell>
                    <TableCell className="text-center tabular-nums">{r.stats.agenCount}</TableCell>
                    <TableCell className="text-center">
                      {r.msdDistribution ? (
                        <div className="flex items-center justify-center gap-1.5 text-[11px]">
                          <span className="text-permata-forest font-medium">
                            {r.msdDistribution.msd} MSD
                          </span>
                          <span className="text-muted-foreground">·</span>
                          <span className="text-amber-600">
                            {r.msdDistribution.nonMsd} Non
                          </span>
                          <span className="text-muted-foreground">·</span>
                          <span className="text-muted-foreground">
                            {r.msdDistribution.na + r.msdDistribution.unmatched} N/A
                          </span>
                        </div>
                      ) : (
                        <span className="text-muted-foreground text-xs">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {(() => {
                        const dateStr = r.publishedAt || r.updatedAt
                        if (!dateStr) return '-'
                        const d = new Date(dateStr)
                        if (isNaN(d.getTime())) return '-'
                        return d.toLocaleDateString('id-ID', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      })()}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7"
                          onClick={() => onOpenReport(r.id)}
                          title="Lihat detail"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7"
                          onClick={() => exportReport(r.id, r.name)}
                          title="Export Excel"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </Button>
                        {r.status === 'PUBLISHED' && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 text-amber-700 hover:text-amber-800"
                            onClick={() => rejectReport(r.id, r.name)}
                            title="Buka kembali ke DRAFT"
                          >
                            <Unlock className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 text-destructive hover:text-destructive"
                          onClick={() => deleteReport(r.id, r.name, r.status)}
                          title="Hapus laporan permanen"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Footer note */}
      <div className="text-xs text-muted-foreground">
        Rata-rata % TTP dari laporan yang dipublikasi:{' '}
        <strong className="text-foreground">{(avgTtp * 100).toFixed(1)}%</strong>
      </div>

      {/*
        PKS Access Management panel — DISABLED.
        This panel was for magic link / OTP relay / bulk import PKS accounts.
        Since auth is disabled (suppliers don't login), this panel is no longer
        relevant. Code is kept below for future re-enable.
        To restore: change `{false &&` back to just rendering <PksAccessPanel />.
      */}
      {false && <PksAccessPanel />}
    </div>
  )
}

// ============= PKS Access Management Panel =============
function PksAccessPanel() {
  const [accounts, setAccounts] = useState<any[]>([])
  const [otps, setOtps] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null)
  const [importOpen, setImportOpen] = useState(false)

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const [accR, otpR] = await Promise.all([
        fetch('/api/auth/pks-accounts'),
        fetch('/api/auth/list-otps'),
      ])
      if (accR.ok) {
        const data = await accR.json()
        setAccounts(data.accounts || [])
      }
      if (otpR.ok) {
        const data = await otpR.json()
        setOtps(data.otps || [])
      }
    } catch (e: any) {
      toast.error('Gagal memuat data akses PKS: ' + e.message)
    } finally {
      setLoading(false)
    }
  }, [])

  const exportAccounts = async () => {
    try {
      const r = await fetch('/api/auth/pks-accounts/export')
      if (!r.ok) throw new Error('Gagal export')
      const blob = await r.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      const dateStr = new Date().toISOString().slice(0, 10)
      a.download = `pks-accounts-${dateStr}.csv`
      a.click()
      URL.revokeObjectURL(url)
      toast.success('CSV berhasil diunduh')
    } catch (e: any) {
      toast.error('Gagal export: ' + e.message)
    }
  }

  useEffect(() => {
    refresh()
  }, [refresh])

  const copyMagicLink = async (token: string, name: string) => {
    const url = `${window.location.origin}/api/auth/magic-link?token=${token}`
    try {
      await navigator.clipboard.writeText(url)
      toast.success(`Link akses untuk ${name} disalin ke clipboard`)
    } catch {
      // Fallback: open in new tab so user can copy manually
      window.open(url, '_blank')
    }
  }

  const regenerate = async (id: string, name: string) => {
    if (!confirm(`Buat ulang link akses untuk ${name}? Link lama akan langsung nonaktif.`)) return
    setRegeneratingId(id)
    try {
      const r = await fetch('/api/auth/regenerate-magic-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pksId: id }),
      })
      if (!r.ok) throw new Error('Gagal regenerate')
      toast.success('Link akses baru dibuat')
      await refresh()
    } catch (e: any) {
      toast.error('Gagal: ' + e.message)
    } finally {
      setRegeneratingId(null)
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <KeyRound className="h-4 w-4" />
              Manajemen Akses PKS
            </CardTitle>
            <p className="text-sm text-muted-foreground mt-1">
              Setiap PKS punya email terdaftar + link akses siap pakai. Klik{" "}
              <strong>Salin Link</strong> untuk dibagikan via WhatsApp/email.
              OTP yang masih aktif juga ditampilkan di sini untuk di-relay ke PKS.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <Button variant="outline" size="sm" onClick={() => setImportOpen(true)}>
              <Upload className="h-4 w-4 mr-1.5" />
              Import CSV
            </Button>
            <Button variant="outline" size="sm" onClick={exportAccounts}>
              <FileSpreadsheet className="h-4 w-4 mr-1.5" />
              Export CSV
            </Button>
            <Button variant="outline" size="sm" onClick={refresh} disabled={loading}>
              <RefreshCcw className={`h-4 w-4 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Bulk Import Dialog */}
        <BulkImportPksDialog
          open={importOpen}
          onOpenChange={setImportOpen}
          onSuccess={refresh}
        />

        {/* OTP relay section */}
        {otps.length > 0 && (
          <div className="rounded-md border border-amber-200 bg-amber-50 p-3 space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium text-amber-900">
              <AlertCircle className="h-3.5 w-3.5" />
              OTP Aktif (segera di-relay via WhatsApp/telepon ke PIC PKS)
            </div>
            <div className="space-y-1.5">
              {otps.map((o) => (
                <div
                  key={o.id}
                  className="flex items-center justify-between gap-3 text-xs bg-white rounded-md border border-amber-200/60 p-2"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-medium text-amber-900">
                      {o.pks_name || o.email}
                    </span>
                    <code className="font-mono text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded">
                      {o.code}
                    </code>
                    <span className="text-amber-700/70">
                      kedaluwarsa {new Date(o.expires_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(o.code)
                      toast.success(`OTP ${o.code} disalin`)
                    }}
                    className="text-amber-700 hover:text-amber-900 flex items-center gap-1"
                  >
                    <Copy className="h-3 w-3" /> Salin
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* PKS accounts table */}
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nama PKS</TableHead>
              <TableHead>PIC</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Telepon</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {accounts.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center text-muted-foreground py-6">
                  {loading ? 'Memuat...' : 'Belum ada akun PKS'}
                </TableCell>
              </TableRow>
            ) : (
              accounts.map((a) => (
                <TableRow key={a.id}>
                  <TableCell className="font-medium">
                    <div className="flex items-center gap-2">
                      <Factory className="h-4 w-4 text-muted-foreground" />
                      {a.name}
                    </div>
                  </TableCell>
                  <TableCell>
                    {a.picName ? (
                      <span className="flex items-center gap-1.5 text-sm">
                        <UserIcon className="h-3.5 w-3.5 text-muted-foreground" />
                        {a.picName}
                      </span>
                    ) : (
                      <span className="text-muted-foreground text-xs">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    {a.email ? (
                      <span className="flex items-center gap-1.5 text-sm">
                        <Mail className="h-3.5 w-3.5 text-muted-foreground" />
                        <code className="text-xs">{a.email}</code>
                      </span>
                    ) : (
                      <span className="text-muted-foreground text-xs">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    {a.phone ? (
                      <span className="flex items-center gap-1.5 text-sm">
                        <Phone className="h-3.5 w-3.5 text-muted-foreground" />
                        {a.phone}
                      </span>
                    ) : (
                      <span className="text-muted-foreground text-xs">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      {a.magicLinkToken && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7"
                          onClick={() => copyMagicLink(a.magicLinkToken, a.name)}
                          title="Salin link akses siap dibagikan"
                        >
                          <Copy className="h-3.5 w-3.5 mr-1" />
                          Salin Link
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7"
                        onClick={() => regenerate(a.id, a.name)}
                        disabled={regeneratingId === a.id}
                        title="Buat ulang link akses (link lama nonaktif)"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${regeneratingId === a.id ? 'animate-spin' : ''}`} />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>

        <div className="text-xs text-muted-foreground">
          <strong className="text-foreground">Cara pakai:</strong> Klik "Salin Link" →
          kirim ke PIC PKS via WhatsApp. PKS klik link → otomatis login. Atau PKS
          bisa langsung ke <code className="bg-muted px-1 py-0.5 rounded">/login</code>,
          masukkan email → minta OTP ke admin (lihat panel OTP Aktif di atas).
        </div>
      </CardContent>
    </Card>
  )
}

function StatCard({
  label,
  value,
  icon: Icon,
  color = 'default',
}: {
  label: string
  value: string
  icon: any
  color?: 'default' | 'permata' | 'amber'
}) {
  const bg = color === 'permata' ? 'bg-permata-green-light' : color === 'amber' ? 'bg-amber-50' : 'bg-muted/40'
  const fg = color === 'permata' ? 'text-permata-accent' : color === 'amber' ? 'text-amber-600' : 'text-foreground'
  return (
    <Card>
      <CardContent className="pt-5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="text-lg font-semibold tabular-nums">{value}</p>
          </div>
          <div className={`p-2 rounded-lg ${bg}`}>
            <Icon className={`h-4 w-4 ${fg}`} />
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
