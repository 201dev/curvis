import { lazy, Suspense, useState } from 'react'
import { useQuery } from 'convex/react'
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom'
import { AlertTriangle, ClipboardCheck, ShieldCheck, Utensils } from 'lucide-react'
import { api } from '../convex/_generated/api'
import { useAuth } from '@/app/authContext'
import { AppShell } from '@/components/AppShell'
import { EditorialCard, SkeletonCard, TouchButton } from '@/components/ui'
import { BGN_BUDGET_TIERS } from '@/lib/haccp'
import { computeRequiredQuorum } from '@/lib/quorum'
import { getEffectiveSlhsStatus } from '@/lib/slhs'
import { formatIdr } from '@/lib/utils'

const BatchScanPage = lazy(() =>
  import('@/pages/BatchScanPage').then((m) => ({ default: m.BatchScanPage })),
)
const CommandCenterPage = lazy(() =>
  import('@/pages/CommandCenterPage').then((m) => ({ default: m.CommandCenterPage })),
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

const ROLE_ROUTES = [
  {
    to: '/transparansi',
    title: 'Papan Transparansi Publik',
    tag: 'Akses Terbuka',
    desc: 'Pantau status SLHS dapur SPPG Semarang, kelengkapan IKL 5 indikator, dan keterbukaan layanan.',
    icon: ShieldCheck,
  },
  {
    to: '/dapur',
    title: 'Portal Dapur SPPG',
    tag: 'Operator SPPG',
    desc: 'Verifikasi kepatuhan SLHS harian, kesiapan dapur, dan penerbitan Batch Passport QR.',
    icon: Utensils,
  },
  {
    to: '/sekolah',
    title: 'Layanan Sekolah & UKS',
    tag: 'PIC Sekolah',
    desc: 'Pemeriksaan penerimaan makanan 15 detik, kesesuaian komponen porsi, dan peringatan cepat.',
    icon: ClipboardCheck,
  },
  {
    to: '/pengawas',
    title: 'Pusat Pengawasan',
    tag: 'BGN · Dinkes · BPOM',
    desc: 'Registri SPPG & inspeksi IKL, pembaruan status SLHS real-time, dan rekam jejak audit SHA-256.',
    icon: AlertTriangle,
  },
] as const

function LandingShell() {
  const { isConvexReady, isSandbox } = useAuth()
  const [nowMs] = useState(() => Date.now())

  const kitchens = useQuery(
    api.kitchens.listKitchens,
    isConvexReady ? { isSandbox } : 'skip',
  )
  const batches = useQuery(
    api.killswitch.listBlastRadiusFeed,
    isConvexReady ? { isSandbox } : 'skip',
  )

  const totalKitchens = kitchens?.length ?? 0
  const validKitchens =
    kitchens?.filter(
      (k) => getEffectiveSlhsStatus(k.slhsStatus, k.slhsExpiresAt, nowMs) === 'VALID',
    ).length ?? 0
  const totalSchools =
    kitchens?.reduce((sum, k) => sum + k.assignedSchoolCount, 0) ?? 0
  const monitoredBatches = batches?.length ?? 0
  const activeAlerts =
    batches?.filter(
      (b) =>
        b.status === 'LOCAL_HOLD' ||
        b.status === 'PRECAUTIONARY_HOLD' ||
        b.status === 'AUTO_HOLD_EXPIRED' ||
        b.status === 'OFFICIAL_RECALL_CLASS_I',
    ).length ?? 0

  return (
    <main className="site-container py-8 sm:py-12">
      <EditorialCard className="p-6 sm:p-10">
        <p className="text-xs font-semibold uppercase tracking-widest text-safe">
          Tata Kelola Preventif Keamanan Pangan · MBG
        </p>
        <h1 className="mt-2 max-w-3xl text-3xl font-bold tracking-tight text-primary sm:text-4xl">
          Tahan Sebelum Dimakan. Kawal Keamanan Pangan &amp; Transparansi Porsi MBG secara Real-Time.
        </h1>
        <p className="mt-4 max-w-2xl text-base text-muted-foreground">
          Curvis menghubungkan verifikasi sertifikat SLHS dapur SPPG, hitung mundur 4 jam sesuai SE
          Kepala BGN No. 16/2026, pemeriksaan penerimaan di sekolah, serta penundaan distribusi
          preventif lintas sekolah yang tercatat dalam jejak audit SHA-256.
        </p>

        <div className="mt-6 flex flex-wrap gap-3">
          <TouchButton asChild variant="primary">
            <Link to="/transparansi">Buka Papan Transparansi</Link>
          </TouchButton>
          <TouchButton asChild variant="secondary">
            <Link to="/masuk">Masuk Portal Operasional</Link>
          </TouchButton>
        </div>

        <div className="mt-8 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-safe-border bg-safe-bg p-4">
            <p className="text-xs font-medium text-safe">Pagu Bahan Baku Resmi BGN</p>
            <p className="tabular-data mt-1 text-xl font-bold text-primary">
              {formatIdr(BGN_BUDGET_TIERS.SMALL_13K.rawFoodBudgetIdr)} -{' '}
              {formatIdr(BGN_BUDGET_TIERS.LARGE_15K.rawFoodBudgetIdr)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Total Rp13.000 / Rp15.000 per porsi (+operasional &amp; fasilitas)
            </p>
          </div>
          <div className="rounded-xl border border-caution-border bg-caution-bg p-4">
            <p className="text-xs font-medium text-caution">Jendela Aman Konsumsi</p>
            <p className="tabular-data mt-1 text-xl font-bold text-primary">04:00:00</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Maks 4 jam suhu ruang · 1 jam suhu &gt;32°C · keluar dapur ≥60°C
            </p>
          </div>
          <div className="rounded-xl border border-critical-border bg-critical-bg p-4">
            <p className="text-xs font-medium text-critical">Ambang Tahan Lintas Sekolah</p>
            <p className="tabular-data mt-1 text-xl font-bold text-primary">
              {computeRequiredQuorum(6)} dari 6 Sekolah
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Atau verifikasi gejala klinis ≥2 siswa sesuai Permenkes No. 2/2013
            </p>
          </div>
        </div>
      </EditorialCard>

      {isConvexReady && kitchens && (
        <section
          aria-label="Ringkasan pemantauan wilayah Semarang"
          className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4"
        >
          <div className="rounded-xl border border-border bg-card p-4">
            <p className="text-xs font-medium text-muted-foreground">Dapur SPPG Terdata</p>
            <p className="tabular-data mt-1 text-2xl font-bold text-primary">{totalKitchens}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">Kota &amp; Kab. Semarang</p>
          </div>
          <div className="rounded-xl border border-safe-border bg-safe-bg p-4">
            <p className="text-xs font-medium text-safe">SLHS Valid Aktif</p>
            <p className="tabular-data mt-1 text-2xl font-bold text-safe">
              {validKitchens}/{totalKitchens}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">Memenuhi syarat operasi</p>
          </div>
          <div className="rounded-xl border border-border bg-card p-4">
            <p className="text-xs font-medium text-muted-foreground">Sekolah Penerima</p>
            <p className="tabular-data mt-1 text-2xl font-bold text-primary">{totalSchools}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">Terhubung kunci pengiriman</p>
          </div>
          <div
            className={
              activeAlerts > 0
                ? 'rounded-xl border border-critical-border bg-critical-bg p-4'
                : 'rounded-xl border border-border bg-card p-4'
            }
          >
            <p
              className={
                activeAlerts > 0
                  ? 'text-xs font-medium text-critical'
                  : 'text-xs font-medium text-muted-foreground'
              }
            >
              Kloter Terpantau
            </p>
            <p
              className={
                activeAlerts > 0
                  ? 'tabular-data mt-1 text-2xl font-bold text-critical'
                  : 'tabular-data mt-1 text-2xl font-bold text-primary'
              }
            >
              {monitoredBatches}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {activeAlerts > 0
                ? `${activeAlerts} kloter dalam status penundaan`
                : 'Tidak ada penundaan aktif'}
            </p>
          </div>
        </section>
      )}

      <section className="mt-8 grid gap-4 sm:grid-cols-2">
        {ROLE_ROUTES.map(({ to, title, tag, desc, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            className="group rounded-xl border border-border bg-card p-5 transition hover:border-primary/40"
          >
            <div className="flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-secondary text-primary">
                <Icon className="h-5 w-5" />
              </div>
              <span className="rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-muted-foreground">
                {tag}
              </span>
            </div>
            <h2 className="mt-4 text-lg font-semibold text-primary group-hover:underline">
              {title}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">{desc}</p>
          </Link>
        ))}
      </section>
    </main>
  )
}

function NotFoundPage() {
  return (
    <main className="site-container py-14">
      <EditorialCard className="mx-auto max-w-xl p-8 text-center">
        <p className="tabular-data text-xs font-semibold uppercase tracking-widest text-muted-foreground">
          404 · Halaman Tidak Ditemukan
        </p>
        <h1 className="mt-2 text-2xl font-bold text-primary">
          Tautan yang Anda buka tidak tersedia
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Periksa kembali alamat halaman atau kembali ke beranda layanan Curvis.
        </p>
        <div className="mt-6 flex justify-center">
          <TouchButton asChild variant="primary">
            <Link to="/">Kembali ke Beranda</Link>
          </TouchButton>
        </div>
      </EditorialCard>
    </main>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AppShell>
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/" element={<LandingShell />} />
            <Route path="/masuk" element={<LoginPage />} />
            <Route path="/transparansi" element={<PublicTransparencyPage />} />
            <Route path="/dapur" element={<KitchenPortalPage />} />
            <Route path="/sppg/*" element={<Navigate to="/dapur" replace />} />
            <Route path="/sekolah" element={<SchoolScannerPage />} />
            <Route path="/scan" element={<Navigate to="/sekolah" replace />} />
            <Route path="/scan/:qrToken" element={<BatchScanPage />} />
            <Route path="/pengawas" element={<CommandCenterPage />} />
            <Route path="/regulator/*" element={<Navigate to="/pengawas" replace />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
      </AppShell>
    </BrowserRouter>
  )
}
