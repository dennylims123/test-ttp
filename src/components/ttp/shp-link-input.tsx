'use client'

import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { ExternalLink, Link2, FileDown } from 'lucide-react'

interface Props {
  value: string | null | undefined
  onChange: (val: string) => void
  readOnly?: boolean
}

const TEMPLATE_URL = 'https://drive.google.com/file/d/1KhnxLlGzdRoBFiqKiWZ96HX8hoGQgwEb/view?usp=drive_link'

export function ShpLinkInput({ value, onChange, readOnly = false }: Props) {
  if (readOnly) {
    if (!value) return <span className="text-[10px] text-muted-foreground">—</span>
    return (
      <a
        href={value}
        target="_blank"
        rel="noopener noreferrer"
        className="text-[10px] text-permata-accent hover:underline flex items-center gap-1 max-w-[120px] truncate"
        title={value}
      >
        <ExternalLink className="h-3 w-3 shrink-0" />
        <span className="truncate">{value}</span>
      </a>
    )
  }

  return (
    <Input
      value={value || ''}
      onChange={(e) => onChange(e.target.value)}
      placeholder="Paste link Google Drive..."
      className="h-8 text-[10px] min-w-[120px]"
    />
  )
}

// Download template button — can be placed in the header
export function ShpTemplateDownload() {
  return (
    <a href={TEMPLATE_URL} target="_blank" rel="noopener noreferrer">
      <Button variant="outline" size="sm" className="text-xs gap-1.5">
        <FileDown className="h-3.5 w-3.5" />
        Template SHP
      </Button>
    </a>
  )
}
