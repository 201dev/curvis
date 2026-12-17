import { useState } from 'react'
import { ArrowRight, BookOpen, ChevronDown, HelpCircle, Info } from 'lucide-react'
import { Link } from 'react-router-dom'
import { TouchButton } from '@/components/ui'
import { cn } from '@/lib/utils'

interface WorkflowStep {
  readonly id: string
  readonly title: string
  readonly detail: string
  readonly image: string
  readonly alt: string
  readonly width: number
  readonly height: number
}

const WORKFLOW_STEPS: readonly WorkflowStep[] = [
  {
    id: 'dapur',
    title: 'Dapur menyiapkan paspor',
    detail: 'Dapur dengan SLHS valid mencatat menu, suhu, dan waktu masak di paspor QR.',
    image: '/illustrations/about-step-1-dapur.svg',
    alt: 'Maskot Vico memakai topi koki menyiapkan sajian di dapur SPPG',
    width: 148,
    height: 160,
  },
  {
    id: 'sekolah',
    title: 'Sekolah memeriksa sajian',
    detail: 'Petugas memindai QR, lalu memeriksa kondisi dan porsi makanan lewat SajiCheck.',
    image: '/illustrations/about-step-2-sekolah.svg',
    alt: 'Maskot Vico memeriksa daftar periksa sajian di sekolah',
    width: 148,
    height: 150,
  },
  {
    id: 'tunda',
    title: 'Penyajian ditunda',
    detail: 'Jika ada tanda masalah, sekolah menunda penyajian. Penundaan bisa meluas ke sekolah lain.',
    image: '/illustrations/about-step-3-tunda.svg',
    alt: 'Maskot Vico menekan tombol henti untuk menunda penyajian sementara',
    width: 163,
    height: 150,
  },
  {
    id: 'pengawas',
    title: 'Pengawas meninjau hasil',
    detail: 'Pengawas memutuskan penarikan atau klarifikasi berdasarkan hasil uji sampel.',
    image: '/illustrations/about-step-4-pengawas.svg',
    alt: 'Maskot Vico mengenakan seragam pengawas meninjau hasil uji sampel',
    width: 148,
    height: 155,
  },
]

const HIGHLIGHTS = [
  {
    id: 'janji-vs-saji',
    title: 'Janji vs. Saji',
    description:
      'Warga bisa membandingkan menu dapur dengan porsi yang diterima sekolah, melihat skor PCI, dan membaca hak jawab dapur.',
    image: '/illustrations/about-janji-vs-saji.svg',
    alt: 'Ilustrasi nampan makanan MBG terverifikasi dengan tanda centang hijau',
    width: 126,
    height: 114,
  },
  {
    id: 'privasi-siswa',
    title: 'Privasi siswa',
    description:
      'Curvis mencatat jumlah siswa tanpa menyimpan identitas mereka. Setiap perubahan status tercatat dalam riwayat audit.',
    image: '/illustrations/about-privasi-siswa.svg',
    alt: 'Ilustrasi gembok pelindung privasi data siswa',
    width: 117,
    height: 114,
  },
] as const

const LEGAL_REFERENCES = [
  {
    topic: 'Porsi dan sertifikasi dapur',
    basis: 'Perbadan BGN No. 4/2026 dan SE Kepala BGN No. 16/2026',
  },
  {
    topic: 'Pemeriksaan dan pelaporan',
    basis: 'Permenkes No. 2/2013 dan No. 2/2023',
  },
  {
    topic: 'Penarikan pangan',
    basis: 'PerBPOM No. 22/2025',
  },
  {
    topic: 'Privasi dan hak jawab',
    basis: 'UU PDP No. 27/2022 dan Putusan MK No. 105 dan 115/2024',
  },
] as const

function StepConnectorArrow({ curve }: { curve: 'up' | 'down' }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 110 40"
      fill="none"
      strokeLinecap="round"
      className={cn(
        'pointer-events-none absolute top-20 left-full z-10 ml-2.5 hidden w-[clamp(3.75rem,10.6vw-2.7rem,6.875rem)] -translate-1/2 lg:block',
        curve === 'down' && '-scale-y-100',
      )}
    >
      <path className="about-connector" d="M2 29C36 7 72 7 104 26" stroke="#83b9e8" strokeWidth="2.25" strokeDasharray="6 7" />
      <path d="M94 28L108 29L101 40" transform="translate(0 -1)" stroke="#4f9de4" strokeWidth="2.75" strokeLinejoin="round" />
    </svg>
  )
}

