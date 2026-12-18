import type { SafeUser, UserRole } from '@/app/authContext'

export type NavRoute = '/transparansi' | '/tentang' | '/dapur' | '/sekolah' | '/pengawas'

export interface NavItemSpec {
  readonly to: NavRoute
  readonly label: string
}

export const PUBLIC_NAV_ITEMS: readonly NavItemSpec[] = [
  { to: '/transparansi', label: 'Publik' },
  { to: '/tentang', label: 'Tentang Curvis' },
]

const PORTALS = {
  sppg_operator: { to: '/dapur', label: 'Dapur SPPG', tab: 'sppg' },
  school_pic: { to: '/sekolah', label: 'Sekolah', tab: 'school' },
  regulator_auditor: { to: '/pengawas', label: 'Pengawas', tab: 'regulator' },
} as const

const PORTAL_ITEMS = Object.values(PORTALS)
const NAV_ITEMS: readonly NavItemSpec[] = [...PUBLIC_NAV_ITEMS, ...PORTAL_ITEMS]

export function routeForRole(role: UserRole): NavRoute {
  return PORTALS[role].to
}

export function resolveNavHref(path: string, role: UserRole | null | undefined): string {
  if (role) return path
  const portal = PORTAL_ITEMS.find((item) => item.to === path)
  return portal ? `/masuk?tab=${portal.tab}` : path
}

export function resolvePortalRedirect(params: {
  requiredRole: UserRole
  userRole: UserRole | null | undefined
  hasSession: boolean
  isLoadingUser: boolean
  isConvexReady: boolean
}): string | null {
  if (!params.isConvexReady || params.isLoadingUser) return null
  if (!params.userRole || !params.hasSession) {
    return resolveNavHref(routeForRole(params.requiredRole), null)
  }
  if (params.userRole !== params.requiredRole) {
    return routeForRole(params.userRole)
  }
  return null
}

export function resolveScanBackLink(
  role: UserRole | null | undefined,
): { to: string; label: string } {
  if (role === 'sppg_operator') return { to: '/dapur', label: 'Kembali ke Dapur' }
  if (role === 'regulator_auditor') return { to: '/pengawas', label: 'Kembali ke Pengawasan' }
  if (role === 'school_pic') return { to: '/sekolah', label: 'Kembali ke Sekolah' }
  return { to: '/transparansi', label: 'Kembali ke Papan Publik' }
}

const ROLE_NAV_ITEMS: Record<UserRole, readonly NavItemSpec[]> = {
  sppg_operator: [...PUBLIC_NAV_ITEMS, PORTALS.sppg_operator],
  school_pic: [...PUBLIC_NAV_ITEMS, PORTALS.school_pic],
  regulator_auditor: [...PUBLIC_NAV_ITEMS, PORTALS.regulator_auditor],
}

export function getVisibleNavItems(role: UserRole | null | undefined): readonly NavItemSpec[] {
  if (!role) return NAV_ITEMS
  return ROLE_NAV_ITEMS[role]
}

export function resolveActiveNavPath(pathname: string, search = ''): string {
  if (pathname === '/masuk') {
    const tab = new URLSearchParams(search).get('tab')
    return PORTAL_ITEMS.find((item) => item.tab === tab)?.to ?? pathname
  }
  if (pathname.startsWith('/scan/')) return '/sekolah'
  return pathname
}

export function formatProfileEntityCode(user: Pick<SafeUser, 'role' | 'entityCode'>): string {
  if (user.role === 'school_pic' && !/^NPSN\s/i.test(user.entityCode)) {
    return `NPSN ${user.entityCode}`
  }
  return user.entityCode
}
