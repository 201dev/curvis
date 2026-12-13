import { describe, expect, test } from 'bun:test'
import { computeScrollProgress } from '../src/lib/scrollProgress'

describe('computeScrollProgress (landing scroll connectors)', () => {
  test('returns 0 before element enters lower viewport threshold', () => {
    expect(computeScrollProgress(900, 160, 900)).toBe(0)
    expect(computeScrollProgress(792, 160, 900)).toBe(0)
  })

  test('interpolates monotonically between 0 and 1 across scroll travel', () => {
    const early = computeScrollProgress(700, 160, 900)
    const mid = computeScrollProgress(500, 160, 900)
    const late = computeScrollProgress(300, 160, 900)

    expect(early).toBeGreaterThan(0)
    expect(mid).toBeGreaterThan(early)
    expect(late).toBeGreaterThan(mid)
    expect(late).toBeLessThan(1)
  })

  test('clamps at 1 once element reaches upper-mid viewport and handles zero viewport', () => {
    expect(computeScrollProgress(200, 160, 900)).toBe(1)
    expect(computeScrollProgress(-100, 160, 900)).toBe(1)
    expect(computeScrollProgress(500, 160, 0)).toBe(1)
  })
})
