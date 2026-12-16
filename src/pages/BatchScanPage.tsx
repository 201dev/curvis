import { useEffect, useState } from 'react'
import { useQuery } from 'convex/react'
import {
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  ShieldAlert,
  ShieldBan,
  Thermometer,
} from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../../convex/_generated/api'
import { useAuth } from '@/app/authContext'
import { HaccpCountdownGauge } from '@/components/HaccpCountdownGauge'
import { SchoolPrecheckForm } from '@/components/SchoolPrecheckForm'
import { SlhsStatusBadge } from '@/components/StatusBadge'
import { EmptyState, SkeletonCard, TouchButton } from '@/components/ui'
import { evaluateHaccpWindow } from '@/lib/haccp'
import type { SlhsStatus } from '@/lib/slhs'
import { formatIdr, formatWib } from '@/lib/utils'

const LOCK_STATUS_LABELS: Record<string, string> = {
  AUTO_HOLD_EXPIRED: 'Kunci Otomatis (Melewati Batas HACCP)',
  PRECAUTIONARY_HOLD: 'Penundaan Distribusi Sementara',
  OFFICIAL_RECALL_CLASS_I: 'Penarikan Resmi Kelas I',
}

const DECISION_LABELS: Record<string, string> = {
  PASS: 'Lolos & Siap Disajikan',
  WARN: 'Catatan Deviasi Porsi',
  ANOMALY: 'Tahan & Lapor Anomali',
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
      <main className="site-container py-8">
        <div className="mx-auto max-w-3xl">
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
      <main className="site-container py-8">
        <div className="mx-auto max-w-3xl">
          <SkeletonCard lines={4} />
        </div>
      </main>
    )
  }

  if (lookup === null) {
    return (
      <main className="site-container py-10">
        <div className="mx-auto max-w-2xl">
          <EmptyState
            icon={<ShieldBan className="h-5 w-5 text-critical" />}
            title={`Kode Pengiriman ${qrToken || '-'} tidak terdaftar`}
            description="Periksa kembali kode pada Kartu Passport Pangan atau pilih pengiriman langsung dari daftar sekolah."
            action={
              <TouchButton asChild variant="primary">
                <Link to="/sekolah">
                  <ArrowLeft className="h-4 w-4" />
                  <span>Kembali ke Layanan Sekolah</span>
                </Link>
              </TouchButton>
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

  const kitchenSlhsStatus = kitchen.slhsStatus as SlhsStatus

  const backLink =
    user?.role === 'sppg_operator'
      ? { to: '/dapur', label: 'Kembali ke Portal Dapur' }
      : user?.role === 'regulator_auditor'
        ? { to: '/pengawas', label: 'Kembali ke Pusat Pengawasan' }
        : { to: '/sekolah', label: 'Kembali ke Layanan Sekolah' }
  const isKitchenOwnerPreview =
    user?.role === 'sppg_operator' && user.kitchenId === kitchen._id
  const isRegulatorPreview = user?.role === 'regulator_auditor'

  return (
    <main className="site-container py-6 sm:py-8">
      <div className="mx-auto max-w-4xl space-y-5">
        <Link
          to={backLink.to}
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-primary"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{backLink.label}</span>
        </Link>

        {/* Sticky SLHS + Live HACCP Golden-Hour Inspection Bar (mobile 375px & desktop) */}
        <section
          aria-label="Status SLHS dapur dan hitung mundur HACCP aktif"
          className="sticky top-[68px] z-20 -mx-4 border-y border-border bg-card/95 px-4 py-3 shadow-xs backdrop-blur sm:mx-0 sm:rounded-2xl sm:border md:top-[84px]"
        >
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="tabular-data rounded-md bg-primary px-2 py-0.5 font-mono text-xs font-bold text-primary-foreground">
                {kitchen.kitchenCode}
              </span>
              <span className="text-xs font-semibold text-primary">{kitchen.name}</span>
            </div>
            <SlhsStatusBadge
              status={kitchenSlhsStatus}
              expiresAt={kitchen.slhsExpiresAt}
              nowMs={nowMs}
            />
          </div>
          <HaccpCountdownGauge
            cookingFinishedAt={batch.cookingFinishedAt}
            expiresAt={batch.expiresAt}
            holdingMethod={batch.holdingMethod}
            batchStatus={batch.status}
          />
        </section>

        {isBatchLocked && (
          <section
            role="alert"
            aria-live="assertive"
            className="rounded-2xl border-2 border-critical bg-critical-bg p-5 text-critical"
          >
            <div className="flex items-start gap-3">
              <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0" />
              <div>
                <h2 className="text-lg font-bold">
                  PENUNDAAN DISTRIBUSI SEMENTARA — HOLD &amp; INSPECT
                </h2>
                <p className="mt-1 text-sm text-foreground">
                  Batch ini berada pada status{' '}
                  <strong>{LOCK_STATUS_LABELS[batch.status] ?? 'Ditahan Sementara'}</strong> atau
                  melewati batas waktu aman HACCP. Tahan seluruh ompreng dan jangan sajikan kepada
                  siswa hingga verifikasi selesai.
                </p>
              </div>
            </div>
          </section>
        )}

        {/* Batch Passport Header */}
        <section className="portal-panel p-5 sm:p-6">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row">
            <div className="w-full min-w-0 flex-1 [overflow-wrap:anywhere]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="tabular-data rounded-md bg-primary px-2.5 py-0.5 font-mono text-xs font-bold text-primary-foreground">
                  {batch.batchCode}
                </span>
                <span className="tabular-data rounded-md border border-border bg-secondary px-2 py-0.5 text-xs font-semibold text-primary">
                  {delivery.portionCount} porsi · {school.name}
                </span>
                <span className="tabular-data inline-flex items-center gap-1 rounded-md border border-safe-border bg-safe-bg px-2 py-0.5 text-xs font-semibold text-safe">
                  <Thermometer className="h-3.5 w-3.5" />
                  <span>{batch.dispatchTempC.toFixed(1)} °C</span>
                </span>
              </div>

              <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">{batch.menuName}</h1>
              <p className="tabular-data mt-1 text-xs text-muted-foreground">
                Dapur {kitchen.kitchenCode} ({kitchen.name}) · Pagu BGN{' '}
                {formatIdr(batch.budgetTotalIdr)} (Bahan baku {formatIdr(batch.rawFoodBudgetIdr)})
              </p>

              <div className="mt-3 grid gap-2 rounded-xl bg-background p-4 text-sm sm:grid-cols-2">
                <p>
                  <strong className="text-primary">Pokok:</strong> {batch.plannedComponents.stapleCarb}
                </p>
                <p>
                  <strong className="text-primary">Hewani:</strong>{' '}
                  {batch.plannedComponents.animalProtein}
                </p>
                <p>
                  <strong className="text-primary">Nabati:</strong>{' '}
                  {batch.plannedComponents.plantProtein}
                </p>
                <p>
                  <strong className="text-primary">Sayur:</strong> {batch.plannedComponents.vegetable}
                </p>
                <p>
                  <strong className="text-primary">Buah:</strong> {batch.plannedComponents.freshFruit}
                </p>
                {batch.allergens.length > 0 && (
                  <p className="font-semibold text-caution">
                    Alergen: {batch.allergens.join(', ')}
                  </p>
                )}
              </div>
            </div>

            {batch.referencePhotoUrl && (
              <img
                src={batch.referencePhotoUrl}
                alt={`Foto menu acuan ${batch.menuName}`}
                className="h-44 w-full rounded-2xl object-cover sm:w-52"
              />
            )}
          </div>
        </section>

        {/* Action / Pre-check section */}
        {existingPrecheck ? (
          <section className="rounded-2xl border border-safe-border bg-safe-bg p-5">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-safe" />
              <div>
                <h2 className="text-base font-bold text-primary">
                  Pemeriksaan SajiCheck Sudah Tercatat
                </h2>
                <p className="tabular-data mt-1 text-sm text-foreground">
                  Keputusan:{' '}
                  <strong>
                    {DECISION_LABELS[existingPrecheck.decision] ?? existingPrecheck.decision}
                  </strong>{' '}
                  · Skor PCI: <strong>{existingPrecheck.pciScore}/100</strong> · Dicatat pada{' '}
                  {formatWib(existingPrecheck.checkedAt)}
                </p>
              </div>
            </div>
          </section>
        ) : !user ? (
          <section className="portal-panel p-6">
            <h2 className="text-base font-bold text-primary">
              Masuk sebagai PIC Sekolah Penerima
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Paspor pengiriman ini diterbitkan untuk <strong>{school.name}</strong> (NPSN{' '}
              <span className="tabular-data">{school.npsn}</span>). Masuk menggunakan akun PIC
              sekolah tersebut untuk mengirimkan hasil SajiCheck 15 detik.
            </p>
            <div className="mt-4">
              <TouchButton asChild variant="primary">
                <Link to="/masuk?tab=school" state={{ qrToken }}>
                  <KeyRound className="h-4 w-4" />
                  <span>Masuk PIC Sekolah</span>
                </Link>
              </TouchButton>
            </div>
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
          <section
            role="alert"
            className="rounded-2xl border border-critical-border bg-critical-bg p-5 text-critical"
          >
            <div className="flex items-start gap-3">
              <ShieldBan className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <h2 className="text-base font-bold">Bukan Sekolah Penerima Sah Batch Ini</h2>
                <p className="mt-1 text-sm text-foreground">
                  Token QR ini khusus untuk <strong>{school.name}</strong> (NPSN{' '}
                  <span className="tabular-data">{school.npsn}</span>). Akun Anda ({user.entityCode}
                  ) tidak diizinkan mengirimkan pemeriksaan untuk pengiriman sekolah lain.
                </p>
              </div>
            </div>
          </section>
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
