import { BrowserRouter, Link, Route, Routes, useLocation, useParams } from 'react-router-dom'
import {
  AlertTriangle,
  ClipboardCheck,
  KeyRound,
  LogOut,
  ShieldCheck,
  Utensils,
} from 'lucide-react'
import { formatRoleLabel, useAuth } from '@/app/authContext'
import { BGN_BUDGET_TIERS } from '@/lib/haccp'
import { computeRequiredQuorum } from '@/lib/quorum'
import { cn, formatIdr } from '@/lib/utils'
import { CommandCenterPage } from '@/pages/CommandCenterPage'
import { KitchenPortalPage } from '@/pages/KitchenPortalPage'
import { LoginPage } from '@/pages/LoginPage'
import { PublicTransparencyPage } from '@/pages/PublicTransparencyPage'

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

function TopBar() {
  const { pathname } = useLocation()
  const { user, logout } = useAuth()

  const navItems = [
    { to: '/transparansi', label: 'Publik' },
    { to: '/dapur', label: 'Dapur SPPG' },
    { to: '/sekolah', label: 'Sekolah' },
    { to: '/pengawas', label: 'Pengawas' },
  ] as const

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur">
      <div className="site-container flex min-h-16 flex-wrap items-center justify-between gap-2 py-2">
        <Link
          to="/"
          className="flex items-center gap-2 font-semibold tracking-tight text-primary"
        >
          <img src="/favicon.svg" alt="" className="h-8 w-8 rounded-lg" />
          <span className="text-lg">Curvis</span>
          <span className="hidden rounded-full border border-border bg-secondary px-2.5 py-0.5 text-xs font-medium text-muted-foreground md:inline-block">
            Pengawasan Pangan MBG
          </span>
        </Link>

        <nav aria-label="Navigasi utama" className="flex flex-wrap items-center gap-1 text-sm">
          {navItems.map((item) => {
            const active = pathname === item.to
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  'inline-flex min-h-10 items-center rounded-lg px-2.5 text-xs font-medium transition sm:px-3 sm:text-sm',
                  active
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
                )}
              >
                {item.label}
              </Link>
            )
          })}

          {user ? (
            <div className="ml-1 flex items-center gap-1.5 rounded-xl border border-border bg-secondary px-2.5 py-1">
              <span className="tabular-data hidden text-xs font-semibold text-primary sm:inline">
                {user.entityCode}
              </span>
              <span className="hidden text-[11px] text-muted-foreground lg:inline">
                ({formatRoleLabel(user.role)})
              </span>
              <button
                type="button"
                aria-label="Keluar dari sesi"
                onClick={() => void logout()}
                className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-card px-2 text-xs font-semibold text-foreground hover:bg-background"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Keluar</span>
              </button>
            </div>
          ) : (
            <Link
              to="/masuk"
              className="ml-1 inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-primary bg-card px-3 text-xs font-semibold text-primary hover:bg-secondary sm:text-sm"
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>Masuk</span>
            </Link>
          )}
        </nav>
      </div>
    </header>
  )
}

function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-border bg-card">
      <div className="site-container py-4 text-xs text-muted-foreground">
        <p>
          © 2026 Curvis · Platform Pengawasan Keamanan Pangan &amp; Transparansi Porsi MBG Wilayah
          Kota &amp; Kab. Semarang. Data entitas yang ditampilkan merupakan data simulasi.
        </p>
      </div>
    </footer>
  )
}

