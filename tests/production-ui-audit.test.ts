import { describe, expect, test } from 'bun:test'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { ConvexError } from 'convex/values'
import { getConvexErrorMessage } from '../src/app/authContext'

const FORBIDDEN_UI_PATTERNS: ReadonlyArray<{ label: string; regex: RegExp }> = [
  { label: 'Mode Uji / Simulasi / Sandbox label', regex: /Mode Uji|mode uji|Mode Simulasi|mode simulasi|Evaluasi Sistem|JudgeSandbox|\(Data Simulasi\)|\(Sandbox\)/ },
  { label: 'Competition or AI branding', regex: /TECHCOMFEST|CurvisAI|\bAI\b/ },
  { label: 'Developer / stack jargon', regex: /PBKDF2|HTTP 403|Convex terhubung|bunx convex/ },
  { label: 'Internal feature or sprint IDs', regex: /\bF[1-6]\b|S[12]-E[1-6]|Sprint [12]/ },
  { label: 'Internal Kill-Switch wording in UI', regex: /Kill-Switch|kill-switch/ },
]

function collectFiles(dir: string): string[] {
  const results: string[] = []
  for (const entry of readdirSync(dir)) {
    const fullPath = join(dir, entry)
    if (statSync(fullPath).isDirectory()) {
      results.push(...collectFiles(fullPath))
    } else if (fullPath.endsWith('.ts') || fullPath.endsWith('.tsx')) {
      results.push(fullPath)
    }
  }
  return results
}

describe('Production-Ready Civic UI Audit (Issue #37)', () => {
  test('contains zero leaked test/sandbox/competition/AI/dev copy in src/ and index.html', () => {
    const root = join(import.meta.dir, '..')
    const files = [...collectFiles(join(root, 'src')), join(root, 'index.html')]
    const violations: string[] = []

    for (const file of files) {
      const content = readFileSync(file, 'utf8')
      for (const { label, regex } of FORBIDDEN_UI_PATTERNS) {
        if (regex.test(content)) {
          violations.push(`${file} matched [${label}]`)
        }
      }
    }

    expect(violations).toEqual([])
  })

  test('strips raw [ERROR_CODE] prefixes and hides technical stack messages', () => {
    const prefixed = new ConvexError({
      code: 'INVALID_CREDENTIALS',
      message: '[INVALID_CREDENTIALS] Email atau kata sandi tidak valid.',
    })
    expect(getConvexErrorMessage(prefixed)).toBe('Email atau kata sandi tidak valid.')

    const rawStack = new Error('Uncaught ConvexError: Server Error Called by client (Request ID: abc)')
    expect(getConvexErrorMessage(rawStack, 'Permintaan tidak dapat diproses.')).toBe(
      'Permintaan tidak dapat diproses.',
    )
  })

  test('keeps footer copyright concise and valid robots.txt (#37, #43)', () => {
    const root = join(import.meta.dir, '..')
    const appShell = readFileSync(join(root, 'src/components/AppShell.tsx'), 'utf8')
    const loginPage = readFileSync(join(root, 'src/pages/LoginPage.tsx'), 'utf8')
    for (const content of [appShell, loginPage]) {
      expect(content).toContain('© 2026 Curvis')
      expect(content).not.toMatch(/Data entitas yang ditampilkan|Mode Luring|Pemantauan Aktif/)
    }

    const robotsTxt = readFileSync(join(root, 'public/robots.txt'), 'utf8')
    expect(robotsTxt).toContain('User-agent: *')
    expect(robotsTxt).toContain('Allow: /')
  })
})
