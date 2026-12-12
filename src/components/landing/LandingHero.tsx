import { Link } from 'react-router-dom'

export function LandingHero() {
  return (
    <section
      aria-labelledby="hero-heading"
      className="landing-container pt-10 pb-14 sm:pt-14 sm:pb-16 lg:pt-[5.25rem] lg:pb-[7rem]"
    >
      <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-6">
        <div className="text-center lg:col-span-5 lg:text-left">
          <h1
            id="hero-heading"
            className="curvis-hero-enter text-[length:var(--curvis-text-hero)] font-bold leading-[1.15] tracking-[-0.025em] text-curvis-ink"
          >
            Tahan sebelum
            <br />
            dimakan.
          </h1>

          <p className="curvis-hero-enter curvis-hero-enter-delay-1 mx-auto mt-5 max-w-[23.5rem] text-[length:var(--curvis-text-hero-lead)] leading-[1.58] text-curvis-muted lg:mx-0">
            Kawal batas aman 4 jam dan transparansi porsi MBG dari dapur hingga sekolah.
          </p>

          <div className="curvis-hero-enter curvis-hero-enter-delay-2 mt-9 flex flex-col items-stretch justify-center gap-3.5 sm:flex-row sm:items-center lg:justify-start lg:gap-4">
            <Link
              to="/transparansi"
              className="btn-tactile-primary btn-tactile-sheen h-[3.25rem] px-7 text-base sm:min-w-[13.625rem]"
            >
              Buka Papan Publik
            </Link>
            <Link
              to="/masuk"
              className="btn-tactile-secondary h-[3.25rem] px-6 text-base sm:min-w-[10rem]"
            >
              Masuk Portal
            </Link>
          </div>
        </div>

        <div className="curvis-hero-mascot-enter flex justify-center lg:col-span-7 lg:justify-end">
          <img
            src="/illustrations/hero-otter.svg"
            width={811}
            height={472}
            alt="Maskot Vico dengan kaca pembesar menginspeksi tumpukan ompreng MBG di tepi kolam"
            className="block h-auto w-full max-w-[33rem] lg:max-w-[44rem] xl:max-w-[50.75rem]"
            fetchPriority="high"
          />
        </div>
      </div>
    </section>
  )
}
