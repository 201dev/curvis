import { useEffect, useState } from 'react'
import { useQuery } from 'convex/react'
import {
  AlertOctagon,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Leaf,
  Lock,
  ShieldBan,
  ShieldCheck,
  Thermometer,
  UtensilsCrossed,
  Wallet,
} from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../../convex/_generated/api'
import { useAuth } from '@/app/authContext'
import { HaccpCountdownGauge } from '@/components/HaccpCountdownGauge'
import { SchoolPrecheckForm } from '@/components/SchoolPrecheckForm'
import { EmptyState, SkeletonCard } from '@/components/ui'
import { evaluateHaccpWindow } from '@/lib/haccp'
import { getEffectiveSlhsStatus, type SlhsStatus } from '@/lib/slhs'
import { cn, formatIdr, formatWib } from '@/lib/utils'

const DECISION_LABELS: Record<string, string> = {
  PASS: 'Lolos & siap disajikan',
  WARN: 'Catatan deviasi porsi',
  ANOMALY: 'Tahan & lapor anomali',
}

const dateOnlyFormatter = new Intl.DateTimeFormat('id-ID', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: 'Asia/Jakarta',
})

function formatWibClock(ms: number) {
  return `${new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Jakarta',
  })
    .format(new Date(ms))
    .replace(':', '.')} WIB`
}

function splitQuantity(text: string): { name: string; qty: string } {
  const match = text.trim().match(/^(.+?)\s+(\d+(?:[.,]\d+)?\s*(?:g|gr|gram|ml|buah|potong|butir|porsi|sdm|ekor))$/i)
  if (!match) return { name: text.trim(), qty: '' }
  return { name: match[1] ?? text.trim(), qty: match[2] ?? '' }
}

