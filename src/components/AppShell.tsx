import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { LogOut, Menu, X } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { formatRoleLabel, useAuth } from '@/app/authContext'
import { useNearViewport } from '@/components/landing/useScrollMotion'
import { LivePulseIndicator } from '@/components/ui/SemanticBadge'
import { cn } from '@/lib/utils'
import '@/portal.css'

const SchoolHoldOverlay = lazy(() =>
  import('@/components/SchoolHoldOverlay').then((m) => ({ default: m.SchoolHoldOverlay })),
)

function ScenicFooterScene() {
  const { ref, near } = useNearViewport<HTMLDivElement>('320px 0px')

  return (
    <div
      ref={ref}
      className="relative h-[15rem] w-full overflow-hidden bg-[#e7f4fd] sm:h-[18rem] md:aspect-[1440/467] md:h-auto"
    >
      {near && (
        <img
          src="/illustrations/cta-school-scene.webp"
          width={1440}
          height={467}
          alt="Pemandangan gedung sekolah, taman bermain, dapur SPPG, dan pantulan air di tepi perairan"
          className="block h-full w-full object-cover object-[24%_center] md:object-center"
          loading="lazy"
          decoding="async"
        />
      )}
      {near && (
        <div className="footer-swim" aria-hidden="true">
          <img src="/illustrations/vico-swim.svg" width={150} height={104} alt="" />
        </div>
      )}
    </div>
  )
}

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
  const [openMenuPath, setOpenMenuPath] = useState<string | null>(null)
  const menuButtonRef = useRef<HTMLButtonElement>(null)

  const isLanding = pathname === '/'
  const isLogin = pathname === '/masuk'
  const isCompactFooter = pathname.startsWith('/scan/')
  const mobileMenuOpen = openMenuPath === pathname
  const closeMobileMenu = () => setOpenMenuPath(null)
  const toggleMobileMenu = () =>
    setOpenMenuPath((prev) => (prev === pathname ? null : pathname))

  useEffect(() => {
    if (!mobileMenuOpen) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenMenuPath(null)
        menuButtonRef.current?.focus()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [mobileMenuOpen])

  return (
    <div
      className={cn(
        'flex min-h-svh flex-col text-foreground',
        isLanding ? 'bg-curvis-surface' : 'portal bg-background',
      )}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-primary-foreground"
      >
        Lewati ke konten utama
      </a>

      {!isLogin && (
        <header className="sticky top-0 z-30 border-b border-curvis-hairline bg-curvis-surface/95 backdrop-blur">
        <div className="landing-container flex h-[4.25rem] items-center justify-between gap-3 md:h-[5.25rem]">
          <Link
            to="/"
            onClick={closeMobileMenu}
            className="inline-flex min-h-11 items-center rounded-lg"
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

          <nav
            aria-label="Navigasi utama"
            className={cn('hidden items-center gap-7 lg:gap-10', user && !isLanding ? 'lg:flex' : 'md:flex')}
          >
            {NAV_ITEMS.map((item) => {
              const active =
                pathname === item.to ||
                (item.to === '/sekolah' && pathname.startsWith('/scan/'))
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'inline-flex min-h-11 items-center rounded-md text-[0.9375rem] font-bold transition-colors',
                    active
                      ? 'text-curvis-blue-deep'
                      : 'text-curvis-slate hover:text-curvis-ink',
                  )}
                >
                  {item.label}
                </Link>
              )
            })}

            {user ? (
              <div className="flex items-center gap-2 rounded-xl border border-curvis-secondary-lip bg-curvis-sky-mid px-3 py-1.5">
                <span className="tabular-data text-xs font-bold text-curvis-ink">
                  {user.entityCode}
                </span>
                <span className="hidden text-[0.6875rem] font-medium text-curvis-muted lg:inline">
                  ({formatRoleLabel(user.role)})
                </span>
                <button
                  type="button"
                  aria-label="Keluar dari sesi"
                  onClick={() => void logout()}
                  className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-curvis-surface px-2.5 text-xs font-bold text-curvis-ink shadow-xs ring-1 ring-curvis-secondary-lip transition-colors hover:bg-curvis-sky-end"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Keluar</span>
                </button>
              </div>
            ) : (
              <Link
                to="/masuk"
                className="btn-tactile-primary h-10 min-w-[6.875rem] rounded-[var(--curvis-radius-btn-sm)] px-5 text-sm"
              >
                Masuk
              </Link>
            )}
          </nav>

          <div className={cn('flex items-center gap-2', user && !isLanding ? 'lg:hidden' : 'md:hidden')}>
            {user ? (
              <button
                type="button"
                aria-label="Keluar dari sesi"
                onClick={() => void logout()}
                className="btn-tactile-secondary h-10 rounded-[var(--curvis-radius-btn-sm)] px-3 text-[0.8125rem]"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Keluar</span>
              </button>
            ) : (
              <Link
                to="/masuk"
                onClick={closeMobileMenu}
                className="btn-tactile-primary h-10 min-w-[5.25rem] rounded-[var(--curvis-radius-btn-sm)] px-4 text-sm"
              >
                Masuk
              </Link>
            )}

            <button
              ref={menuButtonRef}
              type="button"
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-panel"
              aria-label={mobileMenuOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
              onClick={toggleMobileMenu}
              className="inline-flex h-11 w-11 items-center justify-center rounded-[var(--curvis-radius-btn-sm)] bg-curvis-sky-mid text-curvis-ink transition-colors hover:bg-curvis-sky-end"
            >
              {mobileMenuOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav
            id="mobile-nav-panel"
            aria-label="Navigasi seluler"
            className={cn(
              'border-t border-curvis-hairline bg-curvis-surface px-4 py-3 shadow-sm',
              user && !isLanding ? 'lg:hidden' : 'md:hidden',
            )}
          >
            {user && (
              <div className="mb-2.5 flex items-center justify-between rounded-xl border border-curvis-secondary-lip bg-curvis-sky-mid px-3.5 py-2 text-xs">
                <span className="font-semibold text-curvis-muted">
                  {formatRoleLabel(user.role)}
                </span>
                <span className="tabular-data font-bold text-curvis-ink">{user.entityCode}</span>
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
                    aria-current={active ? 'page' : undefined}
                    onClick={closeMobileMenu}
                    className={cn(
                      'flex min-h-11 items-center rounded-xl px-3.5 text-sm font-bold transition-colors',
                      active
                        ? 'bg-curvis-sky-end text-curvis-blue-deep'
                        : 'text-curvis-slate hover:bg-curvis-sky-mid hover:text-curvis-ink',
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
      )}

      {isConvexReady && user?.role === 'school_pic' && (
        <Suspense fallback={null}>
          <SchoolHoldOverlay />
        </Suspense>
      )}

      <div id="main-content" className={cn('flex-1', isLogin && 'flex flex-col')}>
        {children}
      </div>

      {isLogin ? null : !isCompactFooter ? (
        <footer className={cn('text-curvis-footer-ink', !isLanding && 'mt-8')}>
          {!isLanding && (
            <div
              aria-hidden="true"
              className="h-14 w-full bg-[linear-gradient(180deg,transparent_0%,#e7f4fd_100%)]"
            />
          )}
          <ScenicFooterScene />
          <div className="curvis-footer-below-fold landing-footer-surface">
            <div aria-hidden="true" className="w-full overflow-hidden">
              <div className="curvis-anim-footer-wave">
                <img
                  src="/illustrations/footer-wave.svg"
                  width={1513}
                  height={8}
                  alt=""
                  className="block h-2 w-[1513px] shrink-0 select-none"
                  loading="lazy"
                />
                <img
                  src="/illustrations/footer-wave.svg"
                  width={1513}
                  height={8}
                  alt=""
                  className="block h-2 w-[1513px] shrink-0 select-none"
                  loading="lazy"
                />
              </div>
            </div>

            <div className="landing-container pt-10 pb-9 md:pt-12 md:pb-10">
              <div className="mx-auto max-w-[68rem]">
                <div className="grid gap-10 md:grid-cols-12 md:gap-8">
                  <div className="md:col-span-5">
                    <Link
                      to="/"
                      className="inline-flex items-center rounded-lg"
                      aria-label="Beranda Curvis"
                    >
                      <img
                        src="/brand/curvis-logo-dark.svg"
                        width={187}
                        height={49}
                        alt="Curvis"
                        className="block h-10 w-auto sm:h-[3.0625rem]"
                        loading="lazy"
                      />
                    </Link>
                    <p className="mt-4 text-[0.9375rem] font-bold leading-snug text-curvis-footer-ink">
                      Tahan sebelum dimakan, transparan setiap hari.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 md:col-span-7 md:pt-2">
                    {FOOTER_COLUMNS.map((col) => (
                      <div key={col.title}>
                        <h2 className="text-sm font-bold text-curvis-footer-ink">{col.title}</h2>
                        <ul className="mt-3.5 space-y-2.5 text-sm text-curvis-footer-ink">
                          {col.links.map((item) => (
                            <li key={item.label}>
                              <Link
                                to={item.to}
                                className="inline-block rounded-sm py-0.5 transition-opacity hover:underline hover:opacity-80"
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

                <div className="mt-11 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--curvis-footer-divider)] pt-5 text-[0.8125rem] text-curvis-footer-ink">
                  <p>
                    © 2026 Curvis · Wilayah Kota &amp; Kab. Semarang · Data entitas yang ditampilkan
                    merupakan data simulasi.
                  </p>
                  {!isLanding && (
                    <LivePulseIndicator
                      tone={isConvexReady ? 'safe' : 'caution'}
                      label={isConvexReady ? 'Pemantauan Aktif' : 'Mode Luring'}
                      className="rounded-full bg-white/75 px-3 py-1 text-curvis-ink ring-1 ring-white/60"
                    />
                  )}
                </div>
              </div>
            </div>
          </div>
        </footer>
      ) : (
        <footer className="mt-auto border-t border-border bg-white">
          <div className="site-container flex flex-wrap items-center justify-between gap-3 py-4 text-xs text-muted-foreground">
            <div className="flex flex-wrap items-center gap-3">
              <img
                src="/brand/curvis-logo-color.svg"
                width={121}
                height={32}
                alt="Curvis"
                className="h-5 w-auto"
                loading="lazy"
              />
              <p>
                © 2026 Curvis · Semarang. Data entitas yang ditampilkan merupakan data simulasi.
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
