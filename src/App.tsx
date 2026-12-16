import { Component, lazy, Suspense, type ErrorInfo, type ReactNode } from 'react'
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from '@/app/authContext'
import { AppShell } from '@/components/AppShell'
import { EditorialCard } from '@/components/ui/EditorialCard'
import { SkeletonCard } from '@/components/ui/EmptyState'
import { LandingPage } from '@/pages/LandingPage'

const AboutPage = lazy(() =>
  import('@/pages/AboutPage').then((m) => ({ default: m.AboutPage })),
)
const BatchScanPage = lazy(() =>
  import('@/pages/BatchScanPage').then((m) => ({ default: m.BatchScanPage })),
)
const CommandCenterPage = lazy(() =>
  import('@/pages/CommandCenterPage').then((m) => ({ default: m.CommandCenterPage })),
)
const FaqPage = lazy(() =>
  import('@/pages/FaqPage').then((m) => ({ default: m.FaqPage })),
)
const KitchenPortalPage = lazy(() =>
  import('@/pages/KitchenPortalPage').then((m) => ({ default: m.KitchenPortalPage })),
)
const LoginPage = lazy(() =>
  import('@/pages/LoginPage').then((m) => ({ default: m.LoginPage })),
)
const PublicTransparencyPage = lazy(() =>
  import('@/pages/PublicTransparencyPage').then((m) => ({ default: m.PublicTransparencyPage })),
)
const SchoolScannerPage = lazy(() =>
  import('@/pages/SchoolScannerPage').then((m) => ({ default: m.SchoolScannerPage })),
)

function RouteFallback() {
  return (
    <main className="site-container py-8">
      <div className="mx-auto max-w-4xl space-y-4">
        <SkeletonCard lines={4} />
        <SkeletonCard lines={3} />
      </div>
    </main>
  )
}

function NotFoundPage() {
  return (
    <main className="site-container py-14">
      <EditorialCard className="portal-panel mx-auto max-w-xl p-8 text-center">
        <img src="/illustrations/vico-think.svg" alt="" className="mx-auto mb-6 h-40 w-auto" />
        <p className="tabular-data text-xs font-bold text-curvis-blue-deep">
          404 · Halaman Tidak Ditemukan
        </p>
        <h1 className="mt-2 text-2xl font-bold text-primary">
          Tautan yang Anda buka tidak tersedia
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Periksa kembali alamat halaman atau kembali ke beranda layanan Curvis.
        </p>
        <div className="mt-6 flex justify-center">
          <Link to="/" className="btn-tactile-primary min-h-12 px-5 text-sm">
            Kembali ke Beranda
          </Link>
        </div>
      </EditorialCard>
    </main>
  )
}

function RequireConvexRoute({ children }: { children: ReactNode }) {
  const { isConvexReady } = useAuth()
  if (!isConvexReady) {
    return (
      <main className="site-container py-14">
        <EditorialCard className="portal-panel mx-auto max-w-xl p-8 text-center">
          <h1 className="text-xl font-bold text-primary">Layanan Data Belum Terhubung</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Halaman ini memerlukan sambungan layanan data aktif untuk menampilkan informasi dapur,
            pemeriksaan sekolah, dan riwayat audit secara langsung.
          </p>
          <div className="mt-6 flex justify-center">
            <Link to="/" className="btn-tactile-primary min-h-12 px-5 text-sm">
              Kembali ke Beranda
            </Link>
          </div>
        </EditorialCard>
      </main>
    )
  }
  return <>{children}</>
}

interface ErrorBoundaryState {
  hasError: boolean
}

class RouteErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true }
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Error captured cleanly by UI fallback without leaking raw stack traces.
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="site-container py-14">
          <EditorialCard className="portal-panel mx-auto max-w-xl p-8 text-center">
            <h1 className="text-xl font-bold text-primary">
              Halaman Tidak Dapat Dimuat Saat Ini
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Terjadi kendala sementara saat menyambungkan data layanan. Muat ulang halaman atau
              kembali ke beranda.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="btn-tactile-primary min-h-12 px-5 text-sm"
              >
                Muat Ulang
              </button>
              <Link
                to="/"
                onClick={() => this.setState({ hasError: false })}
                className="btn-tactile-secondary min-h-12 px-5 text-sm"
              >
                Kembali ke Beranda
              </Link>
            </div>
          </EditorialCard>
        </main>
      )
    }
    return this.props.children
  }
}

export default function App() {
  return (
    <BrowserRouter>
      <AppShell>
        <RouteErrorBoundary>
          <Suspense fallback={<RouteFallback />}>
            <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/tentang" element={<AboutPage />} />
            <Route path="/about" element={<Navigate to="/tentang" replace />} />
            <Route path="/faq" element={<FaqPage />} />
            <Route
              path="/masuk"
              element={
                <RequireConvexRoute>
                  <LoginPage />
                </RequireConvexRoute>
              }
            />
            <Route
              path="/transparansi"
              element={
                <RequireConvexRoute>
                  <PublicTransparencyPage />
                </RequireConvexRoute>
              }
            />
            <Route
              path="/dapur"
              element={
                <RequireConvexRoute>
                  <KitchenPortalPage />
                </RequireConvexRoute>
              }
            />
            <Route path="/sppg/*" element={<Navigate to="/dapur" replace />} />
            <Route
              path="/sekolah"
              element={
                <RequireConvexRoute>
                  <SchoolScannerPage />
                </RequireConvexRoute>
              }
            />
            <Route path="/scan" element={<Navigate to="/sekolah" replace />} />
            <Route
              path="/scan/:qrToken"
              element={
                <RequireConvexRoute>
                  <BatchScanPage />
                </RequireConvexRoute>
              }
            />
            <Route
              path="/pengawas"
              element={
                <RequireConvexRoute>
                  <CommandCenterPage />
                </RequireConvexRoute>
              }
            />
            <Route path="/regulator/*" element={<Navigate to="/pengawas" replace />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </RouteErrorBoundary>
      </AppShell>
    </BrowserRouter>
  )
}
