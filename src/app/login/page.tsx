'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Toaster } from '@/components/ui/sonner'
import { toast } from 'sonner'
import { Shield, Loader2, LogIn, ArrowLeft, Factory } from 'lucide-react'

/**
 * /login — Admin-only login page.
 *
 * Suppliers don't login — they go directly to the landing page (/) and pick
 * either Form TTP or Kuesioner NDPE.
 *
 * Only admin needs to login (via PIN) to access:
 *   - Dashboard TTP (/#admin)
 *   - Dashboard Kuesioner (/kuesioner/admin)
 *
 * After successful PIN entry, redirect to /#admin (Dashboard TTP).
 */
export default function LoginPage() {
  const router = useRouter()
  const [pin, setPin] = useState('')
  const [loading, setLoading] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!pin.trim()) {
      toast.error('PIN wajib diisi')
      return
    }
    setLoading(true)
    try {
      const r = await fetch('/api/auth/admin-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: pin.trim() }),
      })
      const data = await r.json()
      if (!r.ok) throw new Error(data.error || 'Login gagal')
      toast.success('Login admin berhasil')
      // Full page navigation so the #admin hash is reliably read by Home's initial state
      window.location.href = '/#admin'
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <Toaster position="top-center" richColors />
      <div className="min-h-screen bg-gradient-to-br from-permata-green-light/40 via-background to-amber-50 flex items-center justify-center p-4">
        <div className="w-full max-w-md">
          {/* Back to landing link */}
          <button
            onClick={() => (window.location.href = '/')}
            className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1 mb-4"
          >
            <ArrowLeft className="h-3 w-3" />
            Kembali ke Menu Utama
          </button>

          <div className="text-center mb-6">
            <div className="inline-flex p-3 rounded-xl bg-permata-deep-teal text-white mb-3">
              <Shield className="h-6 w-6" />
            </div>
            <h1 className="text-xl font-bold text-permata-teal">Admin Login</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Masukkan PIN admin untuk mengakses dashboard
            </p>
          </div>

          <Card>
            <CardContent className="pt-6">
              <form onSubmit={submit} className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="admin-pin">PIN Admin</Label>
                  <Input
                    id="admin-pin"
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="••••••"
                    className="tracking-[0.5em] text-center"
                    autoFocus
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Hanya admin Permata Group yang memiliki PIN akses dashboard.
                    Supplier tidak perlu login — kembali ke menu utama untuk pilih form.
                  </p>
                </div>
                <Button type="submit" className="w-full" disabled={loading}>
                  {loading ? (
                    <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                  ) : (
                    <LogIn className="h-4 w-4 mr-1.5" />
                  )}
                  Masuk
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  )
}
