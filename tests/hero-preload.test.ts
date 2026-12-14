import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { runInNewContext } from 'node:vm'

const html = readFileSync(join(import.meta.dir, '..', 'index.html'), 'utf8')
const preloadScript = html.match(/<script>([\s\S]*?)<\/script>/)?.[1]

function preloadsFor(pathname: string): Array<Record<string, string>> {
  if (!preloadScript) throw new Error('Hero preload script is missing')
  const links: Array<Record<string, string>> = []
  runInNewContext(preloadScript, {
    window: { location: { pathname } },
    document: {
      createElement: () => ({}),
      head: { appendChild: (link: Record<string, string>) => links.push(link) },
    },
  })
  return links
}

describe('hero image preload', () => {
  test('preloads the hero on the landing page', () => {
    expect(preloadsFor('/')).toEqual([expect.objectContaining({
      rel: 'preload',
      as: 'image',
      href: '/illustrations/hero-otter.svg',
      fetchPriority: 'high',
    })])
  })

  test('does not preload the landing hero on other pages', () => {
    expect(preloadsFor('/transparansi')).toEqual([])
    expect(preloadsFor('/scan/contoh')).toEqual([])
  })
})
