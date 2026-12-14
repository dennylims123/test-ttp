'use client'

import { useEffect, useState, useMemo } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Toaster } from '@/components/ui/sonner'
import { toast } from 'sonner'
import {
  Loader2, RefreshCcw, Factory, TrendingUp, Layers, Lock, Unlock, BarChart3,
  Boxes, MapPin, Building2, TreePine, Users, FileSpreadsheet, ChevronRight,
} from 'lucide-react'

interface Report {
  id: string
  name: string
  pksName: string
  pksAccountName: string | null
  status: 'DRAFT' | 'PUBLISHED'
  publishedAt: string | null
  updatedAt: string
  periode: string | null
  supplierCount: number
  agenCount: number
  totalVolume: number
  internalVolume: number
  externalVolume: number
  traceableVolume: number
  ttpPct: number
  supplierTypes: Record<string, number>
  msd: { msd: number; nonMsd: number; na: number }
}

interface AnalyticsData {
  kpis: {
    total: number
    published: number
    draft: number
    totalVolume: number
    totalSuppliers: number
    totalAgen: number
    avgTtpPct: number
    internalVolume: number
    externalVolume: number
  }
  volumeByPks: { pksName: string; volume: number; supplierCount: number; status: string }[]
  supplierTypeList: { name: string; count: number }[]
  msdDistribution: { msd: number; nonMsd: number; na: number }
  monthlyTrend: { month: string; count: number; volume: number }[]
  reports: Report[]
}

interface Props {
  onOpenReport: (id: string) => void
}

