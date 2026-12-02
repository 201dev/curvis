import { BrowserRouter, Link, Route, Routes, useLocation, useParams } from 'react-router-dom'
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  KeyRound,
  LogOut,
  ShieldCheck,
  Utensils,
} from 'lucide-react'
import { formatRoleLabel, useAuth } from '@/app/authContext'
import { convexClient } from '@/lib/convex'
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
    tag: 'F1 & F5 · Zero-Login',
    desc: 'Status SLHS SPPG Semarang real-time, skor IKL 5 indikator, & transparansi publik Zero-PII.',
    icon: ShieldCheck,
  },
  {
    to: '/dapur',
    title: 'Portal Dapur SPPG',
    tag: 'F1-F2 · SLHS Gate',
    desc: 'Gerbang SLHS biner real-time, UI hard-lock otomatis, & verifikasi server HTTP 403.',
    icon: Utensils,
  },
  {
    to: '/sekolah',
    title: 'PWA Sekolah / Guru UKS',
    tag: 'F3-F4 · 15s SajiCheck',
    desc: 'Login NPSN + PIN, scan QR / Mode Cek Mandiri, cek organoleptik 6 poin, & Hold & Inspect.',
    icon: ClipboardCheck,
  },
  {
    to: '/pengawas',
    title: 'Command Center Pengawas',
    tag: 'F1, F4, F6, F7',
    desc: 'Registri SPPG & 5 item IKL, kontrol status SLHS berantai SHA-256, & Judge Sandbox.',
    icon: AlertTriangle,
  },
] as const

