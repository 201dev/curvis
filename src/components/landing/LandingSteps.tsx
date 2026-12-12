import { useId, type ReactNode } from 'react'
import { useRevealOnScroll, useScrollProgress } from '@/components/landing/useScrollMotion'
import { cn } from '@/lib/utils'

interface StepItemProps {
  id: string
  title: string
  description: string
  mediaSide: 'left' | 'right'
  artwork: ReactNode
}

function StepItem({ id, title, description, mediaSide, artwork }: StepItemProps) {
  const isMediaRight = mediaSide === 'right'
  const { ref, revealed } = useRevealOnScroll<HTMLElement>()

  return (
    <section
      ref={ref}
      data-revealed={revealed ? 'true' : 'false'}
      aria-labelledby={id}
      className="grid items-center gap-8 py-8 lg:grid-cols-2 lg:gap-12 lg:py-4"
    >
      <div
        className={cn(
          'curvis-reveal-mascot flex justify-center',
          isMediaRight ? 'order-1 lg:order-2' : 'order-1',
        )}
      >
        {artwork}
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

function StepConnector({ src, width, height, maskPath }: StepConnectorProps) {
  const maskId = useId()
  const { ref, progress } = useScrollProgress<HTMLDivElement>()
  const dashOffset = 1.04 - progress * 1.04

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none hidden select-none justify-center py-2 lg:flex"
    >
      <svg
        viewBox={`0 0 ${width} ${height}`}
        width={width}
        height={height}
        className="block h-auto w-[56%] max-w-[38.5rem] overflow-visible"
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
    </div>
  )
}

function StepLockArt() {
  return (
    <div className="relative aspect-[289/292] w-full max-w-[16rem] sm:max-w-[18.0625rem]">
      <img
        src="/illustrations/step-lock-backdrop.svg"
        width={289}
        height={292}
        alt=""
        aria-hidden="true"
        className="block h-auto w-full"
        loading="lazy"
      />
      <img
        src="/illustrations/step-lock-vico.svg"
        width={224}
        height={244}
        alt="Vico membawa gembok emas sebagai pengunci jam selesai masak dan sertifikat SLHS"
        className="absolute left-[10%] top-[12.6%] block h-auto w-[77.5%] -scale-x-100"
        loading="lazy"
      />
    </div>
  )
}

function StepSajiCheckArt() {
  return (
    <div className="relative aspect-[316/292] w-full max-w-[17.5rem] sm:max-w-[19.75rem]">
      <img
        src="/illustrations/step-sajicheck-backdrop.svg"
        width={289}
        height={292}
        alt=""
        aria-hidden="true"
        className="absolute left-[8.55%] top-[0.06%] block h-auto w-[91.43%]"
        loading="lazy"
      />
      <img
        src="/illustrations/step-sajicheck-vico.svg"
        width={241}
        height={252}
        alt="Vico berkacamata memegang papan cek inspeksi 15 detik di sekolah"
        className="absolute left-[16.12%] top-[8.22%] block h-auto w-[76.29%]"
        loading="lazy"
      />
      <div className="curvis-anim-glasses pointer-events-none absolute inset-0">
        <img
          src="/illustrations/step-sajicheck-glasses-bridge.svg"
          width={7}
          height={8}
          alt=""
          aria-hidden="true"
          className="absolute left-[25.33%] top-[34.15%] block h-auto w-[2.14%]"
          loading="lazy"
        />
        <img
          src="/illustrations/step-sajicheck-glasses-frame.svg"
          width={129}
          height={59}
          alt=""
          aria-hidden="true"
          className="absolute left-[23.92%] top-[24.04%] block h-auto w-[40.68%]"
          loading="lazy"
        />
        <img
          src="/illustrations/step-sajicheck-glasses-glare-right.svg"
          width={48}
          height={40}
          alt=""
          aria-hidden="true"
          className="curvis-anim-glare absolute left-[46.53%] top-[25.33%] block h-auto w-[15.32%]"
          loading="lazy"
        />
        <img
          src="/illustrations/step-sajicheck-glasses-glare-left.svg"
          width={45}
          height={39}
          alt=""
          aria-hidden="true"
          className="curvis-anim-glare absolute left-[26.15%] top-[29.61%] block h-auto w-[14.18%]"
          loading="lazy"
        />
      </div>
      <img
        src="/illustrations/step-sajicheck-check.svg"
        width={58}
        height={58}
        alt=""
        aria-hidden="true"
        className="curvis-anim-check-badge absolute left-[0.02%] top-[14.45%] block h-auto w-[18.33%]"
        loading="lazy"
      />
    </div>
  )
}

function StepHoldArt() {
  return (
    <div className="relative aspect-[392/295] w-full max-w-[20.5rem] sm:max-w-[24.5rem]">
      <img
        src="/illustrations/step-hold-backdrop.svg"
        width={392}
        height={295}
        alt=""
        aria-hidden="true"
        className="block h-auto w-full"
        loading="lazy"
      />
      <img
        src="/illustrations/step-hold-button-base.svg"
        width={136}
        height={93}
        alt=""
        aria-hidden="true"
        className="absolute left-[57.4%] top-[61.83%] block h-auto w-[34.69%]"
        loading="lazy"
      />
      <img
        src="/illustrations/step-hold-button-cap.svg"
        width={136}
        height={93}
        alt=""
        aria-hidden="true"
        className="curvis-anim-stop-cap absolute left-[57.4%] top-[61.83%] block h-auto w-[34.69%]"
        loading="lazy"
      />
      <img
        src="/illustrations/step-hold-hand.svg"
        width={74}
        height={66}
        alt=""
        aria-hidden="true"
        className="curvis-anim-stop-hand absolute left-[50.97%] top-[41.09%] block h-auto w-[18.88%]"
        loading="lazy"
      />
      <img
        src="/illustrations/step-hold-vico.svg"
        width={221}
        height={243}
        alt="Vico menekan tombol STOP merah untuk menahan distribusi serentak kurang dari 2 detik"
        className="curvis-anim-stop-vico absolute left-[7.91%] top-[12.2%] block h-auto w-[56.27%]"
        loading="lazy"
      />
    </div>
  )
}

function StepPublicArt() {
  return (
    <div className="relative aspect-[308/292] w-full max-w-[17rem] sm:max-w-[19.25rem]">
      <img
        src="/illustrations/step-public-backdrop.svg"
        width={308}
        height={292}
        alt=""
        aria-hidden="true"
        className="block h-auto w-full"
        loading="lazy"
      />
      <img
        src="/illustrations/step-public-vico.svg"
        width={270}
        height={258}
        alt="Vico memegang ponsel dengan centang hijau dan mengacungkan jempol untuk transparansi publik"
        className="absolute left-[5.19%] top-[8.23%] block h-auto w-[87.81%]"
        loading="lazy"
      />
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
    artwork: <StepLockArt />,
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
    artwork: <StepSajiCheckArt />,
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
    artwork: <StepHoldArt />,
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
    artwork: <StepPublicArt />,
    connector: null,
  },
] as const

export function LandingSteps() {
  return (
    <div className="landing-container pt-4 pb-12 lg:pt-8 lg:pb-20">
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
              />
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
