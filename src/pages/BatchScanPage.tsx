import { useEffect, useState } from 'react'
import { useQuery } from 'convex/react'
import {
  AlertTriangle,
  ArrowLeft,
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
import { CheckResult, DeliverySummary, ReferenceMenu, ServingAlert } from '@/components/SajiCheckSummary'
import { SchoolPrecheckForm } from '@/components/SchoolPrecheckForm'
import { EmptyState, SkeletonCard } from '@/components/ui'
import { evaluateHaccpWindow } from '@/lib/haccp'
import { resolveScanBackLink } from '@/lib/navigation'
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
  const { isConvexReady, sessionToken, user, isLoadingUser } = useAuth()
  const [nowMs, setNowMs] = useState(() => Date.now())
  const backLink = resolveScanBackLink(user?.role)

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
              <Link to={backLink.to} className="btn-tactile-primary px-5 text-sm">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>{backLink.label}</span>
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

  const deliveryDetails = (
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
  )
  const summary = (
    <DeliverySummary
      code={batch.batchCode}
      origin={kitchen.name + ' · ' + delivery.portionCount.toLocaleString('id-ID') + ' porsi'}
      deadline={formatWibClock(batch.expiresAt)}
      cooked={formatWibClock(batch.cookingFinishedAt)}
      slhs={kitchenSlhsStatus}
    />
  )
  const referenceMenu = (
    <ReferenceMenu allergens={batch.allergens}>
      {!isBatchLocked && !existingPrecheck && (
        <div className="p-4">
          <HaccpCountdownGauge cookingFinishedAt={batch.cookingFinishedAt} expiresAt={batch.expiresAt}
            holdingMethod={batch.holdingMethod} batchStatus={batch.status} />
        </div>
      )}
      {deliveryDetails}
    </ReferenceMenu>
  )
  const anomaly = existingPrecheck?.decision === 'ANOMALY'
  const showResult = isAuthorizedRecipient && existingPrecheck
  const inspection = existingPrecheck?.inspection
  const checks = inspection?.safetyChecks
  const finding = inspection?.reportType === 'SYMPTOMATIC' ? 'Keluhan siswa'
    : !checks ? 'Perlu verifikasi'
    : !checks.withinTimeWindow ? 'Batas waktu tidak sesuai'
    : !checks.containerIntactClean ? 'Wadah tidak sesuai'
    : !checks.colorNormal ? 'Warna tidak sesuai'
    : !checks.odorFresh ? 'Aroma tidak sesuai'
    : !checks.textureCookedNormal ? 'Tekstur tidak sesuai'
    : !checks.tasteCheckPassed ? 'Uji cicip tidak sesuai' : 'Perlu verifikasi'
  const resultRows = existingPrecheck ? [
    [anomaly ? 'Temuan' : 'Keamanan makanan', anomaly ? finding : '6/6 sesuai'],
    ['Skor porsi (PCI)', existingPrecheck.pciScore + '/100'],
    ['Dicatat pada', dateOnlyFormatter.format(existingPrecheck.checkedAt) + ' · ' + formatWibClock(existingPrecheck.checkedAt)],
  ] : []

  return (
    <main className="public-board group/scan pb-10 md:pb-12">
      <div className="portal-scenic-hero min-h-[294px]! md:min-h-[263px]!">
        {['sekolah', 'paspor-hold'].map((art, index) => (
          <img key={art} src={'/illustrations/' + art + '-hero-landscape.svg'} alt=""
            width={2880} height={296}
            className={cn('portal-scenic-hero-art max-md:left-[calc(50%-8.75rem)]! max-md:h-[155px]! max-md:w-[1508px]! md:h-[263px]! md:w-[160rem]!',
              isBatchLocked || anomaly ? index === 0 && 'hidden' : index === 0
                ? 'group-has-[[data-decision=ANOMALY]]/scan:hidden'
                : 'hidden group-has-[[data-decision=ANOMALY]]/scan:block')}
          />
        ))}
        <div className={cn('landing-container relative pt-3 md:pt-6', showResult && 'pt-8 md:pt-11')}>
          {!showResult && (
            <Link to={backLink.to} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-4 text-xs font-bold text-[#216fc5] hover:bg-[#f5faff] sm:text-sm">
              <ArrowLeft className="size-4" aria-hidden="true" />
              {backLink.label}
            </Link>
          )}
          <h1 className="mt-2 text-[34px] leading-[1.1] font-bold tracking-tight text-curvis-ink max-md:text-center md:text-[54px]">
            SajiCheck
          </h1>
          <p className="mt-1 text-[13px] font-bold text-[#49627e] max-md:text-center md:text-[17px]">
            Paspor sekolah · {school.name}
          </p>
        </div>
      </div>

      <div className="landing-container relative -mt-[22px] space-y-4 lg:space-y-5">
        {!isAuthorizedRecipient && (
          <>
            {summary}
            {isBatchLocked && <ServingAlert>{holdReasonText}</ServingAlert>}
            {referenceMenu}
          </>
        )}

        {/* Access / SajiCheck Action Section */}
        {isLoadingUser ? (
          <SkeletonCard lines={2} />
        ) : existingPrecheck && !isAuthorizedRecipient ? (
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
        ) : existingPrecheck ? (
          <>
            <section className="portal-panel p-4 md:p-6">
              <CheckResult
                hold={isBatchLocked || anomaly}
                title={isBatchLocked ? 'Penyajian ditahan' : anomaly ? 'Penahanan lokal tercatat'
                  : existingPrecheck.decision === 'PASS' ? 'Lolos dan siap disajikan'
                  : DECISION_LABELS[existingPrecheck.decision] ?? existingPrecheck.decision}
              >
                {isBatchLocked ? holdReasonText : anomaly
                  ? 'Jangan sajikan makanan dari pengiriman ini di sekolah. Simpan sampel untuk verifikasi.'
                  : 'Makanan dapat disajikan sebelum pukul ' + formatWibClock(batch.expiresAt) + '.'}
              </CheckResult>
              <dl className="mt-4 grid text-xs font-bold max-md:divide-y max-md:divide-[#d6e6f5] md:grid-cols-3 md:gap-4">
                {resultRows.map(([label, value], index) => (
                  <div key={label} className="flex min-h-11 items-center justify-between gap-2 md:block md:rounded-xl md:bg-[#f2f9fe] md:px-4 md:py-3">
                    <dt className="text-[#49627e]">{label}</dt>
                    <dd className={cn('text-right md:mt-1 md:text-left md:text-base', index === 0 && anomaly && 'text-[#ac292f]')}>{value}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-5 flex justify-end">
                <Link to={backLink.to} className="btn-tactile-secondary min-h-12 gap-2 px-6 text-sm max-md:w-full">
                  <ArrowLeft size={18} aria-hidden="true" /> {backLink.label}
                </Link>
              </div>
            </section>
            {summary}
            {referenceMenu}
          </>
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
        ) : !isAuthorizedRecipient || !sessionToken ? (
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
            sessionToken={sessionToken}
            mode="PASSPORT"
            key={delivery._id}
            menuNames={{
              animalProtein: splitQuantity(batch.plannedComponents.animalProtein).name,
              stapleCarb: splitQuantity(batch.plannedComponents.stapleCarb).name,
              vegetable: splitQuantity(batch.plannedComponents.vegetable).name,
              plantProtein: splitQuantity(batch.plannedComponents.plantProtein).name,
              freshFruit: splitQuantity(batch.plannedComponents.freshFruit).name,
            }}
            deliverySummary={summary}
            referenceMenu={referenceMenu}
            deliveryId={delivery._id}
            recipientCount={batch.recipientCount}
            isTimeExpired={isTimeExpired}
            isBatchLocked={isBatchLocked}
            holdReason={holdReasonText}
          />
        )}
      </div>
    </main>
  )
}
