import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  Check,
  ChefHat,
  ChevronDown,
  Globe,
  Info,
  LogOut,
  Menu,
  School,
  ShieldCheck,
  X,
} from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { formatRoleLabel, useAuth, type UserRole } from '@/app/authContext'
import {
  formatProfileEntityCode,
  getVisibleNavItems,
  PUBLIC_NAV_ITEMS,
  resolveActiveNavPath,
  resolveNavHref,
  type NavRoute,
} from '@/lib/navigation'
import { cn } from '@/lib/utils'
import './navbar.css'

const NAV_ICONS: Record<NavRoute, typeof Globe> = {
  '/transparansi': Globe,
  '/tentang': Info,
  '/dapur': ChefHat,
  '/sekolah': School,
  '/pengawas': ShieldCheck,
}

const ROLE_VISUALS: Record<
  UserRole,
  {
    avatarSrc: string
    avatarAlt: string
    icon: typeof ShieldCheck
  }
> = {
  sppg_operator: {
    avatarSrc: '/illustrations/nav-vico-sppg.svg',
    avatarAlt: 'Avatar Vico Operator SPPG',
    icon: ChefHat,
  },
  school_pic: {
    avatarSrc: '/illustrations/nav-vico-sekolah.svg',
    avatarAlt: 'Avatar Vico PIC Sekolah',
    icon: School,
  },
  regulator_auditor: {
    avatarSrc: '/illustrations/nav-vico-pengawas.svg',
    avatarAlt: 'Avatar Vico Pengawas',
    icon: ShieldCheck,
  },
}

interface NotchGeometry {
  left: number
  width: number
  visible: boolean
  animateSlide: boolean
  instantDrop: boolean
}

interface MobilePillGeometry {
  top: number
  height: number
  visible: boolean
}

