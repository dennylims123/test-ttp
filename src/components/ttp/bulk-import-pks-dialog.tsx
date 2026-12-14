'use client'

import { useState, useRef } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Upload, Download, Loader2, FileSpreadsheet, CheckCircle2, AlertCircle, X } from 'lucide-react'
import { toast } from 'sonner'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
}

interface ImportResult {
  total: number
  inserted: number
  updated: number
  errors: { line: number; message: string }[]
  insertedAccounts: { name: string; email: string; magicLinkToken: string }[]
}

export function BulkImportPksDialog({ open, onOpenChange, onSuccess }: Props) {
  const [file, setFile] = useState<File | null>(null)
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<ImportResult | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const reset = () => {
    setFile(null)
    setResult(null)
    setLoading(false)
    if (inputRef.current) inputRef.current.value = ''
  }

  const handleFileChange = (f: File | null) => {
    if (!f) return
    if (!f.name.toLowerCase().endsWith('.csv')) {
      toast.error('File harus berformat .csv')
      return
    }
    setFile(f)
    setResult(null)
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    const f = e.dataTransfer.files[0]
    if (f) handleFileChange(f)
  }

  const downloadTemplate = () => {
    // Trigger download of the template file from public/templates/
    const link = document.createElement('a')
    link.href = '/templates/pks-import-template.csv'
    link.download = 'pks-import-template.csv'
    link.click()
  }

  const handleImport = async () => {
    if (!file) {
      toast.error('Pilih file CSV dulu')
      return
    }
    setLoading(true)
    try {
      const formData = new FormData()
      formData.append('file', file)
      const r = await fetch('/api/auth/pks-accounts/bulk-import', {
        method: 'POST',
        body: formData,
      })
      const data = await r.json()
      if (!r.ok) throw new Error(data.error || 'Import gagal')
      setResult(data)
      if (data.inserted > 0) {
        toast.success(`Berhasil import ${data.inserted} PKS baru${data.updated > 0 ? ` + update ${data.updated}` : ''}`)
      } else if (data.updated > 0) {
        toast.success(`Berhasil update ${data.updated} PKS yang sudah ada`)
      } else {
        toast.info('Tidak ada PKS yang diimport')
      }
      onSuccess()
    } catch (e: any) {
      toast.error('Gagal import: ' + e.message)
    } finally {
      setLoading(false)
    }
  }

  const close = () => {
    reset()
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Upload className="h-4 w-4" />
            Bulk Import PKS dari CSV
          </DialogTitle>
          <DialogDescription>
            Import banyak PKS sekaligus dari file CSV. Setiap baris = 1 PKS account baru.
            Email yang sudah ada akan di-update (bukan duplikat).
          </DialogDescription>
        </DialogHeader>

        {/* Template download */}
        <div className="flex items-center justify-between gap-3 p-3 rounded-md bg-muted/40 border">
          <div className="flex items-center gap-2 text-sm">
            <FileSpreadsheet className="h-4 w-4 text-muted-foreground" />
            <span className="text-muted-foreground">Belum punya CSV?</span>
          </div>
          <Button size="sm" variant="outline" onClick={downloadTemplate}>
            <Download className="h-3.5 w-3.5 mr-1.5" />
            Download Template CSV
          </Button>
        </div>

        {/* CSV format hint */}
        <div className="rounded-md border border-[#e0e8e4] bg-[#f0f4f2]/60 p-3 text-xs">
          <div className="font-semibold text-[#0f1f1a] mb-1.5">Format CSV yang diterima:</div>
          <code className="block bg-white border border-[#e0e8e4] rounded p-2 font-mono text-[11px] text-[#0d4f4f]">
            name,pin,email,pic_name,phone
          </code>
          <div className="mt-2 text-[#6b7c78]">
            <strong>Wajib:</strong> name (atau nama_pks), pin, email<br />
            <strong>Opsional:</strong> pic_name (atau nama_pic), phone (atau telepon)
          </div>
        </div>

        {/* File picker / drag-drop */}
        {!result && (
          <div
            onDragOver={(e) => {
              e.preventDefault()
              setDragOver(true)
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            className={`rounded-lg border-2 border-dashed p-6 text-center transition-colors cursor-pointer ${
              dragOver
                ? 'border-[#22a0a0] bg-[#edfafa]/40'
                : file
                ? 'border-[#2d7a49] bg-[#edfaf2]/40'
                : 'border-muted-foreground/30 hover:border-[#22a0a0]/60'
            }`}
            onClick={() => inputRef.current?.click()}
          >
            <input
              ref={inputRef}
              type="file"
              accept=".csv"
              className="hidden"
              onChange={(e) => handleFileChange(e.target.files?.[0] || null)}
            />
            {file ? (
              <div className="flex items-center justify-center gap-2">
                <FileSpreadsheet className="h-5 w-5 text-[#2d7a49]" />
                <span className="font-medium text-[#0f1f1a]">{file.name}</span>
                <span className="text-xs text-[#6b7c78]">({(file.size / 1024).toFixed(1)} KB)</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    setFile(null)
                    if (inputRef.current) inputRef.current.value = ''
                  }}
                  className="ml-2 p-1 rounded hover:bg-white/40"
                >
                  <X className="h-3.5 w-3.5 text-[#6b7c78]" />
                </button>
              </div>
            ) : (
              <div>
                <Upload className="h-8 w-8 text-[#6b7c78] mx-auto mb-2" />
                <div className="text-sm font-medium text-[#0f1f1a]">
                  Klik untuk pilih file, atau drag &amp; drop CSV di sini
                </div>
                <div className="text-xs text-[#6b7c78] mt-1">Maksimal 1MB · Format .csv</div>
              </div>
            )}
          </div>
        )}

        {/* Error alert */}
        {file && !result && (
          <Alert className="border-[#22a0a0]/30 bg-[#edfafa]/40">
            <AlertCircle className="h-4 w-4 text-[#0d4f4f]" />
            <AlertDescription className="text-[#0d4f4f]">
              <strong>{file.name}</strong> siap diimport. Klik "Import Sekarang" untuk memproses.
            </AlertDescription>
          </Alert>
        )}

        {/* Result display */}
        {result && (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-md bg-[#edfaf2] border border-[#2d7a49]/30 p-3 text-center">
                <div className="text-2xl font-bold text-[#2d7a49] tabular-nums">{result.inserted}</div>
                <div className="text-[11px] text-[#2d7a49]/80 uppercase tracking-wide">Inserted</div>
              </div>
              <div className="rounded-md bg-[#fef3c7] border border-[#d97706]/30 p-3 text-center">
                <div className="text-2xl font-bold text-[#d97706] tabular-nums">{result.updated}</div>
                <div className="text-[11px] text-[#d97706]/80 uppercase tracking-wide">Updated</div>
              </div>
              <div className="rounded-md bg-[#fde8e8] border border-[#c0392b]/30 p-3 text-center">
                <div className="text-2xl font-bold text-[#c0392b] tabular-nums">{result.errors.length}</div>
                <div className="text-[11px] text-[#c0392b]/80 uppercase tracking-wide">Errors</div>
              </div>
            </div>

            {/* Errors list */}
            {result.errors.length > 0 && (
              <div className="rounded-md border border-[#c0392b]/30 bg-[#fde8e8]/40 p-3">
                <div className="text-xs font-semibold text-[#c0392b] mb-1.5 flex items-center gap-1.5">
                  <AlertCircle className="h-3.5 w-3.5" />
                  {result.errors.length} baris gagal:
                </div>
                <div className="space-y-0.5 max-h-32 overflow-y-auto text-xs">
                  {result.errors.map((e, i) => (
                    <div key={i} className="text-[#c0392b]">
                      <span className="font-mono">Line {e.line}:</span> {e.message}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Inserted accounts (with magic links) */}
            {result.insertedAccounts.length > 0 && (
              <div className="rounded-md border border-[#2d7a49]/30 bg-[#edfaf2]/40 p-3">
                <div className="text-xs font-semibold text-[#2d7a49] mb-2 flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {result.insertedAccounts.length} PKS baru berhasil dibuat — magic link siap dibagikan:
                </div>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {result.insertedAccounts.map((acc, i) => (
                    <div key={i} className="flex items-center gap-2 text-xs bg-white rounded border border-[#2d7a49]/20 p-2">
                      <div className="flex-1 min-w-0">
                        <div className="font-medium text-[#0f1f1a] truncate">{acc.name}</div>
                        <div className="text-[10px] text-[#6b7c78] truncate">{acc.email}</div>
                      </div>
                      <button
                        onClick={() => {
                          const url = `${window.location.origin}/api/auth/magic-link?token=${acc.magicLinkToken}`
                          navigator.clipboard.writeText(url)
                          toast.success(`Link ${acc.name} disalin`)
                        }}
                        className="text-[11px] text-[#2d7a49] hover:text-[#1f5e36] font-semibold whitespace-nowrap"
                      >
                        Salin Link
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Actions */}
        <div className="flex items-center justify-end gap-2 pt-2 border-t">
          <Button variant="outline" onClick={close}>
            {result ? 'Tutup' : 'Batal'}
          </Button>
          {!result && (
            <Button onClick={handleImport} disabled={loading || !file}>
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                  Mengimport...
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4 mr-1.5" />
                  Import Sekarang
                </>
              )}
            </Button>
          )}
          {result && (result.inserted > 0 || result.updated > 0) && (
            <Button
              onClick={() => {
                reset()
                onSuccess()
              }}
              className="!bg-[#2d7a49] hover:!bg-[#1f5e36] !border-0"
            >
              Import Lagi
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
