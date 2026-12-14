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
  const activePath = pathname.startsWith('/scan/') ? '/sekolah' : pathname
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

      <header className="sticky top-0 z-30 bg-curvis-surface shadow-[0_1px_0_var(--curvis-hairline)]">
        <div className="landing-container flex h-[4.25rem] items-center gap-3 pr-[15px] pl-[26px] md:h-[5.25rem] md:px-7">
          <Link
            to="/"
            onClick={closeMobileMenu}
            className="mr-auto inline-flex min-h-11 shrink-0 items-center gap-3 rounded-lg max-md:-translate-y-px"
            aria-label="Beranda Curvis"
          >
            <img
              src="/brand/curvis-logo-color.svg"
              width={121}
              height={32}
              alt="Curvis"
              className="hidden md:block"
            />
            <img
              src="/brand/curvis-nav-icon.svg"
              width={22}
              height={24}
              alt=""
              className="md:hidden"
            />
            <span className="text-[1.1875rem] leading-6 font-bold text-curvis-ink md:hidden">
              Curvis
            </span>
          </Link>

          <nav
            aria-label="Navigasi utama"
            className={cn(
              'hidden w-[24.75rem] shrink-0 items-center justify-between',
              user ? 'lg:flex' : 'md:flex',
            )}
          >
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                aria-current={activePath === item.to ? 'page' : undefined}
                className="inline-flex min-h-11 items-center rounded-md pb-px text-[0.9375rem] leading-[19px] font-bold text-curvis-slate transition-colors hover:text-curvis-ink"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          {user ? (
            <div className="flex min-w-0 items-center gap-3 lg:ml-6">
              <div className="hidden min-w-0 text-right lg:block">
                <span className="tabular-data block truncate text-xs font-bold text-curvis-ink">
                  {user.entityCode}
                </span>
                <span className="block text-[0.6875rem] font-medium text-curvis-muted">
                  {formatRoleLabel(user.role)}
                </span>
              </div>
              <button
                type="button"
                aria-label="Keluar dari sesi"
                onClick={() => {
                  closeMobileMenu()
                  void logout()
                }}
                className="btn-tactile-secondary min-h-11 shrink-0 rounded-xl px-3 text-[0.8125rem]"
              >
                <LogOut className="size-4" aria-hidden="true" />
                Keluar
              </button>
            </div>
          ) : (
            <Link
              to="/masuk"
              aria-current={isLogin ? 'page' : undefined}
              onClick={(event) => {
                closeMobileMenu()
                if (isLogin) event.preventDefault()
              }}
              className="flex min-h-11 shrink-0 items-center rounded-xl max-md:-translate-y-px md:ml-[26px] md:mr-px"
            >
              <span className="btn-tactile-primary h-9 w-[86px] rounded-[10px] text-[0.8125rem] [-webkit-text-stroke:2px_var(--curvis-blue-deep)] [paint-order:stroke_fill] md:hidden">
                Masuk
              </span>
              <span className="btn-tactile-primary hidden h-10 w-[110px] rounded-xl text-sm [-webkit-text-stroke:2px_var(--curvis-blue-deep)] [paint-order:stroke_fill] md:inline-flex">
                Masuk
              </span>
            </Link>
          )}

          <button
            ref={menuButtonRef}
            type="button"
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-nav-panel"
            aria-label={mobileMenuOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
            onClick={toggleMobileMenu}
            className={cn(
              '-ml-[5px] grid size-11 shrink-0 -translate-y-px place-items-center rounded-xl text-curvis-ink',
              user ? 'lg:hidden' : 'md:hidden',
            )}
          >
            <span className="grid size-[34px] place-items-center rounded-[10px] bg-curvis-sky-mid transition-colors hover:bg-curvis-sky-end">
              {mobileMenuOpen ? (
                <X className="size-5" aria-hidden="true" />
              ) : (
                <Menu className="size-[22px]" strokeWidth={2.4} aria-hidden="true" />
              )}
            </span>
          </button>
        </div>

        {mobileMenuOpen && (
          <nav
            id="mobile-nav-panel"
            aria-label="Navigasi seluler"
            className={cn(
              'absolute inset-x-0 top-full max-h-[calc(100dvh-5.25rem)] overflow-y-auto border-t border-curvis-hairline bg-curvis-surface px-4 py-3 shadow-sm',
              user ? 'lg:hidden' : 'md:hidden',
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
                const active = activePath === item.to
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