export function AppNavbar() {
  const { pathname, search } = useLocation()
  const { user, isLoadingUser, logout } = useAuth()

  const [openMenuPath, setOpenMenuPath] = useState<string | null>(null)
  const [openProfilePath, setOpenProfilePath] = useState<string | null>(null)

  const headerRef = useRef<HTMLElement>(null)
  const navRef = useRef<HTMLElement>(null)
  const linkRefs = useRef<Record<string, HTMLAnchorElement | null>>({})
  const mobileLinkRefs = useRef<Record<string, HTMLAnchorElement | null>>({})
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const desktopProfileBtnRef = useRef<HTMLButtonElement>(null)
  const mobileProfileBtnRef = useRef<HTMLButtonElement>(null)

  const prevVisibleRef = useRef(false)
  const initializedRef = useRef(false)
  const [notch, setNotch] = useState<NotchGeometry>({
    left: 0,
    width: 0,
    visible: false,
    animateSlide: false,
    instantDrop: true,
  })
  const [mobilePill, setMobilePill] = useState<MobilePillGeometry>({
    top: 0,
    height: 48,
    visible: false,
  })

  const activePath = resolveActiveNavPath(pathname, search)
  const isDirectLogin = activePath === '/masuk'
  const visibleNavItems = isLoadingUser ? PUBLIC_NAV_ITEMS : getVisibleNavItems(user?.role)
  const roleVisual = user ? ROLE_VISUALS[user.role] : null
  const RoleIcon = roleVisual?.icon ?? ShieldCheck

  const mobileMenuOpen = openMenuPath === pathname
  const profileOpen = Boolean(user) && openProfilePath === pathname

  const closeAllPanels = useCallback(() => {
    setOpenMenuPath(null)
    setOpenProfilePath(null)
  }, [])

  const toggleMobileMenu = () => {
    setOpenProfilePath(null)
    setOpenMenuPath((prev) => (prev === pathname ? null : pathname))
  }

  const toggleProfilePopover = () => {
    setOpenMenuPath(null)
    setOpenProfilePath((prev) => (prev === pathname ? null : pathname))
  }

  const measureNotch = useCallback(
    (isResize: boolean) => {
      const navEl = navRef.current
      if (!navEl) return

      const activeItem = visibleNavItems.find((item) => item.to === activePath)
      const activeEl = activeItem ? linkRefs.current[activeItem.to] : null

      if (!activeEl || activeEl.offsetWidth === 0) {
        const wasVisible = prevVisibleRef.current
        prevVisibleRef.current = false
        initializedRef.current = true
        setNotch((prev) => {
          const nextInstantDrop = isResize || !wasVisible
          if (!prev.visible && !prev.animateSlide && prev.instantDrop === nextInstantDrop) {
            return prev
          }
          return {
            ...prev,
            visible: false,
            animateSlide: false,
            instantDrop: nextInstantDrop,
          }
        })
        return
      }

      const left = activeEl.offsetLeft
      const width = activeEl.offsetWidth
      const wasVisible = prevVisibleRef.current
      const isInitialMount = !initializedRef.current

      prevVisibleRef.current = true
      initializedRef.current = true

      setNotch((prev) => {
        const next: NotchGeometry = {
          left,
          width,
          visible: true,
          animateSlide: !isResize && !isInitialMount && wasVisible,
          instantDrop: isResize || isInitialMount,
        }
        if (
          prev.visible === next.visible &&
          prev.left === next.left &&
          prev.width === next.width &&
          prev.animateSlide === next.animateSlide &&
          prev.instantDrop === next.instantDrop
        ) {
          return prev
        }
        return next
      })
    },
    [activePath, visibleNavItems],
  )

  const measureNotchRef = useRef(measureNotch)
  useLayoutEffect(() => {
    measureNotchRef.current = measureNotch
    measureNotch(false)
  }, [measureNotch])

  useLayoutEffect(() => {
    if (!mobileMenuOpen) return
    const activeItem = visibleNavItems.find((item) => item.to === activePath)
    const activeEl = activeItem ? mobileLinkRefs.current[activeItem.to] : null
    if (!activeEl) {
      setMobilePill((prev) => ({ ...prev, visible: false }))
      return
    }
    const nextTop = activeEl.offsetTop
    const nextHeight = activeEl.offsetHeight
    setMobilePill((prev) =>
      prev.visible && prev.top === nextTop && prev.height === nextHeight
        ? prev
        : { top: nextTop, height: nextHeight, visible: true },
    )
  }, [mobileMenuOpen, activePath, visibleNavItems])

  useEffect(() => {
    const navEl = navRef.current
    if (!navEl) return

    let rafId: number | undefined
    const handleResize = () => {
      if (rafId !== undefined) window.cancelAnimationFrame(rafId)
      rafId = window.requestAnimationFrame(() => measureNotchRef.current(true))
    }

    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null
    observer?.observe(navEl)
    window.addEventListener('resize', handleResize)

    let cancelled = false
    void document.fonts?.ready.then(() => {
      if (!cancelled) measureNotchRef.current(true)
    })

    return () => {
      cancelled = true
      observer?.disconnect()
      window.removeEventListener('resize', handleResize)
      if (rafId !== undefined) window.cancelAnimationFrame(rafId)
    }
  }, [])

  useEffect(() => {
    if (!mobileMenuOpen && !profileOpen) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (profileOpen) {
        setOpenProfilePath(null)
        const trigger =
          window.innerWidth >= 768 ? desktopProfileBtnRef.current : mobileProfileBtnRef.current
        trigger?.focus()
      } else if (mobileMenuOpen) {
        setOpenMenuPath(null)
        menuButtonRef.current?.focus()
      }
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (!headerRef.current?.contains(event.target as Node)) {
        closeAllPanels()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('pointerdown', handlePointerDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('pointerdown', handlePointerDown)
    }
  }, [mobileMenuOpen, profileOpen, closeAllPanels])

  return (
    <>
      <header
        ref={headerRef}
        className="sticky top-0 z-30 bg-curvis-surface shadow-[0_1px_0_var(--curvis-hairline)]"
      >
        <div className="landing-container relative flex h-[4.25rem] items-center pr-5 pl-[26px] md:h-[5.25rem] md:px-7">
          <Link
            to="/"
            onClick={closeAllPanels}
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

          {/* Desktop Navigation with fluid top-hanging curved blue notch */}
          <nav
            ref={navRef}
            aria-label="Navigasi utama"
            className={cn(
              'relative hidden h-full shrink-0 items-center md:flex',
              user ? 'gap-2 lg:gap-3' : 'gap-0 lg:gap-1',
            )}
          >
            <div className="curvis-nav-notch-clip" aria-hidden="true">
              <div
                className="curvis-nav-notch-track"
                data-animate-slide={notch.animateSlide ? 'true' : 'false'}
                style={{
                  transform: `translate3d(${notch.left}px, 0, 0)`,
                  width: `${notch.width}px`,
                }}
              >
                <div
                  className="curvis-nav-notch-body"
                  data-visible={notch.visible ? 'true' : 'false'}
                  data-instant={notch.instantDrop ? 'true' : 'false'}
                >
                  <svg
                    className="curvis-nav-notch-wing curvis-nav-notch-wing-left"
                    viewBox="0 0 11.5 11"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M0 0C7.33333 0 11 3.66667 11 11H11.5V0H0Z"
                      fill="var(--curvis-nav-notch)"
                    />
                  </svg>
                  <svg
                    className="curvis-nav-notch-wing curvis-nav-notch-wing-right"
                    viewBox="0 0 11.5 11"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M11.5 0C4.16667 0 0.5 3.66667 0.5 11H0V0H11.5Z"
                      fill="var(--curvis-nav-notch)"
                    />
                  </svg>
                </div>
              </div>
            </div>

            {visibleNavItems.map((item) => {
              const active = activePath === item.to
              return (
                <Link
                  key={item.to}
                  ref={(node) => {
                    linkRefs.current[item.to] = node
                  }}
                  to={resolveNavHref(item.to, user?.role)}
                  aria-current={active ? 'page' : undefined}
                  onClick={closeAllPanels}
                  className={cn(
                    'relative z-10 inline-flex h-full items-center rounded-xl px-2 text-[0.9375rem] leading-[19px] font-bold transition-colors duration-200 focus-visible:outline-offset-[-6px] lg:px-5',
                    active
                      ? 'text-white'
                      : 'text-curvis-slate hover:text-curvis-ink',
                  )}
                >
                  {item.label}
                </Link>
              )
            })}
          </nav>

          {/* Right Action Area: Authenticated Role Avatar (Desktop & Mobile) or Guest Masuk CTA */}
          {isLoadingUser ? (
            <span
              aria-hidden="true"
              className="ml-3 inline-block h-10 w-[86px] shrink-0 animate-pulse rounded-xl bg-curvis-sky-mid md:ml-4 md:w-[110px] lg:ml-[26px]"
            />
          ) : user && roleVisual ? (
            <>
              <span
                aria-hidden="true"
                className="mx-4 hidden h-8 w-[1.5px] shrink-0 rounded-full bg-[var(--curvis-nav-divider)] md:block lg:mr-7 lg:ml-5"
              />

              {/* Desktop Profile Trigger */}
              <button
                ref={desktopProfileBtnRef}
                type="button"
                aria-haspopup="menu"
                aria-expanded={profileOpen}
                aria-controls="nav-profile-popover"
                aria-label={`Menu profil ${formatProfileEntityCode(user)}`}
                onClick={toggleProfilePopover}
                className="hidden min-h-11 shrink-0 items-center gap-2.5 rounded-full py-0.5 pr-1 text-[#49627e] transition-colors hover:text-[#216fc5] md:inline-flex"
              >
                <span
                  className="curvis-nav-avatar-frame size-[45px] shrink-0"
                  data-open={profileOpen ? 'true' : 'false'}
                >
                  <img
                    src={roleVisual.avatarSrc}
                    width={46}
                    height={46}
                    alt={roleVisual.avatarAlt}
                    className="block size-[45px] rounded-full select-none"
                  />
                </span>
                <ChevronDown
                  className={cn(
                    'size-[15px] shrink-0 transition-transform duration-200',
                    profileOpen ? 'rotate-180 text-[#216fc5]' : 'text-[#49627e]',
                  )}
                  strokeWidth={2.4}
                  aria-hidden="true"
                />
              </button>

              {/* Mobile Profile Trigger (circular Vico avatar without chevron) */}
              <button
                ref={mobileProfileBtnRef}
                type="button"
                aria-haspopup="menu"
                aria-expanded={profileOpen}
                aria-controls="nav-profile-popover"
                aria-label={`Menu profil ${formatProfileEntityCode(user)}`}
                onClick={toggleProfilePopover}
                className="grid size-11 shrink-0 place-items-center rounded-full md:hidden"
              >
                <span
                  className="curvis-nav-avatar-frame size-[37px]"
                  data-open={profileOpen ? 'true' : 'false'}
                >
                  <img
                    src={roleVisual.avatarSrc}
                    width={46}
                    height={46}
                    alt={roleVisual.avatarAlt}
                    className="block size-[37px] rounded-full select-none"
                  />
                </span>
              </button>
            </>
          ) : (
            <Link
              to="/masuk"
              aria-current={isDirectLogin ? 'page' : undefined}
              onClick={(event) => {
                closeAllPanels()
                if (isDirectLogin) event.preventDefault()
              }}
              className="flex min-h-11 shrink-0 items-center rounded-xl max-md:-translate-y-px md:ml-4 md:mr-px lg:ml-[26px]"
            >
              <span className="btn-tactile-primary btn-tactile-sheen h-9 w-[86px] rounded-[10px] text-[0.8125rem] md:hidden">
                Masuk
              </span>
              <span className="btn-tactile-primary btn-tactile-sheen hidden h-10 w-[110px] rounded-xl text-sm md:inline-flex">
                Masuk
              </span>
            </Link>
          )}

          {/* Mobile Hamburger Toggle */}
          <button
            ref={menuButtonRef}
            type="button"
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-nav-panel"
            aria-label={mobileMenuOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
            onClick={toggleMobileMenu}
            className={cn(
              '-mr-[5px] grid size-11 shrink-0 -translate-y-px place-items-center rounded-xl text-curvis-ink md:hidden',
              user ? 'ml-1.5' : 'ml-2',
            )}
          >
            <span
              className={cn(
                'grid size-[34px] place-items-center rounded-[10px] transition-colors duration-200',
                mobileMenuOpen
                  ? 'bg-curvis-sky-end text-curvis-ink'
                  : 'bg-curvis-sky-mid hover:bg-curvis-sky-end',
              )}
            >
              {mobileMenuOpen ? (
                <X className="size-5 transition-transform duration-200" strokeWidth={2.4} aria-hidden="true" />
              ) : (
                <Menu className="size-[22px] transition-transform duration-200" strokeWidth={2.4} aria-hidden="true" />
              )}
            </span>
          </button>

          {/* Unified Floating Profile Popover (Desktop 250px & Mobile 234px) */}
          {user && profileOpen && (
            <div
              id="nav-profile-popover"
              role="menu"
              aria-label="Informasi akun"
              className="curvis-nav-profile-card absolute top-[calc(100%+0.5rem)] right-4 z-40 w-[234px] max-w-[calc(100vw-2rem)] px-3 pt-4 pb-3 md:right-7 md:w-[250px]"
            >
              <div className="flex items-center gap-3 px-1">
                <span className="grid size-[42px] shrink-0 place-items-center rounded-[13px] bg-[#e9f5ff] text-[#216fc5]">
                  <RoleIcon className="size-5" strokeWidth={2} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[15px] leading-tight font-bold text-curvis-ink">
                    {formatProfileEntityCode(user)}
                  </p>
                  <p className="mt-0.5 truncate text-[12.5px] leading-tight font-normal text-[#49627e]">
                    {formatRoleLabel(user.role)}
                  </p>
                </div>
              </div>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  closeAllPanels()
                  void logout()
                }}
                className="curvis-nav-logout-btn mt-4"
              >
                <LogOut className="size-4 shrink-0" strokeWidth={2.2} aria-hidden="true" />
                <span>Keluar</span>
              </button>
            </div>
          )}
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <nav
            id="mobile-nav-panel"
            aria-label="Navigasi seluler"
            className="curvis-mobile-drawer absolute inset-x-0 top-full max-h-[calc(100dvh-4.25rem)] overflow-y-auto border-t border-curvis-hairline bg-curvis-surface px-4 py-3 shadow-[0_14px_30px_-8px_rgba(21,41,66,0.12)] md:hidden"
          >
            <div className="relative grid gap-1">
              <div
                aria-hidden="true"
                className="curvis-mobile-active-pill"
                style={{
                  transform: `translate3d(0, ${mobilePill.top}px, 0)`,
                  height: `${mobilePill.height}px`,
                  opacity: mobilePill.visible ? 1 : 0,
                }}
              />
              {visibleNavItems.map((item) => {
                const active = activePath === item.to
                const NavIcon = NAV_ICONS[item.to]
                return (
                  <Link
                    key={item.to}
                    ref={(node) => {
                      mobileLinkRefs.current[item.to] = node
                    }}
                    to={resolveNavHref(item.to, user?.role)}
                    aria-current={active ? 'page' : undefined}
                    onClick={closeAllPanels}
                    className={cn(
                      'relative z-10 flex min-h-12 items-center gap-4 rounded-xl px-4 text-[15px] font-bold transition-colors duration-200 active:scale-[0.985]',
                      active
                        ? 'text-[var(--curvis-nav-active-ink)]'
                        : 'text-curvis-slate hover:bg-curvis-sky-mid hover:text-curvis-ink',
                    )}
                  >
                    <NavIcon className="size-[18px] shrink-0" strokeWidth={2} aria-hidden="true" />
                    <span>{item.label}</span>
                    {active && (
                      <Check
                        className="curvis-nav-check-in ml-auto size-[18px] shrink-0"
                        strokeWidth={2.5}
                        aria-hidden="true"
                      />
                    )}
                  </Link>
                )
              })}
            </div>
          </nav>
        )}
      </header>

      {(mobileMenuOpen || profileOpen) && (
        <button
          type="button"
          aria-label="Tutup panel navigasi"
          onClick={closeAllPanels}
          className={cn(
            'curvis-nav-scrim fixed inset-0 z-20 bg-[#152942]/45',
            mobileMenuOpen && !profileOpen && 'md:hidden',
          )}
        />
      )}
    </>
  )
}
