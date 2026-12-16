import { describe, expect, test } from 'bun:test'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { FAQ_CATEGORIES, FAQ_ITEMS, filterFaqItems } from '../src/lib/faq'

const EXPECTED_ILLUSTRATIONS = [
  'about-step-1-dapur.svg',
  'about-step-2-sekolah.svg',
  'about-step-3-tunda.svg',
  'about-step-4-pengawas.svg',
  'about-janji-vs-saji.svg',
  'about-privasi-siswa.svg',
  'faq-hero-landscape.svg',
  'tentang-hero-landscape.svg',
] as const

describe('FAQ filtering and About/FAQ SVG assets', () => {
  test('returns all 12 FAQ items for ALL with empty query and filters accurately by category', () => {
    expect(FAQ_CATEGORIES).toHaveLength(5)
    expect(filterFaqItems(FAQ_ITEMS, 'ALL', '')).toHaveLength(12)
    expect(filterFaqItems(FAQ_ITEMS, 'PUBLIC', '')).toHaveLength(4)
    expect(filterFaqItems(FAQ_ITEMS, 'SPPG', '')).toHaveLength(3)
    expect(filterFaqItems(FAQ_ITEMS, 'SCHOOL', '')).toHaveLength(3)
    expect(filterFaqItems(FAQ_ITEMS, 'PRIVACY', '')).toHaveLength(2)
  })

  test('matches queries case-insensitively across both question and answer text', () => {
    const byQuestion = filterFaqItems(FAQ_ITEMS, 'ALL', '  SLHS ')
    expect(byQuestion.map((item) => item.id)).toEqual(['slhs-gate'])

    const byAnswer = filterFaqItems(FAQ_ITEMS, 'ALL', 'SIPGN')
    expect(byAnswer.map((item) => item.id)).toEqual(['what-is-curvis'])

    const scoped = filterFaqItems(FAQ_ITEMS, 'PRIVACY', 'audit')
    expect(scoped.map((item) => item.id)).toEqual(['audit-chain'])

    expect(filterFaqItems(FAQ_ITEMS, 'SCHOOL', 'SIPGN')).toEqual([])
  })

  test('ships all 8 exported transparent SVG illustrations without dark canvas backgrounds', () => {
    const root = join(import.meta.dir, '..', 'public', 'illustrations')
    for (const filename of EXPECTED_ILLUSTRATIONS) {
      const fullPath = join(root, filename)
      expect(existsSync(fullPath)).toBe(true)
      const svg = readFileSync(fullPath, 'utf8')
      expect(svg.startsWith('<svg ')).toBe(true)
      expect(svg.trim().endsWith('</svg>')).toBe(true)
      expect(svg).not.toMatch(/#1E1E1E/i)
    }
  })
})