function LandingShell() {
  return (
    <main className="site-container py-8 sm:py-12">
      <section className="rounded-2xl border border-border bg-card p-6 sm:p-10">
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
          <Link
            to="/transparansi"
            className="inline-flex min-h-11 items-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground hover:opacity-95"
          >
            Buka Papan Transparansi
          </Link>
          <Link
            to="/masuk"
            className="inline-flex min-h-11 items-center rounded-xl border border-border bg-secondary px-5 text-sm font-semibold text-primary hover:bg-background"
          >
            Masuk Portal Operasional
          </Link>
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
      </section>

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

function SchoolWorkspacePage() {
  const { user } = useAuth()
  return (
    <main className="site-container py-10">
      <div className="mx-auto max-w-3xl rounded-2xl border border-border bg-card p-6 sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-widest text-safe">
          Layanan Sekolah &amp; UKS
        </p>
        <h1 className="mt-1.5 text-2xl font-bold text-primary">
          Pemeriksaan Penerimaan Makanan Sekolah (SajiCheck)
        </h1>
        {user?.role === 'school_pic' ? (
          <div className="mt-4 rounded-xl border border-safe-border bg-safe-bg px-4 py-3.5 text-sm text-safe">
            <p className="font-semibold">
              Akun terverifikasi: {user.schoolName ?? user.entityCode}
            </p>
            <p className="tabular-data mt-0.5 text-xs">NPSN {user.entityCode}</p>
          </div>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">
            Masuk dengan akun PIC Sekolah (pilih satuan pendidikan dan PIN) untuk melakukan
            pemeriksaan penerimaan makanan dan memantau notifikasi penundaan distribusi.
          </p>
        )}
        <div className="mt-6 flex flex-wrap gap-3">
          {user?.role !== 'school_pic' && (
            <Link
              to="/masuk?tab=school"
              className="inline-flex min-h-11 items-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground"
            >
              Masuk PIC Sekolah
            </Link>
          )}
          <Link
            to="/transparansi"
            className="inline-flex min-h-11 items-center rounded-xl border border-border bg-secondary px-4 text-sm font-semibold text-primary"
          >
            Lihat Status SPPG Wilayah
          </Link>
        </div>
      </div>
    </main>
  )
}

function BatchScanPage() {
  const { qrToken } = useParams()
  return (
    <main className="site-container py-10">
      <div className="mx-auto max-w-3xl rounded-2xl border border-border bg-card p-8">
        <p className="text-xs font-semibold uppercase tracking-widest text-safe">
          Verifikasi Paspor Pengiriman
        </p>
        <h1 className="mt-1.5 text-2xl font-bold text-primary">
          Kode Pengiriman <span className="tabular-data">{qrToken ?? '-'}</span>
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Silakan masuk menggunakan akun PIC Sekolah penerima untuk mencatat hasil pemeriksaan
          penerimaan makanan.
        </p>
        <Link
          to="/masuk?tab=school"
          className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground"
        >
          Masuk sebagai PIC Sekolah
        </Link>
      </div>
    </main>
  )
}

function NotFoundPage() {
  return (
    <main className="site-container py-14">
      <div className="mx-auto max-w-xl rounded-2xl border border-border bg-card p-8 text-center">
        <p className="tabular-data text-xs font-semibold uppercase tracking-widest text-muted-foreground">
          404 · Halaman Tidak Ditemukan
        </p>
        <h1 className="mt-2 text-2xl font-bold text-primary">
          Tautan yang Anda buka tidak tersedia
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Periksa kembali alamat halaman atau kembali ke beranda layanan Curvis.
        </p>
        <Link
          to="/"
          className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground"
        >
          Kembali ke Beranda
        </Link>
      </div>
    </main>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <div className="flex min-h-svh flex-col bg-background text-foreground">
        <TopBar />
        <div className="flex-1">
          <Routes>
            <Route path="/" element={<LandingShell />} />
            <Route path="/masuk" element={<LoginPage />} />
            <Route path="/transparansi" element={<PublicTransparencyPage />} />
            <Route path="/dapur" element={<KitchenPortalPage />} />
            <Route path="/sekolah" element={<SchoolWorkspacePage />} />
            <Route path="/scan/:qrToken" element={<BatchScanPage />} />
            <Route path="/pengawas" element={<CommandCenterPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </div>
        <SiteFooter />
      </div>
    </BrowserRouter>
  )
}
