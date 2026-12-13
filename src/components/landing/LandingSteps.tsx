import { useId } from 'react'
import {
  useMediaQuery,
  useNearViewport,
  useRevealOnScroll,
  useScrollProgress,
} from '@/components/landing/useScrollMotion'
import { cn } from '@/lib/utils'

interface StepArtwork {
  src: string
  width: number
  height: number
  alt: string
  maxWidthClass: string
}

interface StepItemProps {
  id: string
  title: string
  description: string
  mediaSide: 'left' | 'right'
  artwork: StepArtwork
}

function StepItem({ id, title, description, mediaSide, artwork }: StepItemProps) {
  const isMediaRight = mediaSide === 'right'
  const { ref: revealRef, revealed } = useRevealOnScroll<HTMLElement>()
  const { ref: mediaRef, near } = useNearViewport<HTMLDivElement>('240px 0px')

  return (
    <section
      ref={revealRef}
      data-revealed={revealed ? 'true' : 'false'}
      aria-labelledby={id}
      className="grid items-center gap-8 py-6 lg:grid-cols-2 lg:gap-12 lg:py-2"
    >
      <div
        ref={mediaRef}
        className={cn(
          'curvis-reveal-mascot flex justify-center',
          isMediaRight ? 'order-1 lg:order-2' : 'order-1',
        )}
      >
        <div
          className={cn('w-full', artwork.maxWidthClass)}
          style={{ aspectRatio: `${artwork.width} / ${artwork.height}` }}
        >
          {near && (
            <img
              src={artwork.src}
              width={artwork.width}
              height={artwork.height}
              alt={artwork.alt}
              className="block h-full w-full"
              loading="lazy"
              decoding="async"
            />
          )}
        </div>
      </div>

      <div
        className={cn(
          'curvis-reveal-text text-center lg:text-left',
          isMediaRight ? 'order-2 lg:order-1 lg:pr-4' : 'order-2 lg:pl-6',
        )}
      >
        <h2
          id={id}
          className="text-[length:var(--curvis-text-step-title)] font-bold leading-[1.2] tracking-[-0.02em] text-curvis-ink"
        >
          {title}
        </h2>
        <p className="mx-auto mt-3.5 max-w-[26rem] text-[length:var(--curvis-text-step-body)] leading-[1.58] text-curvis-muted lg:mx-0">
          {description}
        </p>
      </div>
    </section>
  )
}

interface StepConnectorProps {
  src: string
  width: number
  height: number
  maskPath: string
}

function StepConnector({
  src,
  width,
  height,
  maskPath,
  isDesktop,
}: StepConnectorProps & { isDesktop: boolean }) {
  const maskId = useId()
  const { ref: nearRef, near } = useNearViewport<HTMLDivElement>('240px 0px')
  const { ref: scrollRef, progress } = useScrollProgress<HTMLDivElement>(isDesktop && near)
  const dashOffset = 1.04 - progress * 1.04

  if (!isDesktop) return null

  return (
    <div
      ref={nearRef}
      aria-hidden="true"
      className="pointer-events-none hidden select-none justify-center py-1 lg:flex"
    >
      <div
        ref={scrollRef}
        className="w-[56%] max-w-[38.5rem]"
        style={{ aspectRatio: `${width} / ${height}` }}
      >
        {near && (
          <svg
            viewBox={`0 0 ${width} ${height}`}
            width={width}
            height={height}
            className="block h-full w-full overflow-visible"
          >
            <defs>
              <mask id={maskId} maskUnits="userSpaceOnUse">
                <path
                  d={maskPath}
                  fill="none"
                  stroke="white"
                  strokeWidth={46}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  pathLength={1}
                  strokeDasharray="1 1.2"
                  strokeDashoffset={dashOffset}
                  strokeOpacity={progress <= 0.005 ? 0 : 1}
                />
              </mask>
            </defs>
            <image
              href={src}
              x={0}
              y={0}
              width={width}
              height={height}
              mask={`url(#${maskId})`}
            />
          </svg>
        )}
      </div>
    </div>
  )
}

