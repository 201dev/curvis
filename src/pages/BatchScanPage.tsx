import { useState } from 'react'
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
import { evaluateHaccpWindow } from '@/lib/haccp'
import { formatIdr, formatWib } from '@/lib/utils'

export function BatchScanPage() {
  const { qrToken = '' } = useParams()
  const { isConvexReady, sessionToken, user } = useAuth()
  const [nowMs] = useState(() => Date.now())

  const lookup = useQuery(
    api.batches.getBatchByQrToken,
    isConvexReady && qrToken
      ? { qrToken, sessionToken: sessionToken ?? undefined }
      : 'skip',
  )

  if (!isConvexReady) {
    return (
      <main className="site-container py-8">
        <div className="mx-auto max-w-3xl rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Layanan data sedang tidak terhubung. Muat ulang halaman beberapa saat lagi.
        </div>
      </main>
    )
  }

  if (lookup === undefined) {
    return (
      <main className="site-container py-8">
        <div className="mx-auto max-w-3xl rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Memverifikasi paspor pengiriman QR...
        </div>
      </main>
    )
  }

  if (lookup === null) {
    return (
      <main className="site-container py-10">
        <div className="mx-auto max-w-2xl rounded-2xl border border-critical-border bg-card p-6 sm:p-8">
          <p className="text-xs font-bold uppercase tracking-wider text-critical">
            Token QR Tidak Ditemukan
          </p>
          <h1 className="mt-1.5 text-xl font-bold text-primary">
            Kode Pengiriman <span className="tabular-data">{qrToken || '-'}</span> tidak terdaftar
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Periksa kembali kode pada Kartu Passport Pangan atau pilih pengiriman langsung dari
            daftar sekolah.
          </p>
          <Link
            to="/sekolah"
            className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Kembali ke Layanan Sekolah</span>
          </Link>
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

  return (
    <main className="site-container py-6 sm:py-8">
      <div className="mx-auto max-w-4xl space-y-5">
        <Link
          to="/sekolah"
          className="inline-flex min-h-10 items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-primary"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Kembali ke Layanan Sekolah</span>
        </Link>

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
                  Batch ini berada pada status <strong className="tabular-data">{batch.status}</strong>{' '}
                  atau melewati batas waktu aman HACCP. Tahan seluruh ompreng dan jangan sajikan
                  kepada siswa hingga verifikasi selesai.
                </p>
              </div>
            </div>
          </section>
        )}

        {/* Batch Passport Header */}
        <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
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

              <h1 className="mt-2 text-lg font-bold text-primary sm:text-xl">{batch.menuName}</h1>
              <p className="tabular-data mt-1 text-xs text-muted-foreground">
                Dapur {kitchen.kitchenCode} ({kitchen.name}) · Pagu BGN{' '}
                {formatIdr(batch.budgetTotalIdr)} (Bahan baku {formatIdr(batch.rawFoodBudgetIdr)})
              </p>

              <div className="mt-3 grid gap-1.5 rounded-xl border border-border bg-background p-3 text-xs sm:grid-cols-2">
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
                className="h-32 w-full rounded-xl border border-border object-cover sm:w-44"
              />
            )}
          </div>

          <div className="mt-4">
            <HaccpCountdownGauge
              cookingFinishedAt={batch.cookingFinishedAt}
              expiresAt={batch.expiresAt}
              holdingMethod={batch.holdingMethod}
              batchStatus={batch.status}
            />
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
                  Keputusan: <strong>{existingPrecheck.decision}</strong> · Skor PCI:{' '}
                  <strong>{existingPrecheck.pciScore}/100</strong> · Dicatat pada{' '}
                  {formatWib(existingPrecheck.checkedAt)}
                </p>
              </div>
            </div>
          </section>
        ) : !user ? (
          <section className="rounded-2xl border border-border bg-card p-6">
            <h2 className="text-base font-bold text-primary">
              Masuk sebagai PIC Sekolah Penerima
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Paspor pengiriman ini diterbitkan untuk <strong>{school.name}</strong> (NPSN{' '}
              <span className="tabular-data">{school.npsn}</span>). Masuk menggunakan akun PIC
              sekolah tersebut untuk mengirimkan hasil SajiCheck 15 detik.
            </p>
            <Link
              to="/masuk?tab=school"
              className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground"
            >
              <KeyRound className="h-4 w-4" />
              <span>Masuk PIC Sekolah</span>
            </Link>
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
            isTimeExpired={isTimeExpired}
            isBatchLocked={isBatchLocked}
          />
        )}
      </div>
    </main>
  )
}
