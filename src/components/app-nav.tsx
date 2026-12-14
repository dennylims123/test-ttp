'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Shield, LogOut } from 'lucide-react'
import { toast } from 'sonner'

type Role = 'admin' | 'pks' | 'guest'

interface SessionInfo {
  role: Role
}

/**
 * App navigation bar.
 *
 * Simplified (post-auth-removal for suppliers):
 *   - Supplier (guest): sees "Form TTP" + "Kuesioner NDPE" only
 *   - Admin: sees all 4 links (Form TTP, Kuesioner NDPE, Dashboard TTP, Dashboard Kuesioner) + "Keluar Admin"
 *   - PKS accounts don't need login — they're treated as guest for navigation
 *
 * Dashboard links only appear if user is logged in as admin (via /login PIN entry).
 * Clicking "Dashboard TTP" or "Dashboard Kuesioner" while guest will redirect to /login.
 */
export function AppNav() {
  const pathname = usePathname()
  const [isAdmin, setIsAdmin] = useState(false)
  const [sessionLoaded, setSessionLoaded] = useState(false)

  useEffect(() => {
    let cancelled = false
    const checkSession = async () => {
      try {
        const r = await fetch('/api/auth/me')
        const s = await r.json()
        if (!cancelled) {
          setIsAdmin(s.role === 'admin')
          setSessionLoaded(true)
        }
      } catch {
        if (!cancelled) {
          setIsAdmin(false)
          setSessionLoaded(true)
        }
      }
    }
    checkSession()
    return () => {
      cancelled = true
    }
  }, [pathname]) // re-check on route change

  // Visible links based on admin status
  const links: { href: string; label: string }[] = [
    { href: '/', label: 'Form TTP' },
    { href: '/kuesioner', label: 'Kuesioner NDPE' },
  ]
  if (isAdmin) {
    links.push({ href: '/#admin', label: 'Dashboard TTP' })
    links.push({ href: '/kuesioner/admin', label: 'Dashboard Kuesioner' })
  }

  const logoutAdmin = async () => {
    await fetch('/api/auth/admin-logout', { method: 'POST' })
    setIsAdmin(false)
    toast.info('Anda telah keluar dari admin')
    // Redirect to landing page
    window.location.href = '/'
  }

  return (
    <div className="bg-permata-deep-teal text-white/90 text-xs">
      <div className="max-w-[1400px] mx-auto px-4 h-9 flex items-center gap-1 overflow-x-auto">
        {links.map((link) => {
          const path = link.href.split('#')[0]
          const active = path === '/' ? pathname === '/' && !link.href.includes('#') : pathname.startsWith(path)
          // Use plain <a> for hash links (#admin) — Next.js Link doesn't reliably preserve
          // the hash fragment when navigating from a different route.
          if (link.href.includes('#')) {
            return (
              <a
                key={link.href}
                href={link.href}
                className={`px-2.5 py-1 rounded whitespace-nowrap transition-colors ${
                  active ? 'bg-white/15 text-white' : 'hover:bg-white/10'
                }`}
              >
                {link.label}
              </a>
            )
          }
          return (
            <Link
              key={link.href}
              href={link.href}
              className={`px-2.5 py-1 rounded whitespace-nowrap transition-colors ${
                active ? 'bg-white/15 text-white' : 'hover:bg-white/10'
              }`}
            >
              {link.label}
            </Link>
          )
        })}

        <div className="ml-auto flex items-center gap-2">
          {!sessionLoaded ? (
            <span className="text-white/40 text-[10px]">…</span>
          ) : isAdmin ? (
            <>
              <span className="text-white/60 hidden sm:inline flex items-center gap-1">
                <Shield className="h-3 w-3" /> Admin
              </span>
              <button
                onClick={logoutAdmin}
                className="px-2.5 py-1 rounded whitespace-nowrap hover:bg-white/10 flex items-center gap-1"
              >
                <LogOut className="h-3 w-3" /> Keluar Admin
              </button>
            </>
          ) : (
            <a
              href="/login"
              className="px-2.5 py-1 rounded whitespace-nowrap bg-white/10 hover:bg-white/20 flex items-center gap-1"
            >
              <Shield className="h-3 w-3" /> Admin
            </a>
          )}
        </div>
      </div>
    </div>
  )
}
