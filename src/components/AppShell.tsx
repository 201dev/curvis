import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Check,
  ChefHat,
  ChevronDown,
  Globe,
  LogIn,
  LogOut,
  Menu,
  School,
  ShieldCheck,
  X,
} from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { formatRoleLabel, useAuth } from '@/app/authContext'
import { useNearViewport } from '@/components/landing/useScrollMotion'
import { cn } from '@/lib/utils'
import '@/portal.css'
import '@/public-transparency.css'

const SchoolHoldOverlay = lazy(() =>
  import('@/components/SchoolHoldOverlay').then((m) => ({ default: m.SchoolHoldOverlay })),
)

function ScenicFooterScene({ publicBoard }: { publicBoard: boolean }) {
  const { ref, near } = useNearViewport<HTMLDivElement>('320px 0px')

  return (
    <div
      ref={ref}
      className={publicBoard
        ? 'relative h-[9.25rem] overflow-hidden bg-[#f0f8fe] md:h-[clamp(10rem,14.3vw,14rem)]'
        : 'relative h-[15rem] w-full overflow-hidden bg-[#e7f4fd] sm:h-[18rem] md:aspect-[1440/467] md:h-auto'}
    >
      {publicBoard ? (
        <picture>
          <source media="(min-width: 768px)" srcSet="/illustrations/public-footer-desktop.svg" />
          <img
            src="/illustrations/public-footer-mobile.svg"
            alt=""
            className="absolute inset-0 size-full object-fill"
            loading="lazy"
          />
        </picture>
      ) : near && (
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
  { to: '/transparansi', label: 'Publik', icon: Globe },
  { to: '/dapur', label: 'Dapur SPPG', icon: ChefHat },
  { to: '/sekolah', label: 'Sekolah', icon: School },
  { to: '/pengawas', label: 'Pengawas', icon: ShieldCheck },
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
  const isPublicBoard =
    pathname === '/transparansi' ||
    pathname === '/dapur' ||
    pathname === '/sekolah' ||
    pathname === '/pengawas' ||
    pathname.startsWith('/scan/')
  const activePath = pathname.startsWith('/scan/') ? '/sekolah' : pathname
  const isCompactFooter = false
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
              className="block h-[25px] w-auto md:h-8"
            />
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
              <span className="btn-tactile-primary btn-tactile-sheen h-9 w-[86px] rounded-[10px] text-[0.8125rem] md:hidden">
                Masuk
              </span>
              <span className="btn-tactile-primary btn-tactile-sheen hidden h-10 w-[110px] rounded-xl text-sm md:inline-flex">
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
          <>
            <button
              type="button"
              aria-label="Tutup navigasi seluler"
              onClick={closeMobileMenu}
              className={cn(
                'fixed inset-0 z-40 bg-[#152942]/40 backdrop-blur-[1px]',
                user ? 'lg:hidden' : 'md:hidden',
              )}
            />
            <nav
              id="mobile-nav-panel"
              aria-label="Navigasi seluler"
              className={cn(
                'fixed inset-x-0 top-0 z-50 max-h-[90dvh] overflow-y-auto rounded-b-[1.75rem] border-b border-[#d6e6f5] bg-white shadow-[0_18px_44px_rgba(21,41,66,0.18)]',
                user ? 'lg:hidden' : 'md:hidden',
              )}
            >
              <div className="flex h-[4.25rem] items-center gap-3 border-b border-[#e2edf7] pr-4 pl-[1.125rem]">
                <Link
                  to="/"
                  onClick={closeMobileMenu}
                  className="mr-auto inline-flex min-h-11 shrink-0 items-center rounded-lg"
                  aria-label="Beranda Curvis"
                >
                  <img
                    src="/brand/curvis-logo-color.svg"
                    width={121}
                    height={32}
                    alt="Curvis"
                    className="block h-[25px] w-auto"
                  />
                </Link>
                {user && (
                  <span className="tabular-data truncate text-xs font-bold text-[#506984]">
                    {user.entityCode}
                  </span>
                )}
                <button
                  type="button"
                  aria-label="Tutup menu navigasi"
                  onClick={closeMobileMenu}
                  className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#f2f8fe] text-curvis-ink transition-colors hover:bg-[#e4f2fe]"
                >
                  <X className="size-5" aria-hidden="true" />
                </button>
              </div>

              <div className="px-4 py-3.5">
                <div className="grid gap-1">
                  {NAV_ITEMS.map((item) => {
                    const active = activePath === item.to
                    const Icon = item.icon
                    return (
                      <Link
                        key={item.to}
                        to={item.to}
                        aria-current={active ? 'page' : undefined}
                        onClick={closeMobileMenu}
                        className={cn(
                          'flex min-h-12 items-center gap-3.5 rounded-2xl px-4 text-[0.9375rem] font-bold transition-colors',
                          active
                            ? 'bg-[#eaf5ff] text-[#216fc5]'
                            : 'text-curvis-ink hover:bg-[#f4faff]',
                        )}
                      >
                        <Icon
                          className={cn('size-5 shrink-0', active ? 'text-[#216fc5]' : 'text-[#506984]')}
                          strokeWidth={2}
                          aria-hidden="true"
                        />
                        <span>{item.label}</span>
                        {active && (
                          <Check
                            className="ml-auto size-[18px] shrink-0 text-[#216fc5]"
                            strokeWidth={2.5}
                            aria-hidden="true"
                          />
                        )}
                      </Link>
                    )
                  })}
                </div>

                <div className="mt-3 border-t border-[#e2edf7] pt-3">
                  {user ? (
                    <button
                      type="button"
                      onClick={() => {
                        closeMobileMenu()
                        void logout()
                      }}
                      className="flex min-h-12 w-full items-center gap-3.5 rounded-2xl px-4 text-left text-[0.9375rem] font-bold text-curvis-ink transition-colors hover:bg-[#f4faff]"
                    >
                      <LogOut className="size-5 shrink-0 text-[#506984]" strokeWidth={2} aria-hidden="true" />
                      <span>Keluar</span>
                    </button>
                  ) : (
                    <Link
                      to="/masuk"
                      onClick={closeMobileMenu}
                      className="flex min-h-12 items-center gap-3.5 rounded-2xl px-4 text-[0.9375rem] font-bold text-[#216fc5] transition-colors hover:bg-[#eaf5ff]"
                    >
                      <LogIn className="size-5 shrink-0" strokeWidth={2} aria-hidden="true" />
                      <span>Masuk Portal</span>
                    </Link>
                  )}
                </div>
              </div>
            </nav>
          </>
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
        <footer className={cn('text-curvis-footer-ink', isPublicBoard ? 'public-footer' : !isLanding && 'mt-8')}>
          {!isLanding && !isPublicBoard && (
            <div
              aria-hidden="true"
              className="h-14 w-full bg-[linear-gradient(180deg,transparent_0%,#e7f4fd_100%)]"
            />
          )}
          <ScenicFooterScene publicBoard={isPublicBoard} />
          <div className={cn('curvis-footer-below-fold', isPublicBoard ? 'bg-[#97dbfa] md:bg-[#86d2f7]' : 'landing-footer-surface')}>
            {!isPublicBoard && <div aria-hidden="true" className="w-full overflow-hidden">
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
            </div>}

            <div className={cn('landing-container', isPublicBoard ? 'px-5 pt-1 pb-6' : 'pt-10 pb-9 md:pt-12 md:pb-10')}>
              <div className={cn('mx-auto', !isPublicBoard && 'max-w-[68rem]')}>
                <div className={cn('grid md:grid-cols-12 md:gap-8', isPublicBoard ? 'gap-1' : 'gap-10')}>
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
                        className={cn('block w-auto', isPublicBoard ? 'h-8 md:h-10' : 'h-10 sm:h-[3.0625rem]')}
                        loading="lazy"
                      />
                    </Link>
                    <p className={cn('mt-4 text-[0.9375rem] font-bold leading-snug text-curvis-footer-ink', isPublicBoard && 'hidden max-w-52 md:block')}>
                      Tahan sebelum dimakan, transparan setiap hari.
                    </p>
                  </div>

                  <div className={cn('grid md:col-span-7 md:grid-cols-3', isPublicBoard ? 'md:gap-8' : 'grid-cols-2 gap-8 sm:grid-cols-3 md:pt-2')}>
                    {FOOTER_COLUMNS.map((col) => {
                      const links = (
                        <ul className={cn('text-sm text-curvis-footer-ink', isPublicBoard ? 'space-y-1' : 'mt-3.5 space-y-2.5')}>
                          {col.links.map((item) => (
                            <li key={item.label}>
                              <Link
                                to={item.to}
                                className={cn('rounded-sm transition-opacity hover:underline hover:opacity-80', isPublicBoard ? 'inline-flex min-h-11 items-center md:min-h-7' : 'inline-block py-0.5')}
                              >
                                {item.label}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      )
                      return (
                        <div key={col.title}>
                          {isPublicBoard && (
                            <details className="group md:hidden">
                              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between font-bold [&::-webkit-details-marker]:hidden">
                                {col.title}
                                <ChevronDown className="size-4 group-open:rotate-180" aria-hidden="true" />
                              </summary>
                              {links}
                            </details>
                          )}
                          <div className={isPublicBoard ? 'hidden md:block' : undefined}>
                            <h2 className="text-sm font-bold text-curvis-footer-ink">{col.title}</h2>
                            {links}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>

                <div className={cn('border-t border-[var(--curvis-footer-divider)] pt-5 text-[0.8125rem] text-curvis-footer-ink', isPublicBoard ? 'mt-3 font-semibold max-md:text-center md:mt-5' : 'mt-11')}>
                  <p>© 2026 Curvis</p>
                </div>
              </div>
            </div>
          </div>
        </footer>
      ) : (
        <footer className="mt-auto border-t border-border bg-white">
          <div className="site-container py-4 text-xs text-muted-foreground">
            <p>© 2026 Curvis</p>
          </div>
        </footer>
      )}
    </div>
  )
}
