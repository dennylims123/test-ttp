'use client'

import { useState, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { Upload, FileArchive, Download, Trash2, Loader2, CheckCircle2 } from 'lucide-react'
import { toast } from 'sonner'

const TEMPLATE_URL = 'https://drive.google.com/file/d/1KhnxLlGzdRoBFiqKiWZ96HX8hoGQgwEb/view?usp=drive_link'

interface Props {
  reportId: string | null
  supplierNo: number
  shpFileUrl: string | null
  shpFileName: string | null
  readOnly?: boolean
  onUploaded: (url: string, fileName: string) => void
  onDeleted: () => void
}

export function ShpUpload({
  reportId,
  supplierNo,
  shpFileUrl,
  shpFileName,
  readOnly = false,
  onUploaded,
  onDeleted,
}: Props) {
  const [uploading, setUploading] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!reportId) {
      toast.error('Simpan laporan terlebih dahulu sebelum upload SHP')
      return
    }
    if (!file.name.toLowerCase().endsWith('.zip')) {
      toast.error('File harus berformat .zip')
      return
    }
    if (file.size > 50 * 1024 * 1024) {
      toast.error(`Ukuran maksimal 50MB (file: ${(file.size / 1024 / 1024).toFixed(1)}MB)`)
      return
    }
    setUploading(true)
    try {
      const formData = new FormData()
      formData.append('file', file)
      formData.append('reportId', reportId)
      formData.append('supplierNo', String(supplierNo))
      const r = await fetch('/api/upload-shp', { method: 'POST', body: formData })
      const data = await r.json()
      if (!r.ok) throw new Error(data.error || 'Upload gagal')
      onUploaded(data.url, data.fileName)
      toast.success(`SHP "${data.fileName}" berhasil diupload`)
    } catch (e: any) {
      toast.error('Gagal upload: ' + e.message)
    } finally {
      setUploading(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  const handleDelete = () => {
    if (!confirm(`Hapus file SHP "${shpFileName}"?`)) return
    onDeleted()
    toast.info('File SHP dihapus')
  }

  const handleDownload = () => {
    if (shpFileUrl) window.open(shpFileUrl, '_blank')
  }

  // Read-only mode (published/admin view)
  if (readOnly) {
    if (!shpFileUrl) return <span className="text-[10px] text-muted-foreground">—</span>
    return (
      <Button size="sm" variant="ghost" className="h-7 text-xs gap-1 px-2" onClick={handleDownload} title={shpFileName || 'Download'}>
        <FileArchive className="h-3.5 w-3.5 text-permata-forest" />
        <span className="truncate max-w-[80px]">{shpFileName}</span>
        <Download className="h-3 w-3" />
      </Button>
    )
  }

  // Has file uploaded
  if (shpFileUrl) {
    return (
      <div className="flex items-center gap-1">
        <input ref={inputRef} type="file" accept=".zip" className="hidden" onChange={handleFileChange} disabled={uploading} />
        <Button size="sm" variant="ghost" className="h-7 text-xs gap-1 px-2" onClick={handleDownload} title={shpFileName ?? undefined}>
          <CheckCircle2 className="h-3.5 w-3.5 text-permata-accent" />
          <span className="truncate max-w-[60px]">{shpFileName}</span>
        </Button>
        <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-destructive hover:text-destructive" onClick={handleDelete} disabled={uploading}>
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>
    )
  }

  // No file — upload button
  return (
    <div>
      <input ref={inputRef} type="file" accept=".zip" className="hidden" onChange={handleFileChange} disabled={uploading || !reportId} />
      <Button
        size="sm"
        variant="outline"
        className="h-7 text-xs gap-1 px-2 border-permata-forest/30 text-permata-teal hover:bg-permata-green-light"
        onClick={() => inputRef.current?.click()}
        disabled={uploading || !reportId}
        title={reportId ? 'Upload file SHP (.zip)' : 'Simpan laporan dulu'}
      >
        {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
        {uploading ? '...' : 'SHP'}
      </Button>
    </div>
  )
}

// Template download button — for placement in the header
export function ShpTemplateDownload() {
  return (
    <a href={TEMPLATE_URL} target="_blank" rel="noopener noreferrer">
      <Button variant="outline" size="sm" className="text-xs gap-1.5">
        <Download className="h-3.5 w-3.5" />
        Template SHP
      </Button>
    </a>
  )
}
