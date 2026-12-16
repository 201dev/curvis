import { Component, StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { AppProviders } from '@/app/providers'

const CHUNK_RELOAD_KEY = 'curvis_chunk_reload_v1'

async function resetCachesAndReload() {
  try {
    if ('caches' in window) {
      const keys = await window.caches.keys()
      await Promise.all(keys.map((key) => window.caches.delete(key)))
    }
  } catch {
    // Ignore cache cleanup errors in restricted browsing modes.
  }
  window.location.reload()
}

// Recover automatically once when a cached tab requests an outdated JS chunk after a new deploy.
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault()
  try {
    if (window.sessionStorage.getItem(CHUNK_RELOAD_KEY) === '1') return
    window.sessionStorage.setItem(CHUNK_RELOAD_KEY, '1')
  } catch {
    // Proceed with reload even if sessionStorage is unavailable.
  }
  void resetCachesAndReload()
})

class RootErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch() {
    // Captured cleanly by fallback UI without leaking technical stack traces.
  }

  render() {
    if (this.state.hasError) {
      return (
        <main
          style={{
            minHeight: '100svh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px',
            backgroundColor: '#faf9f6',
            color: '#152942',
            fontFamily: 'system-ui, -apple-system, sans-serif',
          }}
        >
          <div
            style={{
              maxWidth: '460px',
              width: '100%',
              backgroundColor: '#ffffff',
              border: '1px solid #dfe3e8',
              borderRadius: '16px',
              padding: '28px',
              textAlign: 'center',
            }}
          >
            <h1 style={{ fontSize: '20px', fontWeight: 700, margin: 0 }}>
              Halaman Belum Dapat Dimuat
            </h1>
            <p style={{ fontSize: '14px', lineHeight: 1.6, color: '#475569', marginTop: '10px' }}>
              Terjadi kendala saat membuka aplikasi pada peramban ini. Muat ulang halaman untuk
              menyegarkan data terbaru.
            </p>
            <button
              type="button"
              onClick={() => void resetCachesAndReload()}
              style={{
                marginTop: '20px',
                minHeight: '44px',
                padding: '10px 20px',
                borderRadius: '12px',
                border: 'none',
                backgroundColor: '#56abf4',
                color: '#ffffff',
                fontSize: '14px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Muat Ulang Halaman
            </button>
          </div>
        </main>
      )
    }
    return this.props.children
  }
}

const root = document.getElementById('root')
if (!root) throw new Error('Elemen root aplikasi Curvis tidak ditemukan.')

document.documentElement.lang = 'id'

try {
  window.sessionStorage.removeItem(CHUNK_RELOAD_KEY)
} catch {
  // Ignore storage restrictions.
}

createRoot(root).render(
  <StrictMode>
    <RootErrorBoundary>
      <AppProviders>
        <App />
      </AppProviders>
    </RootErrorBoundary>
  </StrictMode>,
)

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => {})
  })
}
