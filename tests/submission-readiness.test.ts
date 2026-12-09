import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { describe, expect, test } from 'bun:test'

const ROOT_DIR = resolve(import.meta.dir, '..')

const SCANNABLE_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.html',
  '.css',
  '.json',
  '.svg',
  '.webmanifest',
])

function readRepoFile(relPath: string): string {
  return readFileSync(join(ROOT_DIR, relPath), 'utf8')
}

function collectFiles(targetPaths: readonly string[]): string[] {
  const results: string[] = []

  const walk = (absPath: string) => {
    const stat = statSync(absPath)
    if (stat.isDirectory()) {
      for (const entry of readdirSync(absPath)) {
        if (entry === 'node_modules' || entry === 'dist' || entry === '.git') continue
        walk(join(absPath, entry))
      }
      return
    }
    const dotIdx = absPath.lastIndexOf('.')
    const ext = dotIdx >= 0 ? absPath.slice(dotIdx) : ''
    if (SCANNABLE_EXTENSIONS.has(ext)) {
      results.push(relative(ROOT_DIR, absPath).replaceAll('\\', '/'))
    }
  }

  for (const target of targetPaths) {
    const absTarget = join(ROOT_DIR, target)
    if (existsSync(absTarget)) {
      walk(absTarget)
    }
  }

  return results
}

function findPatternMatches(
  relPaths: readonly string[],
  checks: ReadonlyArray<{ label: string; pattern: RegExp }>,
): string[] {
  const hits: string[] = []
  for (const relPath of relPaths) {
    const content = readRepoFile(relPath)
    for (const check of checks) {
      if (check.pattern.test(content)) {
        hits.push(`${relPath} -> ${check.label}`)
      }
    }
  }
  return hits
}

