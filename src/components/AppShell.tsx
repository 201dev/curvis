import type { ReactNode } from 'react'
import { KeyRound, LogOut } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { formatRoleLabel, useAuth } from '@/app/authContext'
import { SchoolHoldOverlay } from '@/components/SchoolHoldOverlay'
import { LivePulseIndicator } from '@/components/ui/SemanticBadge'
import { cn } from '@/lib/utils'

const NAV_ITEMS = [
  { to: '/transparansi', label: 'Publik' },
  { to: '/dapur', label: 'Dapur SPPG' },
  { to: '/sekolah', label: 'Sekolah' },
  { to: '/pengawas', label: 'Pengawas' },
] as const

export function AppShell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const { user, logout, isConvexReady } = useAuth()

  return (
    <div className="flex min-h-svh flex-col bg-background text-foreground">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-primary-foreground"
      >
        Lewati ke konten utama
      </a>
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur">
        <div className="site-container flex min-h-16 flex-wrap items-center justify-between gap-2 py-2">
          <Link
            to="/"
            className="flex min-h-11 items-center gap-2 font-semibold tracking-tight text-primary"
          >
            <img src="/favicon.svg" alt="" className="h-8 w-8 rounded-lg" />
            <span className="text-lg">Curvis</span>
            <span className="hidden rounded-full border border-border bg-secondary px-2.5 py-0.5 text-xs font-medium text-muted-foreground md:inline-block">
              Pengawasan Pangan MBG
            </span>
          </Link>

          <nav aria-label="Navigasi utama" className="flex flex-wrap items-center gap-1 text-sm">
            {NAV_ITEMS.map((item) => {
              const active =
                pathname === item.to ||
                (item.to === '/sekolah' && pathname.startsWith('/scan/'))
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={cn(
                    'inline-flex min-h-11 items-center rounded-lg px-2.5 text-xs font-medium transition sm:px-3 sm:text-sm',
                    active
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
                  )}
                >
                  {item.label}
                </Link>
              )
            })}

            {user ? (
              <div className="ml-1 flex items-center gap-1.5 rounded-xl border border-border bg-secondary px-2.5 py-1">
                <span className="tabular-data hidden text-xs font-semibold text-primary sm:inline">
                  {user.entityCode}
                </span>
                <span className="hidden text-[11px] text-muted-foreground lg:inline">
                  ({formatRoleLabel(user.role)})
                </span>
                <button
                  type="button"
                  aria-label="Keluar dari sesi"
                  onClick={() => void logout()}
                  className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-card px-2.5 text-xs font-semibold text-foreground hover:bg-background"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Keluar</span>
                </button>
              </div>
            ) : (
              <Link
                to="/masuk"
                className="ml-1 inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-primary bg-card px-3 text-xs font-semibold text-primary hover:bg-secondary sm:text-sm"
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>Masuk</span>
              </Link>
            )}
          </nav>
        </div>
      </header>

      <SchoolHoldOverlay />

      <div id="main-content" className="flex-1">
        {children}
      </div>

      <footer className="mt-auto border-t border-border bg-card">
        <div className="site-container flex flex-wrap items-center justify-between gap-2 py-4 text-xs text-muted-foreground">
          <p>
            © 2026 Curvis · Platform Pengawasan Keamanan Pangan &amp; Transparansi Porsi MBG Wilayah
            Kota &amp; Kab. Semarang. Data entitas yang ditampilkan merupakan data simulasi.
          </p>
          <LivePulseIndicator
            tone={isConvexReady ? 'safe' : 'caution'}
            label={isConvexReady ? 'Pemantauan Aktif' : 'Mode Luring'}
          />
        </div>
      </footer>
    </div>
  )
}
