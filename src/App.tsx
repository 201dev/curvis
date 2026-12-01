import { BrowserRouter, Link, Route, Routes, useParams } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, ClipboardCheck, ShieldCheck, Utensils } from 'lucide-react'
import { convexClient } from '@/lib/convex'
import { BGN_BUDGET_TIERS } from '@/lib/haccp'
import { computeRequiredQuorum } from '@/lib/quorum'
import { formatIdr } from '@/lib/utils'

const ROLE_ROUTES = [
  {
    to: '/transparansi',
    title: 'Papan Transparansi Publik',
    tag: 'F5 · Zero-Login',
    desc: 'Peta SPPG Semarang, komparator Janji vs. Saji, PCI 0-100%, & Hak Jawab.',
    icon: ShieldCheck,
  },
  {
    to: '/dapur',
    title: 'Portal Dapur SPPG',
    tag: 'F1-F2 · SLHS Gate',
    desc: 'Gerbang SLHS biner, segel Batch Passport server-locked, Nonce & Bank Sampel.',
    icon: Utensils,
  },
  {
    to: '/sekolah',
    title: 'PWA Sekolah / Guru UKS',
    tag: 'F3-F4 · 15s SajiCheck',
    desc: 'Scan QR atau Mode Cek Mandiri, cek organoleptik 6 poin, & layar Hold & Inspect.',
    icon: ClipboardCheck,
  },
  {
    to: '/pengawas',
    title: 'Command Center Pengawas',
    tag: 'F1, F4, F6, F7',
    desc: 'Blast-Radius Graph real-time, toggle SLHS, Verifier SHA-256, & Judge Sandbox.',
    icon: AlertTriangle,
  },
] as const

function TopBar() {
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur">
      <div className="site-container flex h-16 items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-2.5 font-semibold tracking-tight text-primary">
          <img src="/favicon.svg" alt="" className="h-8 w-8 rounded-lg" />
          <span className="text-lg">Curvis</span>
          <span className="hidden rounded-full border border-border bg-secondary px-2 py-0.5 text-xs font-medium text-muted-foreground sm:inline-block">
            SDG 16 · MBG Preventive Governance
          </span>
        </Link>

        <nav className="flex items-center gap-1 text-sm">
          <Link to="/transparansi" className="rounded-lg px-3 py-2 text-muted-foreground hover:bg-secondary hover:text-foreground">
            Publik
          </Link>
          <Link to="/dapur" className="rounded-lg px-3 py-2 text-muted-foreground hover:bg-secondary hover:text-foreground">
            SPPG
          </Link>
          <Link to="/sekolah" className="rounded-lg px-3 py-2 text-muted-foreground hover:bg-secondary hover:text-foreground">
            Sekolah
          </Link>
          <Link to="/pengawas" className="rounded-lg bg-primary px-3 py-2 font-medium text-primary-foreground hover:opacity-95">
            Pengawas
          </Link>
        </nav>
      </div>
    </header>
  )
}

function LandingShell() {
  const isConvexReady = convexClient !== null
  return (
    <main className="site-container py-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm">
        <div className="flex items-center gap-2">
          <CheckCircle2 className={isConvexReady ? 'h-4 w-4 text-safe' : 'h-4 w-4 text-caution'} />
          <span>
            {isConvexReady
              ? 'Convex backend terhubung - siap menjalankan alur real-time Sprint 1.'
              : 'Mode Foundation (VITE_CONVEX_URL belum diisi) - jalankan `bunx convex dev` untuk mengaktifkan Convex.'}
          </span>
        </div>
        <span className="tabular-data rounded-md bg-secondary px-2 py-1 text-xs text-muted-foreground">
          Sprint 1: 1-7 Des · Sprint 2: 8-15 Des
        </span>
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

function RolePlaceholderPage({ title, sprintNote }: { title: string; sprintNote: string }) {
  return (
    <main className="site-container py-10">
      <div className="rounded-2xl border border-border bg-card p-8">
        <span className="tabular-data rounded-full bg-secondary px-3 py-1 text-xs font-medium text-muted-foreground">
          {sprintNote}
        </span>
        <h1 className="mt-3 text-2xl font-bold text-primary">{title}</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Rute fondasi siap diisi pada Sprint aktif. Lihat spesifikasi kontrak query/mutasi di{' '}
          <code>docs/api/CONVEX_API.md</code> dan pembagian tugas di{' '}
          <code>docs/SPRINT_PLAN.md</code>.
        </p>
        <Link
          to="/"
          className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
        >
          Kembali ke Beranda Curvis
        </Link>
      </div>
    </main>
  )
}

function BatchScanPlaceholder() {
  const { qrToken } = useParams()
  return (
    <RolePlaceholderPage
      title={`Batch Passport Scan (${qrToken ?? 'unknown'})`}
      sprintNote="Sprint 1 · F3 Mobile Pre-Check"
    />
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <div className="min-h-svh bg-background text-foreground">
        <TopBar />
        <Routes>
          <Route path="/" element={<LandingShell />} />
          <Route
            path="/transparansi"
            element={
              <RolePlaceholderPage
                title="Papan Transparansi Publik (Janji vs. Saji)"
                sprintNote="Sprint 2 · F5 Zero-Login & Hak Jawab"
              />
            }
          />
          <Route
            path="/dapur"
            element={
              <RolePlaceholderPage
                title="Portal Dapur SPPG & Binary SLHS Gate"
                sprintNote="Sprint 1 · F1-F2 Batch Passport"
              />
            }
          />
          <Route
            path="/sekolah"
            element={
              <RolePlaceholderPage
                title="PWA Sekolah - 15-Second SajiCheck & PCI"
                sprintNote="Sprint 1 · F3-F4 Mobile PWA"
              />
            }
          />
          <Route path="/scan/:qrToken" element={<BatchScanPlaceholder />} />
          <Route
            path="/pengawas"
            element={
              <RolePlaceholderPage
                title="Command Center Pengawas & Judge Sandbox"
                sprintNote="Sprint 1-2 · F1, F4, F6, F7"
              />
            }
          />
        </Routes>
      </div>
    </BrowserRouter>
  )
}
