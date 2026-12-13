import { Link } from 'react-router-dom'
import { useNearViewport, useRevealOnScroll } from '@/components/landing/useScrollMotion'

export function LandingCta() {
  const { ref, revealed } = useRevealOnScroll<HTMLDivElement>()
  const { ref: sceneRef, near: sceneNear } = useNearViewport<HTMLDivElement>('320px 0px')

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

      <div
        ref={sceneRef}
        className="h-[15rem] w-full overflow-hidden bg-curvis-sky-end sm:h-[18rem] md:aspect-[1440/467] md:h-auto"
      >
        {sceneNear && (
          <img
            src="/illustrations/cta-school-scene-1440.webp"
            srcSet="/illustrations/cta-school-scene-800.webp 800w, /illustrations/cta-school-scene-1440.webp 1440w, /illustrations/cta-school-scene.webp 2880w"
            sizes="(max-width: 640px) 800px, (max-width: 1440px) 100vw, 1440px"
            width={1440}
            height={467}
            alt="Pemandangan gedung sekolah, taman bermain, dapur SPPG, dan pantulan air di tepi perairan"
            className="block h-full w-full object-cover object-[24%_center] md:object-center"
            loading="lazy"
            decoding="async"
          />
        )}
      </div>
    </section>
  )
}
