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

const NAV_ITEMS: readonly NavItemSpec[] = [
  ...PUBLIC_NAV_ITEMS,
  { to: '/dapur', label: 'Dapur SPPG' },
  { to: '/sekolah', label: 'Sekolah' },
  { to: '/pengawas', label: 'Pengawas' },
] as const

export function routeForRole(role: UserRole): NavRoute {
  if (role === 'sppg_operator') return '/dapur'
  if (role === 'school_pic') return '/sekolah'
  return '/pengawas'
}

export function loginTabForRole(role: UserRole): 'sppg' | 'school' | 'regulator' {
  if (role === 'sppg_operator') return 'sppg'
  if (role === 'school_pic') return 'school'
  return 'regulator'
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
    return `/masuk?tab=${loginTabForRole(params.requiredRole)}`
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
  sppg_operator: NAV_ITEMS.filter((i) => PUBLIC_NAV_ITEMS.includes(i) || i.to === '/dapur'),
  school_pic: NAV_ITEMS.filter((i) => PUBLIC_NAV_ITEMS.includes(i) || i.to === '/sekolah'),
  regulator_auditor: NAV_ITEMS.filter((i) => PUBLIC_NAV_ITEMS.includes(i) || i.to === '/pengawas'),
}

export function getVisibleNavItems(role: UserRole | null | undefined): readonly NavItemSpec[] {
  if (!role) return NAV_ITEMS
  return ROLE_NAV_ITEMS[role]
}

export function resolveActiveNavPath(pathname: string): string {
  if (pathname.startsWith('/scan/')) return '/sekolah'
  return pathname
}

export function formatProfileEntityCode(user: Pick<SafeUser, 'role' | 'entityCode'>): string {
  if (user.role === 'school_pic' && !/^NPSN\s/i.test(user.entityCode)) {
    return `NPSN ${user.entityCode}`
  }
  return user.entityCode
}
