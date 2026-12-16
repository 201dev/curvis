import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  FileCheck2,
  HelpCircle,
  Lock,
  Scale,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { TouchButton } from '@/components/ui'

const PILLARS = [
  {
    icon: ShieldCheck,
    title: 'Tahan sebelum dimakan',
    description:
      'Setiap kloter makanan melewati gerbang SLHS valid, kunci waktu masak server, batas aman 4 jam (atau 1 jam di atas 32°C), Bank Sampel 2×24 jam, dan SajiCheck 15 detik sebelum disajikan ke siswa.',
  },
  {
    icon: Eye,
    title: 'Transparan dan berimbang',
    description:
      'Publik dapat membandingkan foto menu acuan dapur dengan porsi yang diterima sekolah melalui skor PCI 0–100, sekaligus membaca Hak Jawab resmi dapur SPPG secara sejajar.',
  },
  {
    icon: Lock,
    title: 'Privasi anak dan audit utuh',
    description:
      'Tidak ada nama, NISN, atau wajah siswa yang disimpan. Metadata EXIF foto dihapus langsung di perangkat sebelum diunggah, dan setiap perubahan status tercatat pada rantai audit SHA-256.',
  },
] as const

const WORKFLOW_STEPS = [
  {
    step: '01',
    icon: Building2,
    title: 'Gerbang Dapur SPPG',
    detail:
      'Hanya dapur dengan SLHS berstatus Valid yang dapat menerbitkan Paspor Batch QR, lengkap dengan suhu keluar minimal 60°C dan bukti Bank Sampel 2×24 jam.',
  },
  {
    step: '02',
    icon: ClipboardCheck,
    title: 'SajiCheck 15 Detik di Sekolah',
    detail:
      'PIC Sekolah memindai QR pengiriman, memeriksa 6 indikator keamanan pangan dan 5 komponen porsi Isi Piringku, atau menggunakan Cek Mandiri bila dapur belum memakai QR.',
  },
  {
    step: '03',
    icon: ShieldAlert,
    title: 'Rem Darurat Preventif Lintas Sekolah',
    detail:
      'Anomali dari 1 sekolah memicu penahanan lokal internal tanpa kepanikan. Saat kuorum sekolah penerima terpenuhi atau ada verifikasi ganda klinis, penundaan sementara aktif otomatis ke seluruh sekolah serumpun.',
  },
  {
    step: '04',
    icon: FileCheck2,
    title: 'Pengawasan & Papan Publik',
    detail:
      'Pengawas memantau peta dampak distribusi, menetapkan penarikan resmi atau klarifikasi selesai, dan mengekspor dossier audit tanpa identitas anak.',
  },
] as const

const LEGAL_BASES = [
  {
    code: 'Perbadan BGN No. 4/2026 & SE Kepala BGN No. 16/2026',
    detail: 'Standar pagu porsi (Rp13.000 / Rp15.000), kepatuhan SLHS, serta batas waktu aman konsumsi 4 jam.',
  },
  {
    code: 'Permenkes No. 2/2013 & Permenkes No. 2/2023',
    detail: 'Pelaporan agregat KLB keracunan pangan (Formulir 1), suhu keluar makanan panas ≥60°C, dan Bank Sampel 2×24 jam.',
  },
  {
    code: 'PerBPOM No. 22/2025',
    detail: 'Eskalasi bertahap dari penundaan distribusi sementara menuju Penarikan Resmi Kelas I oleh otoritas pengawas.',
  },
  {
    code: 'UU PDP No. 27/2022 & Putusan MK No. 105 & 115/2024',
    detail: 'Perlindungan data pribadi anak (Zero-Child-PII), pencatatan kode institusi tanpa penamaan individu, serta ruang Hak Jawab terbuka.',
  },
] as const