export function BatchScanPage() {
  const { qrToken = '' } = useParams()
  const { isConvexReady, sessionToken, user } = useAuth()
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  const lookup = useQuery(
    api.batches.getBatchByQrToken,
    isConvexReady && qrToken
      ? { qrToken, sessionToken: sessionToken ?? undefined }
      : 'skip',
  )

  if (!isConvexReady) {
    return (
      <main className="public-board py-8">
        <div className="landing-container max-w-3xl">
          <EmptyState
            title="Layanan data sedang tidak terhubung"
            description="Muat ulang halaman beberapa saat lagi."
          />
        </div>
      </main>
    )
  }

  if (lookup === undefined) {
    return (
      <main className="public-board py-8">
        <div className="landing-container max-w-4xl space-y-5">
          <SkeletonCard lines={3} />
          <SkeletonCard lines={4} />
        </div>
      </main>
    )
  }

  if (lookup === null) {
    return (
      <main className="public-board py-10">
        <div className="landing-container max-w-2xl">
          <EmptyState
            icon={<ShieldBan className="h-5 w-5 text-critical" />}
            title={`Kode pengiriman ${qrToken || '-'} tidak terdaftar`}
            description="Periksa kembali kode pada kartu paspor atau pilih pengiriman langsung dari portal sekolah."
            action={
              <Link to="/sekolah" className="btn-tactile-primary px-5 text-sm">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Kembali ke Sekolah</span>
              </Link>
            }
          />
        </div>
      </main>
    )
  }

  const { delivery, batch, kitchen, school, existingPrecheck, isAuthorizedRecipient } = lookup
  const haccp = evaluateHaccpWindow({
    cookingFinishedAtMs: batch.cookingFinishedAt,
    holdingMethod: batch.holdingMethod,
    nowMs,
  })
  const isTimeExpired = haccp.zone === 'EXPIRED' || batch.status === 'AUTO_HOLD_EXPIRED'
  const isBatchLocked =
    isTimeExpired ||
    batch.status === 'PRECAUTIONARY_HOLD' ||
    batch.status === 'OFFICIAL_RECALL_CLASS_I'

  const kitchenSlhsStatus = getEffectiveSlhsStatus(
    kitchen.slhsStatus as SlhsStatus,
    kitchen.slhsExpiresAt,
    nowMs,
  )
  const backLink =
    user?.role === 'sppg_operator'
      ? { to: '/dapur', label: 'Kembali ke Dapur' }
      : user?.role === 'regulator_auditor'
        ? { to: '/pengawas', label: 'Kembali ke Pengawasan' }
        : { to: '/sekolah', label: 'Kembali ke Sekolah' }
  const isKitchenOwnerPreview = user?.role === 'sppg_operator' && user.kitchenId === kitchen._id
  const isRegulatorPreview = user?.role === 'regulator_auditor'

  const holdReasonText =
    batch.status === 'OFFICIAL_RECALL_CLASS_I'
      ? 'Penarikan resmi Kelas I aktif untuk batch ini. Tahan semua ompreng dan tunggu petugas verifikasi.'
      : batch.status === 'PRECAUTIONARY_HOLD'
        ? 'Penundaan distribusi sementara aktif di lintas sekolah. Tahan semua ompreng hingga verifikasi selesai.'
        : 'Batas konsumsi sudah terlewati. Tahan semua ompreng hingga verifikasi selesai.'

  const menuRows = [
    {
      label: batch.plannedComponents.stapleCarb,
      icon: '/illustrations/food-staple-carb.svg',
      tileClass: 'bg-[#eef7ff]',
    },
    {
      label: batch.plannedComponents.animalProtein,
      icon: '/illustrations/food-animal-protein.svg',
      tileClass: 'bg-[#fff4ee]',
    },
    {
      label: batch.plannedComponents.plantProtein,
      icon: '/illustrations/food-plant-protein.svg',
      tileClass: 'bg-[#fff8e8]',
    },
    {
      label: batch.plannedComponents.vegetable,
      icon: '/illustrations/food-vegetable.svg',
      tileClass: 'bg-[#eef9f0]',
    },
    {
      label: batch.plannedComponents.freshFruit,
      icon: '/illustrations/food-fruit.svg',
      tileClass: 'bg-[#fff8e6]',
    },
  ]

  return (
    <main className="public-board pb-10 md:pb-8">
      {/* Scenic Sky Hero */}
      <div className="portal-scenic-hero">
        <img
          src={
            isBatchLocked
              ? '/illustrations/paspor-hold-hero-landscape.svg'
              : '/illustrations/sekolah-hero-landscape.svg'
          }
          alt=""
          width={2880}
          height={296}
          fetchPriority="high"
          className="portal-scenic-hero-art"
        />
        <div className="landing-container relative pt-6 pb-14 md:pt-10 md:pb-16">
          <Link
            to={backLink.to}
            className="inline-flex min-h-10 items-center gap-2 rounded-full border border-[#d6e6f5] bg-white px-4 text-xs font-extrabold text-[#216fc5] shadow-[0_2px_0_rgba(21,41,66,0.05)] transition-colors hover:bg-[#f5faff] sm:text-sm"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{backLink.label}</span>
          </Link>

          <h1 className="mt-3 text-[clamp(1.75rem,5.5vw,3.125rem)] leading-[1.1] font-extrabold tracking-[-0.035em] text-curvis-ink">
            Paspor <span className="text-[#216fc5]">sekolah</span>
          </h1>

          <p className="tabular-data mt-2 text-sm font-medium text-[#4d6680] md:text-base">
            {school.name} · NPSN {school.npsn}
          </p>
        </div>
      </div>

      {/* Main Content Container */}
      <div className="landing-container relative -mt-8 space-y-6 md:-mt-9">
        {/* Top Overlapping Status / Hold Banner Card */}
        {isBatchLocked ? (
          <section
            role="alert"
            aria-live="assertive"
            className="portal-panel flex flex-col justify-between gap-5 p-5 sm:p-6 lg:flex-row lg:items-center"
          >
            <div className="flex items-start gap-4 sm:items-center">
              <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[#fdeeee] text-[#d63636] sm:h-[4.5rem] sm:w-[4.5rem]">
                <AlertOctagon className="h-9 w-9 stroke-[2.2]" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="text-xl font-extrabold tracking-tight text-[#b91c1c] sm:text-2xl">
                  Jangan sajikan makanan
                </h2>
                <p className="mt-1 max-w-[28rem] text-sm leading-relaxed font-medium text-[#4e647c]">
                  {holdReasonText}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 rounded-2xl bg-[#fdf0f0] px-5 py-4 lg:min-w-[22rem]">
              <div>
                <p className="text-xs font-semibold text-[#647a91]">Selesai masak</p>
                <p
                  className="tabular-data mt-0.5 text-lg font-extrabold text-curvis-ink"
                  title={formatWib(batch.cookingFinishedAt)}
                >
                  {formatWibClock(batch.cookingFinishedAt)}
                </p>
              </div>
              <ArrowRight className="h-5 w-5 shrink-0 text-[#e08b8b]" aria-hidden="true" />
              <div className="text-right">
                <p className="text-xs font-semibold text-[#c93636]">Batas konsumsi</p>
                <p
                  className="tabular-data mt-0.5 text-lg font-extrabold text-[#c93636]"
                  title={formatWib(batch.expiresAt)}
                >
                  {formatWibClock(batch.expiresAt)}
                </p>
              </div>
            </div>
          </section>
        ) : (
          <section
            aria-label="Status batas waktu aman konsumsi"
            className="portal-panel p-5 sm:p-6"
          >
            <HaccpCountdownGauge
              cookingFinishedAt={batch.cookingFinishedAt}
              expiresAt={batch.expiresAt}
              holdingMethod={batch.holdingMethod}
              batchStatus={batch.status}
            />
          </section>
        )}

        {/* 2-Column Middle Grid: Detail pengiriman + Menu acuan */}
        <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
          {/* Detail pengiriman */}
          <section className="portal-panel p-5 sm:p-7">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-extrabold tracking-tight text-curvis-ink sm:text-xl">
                Detail pengiriman
              </h2>
              <span className="tabular-data text-xs font-semibold text-[#647a91]">
                {dateOnlyFormatter.format(new Date(batch.cookingFinishedAt))}
              </span>
            </div>

            <div className="mt-5 flex items-center gap-4 border-b border-[#e8f0f7] pb-5">
              {batch.referencePhotoUrl ? (
                <img
                  src={batch.referencePhotoUrl}
                  alt={`Foto menu acuan ${batch.menuName}`}
                  className="h-20 w-32 shrink-0 rounded-2xl border border-[#dce8f3] object-cover"
                />
              ) : (
                <div className="flex h-20 w-32 shrink-0 items-center justify-center rounded-2xl bg-[#f3f9fe] p-2">
                  <img
                    src="/illustrations/dapur-ompreng-tray.svg"
                    alt=""
                    width={98}
                    height={58}
                    className="h-full w-full object-contain"
                  />
                </div>
              )}

              <div className="min-w-0">
                <h3 className="truncate text-base font-extrabold text-curvis-ink sm:text-lg">
                  {kitchen.name}
                </h3>
                <p className="tabular-data mt-0.5 font-mono text-xs font-bold text-[#647a91]">
                  {batch.batchCode}
                </p>
                <span
                  className={cn(
                    'mt-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold',
                    kitchenSlhsStatus === 'VALID'
                      ? 'bg-[#e8f8ef] text-[#147a55]'
                      : 'bg-[#fef0f0] text-[#c93636]',
                  )}
                >
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {kitchenSlhsStatus === 'VALID'
                      ? 'SLHS valid'
                      : kitchenSlhsStatus === 'SUSPENDED'
                        ? 'SLHS ditangguhkan'
                        : kitchenSlhsStatus === 'EXPIRED'
                          ? 'SLHS kedaluwarsa'
                          : 'Belum terverifikasi'}
                  </span>
                </span>
              </div>
            </div>

            <dl className="mt-4 space-y-3.5 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="flex items-center gap-2.5 font-medium text-[#5c748d]">
                  <UtensilsCrossed className="h-4 w-4 text-[#429be8]" aria-hidden="true" />
                  <span>Jumlah porsi</span>
                </dt>
                <dd className="tabular-data font-extrabold text-curvis-ink">
                  {delivery.portionCount.toLocaleString('id-ID')} porsi
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="flex items-center gap-2.5 font-medium text-[#5c748d]">
                  <Thermometer className="h-4 w-4 text-[#429be8]" aria-hidden="true" />
                  <span>Suhu keluar dapur</span>
                </dt>
                <dd className="tabular-data font-extrabold text-curvis-ink">
                  {batch.dispatchTempC.toFixed(1).replace('.', ',')} °C
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="flex items-center gap-2.5 font-medium text-[#5c748d]">
                  <Wallet className="h-4 w-4 text-[#429be8]" aria-hidden="true" />
                  <span>Pagu per porsi</span>
                </dt>
                <dd className="tabular-data font-extrabold text-curvis-ink">
                  {formatIdr(batch.budgetTotalIdr)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="flex items-center gap-2.5 font-medium text-[#5c748d]">
                  <Leaf className="h-4 w-4 text-[#429be8]" aria-hidden="true" />
                  <span>Bahan baku per porsi</span>
                </dt>
                <dd className="tabular-data font-extrabold text-curvis-ink">
                  {formatIdr(batch.rawFoodBudgetIdr)}
                </dd>
              </div>
            </dl>
          </section>

          {/* Menu acuan */}
          <section className="portal-panel p-5 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold tracking-tight text-curvis-ink sm:text-xl">
                Menu acuan
              </h2>
              {batch.allergens.length > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fff5e4] px-3 py-1 text-xs font-extrabold text-[#b45309]">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Mengandung {batch.allergens.join(', ').toLowerCase()}</span>
                </span>
              )}
            </div>

            <ul className="mt-5 divide-y divide-[#eaf1f8]">
              {menuRows.map((row, index) => {
                const { name, qty } = splitQuantity(row.label)
                return (
                  <li
                    key={index}
                    className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="flex min-w-0 items-center gap-3.5">
                      <span
                        className={cn(
                          'flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl',
                          row.tileClass,
                        )}
                      >
                        <img
                          src={row.icon}
                          alt=""
                          width={32}
                          height={32}
                          className="h-8 w-8 object-contain"
                        />
                      </span>
                      <span className="text-sm font-extrabold text-curvis-ink">{name}</span>
                    </div>
                    {qty && (
                      <span className="tabular-data shrink-0 text-sm font-extrabold text-curvis-ink">
                        {qty}
                      </span>
                    )}
                  </li>
                )
              })}
            </ul>
          </section>
        </div>

        {/* Access / SajiCheck Action Section */}
        {existingPrecheck ? (
          <section className="portal-panel border-[#c8ebd6] bg-[#f1fbf5] p-5 sm:p-6">
            <div className="flex items-start gap-3.5">
              <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[#147a55]" aria-hidden="true" />
              <div>
                <h2 className="text-base font-extrabold text-curvis-ink">
                  Pemeriksaan SajiCheck sudah tercatat
                </h2>
                <p className="tabular-data mt-1 text-sm font-medium text-[#3b556e]">
                  Keputusan:{' '}
                  <strong className="text-curvis-ink">
                    {DECISION_LABELS[existingPrecheck.decision] ?? existingPrecheck.decision}
                  </strong>{' '}
                  · Skor PCI: <strong className="text-curvis-ink">{existingPrecheck.pciScore}/100</strong>{' '}
                  · Dicatat pada {formatWib(existingPrecheck.checkedAt)}
                </p>
              </div>
            </div>
          </section>
        ) : !user ? (
          <section className="portal-panel flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
            <div className="max-w-xl">
              <h2 className="text-base font-extrabold text-curvis-ink">
                Masuk sebagai PIC sekolah penerima
              </h2>
              <p className="mt-1 text-sm font-medium text-[#5c748d]">
                Paspor pengiriman ini diterbitkan untuk <strong>{school.name}</strong> (NPSN{' '}
                <span className="tabular-data">{school.npsn}</span>). Masuk menggunakan akun PIC
                sekolah tersebut untuk mengirim hasil SajiCheck.
              </p>
            </div>
            <Link
              to="/masuk?tab=school"
              state={{ qrToken }}
              className="btn-tactile-primary min-h-12 px-5 text-sm"
            >
              <KeyRound className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Masuk PIC Sekolah</span>
            </Link>
          </section>
        ) : isKitchenOwnerPreview || isRegulatorPreview ? (
          <section className="portal-panel p-5">
            <h2 className="text-base font-bold text-primary">
              Pratinjau Paspor Pengiriman Sekolah
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Paspor QR ini ditujukan untuk pemeriksaan SajiCheck oleh PIC{' '}
              <strong>{school.name}</strong> (NPSN{' '}
              <span className="tabular-data">{school.npsn}</span>). Anda sedang melihat dalam mode
              baca sebagai{' '}
              {isKitchenOwnerPreview ? `operator ${kitchen.kitchenCode}` : 'pengawas'}.
            </p>
          </section>
        ) : !isAuthorizedRecipient ? (
          <p
            role="status"
            className="flex items-center gap-2 text-xs font-semibold text-[#5c748d] sm:text-sm"
          >
            <Lock className="h-4 w-4 shrink-0 text-[#7a90a6]" aria-hidden="true" />
            <span>
              SajiCheck khusus PIC sekolah penerima. Akun{' '}
              <strong className="text-curvis-ink">{user.entityCode}</strong> hanya bisa melihat
              paspor.
            </span>
          </p>
        ) : (
          <SchoolPrecheckForm
            sessionToken={sessionToken!}
            mode="PASSPORT"
            deliveryId={delivery._id}
            recipientCount={batch.recipientCount}
            isTimeExpired={isTimeExpired}
            isBatchLocked={isBatchLocked}
          />
        )}
      </div>
    </main>
  )
}
