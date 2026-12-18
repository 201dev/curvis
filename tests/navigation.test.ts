import { describe, expect, test } from 'bun:test'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  formatProfileEntityCode,
  getVisibleNavItems,
  resolveActiveNavPath,
  resolveNavHref,
  resolvePortalRedirect,
  resolveScanBackLink,
  routeForRole,
} from '../src/lib/navigation'

describe('Navbar Role Visibility, Route Resolution & Assets', () => {
  test('shows public links to everyone and limits signed-in users to their own portal', () => {
    expect(getVisibleNavItems(null).map((i) => i.to)).toEqual([
      '/transparansi',
      '/tentang',
      '/dapur',
      '/sekolah',
      '/pengawas',
    ])
    expect(getVisibleNavItems('sppg_operator').map((i) => i.to)).toEqual([
      '/transparansi',
      '/tentang',
      '/dapur',
    ])
    expect(getVisibleNavItems('school_pic').map((i) => i.to)).toEqual([
      '/transparansi',
      '/tentang',
      '/sekolah',
    ])
    expect(getVisibleNavItems('regulator_auditor').map((i) => i.to)).toEqual([
      '/transparansi',
      '/tentang',
      '/pengawas',
    ])
    // Referential stability prevents infinite useLayoutEffect loops in AppNavbar
    expect(getVisibleNavItems('sppg_operator')).toBe(getVisibleNavItems('sppg_operator'))
    expect(getVisibleNavItems('school_pic')).toBe(getVisibleNavItems('school_pic'))
    expect(getVisibleNavItems('regulator_auditor')).toBe(getVisibleNavItems('regulator_auditor'))
  })

  test('maps /scan/:token routes to /sekolah active tab and leaves other paths intact', () => {
    expect(resolveActiveNavPath('/scan/CURVIS-0102-ABCD1234')).toBe('/sekolah')
    expect(resolveActiveNavPath('/transparansi')).toBe('/transparansi')
    expect(resolveActiveNavPath('/')).toBe('/')
  })

  test('keeps the guest portal highlighted at its login URL without an intermediate route', () => {
    for (const [path, tab, role] of [
      ['/dapur', 'sppg', 'sppg_operator'],
      ['/sekolah', 'school', 'school_pic'],
      ['/pengawas', 'regulator', 'regulator_auditor'],
    ] as const) {
      expect(resolveNavHref(path, null)).toBe(`/masuk?tab=${tab}`)
      expect(resolveActiveNavPath('/masuk', `?tab=${tab}`)).toBe(path)
      expect(resolveNavHref(path, role)).toBe(path)
    }
  })

  test('does not highlight a portal for direct login, unknown tabs or public pages', () => {
    expect(resolveNavHref('/masuk', null)).toBe('/masuk')
    expect(resolveActiveNavPath('/masuk')).toBe('/masuk')
    expect(resolveActiveNavPath('/masuk', '?tab=unknown')).toBe('/masuk')
    expect(resolveActiveNavPath('/transparansi', '?tab=school')).toBe('/transparansi')
    expect(resolveNavHref('/transparansi#komparator', null)).toBe('/transparansi#komparator')
  })

  test('prefixes school PIC entity code with NPSN without duplicating it', () => {
    expect(formatProfileEntityCode({ role: 'school_pic', entityCode: '90330102' })).toBe(
      'NPSN 90330102',
    )
    expect(formatProfileEntityCode({ role: 'school_pic', entityCode: 'NPSN 90330102' })).toBe(
      'NPSN 90330102',
    )
    expect(formatProfileEntityCode({ role: 'sppg_operator', entityCode: 'SPPG-SMG-01' })).toBe(
      'SPPG-SMG-01',
    )
    expect(formatProfileEntityCode({ role: 'regulator_auditor', entityCode: 'REG-SMG-01' })).toBe(
      'REG-SMG-01',
    )
  })

  test('ships non-empty transparent Vico avatar SVGs for all three portal roles', () => {
    const root = join(import.meta.dir, '..')
    for (const file of [
      'public/illustrations/nav-vico-pengawas.svg',
      'public/illustrations/nav-vico-sekolah.svg',
      'public/illustrations/nav-vico-sppg.svg',
    ]) {
      const fullPath = join(root, file)
      expect(existsSync(fullPath)).toBe(true)
      const svg = readFileSync(fullPath, 'utf8')
      expect(svg).toContain('<svg')
      expect(svg).toContain('viewBox="0 0 46 46"')
      expect(svg).not.toContain('#1E1E1E')
    }
  })

  test('does not keep legacy underline override for active navbar links in portal.css', () => {
    const portalCss = readFileSync(join(import.meta.dir, '..', 'src/portal.css'), 'utf8')
    expect(portalCss).not.toContain('.portal nav a[aria-current="page"]')
  })

  test('resolves portal access redirects across guest, wrong-role, matching-role, and loading states', () => {
    // Loading or offline never redirects prematurely
    expect(
      resolvePortalRedirect({
        requiredRole: 'sppg_operator',
        userRole: null,
        hasSession: true,
        isLoadingUser: true,
        isConvexReady: true,
      }),
    ).toBeNull()
    expect(
      resolvePortalRedirect({
        requiredRole: 'regulator_auditor',
        userRole: null,
        hasSession: false,
        isLoadingUser: false,
        isConvexReady: false,
      }),
    ).toBeNull()

    // Public guest is directed to the matching login tab
    expect(
      resolvePortalRedirect({
        requiredRole: 'sppg_operator',
        userRole: null,
        hasSession: false,
        isLoadingUser: false,
        isConvexReady: true,
      }),
    ).toBe('/masuk?tab=sppg')
    expect(
      resolvePortalRedirect({
        requiredRole: 'school_pic',
        userRole: null,
        hasSession: false,
        isLoadingUser: false,
        isConvexReady: true,
      }),
    ).toBe('/masuk?tab=school')
    expect(
      resolvePortalRedirect({
        requiredRole: 'regulator_auditor',
        userRole: null,
        hasSession: false,
        isLoadingUser: false,
        isConvexReady: true,
      }),
    ).toBe('/masuk?tab=regulator')

    // Logged-in user visiting another role portal is redirected to their own portal, never /masuk
    expect(
      resolvePortalRedirect({
        requiredRole: 'regulator_auditor',
        userRole: 'sppg_operator',
        hasSession: true,
        isLoadingUser: false,
        isConvexReady: true,
      }),
    ).toBe(routeForRole('sppg_operator'))
    expect(
      resolvePortalRedirect({
        requiredRole: 'sppg_operator',
        userRole: 'school_pic',
        hasSession: true,
        isLoadingUser: false,
        isConvexReady: true,
      }),
    ).toBe('/sekolah')

    // Matching role with active session stays on page
    expect(
      resolvePortalRedirect({
        requiredRole: 'regulator_auditor',
        userRole: 'regulator_auditor',
        hasSession: true,
        isLoadingUser: false,
        isConvexReady: true,
      }),
    ).toBeNull()
  })

  test('routes invalid QR scan back-link to Papan Publik for guests and own portal for roles', () => {
    expect(resolveScanBackLink(null)).toEqual({
      to: '/transparansi',
      label: 'Kembali ke Papan Publik',
    })
    expect(resolveScanBackLink('school_pic').to).toBe('/sekolah')
    expect(resolveScanBackLink('sppg_operator').to).toBe('/dapur')
    expect(resolveScanBackLink('regulator_auditor').to).toBe('/pengawas')
  })
})
