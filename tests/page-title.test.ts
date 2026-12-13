import { describe, expect, test } from 'bun:test'
import { getPageTitle } from '../src/lib/pageTitle'

describe('getPageTitle', () => {
  test('landing page is just "Curvis"', () => {
    expect(getPageTitle('/')).toBe('Curvis')
  })

  test('other pages use "Curvis - <page>", including nested routes', () => {
    expect(getPageTitle('/masuk')).toBe('Curvis - Masuk')
    expect(getPageTitle('/transparansi')).toBe('Curvis - Publik')
    expect(getPageTitle('/scan/abc123')).toBe('Curvis - Pemindaian Batch')
    expect(getPageTitle('/tidak-ada')).toBe('Curvis - Halaman Tidak Ditemukan')
  })
})