const STEPS = [
  {
    id: 'step-slhs-title',
    title: 'Jam masak terkunci.',
    description:
      'Hanya dapur ber-SLHS valid yang bisa menerbitkan QR. Hitung mundur 4 jam berjalan otomatis.',
    mediaSide: 'left' as const,
    artwork: {
      src: '/illustrations/step-lock-scene.svg',
      width: 337,
      height: 340,
      alt: 'Vico membawa gembok emas sebagai pengunci jam selesai masak dan sertifikat SLHS',
      maxWidthClass: 'max-w-[18.5rem] sm:max-w-[21.0625rem]',
    },
    connector: {
      src: '/illustrations/step-connector-1.svg',
      width: 617,
      height: 169,
      maskPath:
        'M 16.0 16.0 L 51.4 54.9 L 113.5 72.7 L 177.6 80.7 L 240.3 84.7 L 304.7 87.5 L 369.1 90.3 L 431.9 94.0 L 496.1 101.0 L 559.1 115.4 L 609.0 150.0 L 614.1 167.4',
    },
  },
  {
    id: 'step-sajicheck-title',
    title: 'Cek 15 detik di sekolah.',
    description:
      'Inspeksi aroma, tekstur, dan kesesuaian 5 komponen porsi sebelum bel makan berbunyi.',
    mediaSide: 'right' as const,
    artwork: {
      src: '/illustrations/step-sajicheck-scene.svg',
      width: 364,
      height: 340,
      alt: 'Vico berkacamata memegang papan cek inspeksi 15 detik di sekolah',
      maxWidthClass: 'max-w-[20rem] sm:max-w-[22.75rem]',
    },
    connector: {
      src: '/illustrations/step-connector-2.svg',
      width: 619,
      height: 159,
      maskPath:
        'M 616.2 1.8 L 581.1 42.6 L 521.5 64.6 L 458.8 75.2 L 397.2 80.4 L 333.8 83.5 L 270.4 85.8 L 208.4 88.3 L 145.1 92.9 L 82.4 102.3 L 25.2 123.8 L 2.9 157.4',
    },
  },
  {
    id: 'step-hold-title',
    title: 'Tahan serentak <2 detik.',
    description:
      'Saat kuorum sekolah melapor anomali, peringatan tunda menyala bersamaan sebelum dikonsumsi.',
    mediaSide: 'left' as const,
    artwork: {
      src: '/illustrations/step-hold-scene.svg',
      width: 440,
      height: 343,
      alt: 'Vico menekan tombol STOP merah untuk menahan distribusi serentak kurang dari 2 detik',
      maxWidthClass: 'max-w-[23rem] sm:max-w-[27.5rem]',
    },
    connector: {
      src: '/illustrations/step-connector-3.svg',
      width: 599,
      height: 163,
      maskPath:
        'M 2.9 1.6 L 36.4 43.0 L 97.6 61.9 L 160.9 70.7 L 223.1 75.2 L 286.9 78.5 L 350.7 81.6 L 412.9 85.7 L 476.4 93.1 L 538.6 108.0 L 582.9 146.1',
    },
  },
  {
    id: 'step-public-title',
    title: 'Terbuka tanpa login.',
    description:
      'Orang tua bisa membandingkan menu acuan dengan porsi riil di peta Semarang, tanpa data anak.',
    mediaSide: 'right' as const,
    artwork: {
      src: '/illustrations/step-public-scene.svg',
      width: 364,
      height: 348,
      alt: 'Vico memegang ponsel dengan centang hijau dan mengacungkan jempol untuk transparansi publik',
      maxWidthClass: 'max-w-[20rem] sm:max-w-[22.75rem]',
    },
    connector: null,
  },
] as const

export function LandingSteps() {
  const isDesktop = useMediaQuery('(min-width: 1024px)')

  return (
    <div className="curvis-below-fold landing-container pt-4 pb-12 lg:pt-8 lg:pb-20">
      <div className="mx-auto max-w-[65rem]">
        {STEPS.map((step) => (
          <div key={step.id}>
            <StepItem
              id={step.id}
              title={step.title}
              description={step.description}
              mediaSide={step.mediaSide}
              artwork={step.artwork}
            />
            {step.connector && (
              <StepConnector
                src={step.connector.src}
                width={step.connector.width}
                height={step.connector.height}
                maskPath={step.connector.maskPath}
                isDesktop={isDesktop}
              />
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