describe('Submission Readiness & Security Verification (#47)', () => {
  test('tracks zero .env or private key files in git and protects secrets via .gitignore', () => {
    const tracked = execFileSync('git', ['ls-files'], {
      cwd: ROOT_DIR,
      encoding: 'utf8',
    })
      .split(/\r?\n/)
      .filter(Boolean)

    const forbiddenTrackedFiles = tracked.filter((filePath) => {
      const base = filePath.split('/').pop() ?? filePath
      if (base === '.env.example') return false
      if (base === '.env' || base.startsWith('.env.')) return true
      return /\.(pem|key|p12|pfx|jks)$/i.test(base) || /service[-_]?account.*\.json$/i.test(base)
    })
    expect(forbiddenTrackedFiles).toEqual([])

    const gitignore = readRepoFile('.gitignore')
    expect(gitignore).toContain('.env')
    expect(gitignore).toContain('.env.local')
    expect(gitignore).toContain('.env.*.local')

    expect(existsSync(join(ROOT_DIR, '.env.example'))).toBe(true)
    const envExample = readRepoFile('.env.example')
    expect(envExample).not.toMatch(/CONVEX_DEPLOY_KEY\s*=\s*prod:/i)
    expect(envExample).not.toMatch(/\bsk-[A-Za-z0-9]{20,}/)
    expect(envExample).not.toMatch(/\bghp_[A-Za-z0-9]{20,}/)
  })

  test('contains zero hardcoded live secret tokens across src/, public/, index.html, and convex/', () => {
    const files = collectFiles(['src', 'public', 'index.html', 'convex'])
    expect(files.length).toBeGreaterThan(10)

    const secretChecks = [
      { label: 'CONVEX_DEPLOY_KEY=prod:', pattern: /CONVEX_DEPLOY_KEY\s*=\s*prod:/ },
      { label: 'Live Convex prod deploy key', pattern: /\bprod:[a-z0-9-]+\|[A-Za-z0-9+/=_-]{16,}/ },
      { label: 'API key (sk-*)', pattern: /\bsk-(?:live|proj|test)-[A-Za-z0-9_-]{12,}|\bsk-[A-Za-z0-9]{20,}\b/ },
      { label: 'GitHub PAT (ghp_*)', pattern: /\bghp_[A-Za-z0-9]{20,}\b/ },
      { label: 'GitHub OAuth token (gho_*)', pattern: /\bgho_[A-Za-z0-9]{20,}\b/ },
      { label: 'GitHub fine-grained PAT', pattern: /\bgithub_pat_[A-Za-z0-9_]{20,}\b/ },
      { label: 'AWS Access Key ID', pattern: /\bAKIA[0-9A-Z]{16}\b/ },
      { label: 'PEM private key block', pattern: /-----BEGIN (?:RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/ },
      { label: 'Live Mapbox JWT token', pattern: /\bpk\.eyJ[A-Za-z0-9._-]{20,}\b/ },
    ]

    expect(findPatternMatches(files, secretChecks)).toEqual([])
  })

  test('enforces Production-Ready Civic UI and zero AI/test/sandbox branding in src/, index.html, and public/', () => {
    const uiFiles = collectFiles(['src', 'index.html'])
    expect(uiFiles.length).toBeGreaterThan(5)

    const uiForbiddenChecks = [
      { label: 'CurvisAI branding', pattern: /CurvisAI/ },
      { label: 'Mode Simulasi label', pattern: /Mode Simulasi/ },
      { label: 'Mode Uji label', pattern: /Mode Uji/ },
      { label: '/evaluasi route', pattern: /\/evaluasi/ },
      { label: 'JudgeSandboxDrawer symbol', pattern: /JudgeSandboxDrawer/ },
      { label: 'JudgeSandbox symbol', pattern: /JudgeSandbox/ },
      { label: 'Raw [INVALID_CREDENTIALS] prefix', pattern: /\[INVALID_CREDENTIALS\]/ },
      { label: 'Raw [FORBIDDEN] prefix', pattern: /\[FORBIDDEN\]/ },
      { label: 'Raw [SLHS_NOT_VALID] prefix', pattern: /\[SLHS_NOT_VALID\]/ },
      { label: 'Raw [CODE] prefix pattern', pattern: /\[[A-Z][A-Z0-9_]{3,}\]/ },
      { label: 'Competition branding TECHCOMFEST', pattern: /TECHCOMFEST/ },
      { label: 'Debug button Uji Tolak Server', pattern: /Uji Tolak Server/ },
      { label: 'Debug button Reset Sandbox', pattern: /Reset Sandbox/ },
      { label: 'Raw sandbox query parameter', pattern: /isSandbox=true/ },
      { label: 'AI branding in UI', pattern: /\bAI\b|Kecerdasan Buatan|Artificial Intelligence/ },
    ]

    expect(findPatternMatches(uiFiles, uiForbiddenChecks)).toEqual([])

    const publicFiles = collectFiles(['public'])
    const publicForbiddenChecks = [
      { label: 'CurvisAI branding', pattern: /CurvisAI/ },
      { label: 'Mode Simulasi label', pattern: /Mode Simulasi/ },
      { label: 'Mode Uji label', pattern: /Mode Uji/ },
      { label: '/evaluasi route', pattern: /\/evaluasi/ },
      { label: 'Competition branding TECHCOMFEST', pattern: /TECHCOMFEST/ },
    ]
    expect(findPatternMatches(publicFiles, publicForbiddenChecks)).toEqual([])
  })

  test('configures Vercel SPA fallback rewrites and security headers properly', () => {
    const raw = readRepoFile('vercel.json')
    const config = JSON.parse(raw) as {
      rewrites?: Array<{ source?: string; destination?: string }>
      headers?: Array<{
        source?: string
        headers?: Array<{ key?: string; value?: string }>
      }>
    }

    expect(config.rewrites).toContainEqual({
      source: '/(.*)',
      destination: '/index.html',
    })

    const catchAllRule = config.headers?.find((rule) => rule.source === '/(.*)')
    expect(catchAllRule).toBeDefined()

    const headerMap = new Map(
      (catchAllRule?.headers ?? []).map((h) => [h.key ?? '', h.value ?? '']),
    )
    expect(headerMap.get('X-Content-Type-Options')).toBe('nosniff')
    expect(['DENY', 'SAMEORIGIN']).toContain(headerMap.get('X-Frame-Options') ?? '')
    expect(headerMap.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin')
    expect(headerMap.get('Strict-Transport-Security')).toContain('max-age=')
    expect(headerMap.get('Permissions-Policy')).toContain('camera=(self)')

    const swRule = config.headers?.find((rule) => rule.source === '/sw.js')
    expect(swRule?.headers).toContainEqual({ key: 'Cache-Control', value: 'no-cache' })
  })

  test('verifies PWA manifest, HTML entry, and README documentation (#45)', () => {
    const indexHtml = readRepoFile('index.html')
    expect(indexHtml).toContain('lang="id"')
    expect(indexHtml).toContain('/manifest.webmanifest')

    expect(existsSync(join(ROOT_DIR, 'public/manifest.webmanifest'))).toBe(true)
    expect(existsSync(join(ROOT_DIR, 'public/sw.js'))).toBe(true)

    expect(existsSync(join(ROOT_DIR, 'README.md'))).toBe(true)
    const readme = readRepoFile('README.md')
    expect(readme).toContain('Curvis')
    expect(readme).toContain('SDG 16')
    expect(readme).toContain('https://curvis.vercel.app')
    expect(readme).toContain('Transparansi Penggunaan AI')
    expect(readme).toContain('Rulebook G.6')
    expect(readme).toContain('deterministik')
    expect(readme).toContain('auditor@curvis.sim')
    expect(readme).toContain('curvis-auditor-demo-2026')
    expect(readme).toContain('sppg01@curvis.sim')
    expect(readme).toContain('curvis-sppg01-demo')
    expect(readme).toContain('sppg05@curvis.sim')
    expect(readme).toContain('sppg06@curvis.sim')
    expect(readme).toContain('90330101')
    expect(readme).toContain('202601')
    expect(readme).toContain('90330102')
    expect(readme).toContain('202602')
    expect(readme).toContain('90330103')
    expect(readme).toContain('202603')
    expect(readme).toContain('seed:seedProduction')
    expect(readme).toContain('bun install')
    expect(readme).toContain('bunx convex dev')
    expect(readme).toContain('bun run dev')
    expect(readme).toContain('bun run lint')
    expect(readme).toContain('bun run test:convex')
    expect(readme).toContain('bun run build')
  })
})