function TopBar() {
  const { pathname } = useLocation()
  const { user, logout, isSandbox } = useAuth()

  const navItems = [
    { to: '/transparansi', label: 'Publik' },
    { to: '/dapur', label: 'SPPG' },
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
          <span className="hidden rounded-full border border-border bg-secondary px-2 py-0.5 text-xs font-medium text-muted-foreground md:inline-block">
            {isSandbox ? 'Mode Sandbox' : 'SDG 16 · MBG Governance'}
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

function LandingShell() {
  const isConvexReady = convexClient !== null
  return (
    <main className="site-container py-8 sm:py-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm">
        <div className="flex items-center gap-2">
          <CheckCircle2 className={isConvexReady ? 'h-4 w-4 text-safe' : 'h-4 w-4 text-caution'} />
          <span>
            {isConvexReady
              ? 'Convex backend terhubung — Autentikasi RBAC 4 Peran & Gerbang SLHS Biner aktif real-time.'
              : 'Mode Foundation (VITE_CONVEX_URL belum diisi) - jalankan `bunx convex dev` untuk mengaktifkan Convex.'}
          </span>
        </div>
        <Link
          to="/masuk"
          className="tabular-data inline-flex min-h-9 items-center rounded-md bg-primary px-3 text-xs font-semibold text-primary-foreground"
        >
          Masuk Multi-Peran
        </Link>
      </div>

      <section className="rounded-2xl border border-border bg-card p-6 sm:p-10">
        <p className="text-xs font-semibold uppercase tracking-widest text-safe">
          TECHCOMFEST 2027 · Smart Governance &amp; Public Service
        </p>
        <h1 className="mt-2 max-w-3xl text-3xl font-bold tracking-tight text-primary sm:text-4xl">
          Tahan Sebelum Dimakan. Kawal Keamanan Pangan &amp; Transparansi Porsi MBG secara Real-Time.
        </h1>
        <p className="mt-4 max-w-2xl text-base text-muted-foreground">
          Curvis menutup celah antara dapur SPPG dan ompreng siswa melalui Gerbang SLHS Biner,
          hitung mundur 4 jam SE Kepala BGN No. 16/2026, pemeriksaan 15 detik SajiCheck + PCI
          0-100%, serta Penundaan Distribusi Serentak Lintas Sekolah berantai audit SHA-256.
        </p>

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-safe-border bg-safe-bg p-4">
            <p className="text-xs font-medium text-safe">Pagu Bahan Baku Resmi BGN</p>
            <p className="tabular-data mt-1 text-xl font-bold text-primary">
              {formatIdr(BGN_BUDGET_TIERS.SMALL_13K.rawFoodBudgetIdr)} -{' '}
              {formatIdr(BGN_BUDGET_TIERS.LARGE_15K.rawFoodBudgetIdr)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Total Rp13.000 / Rp15.000 per porsi (+ops &amp; fasilitas)
            </p>
          </div>
          <div className="rounded-xl border border-caution-border bg-caution-bg p-4">
            <p className="text-xs font-medium text-caution">Jendela Aman HACCP</p>
            <p className="tabular-data mt-1 text-xl font-bold text-primary">04:00:00</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Maks 4 jam suhu ruang · 1 jam suhu &gt;32°C · keluar dapur ≥60°C
            </p>
          </div>
          <div className="rounded-xl border border-critical-border bg-critical-bg p-4">
            <p className="text-xs font-medium text-critical">Kuorum Anti-Sabotase (6 Sekolah)</p>
            <p className="tabular-data mt-1 text-xl font-bold text-primary">
              Q(6) = {computeRequiredQuorum(6)} Sekolah
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Atau Clinical Override ≥2 siswa + dual sign-off (Permenkes 2/2013)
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
              <span className="tabular-data rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-muted-foreground">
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

function SchoolWorkspacePlaceholder() {
  const { user } = useAuth()
  return (
    <main className="site-container py-10">
      <div className="rounded-2xl border border-border bg-card p-6 sm:p-8">
        <span className="tabular-data rounded-full bg-secondary px-3 py-1 text-xs font-medium text-muted-foreground">
          Sprint 1 · S1-E5 (F3 Mobile Pre-Check)
        </span>
        <h1 className="mt-3 text-2xl font-bold text-primary">
          PWA Sekolah — 15-Second SajiCheck &amp; PCI
        </h1>
        {user?.role === 'school_pic' ? (
          <p className="mt-2 rounded-xl border border-safe-border bg-safe-bg px-4 py-3 text-sm text-safe">
            Sesi PIC Sekolah terverifikasi: <strong>{user.schoolName ?? user.entityCode}</strong>{' '}
            (<span className="tabular-data">NPSN {user.entityCode}</span>). Scanner QR &amp; form
            SajiCheck 15 detik akan aktif pada Epic S1-E5.
          </p>
        ) : (
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Masuk menggunakan tab <strong>PIC Sekolah (Pilih Sekolah + PIN)</strong> untuk
            mengautentikasi akun sekolah Anda sebelum pemindaian QR batch.
          </p>
        )}
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            to="/masuk?tab=school"
            className="inline-flex min-h-11 items-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground"
          >
            Login PIC Sekolah
          </Link>
          <Link
            to="/"
            className="inline-flex min-h-11 items-center rounded-xl border border-border bg-secondary px-4 text-sm font-semibold text-primary"
          >
            Kembali ke Beranda
          </Link>
        </div>
      </div>
    </main>
  )
}

function BatchScanPlaceholder() {
  const { qrToken } = useParams()
  return (
    <main className="site-container py-10">
      <div className="rounded-2xl border border-border bg-card p-8">
        <span className="tabular-data rounded-full bg-secondary px-3 py-1 text-xs font-medium text-muted-foreground">
          Sprint 1 · S1-E5 Mobile Pre-Check
        </span>
        <h1 className="mt-3 text-2xl font-bold text-primary">
          Batch Passport Scan ({qrToken ?? 'unknown'})
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Lookup QR delivery token &amp; SajiCheck 15 detik akan dihubungkan pada Epic S1-E5.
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

export default function App() {
  return (
    <BrowserRouter>
      <div className="min-h-svh bg-background text-foreground">
        <TopBar />
        <Routes>
          <Route path="/" element={<LandingShell />} />
          <Route path="/masuk" element={<LoginPage />} />
          <Route path="/transparansi" element={<PublicTransparencyPage />} />
          <Route path="/dapur" element={<KitchenPortalPage />} />
          <Route path="/sekolah" element={<SchoolWorkspacePlaceholder />} />
          <Route path="/scan/:qrToken" element={<BatchScanPlaceholder />} />
          <Route path="/pengawas" element={<CommandCenterPage />} />
        </Routes>
      </div>
    </BrowserRouter>
  )
}
