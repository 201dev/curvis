import type { SafeUser, UserRole } from '@/app/authContext'

export type NavRoute = '/transparansi' | '/dapur' | '/sekolah' | '/pengawas'

export interface NavItemSpec {
  readonly to: NavRoute
  readonly label: string
}

export const NAV_ITEMS: readonly NavItemSpec[] = [
  { to: '/transparansi', label: 'Publik' },
  { to: '/dapur', label: 'Dapur SPPG' },
  { to: '/sekolah', label: 'Sekolah' },
  { to: '/pengawas', label: 'Pengawas' },
] as const

export function getVisibleNavItems(role: UserRole | null | undefined): readonly NavItemSpec[] {
  if (!role) return NAV_ITEMS
  return NAV_ITEMS.filter((item) => {
    if (item.to === '/transparansi') return true
    if (role === 'sppg_operator') return item.to === '/dapur'
    if (role === 'school_pic') return item.to === '/sekolah'
    return item.to === '/pengawas'
  })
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
