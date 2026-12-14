'use client'

import { useRef, useState } from 'react'
import type { NdpeField } from '@/lib/ndpe/schema'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Button } from '@/components/ui/button'
import { Upload, Loader2, FileText, X } from 'lucide-react'
import { toast } from 'sonner'

export interface NdpeDocument {
  id: string
  ref: string
  fileName: string
  url: string
}

interface Props {
  field: NdpeField
  value: any
  onChange: (name: string, value: any) => void
  otherValue?: string
  onOtherChange?: (value: string) => void
  submissionId: string | null
  documents: NdpeDocument[]
  onDocumentAdded: (doc: NdpeDocument) => void
  onDocumentRemoved: (docId: string) => void
  readOnly?: boolean
}

/** Renders the file-upload dropzone for a given evidence ref. Shared by radio-evidence and evidence-only.
 * Note: the prop is named `evidenceRef` (not `ref`) — `ref` is a reserved React prop name and
 * cannot be used for a plain string value. */
function EvidenceUpload({
  evidenceRef,
  label,
  accept,
  submissionId,
  documents,
  onDocumentAdded,
  onDocumentRemoved,
  readOnly,
}: {
  evidenceRef: string
  label?: string
  accept?: string
  submissionId: string | null
  documents: NdpeDocument[]
  onDocumentAdded: (doc: NdpeDocument) => void
  onDocumentRemoved: (docId: string) => void
  readOnly?: boolean
}) {
  const [uploading, setUploading] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const docsForRef = documents.filter((d) => d.ref === evidenceRef)

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    if (!submissionId) {
      toast.error('Simpan draft terlebih dahulu sebelum mengunggah dokumen')
      return
    }
    setUploading(true)
    try {
      for (const file of Array.from(files)) {
        const formData = new FormData()
        formData.append('file', file)
        formData.append('submissionId', submissionId)
        formData.append('ref', evidenceRef)
        const r = await fetch('/api/upload-ndpe', { method: 'POST', body: formData })
        const data = await r.json()
        if (!r.ok) throw new Error(data.error || 'Upload gagal')
        onDocumentAdded(data)
      }
      toast.success('Dokumen berhasil diunggah')
    } catch (e: any) {
      toast.error('Gagal upload: ' + e.message)
    } finally {
      setUploading(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  const handleDelete = async (docId: string) => {
    try {
      const r = await fetch(`/api/upload-ndpe?docId=${docId}`, { method: 'DELETE' })
      if (!r.ok) throw new Error('Gagal menghapus')
      onDocumentRemoved(docId)
    } catch (e: any) {
      toast.error(e.message)
    }
  }

  return (
    <div className="rounded-lg border border-dashed border-muted-foreground/30 p-4 space-y-3">
      {label && (
        <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          <FileText className="h-4 w-4" />
          {label}
        </div>
      )}
      {!readOnly && (
        <div>
          <input ref={inputRef} type="file" multiple accept={accept} className="hidden" onChange={(e) => handleFiles(e.target.files)} />
          <Button type="button" variant="outline" size="sm" disabled={uploading} onClick={() => inputRef.current?.click()}>
            {uploading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Upload className="h-4 w-4 mr-2" />}
            Unggah file
          </Button>
        </div>
      )}
      {docsForRef.length > 0 && (
        <ul className="space-y-1.5">
          {docsForRef.map((d) => (
            <li key={d.id} className="flex items-center justify-between text-sm bg-muted/50 rounded px-2.5 py-1.5">
              <a href={d.url} target="_blank" rel="noreferrer" className="truncate hover:underline">
                {d.fileName}
              </a>
              {!readOnly && (
                <button type="button" onClick={() => handleDelete(d.id)} className="text-muted-foreground hover:text-destructive shrink-0 ml-2">
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function FieldRenderer({ field, value, onChange, otherValue, onOtherChange, submissionId, documents, onDocumentAdded, onDocumentRemoved, readOnly }: Props) {
  const qLabel = `Q${field.qNo}. ${field.label}`

  if (field.type === 'evidence-only') {
    return (
      <div className="space-y-2">
        <Label>{qLabel}</Label>
        <EvidenceUpload
          evidenceRef={field.evidenceRef!}
          accept={field.accept}
          submissionId={submissionId}
          documents={documents}
          onDocumentAdded={onDocumentAdded}
          onDocumentRemoved={onDocumentRemoved}
          readOnly={readOnly}
        />
      </div>
    )
  }

  if (field.type === 'text' || field.type === 'email' || field.type === 'tel' || field.type === 'number') {
    return (
      <div className="space-y-1.5">
        <Label htmlFor={field.name}>
          {qLabel} {field.required && <span className="text-destructive">*</span>}
        </Label>
        {field.hint && <p className="text-xs text-muted-foreground">{field.hint}</p>}
        <Input
          id={field.name}
          type={field.type}
          required={field.required}
          disabled={readOnly}
          value={value ?? ''}
          onChange={(e) => onChange(field.name, field.type === 'number' ? (e.target.value === '' ? null : Number(e.target.value)) : e.target.value)}
        />
      </div>
    )
  }

  if (field.type === 'radio' || field.type === 'radio-evidence') {
    return (
      <div className="space-y-2">
        <Label>
          {qLabel} {field.required && <span className="text-destructive">*</span>}
        </Label>
        {field.hint && <p className="text-xs text-muted-foreground">{field.hint}</p>}
        <div className="flex flex-wrap gap-2">
          {field.options!.map((opt) => (
            <button
              key={opt}
              type="button"
              disabled={readOnly}
              onClick={() => onChange(field.name, opt)}
              className={`px-3.5 py-2 rounded-md text-sm border transition-colors ${
                value === opt ? 'bg-primary text-primary-foreground border-primary' : 'bg-background hover:bg-muted border-input'
              }`}
            >
              {opt}
            </button>
          ))}
        </div>
        {field.type === 'radio-evidence' && value === field.evidenceValue && (
          <EvidenceUpload
            evidenceRef={field.evidenceRef!}
            label={field.evidenceLabel}
            accept={field.accept}
            submissionId={submissionId}
            documents={documents}
            onDocumentAdded={onDocumentAdded}
            onDocumentRemoved={onDocumentRemoved}
            readOnly={readOnly}
          />
        )}
      </div>
    )
  }

  if (field.type === 'checkbox' || field.type === 'checkbox-other') {
    const arr: string[] = Array.isArray(value) ? value : []
    const toggle = (opt: string) => {
      const next = arr.includes(opt) ? arr.filter((v) => v !== opt) : [...arr, opt]
      onChange(field.name, next)
    }
    return (
      <div className="space-y-2">
        <Label>
          {qLabel} {field.required && <span className="text-destructive">*</span>}
        </Label>
        <div className="space-y-2">
          {field.options!.map((opt) => (
            <label key={opt} className="flex items-center gap-2 text-sm cursor-pointer">
              <Checkbox checked={arr.includes(opt)} disabled={readOnly} onCheckedChange={() => toggle(opt)} />
              {opt}
            </label>
          ))}
        </div>
        {field.type === 'checkbox-other' && field.otherFieldName && (
          <div className="pt-1">
            <Label htmlFor={field.otherFieldName} className="text-xs mb-1 block">
              Yang lain
            </Label>
            <Input
              id={field.otherFieldName}
              disabled={readOnly}
              value={otherValue ?? ''}
              onChange={(e) => onOtherChange?.(e.target.value)}
              placeholder="Tulis sertifikasi lainnya"
            />
          </div>
        )}
      </div>
    )
  }

  return null
}