export function AnalyticsDashboard({ onOpenReport }: Props) {
  const [data, setData] = useState<AnalyticsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')

  const load = async () => {
    setLoading(true)
    try {
      const r = await fetch('/api/admin/analytics')
      if (!r.ok) throw new Error('Failed to load')
      setData(await r.json())
    } catch (e: any) {
      toast.error('Gagal memuat analytics: ' + e.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const filteredReports = useMemo(() => {
    if (!data) return []
    const q = search.toLowerCase().trim()
    if (!q) return data.reports
    return data.reports.filter(
      (r) =>
        r.pksName.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        (r.periode || '').toLowerCase().includes(q)
    )
  }, [data, search])

  if (!data) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  const k = data.kpis
  const maxVolume = Math.max(...data.volumeByPks.map((v) => v.volume), 1)
  const maxTypeCount = Math.max(...data.supplierTypeList.map((t) => t.count), 1)
  const totalMsds = data.msdDistribution.msd + data.msdDistribution.nonMsd + data.msdDistribution.na || 1
  const maxTrendVolume = Math.max(...data.monthlyTrend.map((m) => m.volume), 1)

  return (
    <>
      <Toaster position="top-right" richColors />
      <div className="space-y-6">
        {/* Hero header */}
        <div className="bg-gradient-to-br from-[#083838] to-[#0d4f4f] text-white rounded-xl p-6">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <div className="text-[10px] uppercase tracking-[0.18em] text-[#22a0a0] font-semibold mb-1">
                Traceability to Plantation
              </div>
              <h1 className="text-2xl font-bold mb-1">TTP Compliance Dashboard</h1>
              <p className="text-sm text-white/70">
                Permata Group · Rekapitulasi Laporan TTP Seluruh PKS
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={load}
              disabled={loading}
              className="!border-white/20 !bg-white/10 !text-white hover:!bg-white/20"
            >
              {loading ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <RefreshCcw className="h-4 w-4 mr-1.5" />}
              Refresh
            </Button>
          </div>
        </div>

        {/* KPI cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <KpiCard
            label="TOTAL LAPORAN"
            value={k.total.toString()}
            sub={`${k.published} publik · ${k.draft} draft`}
            icon={FileSpreadsheet}
            color="#0d4f4f"
          />
          <KpiCard
            label="TOTAL VOLUME TBS"
            value={`${k.totalVolume.toLocaleString('id-ID', { maximumFractionDigits: 0 })}`}
            sub="ton · laporan publik"
            icon={Factory}
            color="#136060"
          />
          <KpiCard
            label="RATA-RATA % TTP"
            value={`${(k.avgTtpPct * 100).toFixed(1)}%`}
            sub={`${k.published} laporan publik`}
            icon={TrendingUp}
            color="#2d7a49"
          />
          <KpiCard
            label="TOTAL PEMASOK"
            value={k.totalSuppliers.toString()}
            sub={`${k.totalAgen} agen/pengumpul`}
            icon={Boxes}
            color="#22a0a0"
          />
        </div>

        {/* Charts row 1: Volume by PKS + Supplier type breakdown */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Volume by PKS bar chart */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-[#0d4f4f]" />
                Volume TBS per PKS (Top 10)
              </CardTitle>
              <p className="text-xs text-muted-foreground">Ton TBS yang dilaporkan per Pabrik Kelapa Sawit</p>
            </CardHeader>
            <CardContent>
              {data.volumeByPks.length === 0 ? (
                <EmptyChart label="Belum ada laporan publik" />
              ) : (
                <div className="space-y-2.5">
                  {data.volumeByPks.map((v) => (
                    <div key={v.pksName + v.volume}>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-medium truncate pr-3">{v.pksName}</span>
                        <span className="tabular-nums font-semibold text-[#0d4f4f]">
                          {v.volume.toLocaleString('id-ID', { maximumFractionDigits: 0 })} ton
                        </span>
                      </div>
                      <div className="h-2.5 bg-[#edfafa] rounded-sm overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-[#136060] to-[#22a0a0] rounded-sm"
                          style={{ width: `${(v.volume / maxVolume) * 100}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Supplier type distribution */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Layers className="h-4 w-4 text-[#0d4f4f]" />
                Distribusi Tipe Pemasok
              </CardTitle>
              <p className="text-xs text-muted-foreground">Jumlah pemasok per kategori (semua laporan)</p>
            </CardHeader>
            <CardContent>
              {data.supplierTypeList.length === 0 ? (
                <EmptyChart label="Belum ada pemasok terdaftar" />
              ) : (
                <div className="space-y-2.5">
                  {data.supplierTypeList.map((t) => {
                    const isInternal =
                      t.name === 'Kebun Inti' || t.name === 'Plasma' || t.name === 'KKPA' || t.name === 'Kemitraan'
                    const color = isInternal ? '#136060' : '#22a0a0'
                    return (
                      <div key={t.name}>
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="flex items-center gap-1.5 truncate pr-3">
                            {isInternal ? (
                              <TreePine className="h-3 w-3 text-[#136060]" />
                            ) : (
                              <Users className="h-3 w-3 text-[#22a0a0]" />
                            )}
                            <span className="font-medium">{t.name}</span>
                          </span>
                          <span className="tabular-nums font-semibold">{t.count}</span>
                        </div>
                        <div className="h-2 bg-[#edfafa] rounded-sm overflow-hidden">
                          <div
                            className="h-full rounded-sm"
                            style={{ width: `${(t.count / maxTypeCount) * 100}%`, backgroundColor: color }}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Charts row 2: MSD distribution + Monthly trend */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* MSD distribution donut */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <MapPin className="h-4 w-4 text-[#0d4f4f]" />
                Distribusi MSD
              </CardTitle>
              <p className="text-xs text-muted-foreground">Status desa pemasok (MSD SSD)</p>
            </CardHeader>
            <CardContent>
              <MsDonut distribution={data.msdDistribution} total={totalMsds} />
            </CardContent>
          </Card>

          {/* Monthly trend */}
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-[#0d4f4f]" />
                Tren Publikasi 12 Bulan Terakhir
              </CardTitle>
              <p className="text-xs text-muted-foreground">Jumlah laporan + volume TBS yang dipublikasi per bulan</p>
            </CardHeader>
            <CardContent>
              <div className="flex items-end gap-1.5 h-44">
                {data.monthlyTrend.map((m) => {
                  const heightVol = m.volume > 0 ? (m.volume / maxTrendVolume) * 100 : 0
                  const hasCount = m.count > 0
                  return (
                    <div key={m.month} className="flex-1 flex flex-col items-center gap-1 min-w-0">
                      <div className="text-[10px] text-[#6b7c78] tabular-nums h-3">
                        {m.count > 0 ? m.count : ''}
                      </div>
                      <div className="flex-1 w-full flex items-end">
                        <div
                          className="w-full bg-gradient-to-t from-[#0d4f4f] to-[#22a0a0] rounded-t-sm min-h-[2px] transition-all"
                          style={{ height: `${Math.max(heightVol, hasCount ? 8 : 0)}%` }}
                          title={`${m.month}: ${m.count} laporan, ${m.volume.toLocaleString('id-ID')} ton`}
                        />
                      </div>
                      <div className="text-[9px] text-[#6b7c78] uppercase truncate w-full text-center">
                        {m.month}
                      </div>
                    </div>
                  )
                })}
              </div>
              <div className="flex items-center justify-between mt-3 text-[10px] text-[#6b7c78] border-t pt-2">
                <span>Angka di atas bar = jumlah laporan publik</span>
                <span>Tinggi bar = volume TBS (ton)</span>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Internal vs External breakdown */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card>
            <CardContent className="pt-6">
              <div className="text-xs text-[#6b7c78] font-semibold uppercase tracking-wide mb-2">
                Volume Internal vs Eksternal
              </div>
              <div className="space-y-3">
                <VolumeBar
                  label="Internal (Kebun Inti + Plasma)"
                  volume={k.internalVolume}
                  total={k.internalVolume + k.externalVolume}
                  color="#136060"
                  icon={TreePine}
                />
                <VolumeBar
                  label="Eksternal (Pihak Ketiga)"
                  volume={k.externalVolume}
                  total={k.internalVolume + k.externalVolume}
                  color="#22a0a0"
                  icon={Users}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6">
              <div className="text-xs text-[#6b7c78] font-semibold uppercase tracking-wide mb-2">
                Status Laporan
              </div>
              <div className="grid grid-cols-2 gap-3">
                <StatusBox
                  label="Sudah Dipublikasi"
                  value={k.published}
                  icon={Lock}
                  color="#2d7a49"
                  tint="#edfaf2"
                />
                <StatusBox
                  label="Masih Draft"
                  value={k.draft}
                  icon={Unlock}
                  color="#d97706"
                  tint="#fef3c7"
                />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Reports table with search */}
        <Card>
          <CardHeader>
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-[#0d4f4f]" />
                  Daftar Laporan TTP
                </CardTitle>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {filteredReports.length} dari {data.reports.length} laporan
                </p>
              </div>
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama PKS / laporan / periode..."
                className="max-w-xs"
              />
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#f0f4f2]/60 border-y border-[#e0e8e4]">
                  <tr className="text-left text-[11px] uppercase tracking-wide text-[#6b7c78]">
                    <th className="px-4 py-2.5 font-semibold">PKS / Nama Laporan</th>
                    <th className="px-4 py-2.5 font-semibold">Periode</th>
                    <th className="px-4 py-2.5 font-semibold">Status</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Total TBS (ton)</th>
                    <th className="px-4 py-2.5 font-semibold text-right">% TTP</th>
                    <th className="px-4 py-2.5 font-semibold text-center">Pemasok</th>
                    <th className="px-4 py-2.5 font-semibold text-center">MSD / Non / N/A</th>
                    <th className="px-4 py-2.5 font-semibold">Tanggal Submit</th>
                    <th className="px-4 py-2.5"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e0e8e4]">
                  {filteredReports.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="text-center text-muted-foreground py-8">
                        {loading ? 'Memuat...' : 'Tidak ada laporan yang cocok'}
                      </td>
                    </tr>
                  ) : (
                    filteredReports.map((r) => (
                      <tr
                        key={r.id}
                        className="cursor-pointer hover:bg-[#f0f4f2]/40 transition-colors"
                        onClick={() => onOpenReport(r.id)}
                      >
                        <td className="px-4 py-3">
                          <div className="font-medium text-[#0f1f1a]">{r.pksName}</div>
                          <div className="text-xs text-[#6b7c78] truncate max-w-[260px]">{r.name}</div>
                        </td>
                        <td className="px-4 py-3 text-xs text-[#6b7c78]">{r.periode || '—'}</td>
                        <td className="px-4 py-3">
                          {r.status === 'PUBLISHED' ? (
                            <Badge className="bg-[#d4f0de] text-[#2d7a49] border-0 hover:bg-[#d4f0de]">
                              <Lock className="h-3 w-3 mr-1" />
                              Dipublikasi
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-[#d97706] border-[#d97706]/30 bg-[#fef3c7]/40">
                              <Unlock className="h-3 w-3 mr-1" />
                              Draft
                            </Badge>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums font-medium">
                          {r.totalVolume.toLocaleString('id-ID', { maximumFractionDigits: 0 })}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          <span
                            className={
                              r.ttpPct >= 0.95
                                ? 'text-[#2d7a49] font-medium'
                                : r.ttpPct >= 0.5
                                ? 'text-[#d97706] font-medium'
                                : 'text-[#c0392b] font-medium'
                            }
                          >
                            {(r.ttpPct * 100).toFixed(1)}%
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center tabular-nums">{r.supplierCount}</td>
                        <td className="px-4 py-3 text-center text-[11px]">
                          <span className="text-[#136060] font-medium">{r.msd.msd}</span>
                          <span className="text-[#6b7c78] mx-1">/</span>
                          <span className="text-[#d97706]">{r.msd.nonMsd}</span>
                          <span className="text-[#6b7c78] mx-1">/</span>
                          <span className="text-[#6b7c78]">{r.msd.na}</span>
                        </td>
                        <td className="px-4 py-3 text-xs text-[#6b7c78]">
                          {(() => {
                            const d = r.publishedAt ? new Date(r.publishedAt) : new Date(r.updatedAt)
                            if (isNaN(d.getTime())) return '—'
                            return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })
                          })()}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <ChevronRight className="h-4 w-4 text-[#6b7c78] inline" />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  )
}

// ============ Sub-components ============
function KpiCard({
  label,
  value,
  sub,
  icon: Icon,
  color,
}: {
  label: string
  value: string
  sub: string
  icon: any
  color: string
}) {
  return (
    <Card>
      <CardContent className="pt-5">
        <div className="flex items-start justify-between mb-2">
          <span className="text-[10px] font-semibold text-[#6b7c78] uppercase tracking-wide">{label}</span>
          <div className="p-1.5 rounded-md" style={{ backgroundColor: `${color}15` }}>
            <Icon className="h-3.5 w-3.5" style={{ color }} />
          </div>
        </div>
        <div className="text-2xl font-bold tabular-nums text-[#0f1f1a]">{value}</div>
        <div className="text-[11px] mt-1 text-[#6b7c78]">{sub}</div>
      </CardContent>
    </Card>
  )
}

function EmptyChart({ label }: { label: string }) {
  return <div className="text-center py-10 text-sm text-[#6b7c78]">{label}</div>
}

function MsDonut({
  distribution,
  total,
}: {
  distribution: { msd: number; nonMsd: number; na: number }
  total: number
}) {
  const segments = [
    { label: 'MSD', value: distribution.msd, color: '#2d7a49' },
    { label: 'Non-MSD', value: distribution.nonMsd, color: '#d97706' },
    { label: 'N/A', value: distribution.na, color: '#6b7c78' },
  ]
  // SVG donut chart
  const radius = 60
  const circumference = 2 * Math.PI * radius
  let offset = 0

  return (
    <div className="flex items-center gap-5">
      <svg width="140" height="140" viewBox="0 0 140 140" className="shrink-0">
        <circle cx="70" cy="70" r={radius} fill="none" stroke="#edfafa" strokeWidth="18" />
        {segments.map((seg) => {
          if (seg.value === 0) return null
          const dash = (seg.value / total) * circumference
          const circle = (
            <circle
              key={seg.label}
              cx="70"
              cy="70"
              r={radius}
              fill="none"
              stroke={seg.color}
              strokeWidth="18"
              strokeDasharray={`${dash} ${circumference - dash}`}
              strokeDashoffset={-offset}
              transform="rotate(-90 70 70)"
            />
          )
          offset += dash
          return circle
        })}
        <text x="70" y="68" textAnchor="middle" className="text-2xl font-bold fill-[#0f1f1a]">
          {total}
        </text>
        <text x="70" y="84" textAnchor="middle" className="text-[9px] fill-[#6b7c78] uppercase tracking-wide">
          pemasok
        </text>
      </svg>
      <div className="space-y-2 text-sm">
        {segments.map((seg) => (
          <div key={seg.label} className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-sm" style={{ backgroundColor: seg.color }} />
            <span className="text-[#0f1f1a] font-medium">{seg.label}</span>
            <span className="text-[#6b7c78] text-xs ml-auto tabular-nums">
              {seg.value} ({total > 0 ? Math.round((seg.value / total) * 100) : 0}%)
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

function VolumeBar({
  label,
  volume,
  total,
  color,
  icon: Icon,
}: {
  label: string
  volume: number
  total: number
  color: string
  icon: any
}) {
  const pct = total > 0 ? (volume / total) * 100 : 0
  return (
    <div>
      <div className="flex items-center justify-between text-xs mb-1.5">
        <span className="flex items-center gap-1.5">
          <Icon className="h-3 w-3" style={{ color }} />
          <span className="font-medium">{label}</span>
        </span>
        <span className="tabular-nums">
          {volume.toLocaleString('id-ID', { maximumFractionDigits: 0 })} ton
          <span className="text-[#6b7c78] ml-2">({pct.toFixed(1)}%)</span>
        </span>
      </div>
      <div className="h-3 bg-[#edfafa] rounded-sm overflow-hidden">
        <div className="h-full rounded-sm" style={{ width: `${pct}%`, backgroundColor: color }} />
      </div>
    </div>
  )
}

function StatusBox({
  label,
  value,
  icon: Icon,
  color,
  tint,
}: {
  label: string
  value: number
  icon: any
  color: string
  tint: string
}) {
  return (
    <div className="rounded-lg p-3" style={{ backgroundColor: tint }}>
      <div className="flex items-center justify-between mb-1">
        <span className="text-[11px] font-semibold text-[#0f1f1a]">{label}</span>
        <Icon className="h-3.5 w-3.5" style={{ color }} />
      </div>
      <div className="text-2xl font-bold tabular-nums" style={{ color }}>
        {value}
      </div>
    </div>
  )
}
