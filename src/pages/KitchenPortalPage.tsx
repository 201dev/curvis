import { useEffect, useState } from 'react'
import { useQuery } from 'convex/react'
import {
  Building2,
  KeyRound,
  Printer,
  QrCode,
  ShieldBan,
  ShieldCheck,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { api } from '../../convex/_generated/api'
import { formatRoleLabel, useAuth } from '@/app/authContext'
import { BatchPassportForm } from '@/components/BatchPassportForm'
import { BatchQrCard } from '@/components/BatchQrCard'
import { HaccpCountdownGauge } from '@/components/HaccpCountdownGauge'
import { IklChecklistGrid, SlhsStatusBadge } from '@/components/StatusBadge'
import { EmptyState, SkeletonCard, TouchButton } from '@/components/ui'
import { getEffectiveSlhsStatus } from '@/lib/slhs'
import { formatIdr, formatWib } from '@/lib/utils'

export function KitchenPortalPage() {
  const { isConvexReady, sessionToken, user, isLoadingUser } = useAuth()
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  const isOperator = user?.role === 'sppg_operator' && Boolean(sessionToken)

  const gateData = useQuery(
    api.kitchens.getMyKitchenGateStatus,
    isConvexReady && isOperator && sessionToken ? { sessionToken } : 'skip',
  )

  const batches = useQuery(
    api.batches.listMyKitchenBatches,
    isConvexReady && isOperator && sessionToken && gateData
      ? { sessionToken, kitchenId: gateData.kitchen._id }
      : 'skip',
  )

  return (
    <main className="site-container py-6 sm:py-8">
      <div className="mx-auto max-w-5xl space-y-5">
        {!isConvexReady ? (
          <EmptyState
            title="Layanan data sedang tidak terhubung"
            description="Muat ulang halaman beberapa saat lagi."
          />
        ) : isLoadingUser ? (
          <SkeletonCard lines={3} />
        ) : !isOperator ? (
          <section className="rounded-2xl border border-border bg-card p-6 sm:p-8">
            <p className="text-xs font-semibold uppercase tracking-widest text-safe">
              Portal Dapur SPPG
            </p>
            <h1 className="mt-1.5 text-2xl font-bold text-primary">
              Masuk sebagai Operator SPPG
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
              {user
                ? `Anda sedang masuk sebagai ${formatRoleLabel(user.role)} (${user.entityCode}). Halaman ini dikhususkan bagi akun Operator Dapur SPPG.`
                : 'Kelola kepatuhan SLHS, checklist inspeksi kesehatan lingkungan, dan penerbitan Batch QR pengiriman ke sekolah binaan.'}
            </p>
            <div className="mt-5">
              <TouchButton asChild variant="primary">
                <Link to="/masuk?tab=sppg">
                  <KeyRound className="h-4 w-4" />
                  <span>Masuk Operator SPPG</span>
                </Link>
              </TouchButton>
            </div>
          </section>
        ) : !gateData ? (
          <SkeletonCard lines={4} />
        ) : (
          (() => {
            const { kitchen, assignedSchools } = gateData
            const effectiveStatus = getEffectiveSlhsStatus(
              kitchen.slhsStatus,
              kitchen.slhsExpiresAt,
              nowMs,
            )
            const isGateBlocked = effectiveStatus !== 'VALID'

            return (
              <>
                {isGateBlocked ? (
                  <section
                    role="alert"
                    aria-live="assertive"
                    className="print-hide rounded-2xl border-2 border-critical bg-critical-bg p-5 sm:p-6"
                  >
                    <div className="flex flex-wrap items-start gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-critical text-white">
                        <ShieldBan className="h-6 w-6" />
                      </div>
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <SlhsStatusBadge
                            status={kitchen.slhsStatus}
                            expiresAt={kitchen.slhsExpiresAt}
                            nowMs={nowMs}
                          />
                        </div>
                        <h1 className="text-xl font-bold text-critical sm:text-2xl">
                          Penerbitan Batch QR Dihentikan Sementara
                        </h1>
                        <p className="text-sm text-foreground">
                          Sesuai <strong>Perbadan BGN No. 4/2026</strong> dan{' '}
                          <strong>SE Kemenkes HK.02.02/C.I/4202/2025</strong>, dapur dengan status
                          SLHS{' '}
                          <strong>
                            {effectiveStatus === 'SUSPENDED'
                              ? 'Ditangguhkan'
                              : effectiveStatus === 'EXPIRED'
                                ? 'Kedaluwarsa'
                                : 'Belum Terverifikasi'}
                          </strong>{' '}
                          tidak diizinkan menerbitkan Batch Passport baru hingga status SLHS kembali
                          terverifikasi <strong className="text-safe">Valid</strong>.
                        </p>
                        <div className="rounded-xl border border-critical-border bg-card p-3.5 text-xs">
                          <p className="font-semibold text-primary">Catatan Pengawas Terakhir:</p>
                          <p className="mt-1 text-foreground">
                            {kitchen.latestSlhsReason ??
                              'Status sertifikat SLHS tidak aktif atau telah melewati masa berlaku.'}
                          </p>
                          {kitchen.latestSlhsUpdatedAt && (
                            <p className="tabular-data mt-1 text-muted-foreground">
                              Diperbarui pada {formatWib(kitchen.latestSlhsUpdatedAt)} · Sertifikat{' '}
                              {kitchen.slhsNumber}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  </section>
                ) : (
                  <section className="print-hide rounded-2xl border border-safe-border bg-safe-bg p-5 sm:p-6">
                    <div className="flex items-start gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-safe text-white">
                        <ShieldCheck className="h-6 w-6" />
                      </div>
                      <div>
                        <SlhsStatusBadge
                          status={kitchen.slhsStatus}
                          expiresAt={kitchen.slhsExpiresAt}
                          nowMs={nowMs}
                        />
                        <h1 className="mt-1.5 text-xl font-bold text-primary sm:text-2xl">
                          {kitchen.name} Siap Beroperasi
                        </h1>
                        <p className="mt-1 text-sm text-muted-foreground">
                          Sertifikat <strong className="tabular-data">{kitchen.slhsNumber}</strong>{' '}
                          berlaku hingga{' '}
                          <strong className="tabular-data">
                            {formatWib(kitchen.slhsExpiresAt)}
                          </strong>
                          .
                        </p>
                      </div>
                    </div>
                  </section>
                )}

                <BatchPassportForm
                  sessionToken={sessionToken!}
                  kitchenId={kitchen._id}
                  assignedSchools={assignedSchools}
                  isBlocked={isGateBlocked}
                />

                <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
                  <div className="print-hide flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="flex items-center gap-2 text-base font-bold text-primary sm:text-lg">
                        <QrCode className="h-5 w-5" />
                        <span>Batch Passport &amp; Kartu QR Sekolah ({batches?.length ?? 0})</span>
                      </h2>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        Pantau hitung mundur jendela aman HACCP secara langsung dan unduh QR unik
                        untuk tiap sekolah penerima.
                      </p>
                    </div>
                    {batches && batches.length > 0 && (
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-border bg-background px-3.5 text-xs font-semibold text-primary hover:bg-secondary"
                      >
                        <Printer className="h-4 w-4" />
                        <span>Cetak Kartu QR</span>
                      </button>
                    )}
                  </div>

                  {!batches ? (
                    <div className="mt-4">
                      <SkeletonCard lines={3} />
                    </div>
                  ) : batches.length === 0 ? (
                    <EmptyState
                      className="mt-4"
                      icon={<QrCode className="h-5 w-5" />}
                      title="Belum ada Batch Passport diterbitkan"
                      description="Lengkapi formulir di atas untuk menyegel kloter masak dan menerbitkan kartu QR sekolah."
                    />
                  ) : (
                    <div className="mt-4 space-y-6">
                      {batches.map((batch) => (
                        <article
                          key={batch._id}
                          className="rounded-2xl border border-border bg-background/60 p-4 sm:p-5"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="tabular-data rounded-md bg-primary px-2.5 py-0.5 font-mono text-xs font-bold text-primary-foreground">
                                  {batch.batchCode}
                                </span>
                                <span className="tabular-data rounded-md border border-border bg-card px-2 py-0.5 text-xs font-semibold text-primary">
                                  {batch.portionTier === 'SMALL_13K'
                                    ? 'Porsi Kecil Rp13.000'
                                    : 'Porsi Besar Rp15.000'}
                                </span>
                                <span className="tabular-data rounded-md border border-safe-border bg-safe-bg px-2 py-0.5 text-xs font-semibold text-safe">
                                  Suhu {batch.dispatchTempC.toFixed(1)} °C
                                </span>
                                {batch.sampleBankStored && (
                                  <span className="rounded-md border border-safe-border bg-safe-bg px-2 py-0.5 text-xs font-semibold text-safe">
                                    Bank Sampel 2×24j Tersimpan
                                  </span>
                                )}
                              </div>
                              <h3 className="mt-2 text-base font-bold text-primary">
                                {batch.menuName}
                              </h3>
                              <p className="tabular-data mt-1 text-xs text-muted-foreground">
                                Pagu BGN {formatIdr(batch.budgetTotalIdr)} (Bahan baku{' '}
                                {formatIdr(batch.rawFoodBudgetIdr)}) · {batch.recipientCount}{' '}
                                sekolah penerima
                              </p>
                              {batch.allergens.length > 0 && (
                                <p className="mt-1 text-xs font-medium text-caution">
                                  Alergen: {batch.allergens.join(', ')}
                                </p>
                              )}
                            </div>

                            <div className="w-full sm:w-80">
                              <HaccpCountdownGauge
                                cookingFinishedAt={batch.cookingFinishedAt}
                                expiresAt={batch.expiresAt}
                                holdingMethod={batch.holdingMethod}
                                batchStatus={batch.status}
                              />
                            </div>
                          </div>

                          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            {batch.deliveries.map((delivery) => (
                              <BatchQrCard
                                key={delivery._id}
                                qrToken={delivery.qrToken}
                                schoolName={delivery.schoolName}
                                npsn={delivery.npsn}
                                portionCount={delivery.portionCount}
                                batchCode={batch.batchCode}
                                menuName={batch.menuName}
                                budgetTotalIdr={batch.budgetTotalIdr}
                                cookingFinishedAt={batch.cookingFinishedAt}
                                expiresAt={batch.expiresAt}
                                dispatchTempC={batch.dispatchTempC}
                                allergens={batch.allergens}
                                deliveryStatus={delivery.deliveryStatus}
                              />
                            ))}
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </section>

                <section className="print-hide rounded-2xl border border-border bg-card p-5 sm:p-6">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="text-base font-bold text-primary">
                      Checklist Inspeksi Kesehatan Lingkungan ({kitchen.iklScore}/5)
                    </h2>
                    <span className="tabular-data text-xs text-muted-foreground">
                      Kapasitas {kitchen.dailyCapacity} porsi/hari
                    </span>
                  </div>
                  <IklChecklistGrid checklist={kitchen.iklChecklist} />
                </section>

                <section className="print-hide rounded-2xl border border-border bg-card p-5 sm:p-6">
                  <h2 className="flex items-center gap-2 text-base font-bold text-primary">
                    <Building2 className="h-4 w-4" />
                    <span>Sekolah Penerima Terdaftar ({assignedSchools.length})</span>
                  </h2>
                  <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
                    {assignedSchools.map((school) => (
                      <div
                        key={school._id}
                        className="rounded-xl border border-border bg-background p-3.5 text-sm"
                      >
                        <p className="tabular-data text-xs font-semibold text-muted-foreground">
                          NPSN {school.npsn}
                        </p>
                        <p className="mt-1 font-semibold text-primary">{school.name}</p>
                        <p className="tabular-data mt-1.5 text-xs text-muted-foreground">
                          {school.educationTier === 'SMALL_13K'
                            ? 'Porsi Kecil Rp13.000'
                            : 'Porsi Besar Rp15.000'}{' '}
                          · {school.studentCount} siswa
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              </>
            )
          })()
        )}
      </div>
    </main>
  )
}