export function AboutPage() {
  const [referencesOpen, setReferencesOpen] = useState(false)

  return (
    <main className="public-board pb-10 md:pb-8">
      <div className="about-hero">
        <img
          src="/illustrations/tentang-hero-landscape.svg"
          alt=""
          width={2880}
          height={356}
          fetchPriority="high"
          className="about-hero-art"
        />
        <div className="landing-container relative pt-6 pb-[12rem] text-center md:pt-12 md:pb-24 md:text-left">
          <p className="inline-flex min-h-8 items-center gap-2 rounded-full bg-white px-3.5 text-xs font-bold text-[#1763ac] md:min-h-9 md:px-4 md:text-sm">
            <Info size={16} aria-hidden="true" />
            <span>Tentang Curvis</span>
          </p>
          <h1 className="about-hero-title mt-3 font-extrabold text-curvis-ink md:mt-4">
            Tahan sebelum dimakan,
            <br />
            <span className="text-[#216fc5]">transparan setiap hari.</span>
          </h1>
          <p className="mx-auto mt-3 max-w-[20.5rem] text-sm leading-relaxed text-[#49627e] md:mx-0 md:mt-4 md:max-w-[27rem] md:text-[1.0625rem] lg:max-w-[35rem]">
            Curvis membantu sekolah memeriksa sajian Program Makan Bergizi Gratis (MBG). Warga bisa
            mencocokkan porsi dengan menu dapur.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5 sm:gap-3 md:mt-6 md:justify-start">
            <TouchButton
              asChild
              variant="primary"
              className="px-4 text-[0.8125rem] sm:px-5 sm:text-sm"
            >
              <Link to="/transparansi">
                <span>Buka Papan Publik</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </TouchButton>
            <TouchButton
              asChild
              variant="secondary"
              className="px-4 text-[0.8125rem] sm:px-5 sm:text-sm"
            >
              <Link to="/faq">
                <HelpCircle className="size-4" aria-hidden="true" />
                <span>Baca FAQ</span>
              </Link>
            </TouchButton>
          </div>
        </div>
      </div>

      <div className="landing-container relative -mt-5 space-y-5 md:-mt-[4.5rem] md:space-y-6">
        <section
          aria-labelledby="workflow-heading"
          className="portal-panel p-5 sm:p-6 md:px-10 md:py-9"
        >
          <h2
            id="workflow-heading"
            className="text-[1.5rem] font-extrabold tracking-tight text-curvis-ink md:text-center md:text-[1.875rem]"
          >
            Cara kerja Curvis
          </h2>

          <ol className="mt-5 lg:mt-8 lg:grid lg:grid-cols-4 lg:gap-5">
            {WORKFLOW_STEPS.map((step, idx) => (
              <li
                key={step.id}
                className="relative grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-4 py-4 not-first:before:absolute not-first:before:top-0 not-first:before:right-0 not-first:before:left-[6.5rem] not-first:before:h-px not-first:before:bg-[#d6e6f5] first:pt-0 last:pb-0 sm:grid-cols-[6.75rem_minmax(0,1fr)] sm:gap-5 sm:not-first:before:left-32 lg:flex lg:before:hidden lg:flex-col lg:items-center lg:gap-0 lg:py-0 lg:text-center"
              >
                <div className="flex items-center justify-center lg:h-[10rem] lg:w-full">
                  <img
                    src={step.image}
                    alt={step.alt}
                    width={step.width}
                    height={step.height}
                    loading="lazy"
                    className="h-auto w-full max-w-[5.5rem] sm:max-w-[6.75rem] lg:max-h-[9.75rem] lg:w-auto lg:max-w-[10.25rem]"
                  />
                </div>
                {idx < WORKFLOW_STEPS.length - 1 && (
                  <StepConnectorArrow curve={idx % 2 === 0 ? 'up' : 'down'} />
                )}
                <div className="min-w-0 lg:mt-4">
                  <h3 className="text-[0.9375rem] font-bold text-curvis-ink sm:text-base lg:text-[1.15rem]">
                    {step.title}
                  </h3>
                  <p className="mt-1.5 text-[0.8125rem] leading-relaxed text-[#49627e] sm:text-sm lg:mx-auto lg:max-w-[15rem]">
                    {step.detail}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section aria-label="Transparansi dan privasi" className="grid gap-5 md:grid-cols-2 md:gap-6">
          {HIGHLIGHTS.map((item) => (
            <article
              key={item.id}
              className="portal-panel grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-4 p-5 sm:grid-cols-[7.75rem_minmax(0,1fr)] sm:gap-6 sm:p-6 md:px-7 md:py-7"
            >
              <img
                src={item.image}
                alt={item.alt}
                width={item.width}
                height={item.height}
                loading="lazy"
                className="h-auto w-full max-w-[5.5rem] sm:max-w-[7.75rem]"
              />
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-curvis-ink sm:text-[1.375rem]">
                  {item.title}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-[#49627e] sm:text-[0.9375rem]">
                  {item.description}
                </p>
              </div>
            </article>
          ))}
        </section>

        <section aria-labelledby="legal-heading" className="portal-panel overflow-hidden">
          <h2 id="legal-heading" className="m-0">
            <button
              type="button"
              aria-expanded={referencesOpen}
              aria-controls="about-references-panel"
              onClick={() => setReferencesOpen((prev) => !prev)}
              className="flex min-h-[3.75rem] w-full cursor-pointer items-center justify-between gap-3 px-5 py-4 text-left transition-colors hover:bg-[#f6fbff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#216fc5] sm:px-7 md:min-h-[4.5rem]"
            >
              <span className="flex items-center gap-3 md:gap-[1.125rem]">
                <BookOpen className="size-5 shrink-0 text-[#216fc5]" aria-hidden="true" />
                <span className="text-[0.9375rem] font-bold text-curvis-ink sm:text-[1.0625rem]">
                  Rujukan keamanan dan privasi
                </span>
              </span>
              <ChevronDown
                className={cn(
                  'size-5 shrink-0 text-[#49627e] transition-transform duration-200 motion-reduce:transition-none',
                  referencesOpen && 'rotate-180',
                )}
                aria-hidden="true"
              />
            </button>
          </h2>

          <div
            id="about-references-panel"
            aria-hidden={!referencesOpen}
            className={cn(
              'grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none',
              referencesOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
            )}
          >
            <div className="overflow-hidden">
              <dl className="divide-y divide-[#e4eff8] border-t border-[#e4eff8] px-5 pb-2 sm:px-7 md:px-5">
                {LEGAL_REFERENCES.map((item) => (
                  <div
                    key={item.topic}
                    className="grid gap-1 py-3.5 md:grid-cols-[17.5rem_minmax(0,1fr)] md:items-baseline md:gap-6 md:pl-[2.875rem]"
                  >
                    <dt className="text-sm font-bold text-curvis-ink">{item.topic}</dt>
                    <dd className="text-sm leading-relaxed text-[#49627e]">{item.basis}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </section>
      </div>
    </main>
  )
}
