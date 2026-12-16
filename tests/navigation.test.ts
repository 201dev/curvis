import { describe, expect, test } from 'bun:test'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  formatProfileEntityCode,
  getVisibleNavItems,
  resolveActiveNavPath,
} from '../src/lib/navigation'

describe('Navbar Role Visibility, Route Resolution & Assets', () => {
  test('shows all 4 portals for guest and strictly Publik + own role portal for authenticated users', () => {
    expect(getVisibleNavItems(null).map((i) => i.to)).toEqual([
      '/transparansi',
      '/dapur',
      '/sekolah',
      '/pengawas',
    ])
    expect(getVisibleNavItems('sppg_operator').map((i) => i.to)).toEqual([
      '/transparansi',
      '/dapur',
    ])
    expect(getVisibleNavItems('school_pic').map((i) => i.to)).toEqual([
      '/transparansi',
      '/sekolah',
    ])
    expect(getVisibleNavItems('regulator_auditor').map((i) => i.to)).toEqual([
      '/transparansi',
      '/pengawas',
    ])
  })

  test('maps /scan/:token routes to /sekolah active tab and leaves other paths intact', () => {
    expect(resolveActiveNavPath('/scan/CURVIS-0102-ABCD1234')).toBe('/sekolah')
    expect(resolveActiveNavPath('/transparansi')).toBe('/transparansi')
    expect(resolveActiveNavPath('/')).toBe('/')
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
})
