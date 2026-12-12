import { useState, type ReactNode } from 'react'
import { LogOut, Menu, X } from 'lucide-react'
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

const FOOTER_COLUMNS = [
  {
    title: 'Platform',
    links: [
      { to: '/transparansi', label: 'Papan Publik' },
      { to: '/dapur', label: 'Dapur SPPG' },
      { to: '/sekolah', label: 'Sekolah & UKS' },
      { to: '/pengawas', label: 'Pusat Pengawas' },
    ],
  },
  {
    title: 'Transparansi',
    links: [
      { to: '/transparansi#komparator', label: 'Janji vs. Saji' },
      { to: '/dapur', label: 'Standar 4 Jam' },
      { to: '/sekolah', label: 'Skor Porsi PCI' },
      { to: '/pengawas', label: 'Jejak Audit' },
    ],
  },
  {
    title: 'Kepatuhan',
    links: [
      { to: '/transparansi#observasi', label: 'Privasi Anak' },
      { to: '/transparansi#komparator', label: 'Hak Jawab SPPG' },
      { to: '/masuk', label: 'Masuk Portal' },
    ],
  },
] as const

export function AppShell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const { user, logout, isConvexReady } = useAuth()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  const isLanding = pathname === '/'

  return (
    <div
      className={cn(
        'flex min-h-svh flex-col text-foreground',
        isLanding ? 'bg-white' : 'bg-background',
      )}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-primary-foreground"
      >
        Lewati ke konten utama
      </a>

      <header className="sticky top-0 z-30 border-b border-[#edf2f7] bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-[68px] w-full max-w-[1140px] items-center justify-between gap-3 px-5 sm:px-8 md:h-[84px]">
          <Link
            to="/"
            onClick={() => setMobileMenuOpen(false)}
            className="inline-flex min-h-11 items-center rounded-lg focus-visible:outline-2"
            aria-label="Beranda Curvis"
          >
            <img
              src="/brand/curvis-logo-color.svg"
              width={121}
              height={32}
              alt="Curvis"
              className="block h-7 w-auto md:h-8"
            />
          </Link>

          {/* Desktop navigation (Figma section-navbar) */}
          <nav
            aria-label="Navigasi utama"
            className="hidden items-center gap-7 md:flex lg:gap-10"
          >
            {NAV_ITEMS.map((item) => {
              const active =
                pathname === item.to ||
                (item.to === '/sekolah' && pathname.startsWith('/scan/'))
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={cn(
                    'inline-flex min-h-11 items-center text-[15px] font-bold transition',
                    active
                      ? 'text-[#2e6fb6]'
                      : 'text-[#475569] hover:text-[#152942]',
                  )}
                >
                  {item.label}
                </Link>
              )
            })}

            {user ? (
              <div className="flex items-center gap-2 rounded-xl border border-[#d6e3f0] bg-[#f4faff] px-3 py-1.5">
                <span className="tabular-data text-xs font-bold text-[#152942]">
                  {user.entityCode}
                </span>
                <span className="hidden text-[11px] font-medium text-[#64748b] lg:inline">
                  ({formatRoleLabel(user.role)})
                </span>
                <button
                  type="button"
                  aria-label="Keluar dari sesi"
                  onClick={() => void logout()}
                  className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-white px-2.5 text-xs font-bold text-[#152942] shadow-xs ring-1 ring-[#d6e3f0] hover:bg-[#e7f4fe]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Keluar</span>
                </button>
              </div>
            ) : (
              <Link
                to="/masuk"
                className="btn-tactile-primary h-[42px] min-w-[110px] rounded-[12px] px-5 text-[14px]"
              >
                Masuk
              </Link>
            )}
          </nav>

          {/* Mobile compact controls (Figma mobile-navbar) */}
          <div className="flex items-center gap-2 md:hidden">
            {user ? (
              <button
                type="button"
                aria-label="Keluar dari sesi"
                onClick={() => void logout()}
                className="btn-tactile-secondary h-[38px] rounded-[10px] px-3 text-[13px]"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Keluar</span>
              </button>
            ) : (
              <Link
                to="/masuk"
                onClick={() => setMobileMenuOpen(false)}
                className="btn-tactile-secondary h-[38px] min-w-[82px] rounded-[10px] px-4 text-[13px]"
              >
                Masuk
              </Link>
            )}

            <button
              type="button"
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-panel"
              aria-label={mobileMenuOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] bg-[#f4faff] text-[#152942] transition hover:bg-[#e7f4fe]"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile navigation drawer */}
        {mobileMenuOpen && (
          <nav
            id="mobile-nav-panel"
            aria-label="Navigasi seluler"
            className="border-t border-[#edf2f7] bg-white px-5 py-3 shadow-sm md:hidden"
          >
            {user && (
              <div className="mb-2.5 flex items-center justify-between rounded-xl border border-[#d6e3f0] bg-[#f4faff] px-3.5 py-2 text-xs">
                <span className="font-semibold text-[#64748b]">{formatRoleLabel(user.role)}</span>
                <span className="tabular-data font-bold text-[#152942]">{user.entityCode}</span>
              </div>
            )}
            <div className="grid gap-1">
              {NAV_ITEMS.map((item) => {
                const active =
                  pathname === item.to ||
                  (item.to === '/sekolah' && pathname.startsWith('/scan/'))
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileMenuOpen(false)}
                    className={cn(
                      'flex min-h-11 items-center rounded-xl px-3.5 text-sm font-bold transition',
                      active
                        ? 'bg-[#e7f4fe] text-[#2e6fb6]'
                        : 'text-[#475569] hover:bg-[#f4faff] hover:text-[#152942]',
                    )}
                  >
                    {item.label}
                  </Link>
                )
              })}
            </div>
          </nav>
        )}
      </header>

      <SchoolHoldOverlay />

      <div id="main-content" className="flex-1">
        {children}
      </div>

      {isLanding ? (
        <footer className="bg-[linear-gradient(180deg,#9BD4F8_0%,#53AAF1_100%)] text-[#163858]">
          <div className="mx-auto max-w-[1140px] px-5 pt-10 pb-8 sm:px-8 sm:pt-12 sm:pb-9">
            <div className="grid gap-10 md:grid-cols-12 md:gap-8">
              <div className="text-center md:col-span-5 md:text-left">
                <Link
                  to="/"
                  className="inline-flex items-center justify-center md:justify-start"
                  aria-label="Curvis"
                >
                  <img
                    src="/brand/curvis-logo-dark.svg"
                    width={187}
                    height={49}
                    alt="Curvis"
                    className="block h-10 w-auto sm:h-12"
                  />
                </Link>
                <p className="mt-4 text-[15px] font-bold leading-snug text-[#163858]">
                  Tahan sebelum dimakan, transparan setiap hari.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 md:col-span-7">
                {FOOTER_COLUMNS.map((col) => (
                  <div key={col.title}>
                    <h3 className="text-[14px] font-bold text-[#0f2942]">{col.title}</h3>
                    <ul className="mt-3 space-y-2.5 text-[14px] text-[#163858]">
                      {col.links.map((item) => (
                        <li key={item.label}>
                          <Link
                            to={item.to}
                            className="inline-block py-0.5 transition hover:text-[#081829] hover:underline"
                          >
                            {item.label}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-10 flex flex-col items-center justify-between gap-2 border-t border-[#163858]/15 pt-5 text-center text-[13px] text-[#123250] sm:flex-row sm:text-left">
              <p>
                © 2026 Curvis · Wilayah Kota &amp; Kab. Semarang · Data entitas yang ditampilkan
                merupakan data simulasi.
              </p>
              <LivePulseIndicator
                tone={isConvexReady ? 'safe' : 'caution'}
                label={isConvexReady ? 'Pemantauan Aktif' : 'Mode Luring'}
                className="text-[#0f2942]"
              />
            </div>
          </div>
        </footer>
      ) : (
        <footer className="mt-auto border-t border-[#edf2f7] bg-white">
          <div className="site-container flex flex-wrap items-center justify-between gap-3 py-4 text-xs text-muted-foreground">
            <div className="flex flex-wrap items-center gap-3">
              <img
                src="/brand/curvis-logo-color.svg"
                width={121}
                height={32}
                alt="Curvis"
                className="h-5 w-auto"
              />
              <p>
                © 2026 Curvis · Pengawasan Keamanan Pangan &amp; Transparansi Porsi MBG Wilayah
                Kota &amp; Kab. Semarang. Data entitas yang ditampilkan merupakan data simulasi.
              </p>
            </div>
            <LivePulseIndicator
              tone={isConvexReady ? 'safe' : 'caution'}
              label={isConvexReady ? 'Pemantauan Aktif' : 'Mode Luring'}
            />
          </div>
        </footer>
      )}
    </div>
  )
}
