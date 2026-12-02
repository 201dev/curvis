import { describe, expect, test } from 'bun:test'
import { isBlockedDevPath } from '../vite.config'

describe('Vite Dev Server Sensitive Repo File Guard', () => {
  test('blocks markdown docs, agent configs, env files, root configs, and backend source', () => {
    for (const blocked of [
      '/AGENTS.md',
      '/CLAUDE.md',
      '/PRD.md',
      '/docs/README.md',
      '/docs/api/CONVEX_API.md',
      '/.agents/skills/convex/SKILL.md',
      '/.env.local',
      '/package.json',
      '/vercel.json',
      '/convex/auth.ts',
      '/convex/lib/seedData.ts',
      '/@fs/C:/Users/dev/project/AGENTS.md',
      '/%64%6f%63%73/README.md',
      '/AGENTS.md?raw',
    ]) {
      expect(isBlockedDevPath(blocked)).toBe(true)
    }
  })

  test('allows SPA routes, public assets, src modules, and Convex generated client stubs', () => {
    for (const allowed of [
      '/',
      '/transparansi',
      '/masuk',
      '/dapur',
      '/pengawas',
      '/favicon.svg',
      '/demo/menu-large-ref.svg',
      '/src/App.tsx',
      '/convex/_generated/api.js',
    ]) {
      expect(isBlockedDevPath(allowed)).toBe(false)
    }
  })
})
