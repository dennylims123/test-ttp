'use client'

import { useEffect, useMemo, useState } from 'react'
import { NDPE_SECTIONS } from '@/lib/ndpe/schema'
import { FieldRenderer, type NdpeDocument } from '@/components/ndpe/field-renderer'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Badge } from '@/components/ui/badge'
import { Toaster } from '@/components/ui/sonner'
import { toast } from 'sonner'
import {
  Factory, ShieldCheck, Leaf, TreePine, Users, Route, ClipboardCheck, Award,
  ArrowLeft, ArrowRight, Save, Send, CheckCircle2, Loader2,
} from 'lucide-react'

const ICONS: Record<string, any> = { Factory, ShieldCheck, Leaf, TreePine, Users, Route, ClipboardCheck, Award }

export default function KuesionerNdpePage() {
  const [submissionId, setSubmissionId] = useState<string | null>(null)
  const [data, setData] = useState<Record<string, any>>({})
  const [documents, setDocuments] = useState<NdpeDocument[]>([])
  const [sectionIdx, setSectionIdx] = useState(0)
  const [saving, setSaving] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [loading, setLoading] = useState(true)

  // Note: Kuesioner NDPE is now OPEN ACCESS (no login required).
  // Previously had auth gate that redirected guests to /login — removed because
  // suppliers found login too cumbersome. Auth code kept but disabled.
  // To re-enable: restore the authState check + redirect to /login.

  // Create a draft submission on first load so file uploads have somewhere to attach to.
  useEffect(() => {
    const existingId = typeof window !== 'undefined' ? localStorage.getItem('ndpe_draft_id') : null
    async function init() {
      try {
        if (existingId) {
          const r = await fetch(`/api/ndpe?id=${existingId}`)
          if (r.ok) {
            const submission = await r.json()
            setSubmissionId(submission.id)
            setData(submission)
            setDocuments(submission.documents || [])
            setSubmitted(submission.status === 'SUBMITTED')
            setLoading(false)
            return
          }
        }
        const r = await fetch('/api/ndpe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}) })
        const submission = await r.json()
        setSubmissionId(submission.id)
        localStorage.setItem('ndpe_draft_id', submission.id)
      } catch (e) {
        toast.error('Gagal memuat kuesioner. Muat ulang halaman.')
      } finally {
        setLoading(false)
      }
    }
    init()
  }, [])

  const section = NDPE_SECTIONS[sectionIdx]
  const SectionIcon = ICONS[section.icon]
  const totalSections = NDPE_SECTIONS.length
  const progressPct = Math.round(((sectionIdx + 1) / totalSections) * 100)

  const visibleFields = useMemo(
    () => section.fields.filter((f) => !f.dependsOn || data[f.dependsOn] === f.dependsValue),
    [section, data]
  )

  const handleChange = (name: string, value: any) => setData((d) => ({ ...d, [name]: value }))

  const saveDraft = async (silent = false) => {
    if (!submissionId) return
    setSaving(true)
    try {
      const r = await fetch(`/api/ndpe?id=${submissionId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...data, status: 'DRAFT' }),
      })
      if (!r.ok) throw new Error('Gagal menyimpan')
      if (!silent) toast.success('Draft tersimpan')
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setSaving(false)
    }
  }

  const goNext = async () => {
    await saveDraft(true)
    setSectionIdx((i) => Math.min(i + 1, totalSections - 1))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const goPrev = () => {
    setSectionIdx((i) => Math.max(i - 1, 0))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleSubmit = async () => {
    if (!submissionId) return
    setSubmitting(true)
    try {
      const r = await fetch(`/api/ndpe?id=${submissionId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...data, status: 'SUBMITTED' }),
      })
      if (!r.ok) throw new Error('Gagal mengirim kuesioner')
      setSubmitted(true)
      localStorage.removeItem('ndpe_draft_id')
      toast.success('Kuesioner berhasil dikirim')
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (submitted) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <Card className="max-w-md w-full">
          <CardContent className="pt-8 pb-8 text-center space-y-3">
            <CheckCircle2 className="h-12 w-12 text-green-600 mx-auto" />
            <h2 className="text-xl font-semibold">Kuesioner Berhasil Dikirim</h2>
            <p className="text-sm text-muted-foreground">Terima kasih. Tim kami akan meninjau jawaban dan dokumen yang Anda kirimkan.</p>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-muted/30">
      <Toaster />
      <div className="max-w-3xl mx-auto px-4 py-8 space-y-6">
        <div>
          <button
            onClick={() => (window.location.href = '/')}
            className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1 mb-3"
          >
            <ArrowLeft className="h-3 w-3" />
            Menu Utama
          </button>
          <Badge variant="outline" className="mb-2">
            Bagian {sectionIdx + 1} / {totalSections}
          </Badge>
          <h1 className="text-2xl font-semibold">Kuesioner NDPE Permata Group 2026</h1>
          <Progress value={progressPct} className="mt-3" />
        </div>

        {/* Section nav pills */}
        <div className="flex flex-wrap gap-1.5">
          {NDPE_SECTIONS.map((s, i) => (
            <button
              key={s.id}
              onClick={() => setSectionIdx(i)}
              className={`text-xs px-2.5 py-1 rounded-full border transition-colors ${
                i === sectionIdx ? 'bg-primary text-primary-foreground border-primary' : i < sectionIdx ? 'bg-muted text-foreground border-input' : 'bg-background text-muted-foreground border-input'
              }`}
            >
              {s.title}
            </button>
          ))}
        </div>

        <Card>
          <CardHeader className="flex flex-row items-center gap-3">
            {SectionIcon && <SectionIcon className="h-5 w-5 text-primary" />}
            <div>
              <CardTitle className="text-lg">{section.title}</CardTitle>
              <p className="text-sm text-muted-foreground">{section.subtitle}</p>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            {visibleFields.map((field) => (
              <FieldRenderer
                key={field.name}
                field={field}
                value={data[field.name]}
                otherValue={field.otherFieldName ? data[field.otherFieldName] : undefined}
                onChange={handleChange}
                onOtherChange={field.otherFieldName ? (v) => handleChange(field.otherFieldName!, v) : undefined}
                submissionId={submissionId}
                documents={documents}
                onDocumentAdded={(doc) => setDocuments((d) => [...d, doc])}
                onDocumentRemoved={(docId) => setDocuments((d) => d.filter((x) => x.id !== docId))}
              />
            ))}
          </CardContent>
        </Card>

        <div className="flex items-center justify-between">
          <Button variant="outline" onClick={goPrev} disabled={sectionIdx === 0}>
            <ArrowLeft className="h-4 w-4 mr-2" /> Sebelumnya
          </Button>
          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={() => saveDraft(false)} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
              Simpan draft
            </Button>
            {sectionIdx < totalSections - 1 ? (
              <Button onClick={goNext}>
                Selanjutnya <ArrowRight className="h-4 w-4 ml-2" />
              </Button>
            ) : (
              <Button onClick={handleSubmit} disabled={submitting}>
                {submitting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Send className="h-4 w-4 mr-2" />}
                Kirim Kuesioner
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
