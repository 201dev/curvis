import { Link } from 'react-router-dom'
import { useRevealOnScroll } from '@/components/landing/useScrollMotion'

export function LandingCta() {
  const { ref, revealed } = useRevealOnScroll<HTMLDivElement>()

  return (
    <section aria-labelledby="closing-cta-heading" className="curvis-below-fold">
      <div className="landing-cta-surface px-4 pt-16 pb-10 text-center sm:px-8 sm:pt-20 sm:pb-12">
        <div
          ref={ref}
          data-revealed={revealed ? 'true' : 'false'}
          className="curvis-reveal-text mx-auto max-w-[33.75rem]"
        >
          <h2
            id="closing-cta-heading"
            className="text-[length:var(--curvis-text-cta-title)] font-bold leading-[1.2] tracking-[-0.02em] text-curvis-ink"
          >
            Siap kawal MBG?
          </h2>
          <p className="mx-auto mt-3.5 max-w-[24.5rem] text-base leading-[1.58] text-curvis-muted">
            Pantau dapur SPPG dan porsi sekolah di Semarang, terbuka untuk semua tanpa perlu akun.
          </p>
          <div className="mt-8 flex justify-center">
            <Link
              to="/transparansi"
              className="btn-tactile-primary btn-tactile-sheen h-[3.125rem] w-full rounded-[var(--curvis-radius-btn-md)] px-7 text-[0.9375rem] sm:w-auto sm:min-w-[15.25rem]"
            >
              Buka Papan Transparansi
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}
