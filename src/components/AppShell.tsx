import { lazy, Suspense, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '@/app/authContext'
import { AppNavbar } from '@/components/AppNavbar'
import { useNearViewport } from '@/components/landing/useScrollMotion'
import { getVisibleNavItems } from '@/lib/navigation'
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
    title: 'Informasi',
    links: [
      { to: '/tentang', label: 'Tentang Curvis' },
      { to: '/faq', label: 'Pertanyaan Umum (FAQ)' },
      { to: '/transparansi#observasi', label: 'Privasi Anak' },
      { to: '/masuk', label: 'Masuk Portal' },
    ],
  },
] as const

export function AppShell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const { user, isConvexReady } = useAuth()

  const isLanding = pathname === '/'
  const isLogin = pathname === '/masuk'
  const isPublicBoard =
    pathname === '/transparansi' ||
    pathname === '/dapur' ||
    pathname === '/sekolah' ||
    pathname === '/pengawas' ||
    pathname === '/tentang' ||
    pathname === '/faq' ||
    pathname.startsWith('/scan/')
  const isCompactFooter = pathname.startsWith('/scan/')

  const allowedPortals = new Set<string>(getVisibleNavItems(user?.role).map((item) => item.to))
  const footerColumns = FOOTER_COLUMNS.map((col) => ({
    ...col,
    links: col.links.filter((item) => {
      if (item.to === '/masuk') return !user
      if (item.to === '/dapur' || item.to === '/sekolah' || item.to === '/pengawas') {
        return allowedPortals.has(item.to)
      }
      return true
    }),
  }))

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

      <AppNavbar />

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
                    {footerColumns.map((col) => {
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
