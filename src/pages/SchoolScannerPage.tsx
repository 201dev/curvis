import { useState } from 'react'
import { useQuery } from 'convex/react'
import {
  CheckCircle2,
  ClipboardCheck,
  KeyRound,
  QrCode,
  ShieldAlert,
  Utensils,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../../convex/_generated/api'
import { formatRoleLabel, useAuth } from '@/app/authContext'
import { HaccpCountdownGauge } from '@/components/HaccpCountdownGauge'
import { QrCameraScanner } from '@/components/QrCameraScanner'
import { SchoolPrecheckForm } from '@/components/SchoolPrecheckForm'
import { cn, formatIdr, formatWib } from '@/lib/utils'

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

  return (
    <main className="site-container py-6 sm:py-8">
      <div className="mx-auto max-w-4xl space-y-5">
        {!isConvexReady ? (
          <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
            Layanan data sedang tidak terhubung. Muat ulang halaman beberapa saat lagi.
          </div>
        ) : isLoadingUser ? (
          <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
            Memuat layanan sekolah...
          </div>
        ) : !isSchoolPic ? (
          <section className="rounded-2xl border border-border bg-card p-6 sm:p-8">
            <p className="text-xs font-semibold uppercase tracking-widest text-safe">
              Layanan Sekolah &amp; UKS
            </p>
            <h1 className="mt-1.5 text-2xl font-bold text-primary">
              Pemeriksaan Penerimaan Makanan (SajiCheck 15 Detik)
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
              {user
                ? `Anda sedang masuk sebagai ${formatRoleLabel(user.role)} (${user.entityCode}). Halaman pemeriksaan penerimaan makanan ini dikhususkan untuk akun PIC Sekolah.`
                : 'Masuk dengan akun PIC Sekolah (pilih satuan pendidikan dan PIN) untuk memindai QR pengiriman, mengisi SajiCheck 15 detik, dan mencatat skor PCI.'}
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                to="/masuk?tab=school"
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground"
              >
                <KeyRound className="h-4 w-4" />
                <span>Masuk PIC Sekolah</span>
              </Link>
              <Link
                to="/transparansi"
                className="inline-flex min-h-11 items-center rounded-xl border border-border bg-secondary px-4 text-sm font-semibold text-primary"
              >
                Lihat Papan Transparansi
              </Link>
            </div>
          </section>
        ) : (
          <>
            <section className="rounded-2xl border border-safe-border bg-safe-bg p-5">
              <p className="text-xs font-bold uppercase tracking-wider text-safe">
                PIC Sekolah Terverifikasi
              </p>
              <h1 className="mt-1 text-xl font-bold text-primary sm:text-2xl">
                {user.schoolName ?? user.entityCode}
              </h1>
              <p className="tabular-data mt-0.5 text-xs text-muted-foreground">
                NPSN {user.entityCode}
              </p>

              <div className="mt-4 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('scan')}
                  className={cn(
                    'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition sm:text-sm',
                    activeTab === 'scan'
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-card text-primary hover:bg-secondary',
                  )}
                >
                  <QrCode className="h-4 w-4" />
                  <span>Pindai QR &amp; Pengiriman</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('unilateral')}
                  className={cn(
                    'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition sm:text-sm',
                    activeTab === 'unilateral'
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-card text-primary hover:bg-secondary',
                  )}
                >
                  <ClipboardCheck className="h-4 w-4" />
                  <span>Mode Cek Mandiri</span>
                </button>
              </div>
            </section>

            {activeTab === 'scan' ? (
              <>
                <section className="rounded-2xl border border-border bg-card p-5">
                  <QrCameraScanner onTokenDetected={handleDetectedToken} />
                </section>

                <section className="rounded-2xl border border-border bg-card p-5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="flex items-center gap-2 text-base font-bold text-primary">
                        <Utensils className="h-4 w-4" />
                        <span>Pengiriman Masuk Sekolah ({deliveries?.length ?? 0})</span>
                      </h2>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        Pilih langsung pengiriman hari ini apabila QR belum sempat dipindai.
                      </p>
                    </div>
                  </div>

                  {!deliveries ? (
                    <p className="mt-4 text-sm text-muted-foreground">
                      Memuat daftar pengiriman sekolah...
                    </p>
                  ) : deliveries.length === 0 ? (
                    <p className="mt-4 rounded-xl border border-border bg-background p-4 text-sm text-muted-foreground">
                      Belum ada pengiriman ber-QR untuk sekolah ini. Gunakan tab{' '}
                      <strong>Mode Cek Mandiri</strong> jika dapur belum memakai Curvis.
                    </p>
                  ) : (
                    <div className="mt-4 space-y-3">
                      {deliveries.map((item) => (
                        <article
                          key={item.deliveryId}
                          className="rounded-xl border border-border bg-background p-4"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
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
                                    <span>Ditahan / Kunci Distribusi</span>
                                  </span>
                                ) : (
                                  <span className="rounded-full border border-caution-border bg-caution-bg px-2.5 py-0.5 text-[11px] font-bold text-caution">
                                    Menunggu SajiCheck
                                  </span>
                                )}
                              </div>

                              <h3 className="mt-1.5 text-sm font-bold text-primary">
                                {item.menuName}
                              </h3>
                              <p className="tabular-data mt-1 text-xs text-muted-foreground">
                                Pagu {formatIdr(item.budgetTotalIdr)} · Dikirim{' '}
                                {formatWib(item.dispatchedAt)}
                              </p>
                            </div>

                            <Link
                              to={`/scan/${encodeURIComponent(item.qrToken)}`}
                              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground hover:opacity-95"
                            >
                              <ClipboardCheck className="h-4 w-4" />
                              <span>
                                {item.existingPrecheck ? 'Lihat Detail' : 'Mulai SajiCheck'}
                              </span>
                            </Link>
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
              </>
            ) : (
              <section className="space-y-4">
                <div className="rounded-2xl border border-border bg-card p-5">
                  <h2 className="text-base font-bold text-primary">
                    Mode Cek Mandiri Sekolah (Tanpa QR Dapur)
                  </h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Catat pemeriksaan keamanan organoleptik dan skor PCI secara mandiri apabila
                    dapur SPPG belum menerbitkan Batch Passport QR.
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