export function AboutPage() {
  return (
    <main className="site-container py-6 sm:py-10">
      <div className="mx-auto max-w-5xl space-y-8 sm:space-y-10">
        {/* Hero */}
        <section className="portal-panel p-5 sm:p-8">
          <div className="flex flex-col-reverse items-center justify-between gap-6 sm:flex-row">
            <div className="min-w-0 flex-1 space-y-3 text-center sm:text-left">
              <p className="inline-flex items-center gap-1.5 rounded-full bg-curvis-sky-end px-3 py-1 text-xs font-bold text-curvis-blue-deep">
                <ShieldCheck className="size-3.5" aria-hidden="true" />
                <span>Tentang Curvis</span>
              </p>
              <h1 className="portal-title">
                Tahan sebelum dimakan, transparan setiap hari.
              </h1>
              <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
                <strong>Curvis</strong> adalah platform keamanan pangan preventif dan transparansi
                kesesuaian porsi untuk mendampingi pelaksanaan{' '}
                <strong>Program Makan Bergizi Gratis (MBG)</strong>. Curvis tidak hadir sebagai
                portal keluhan pasca-kejadian, melainkan sebagai gerbang pemeriksaan sebelum makanan
                dibagikan ke siswa.
              </p>
              <div className="flex flex-wrap justify-center gap-3 pt-2 sm:justify-start">
                <TouchButton asChild variant="primary">
                  <Link to="/transparansi">
                    <span>Buka Papan Publik</span>
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>
                </TouchButton>
                <TouchButton asChild variant="secondary">
                  <Link to="/faq">
                    <HelpCircle className="size-4" aria-hidden="true" />
                    <span>Baca FAQ</span>
                  </Link>
                </TouchButton>
              </div>
            </div>
            <img
              src="/illustrations/vico-present.svg"
              alt="Maskot Vico memperkenalkan layanan keamanan pangan Curvis"
              width={220}
              height={220}
              className="w-40 shrink-0 sm:w-52"
            />
          </div>
        </section>

        {/* 3 Core Pillars */}
        <section aria-labelledby="pillars-heading" className="space-y-4">
          <h2 id="pillars-heading" className="text-xl font-extrabold tracking-tight text-primary sm:text-2xl">
            Prinsip utama Curvis
          </h2>
          <div className="grid gap-4 md:grid-cols-3">
            {PILLARS.map((item) => (
              <article key={item.title} className="portal-panel flex flex-col gap-3 p-5">
                <span className="grid size-11 place-items-center rounded-xl bg-curvis-sky-end text-curvis-blue-deep">
                  <item.icon className="size-5" aria-hidden="true" />
                </span>
                <h3 className="text-base font-extrabold text-primary">{item.title}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">{item.description}</p>
              </article>
            ))}
          </div>
        </section>

        {/* Closed-loop Workflow */}
        <section aria-labelledby="workflow-heading" className="space-y-4">
          <div>
            <h2 id="workflow-heading" className="text-xl font-extrabold tracking-tight text-primary sm:text-2xl">
              Bagaimana alur kerjanya
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Menghubungkan dapur SPPG, sekolah penerima, pengawas, dan publik dalam satu alur yang
              terukur.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {WORKFLOW_STEPS.map((item) => (
              <article key={item.step} className="portal-panel space-y-2.5 p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="tabular-data rounded-md bg-primary px-2.5 py-0.5 font-mono text-xs font-bold text-primary-foreground">
                    Langkah {item.step}
                  </span>
                  <item.icon className="size-5 text-curvis-blue-deep" aria-hidden="true" />
                </div>
                <h3 className="text-base font-extrabold text-primary">{item.title}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">{item.detail}</p>
              </article>
            ))}
          </div>
        </section>

        {/* Regulatory & Privacy Foundations */}
        <section aria-labelledby="legal-heading" className="portal-panel p-5 sm:p-7">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-safe-bg text-safe">
              <Scale className="size-5" aria-hidden="true" />
            </span>
            <div>
              <h2 id="legal-heading" className="text-lg font-extrabold text-primary sm:text-xl">
                Rujukan standar keamanan pangan dan privasi
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Dirancang selaras dengan ketentuan keamanan pangan, tata kelola publik, dan
                perlindungan data di Indonesia.
              </p>
            </div>
          </div>

          <ul className="mt-5 grid gap-3 sm:grid-cols-2">
            {LEGAL_BASES.map((item) => (
              <li
                key={item.code}
                className="flex items-start gap-2.5 rounded-xl border border-border bg-background p-3.5 text-sm"
              >
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-safe" aria-hidden="true" />
                <div>
                  <p className="font-bold text-primary">{item.code}</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{item.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  )
}
