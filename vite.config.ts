import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

const BLOCKED_DEV_PATH_PATTERNS: readonly RegExp[] = [
  /^\/(?:@fs\/.*\/)?(docs|tests|\.agents|\.claude|\.git)(\/|$)/i,
  /^\/(?:@fs\/.*\/)?convex\/(?!_generated\/)/i,
  /\.md(\/|$)/i,
  /^\/(?:@fs\/.*\/)?(package\.json|bun\.lock|bunfig\.toml|vercel\.json|skills-lock\.json|vite\.config\.ts|tsconfig[^/]*\.json|\.env[^/]*|\.gitignore|\.oxlintrc\.json)(\/|$)/i,
]

export function isBlockedDevPath(rawUrl: string): boolean {
  const pathname = rawUrl.split('?')[0]
  let decodedPath = pathname
  try {
    decodedPath = decodeURIComponent(pathname)
  } catch {
    return true
  }
  return BLOCKED_DEV_PATH_PATTERNS.some((pattern) => pattern.test(decodedPath))
}

function blockSensitiveRepoFilesPlugin(): Plugin {
  return {
    name: 'curvis-block-sensitive-repo-files',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (isBlockedDevPath(req.url ?? '/')) {
          res.statusCode = 404
          res.setHeader('Content-Type', 'text/plain; charset=utf-8')
          res.end('Not Found')
          return
        }
        next()
      })
    },
  }
}

export default defineConfig({
  plugins: [blockSensitiveRepoFilesPlugin(), react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined
          if (id.includes('html5-qrcode')) return 'vendor-qr-scanner'
          if (id.includes('qrcode')) return 'vendor-qr-gen'
          if (id.includes('convex')) return 'vendor-convex'
          if (id.includes('react-router') || id.includes('react-dom') || id.includes('/react/')) {
            return 'vendor-react'
          }
          if (id.includes('@radix-ui') || id.includes('lucide-react') || id.includes('sonner')) {
            return 'vendor-ui'
          }
          return undefined
        },
      },
    },
  },
  server: {
    fs: {
      strict: true,
      deny: [
        '.env',
        '.env.*',
        '*.{crt,pem}',
        '**/.git/**',
        '**/.agents/**',
        '**/.claude/**',
        '**/*.md',
        '**/docs/**',
        '**/tests/**',
        '**/bun.lock',
        '**/bunfig.toml',
        '**/skills-lock.json',
        '**/vercel.json',
        '**/.oxlintrc.json',
      ],
    },
  },
})
