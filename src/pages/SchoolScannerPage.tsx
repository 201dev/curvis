import { useState } from 'react'
import { useQuery } from 'convex/react'
import { CheckCircle2, ClipboardCheck, QrCode, ShieldAlert, Utensils } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { LoginPage } from '@/pages/LoginPage'
import { api } from '../../convex/_generated/api'
import { useAuth } from '@/app/authContext'
import { HaccpCountdownGauge } from '@/components/HaccpCountdownGauge'
import { QrCameraScanner } from '@/components/QrCameraScanner'
import { SchoolPrecheckForm } from '@/components/SchoolPrecheckForm'
import { EmptyState, SkeletonCard, TouchButton } from '@/components/ui'
import { formatIdr, formatWib } from '@/lib/utils'

export function SchoolScannerPage() {
  const navigate = useNavigate()
  const { isConvexReady, sessionToken, user, isLoadingUser } = useAuth()
  const [activeTab, setActiveTab] = useState<'scan' | 'unilateral'>('scan')

  const isSchoolPic = user?.role === 'school_pic' && Boolean(sessionToken)

  const deliveries = useQuery(
    api.prechecks.listMySchoolDeliveries,
    isConvexReady && isSchoolPic && sessionToken ? { sessionToken } : 'skip',
  )

  const kitchens = useQuery(
    api.kitchens.listKitchens,
    isConvexReady ? { isSandbox: user?.isSandbox ?? false } : 'skip',
  )

  function handleDetectedToken(qrToken: string) {
    void navigate(`/scan/${encodeURIComponent(qrToken)}`)
  }

  if (isConvexReady && !isLoadingUser && !isSchoolPic) {
    return <LoginPage portal="school" />
  }

  return (
    <main className="site-container py-6 sm:py-8">
      <div className="space-y-6">
        {!isConvexReady ? (
          <EmptyState
            title="Layanan data sedang tidak terhubung"
            description="Muat ulang halaman beberapa saat lagi."
          />
        ) : isLoadingUser || !user ? (
          <SkeletonCard lines={3} />
        ) : (
          <>
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="flex items-center gap-1.5 text-sm font-bold text-safe">
                  <CheckCircle2 size={17} /> PIC Sekolah
                </p>
                <h1 className="portal-title mt-2">{user.schoolName ?? user.entityCode}</h1>
                <p className="tabular-data mt-2 text-sm text-muted-foreground">
                  NPSN {user.entityCode}
                </p>
              </div>
              <img
                src="/illustrations/vico-run.svg"
                alt=""
                className="w-[26%] max-w-36 shrink-0 sm:mr-8"
              />
            </div>
            <div className="portal-tabs" role="group" aria-label="Cara pemeriksaan">
              <button
                type="button"
                aria-pressed={activeTab === 'scan'}
                onClick={() => setActiveTab('scan')}
              >
                <QrCode size={19} /> Pindai QR
              </button>
              <button
                type="button"
                aria-pressed={activeTab === 'unilateral'}
                onClick={() => setActiveTab('unilateral')}
              >
                <ClipboardCheck size={19} /> Cek mandiri
              </button>
            </div>

            {activeTab === 'scan' ? (
              <div className="grid items-start gap-5 lg:grid-cols-[0.85fr_1.15fr]">
                <section className="portal-panel p-4 sm:p-6">
                  <QrCameraScanner onTokenDetected={handleDetectedToken} />
                </section>
                <section className="portal-panel p-4 sm:p-6">
                  <h2 className="flex items-center gap-2 text-lg font-extrabold">
                    <Utensils size={19} /> Pengiriman masuk {deliveries && `(${deliveries.length})`}
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Pilih pengiriman untuk memeriksa makanan tanpa memindai QR.
                  </p>

                  {!deliveries ? (
                    <div className="mt-4">
                      <SkeletonCard lines={3} />
                    </div>
                  ) : deliveries.length === 0 ? (
                    <EmptyState
                      className="mt-4"
                      icon={<Utensils className="h-5 w-5" />}
                      title="Belum ada pengiriman ber-QR untuk sekolah ini"
                      description="Jika makanan sudah tiba tanpa paspor, lakukan cek mandiri."
                      action={
                        <TouchButton
                          type="button"
                          variant="secondary"
                          onClick={() => setActiveTab('unilateral')}
                        >
                          Buka cek mandiri
                        </TouchButton>
                      }
                    />
                  ) : (
                    <div className="mt-4 space-y-3">
                      {deliveries.map((item) => (
                        <article
                          key={item.deliveryId}
                          className="rounded-xl border border-border bg-background p-4"
                        >
                          <div className="flex flex-col items-start justify-between gap-3 sm:flex-row">
                            <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="tabular-data rounded-md bg-primary px-2 py-0.5 font-mono text-[11px] font-bold text-primary-foreground">
                                  {item.batchCode}
                                </span>
                                <span className="tabular-data text-xs text-muted-foreground">
                                  {item.kitchenCode} · {item.portionCount} porsi
                                </span>
                                {item.existingPrecheck ? (
                                  <span className="inline-flex items-center gap-1 rounded-full border border-safe-border bg-safe-bg px-2.5 py-0.5 text-[11px] font-bold text-safe">
                                    <CheckCircle2 className="h-3 w-3" />
                                    <span>
                                      Diperiksa · PCI {item.existingPrecheck.pciScore}/100
                                    </span>
                                  </span>
                                ) : item.deliveryStatus === 'HOLD_LOCKED' ||
                                  item.batchStatus === 'PRECAUTIONARY_HOLD' ||
                                  item.batchStatus === 'AUTO_HOLD_EXPIRED' ? (
                                  <span className="inline-flex items-center gap-1 rounded-full border border-critical-border bg-critical-bg px-2.5 py-0.5 text-[11px] font-bold text-critical">
                                    <ShieldAlert className="h-3 w-3" />
                                    <span>Distribusi ditahan</span>
                                  </span>
                                ) : (
                                  <span className="rounded-full border border-caution-border bg-caution-bg px-2.5 py-0.5 text-[11px] font-bold text-caution">
                                    Menunggu SajiCheck
                                  </span>
                                )}
                              </div>

                              <h3 className="mt-2 text-base font-extrabold text-primary">
                                {item.menuName}
                              </h3>
                              <p className="tabular-data mt-1 text-xs text-muted-foreground">
                                Pagu {formatIdr(item.budgetTotalIdr)} · Dikirim{' '}
                                {formatWib(item.dispatchedAt)}
                              </p>
                            </div>

                            <TouchButton
                              asChild
                              variant={item.existingPrecheck ? 'secondary' : 'primary'}
                              className="w-full px-3 text-xs sm:w-auto"
                            >
                              <Link to={`/scan/${encodeURIComponent(item.qrToken)}`}>
                                <ClipboardCheck className="h-4 w-4" />
                                <span>
                                  {item.existingPrecheck ? 'Lihat Detail' : 'Mulai SajiCheck'}
                                </span>
                              </Link>
                            </TouchButton>
                          </div>

                          <div className="mt-3">
                            <HaccpCountdownGauge
                              cookingFinishedAt={item.cookingFinishedAt}
                              expiresAt={item.expiresAt}
                              holdingMethod={item.holdingMethod}
                              batchStatus={item.batchStatus}
                            />
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            ) : (
              <section className="mx-auto max-w-4xl space-y-4">
                <div>
                  <h2 className="text-xl font-extrabold">Pemeriksaan tanpa QR</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Catat kondisi makanan dan kelengkapan porsi jika dapur belum menerbitkan paspor.
                  </p>
                </div>
                <SchoolPrecheckForm
                  sessionToken={sessionToken!}
                  mode="UNILATERAL"
                  kitchenOptions={kitchens?.map((k) => ({
                    _id: k._id,
                    kitchenCode: k.kitchenCode,
                    name: k.name,
                  }))}
                  onSubmitted={() => setActiveTab('scan')}
                />
              </section>
            )}
          </>
        )}
      </div>
    </main>
  )
}
