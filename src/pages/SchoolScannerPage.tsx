import { useState } from 'react'
import { useQuery } from 'convex/react'
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  QrCode,
  School,
  ShieldAlert,
  Utensils,
} from 'lucide-react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { api } from '../../convex/_generated/api'
import { useAuth } from '@/app/authContext'
import { HaccpCountdownGauge } from '@/components/HaccpCountdownGauge'
import { QrCameraScanner } from '@/components/QrCameraScanner'
import { SchoolPrecheckForm } from '@/components/SchoolPrecheckForm'
import { EmptyState, SkeletonCard } from '@/components/ui'
import { cn, formatIdr, formatWib } from '@/lib/utils'

function splitSchoolTitle(name: string): { prefix: string; accent: string } {
  const parts = name.trim().split(/\s+/)
  if (parts.length <= 1) return { prefix: name, accent: '' }
  return {
    prefix: parts.slice(0, -1).join(' '),
    accent: parts[parts.length - 1] ?? '',
  }
}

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
    return <Navigate to="/masuk?tab=school" replace />
  }

  if (!isConvexReady) {
    return (
      <main className="public-board py-8">
        <div className="landing-container">
          <EmptyState
            title="Layanan data sedang tidak terhubung"
            description="Muat ulang halaman beberapa saat lagi."
          />
        </div>
      </main>
    )
  }

  if (isLoadingUser || !user) {
    return (
      <main className="public-board py-8">
        <div className="landing-container space-y-5">
          <SkeletonCard lines={3} />
          <SkeletonCard lines={4} />
        </div>
      </main>
    )
  }

  const schoolDisplayName = user.schoolName ?? user.entityCode
  const { prefix: titlePrefix, accent: titleAccent } = splitSchoolTitle(schoolDisplayName)
  const pendingCount =
    deliveries?.filter((d) => !d.existingPrecheck).length ?? 0

  return (
    <main className="public-board pb-10 md:pb-8">
      {/* Scenic Sky Hero */}
      <div className="relative overflow-hidden bg-[#e3f4fe] min-h-[17rem] md:min-h-[18.125rem]">
        <img
          src="/illustrations/sekolah-hero-landscape.svg"
          alt=""
          width={1440}
          height={274}
          fetchPriority="high"
          className="pointer-events-none absolute bottom-0 left-[calc(50%-6.5rem)] w-[48rem] max-w-none -translate-x-1/2 select-none md:left-1/2 md:w-[max(100%,86rem)]"
        />
        <div className="landing-container relative pt-6 pb-14 md:pt-10 md:pb-16">
          <span className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-[#d6e6f5] bg-white px-3.5 text-xs font-extrabold text-[#216fc5] shadow-[0_2px_0_rgba(21,41,66,0.05)] md:min-h-9 md:text-sm">
            <School className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>PIC Sekolah</span>
          </span>

          <h1 className="mt-3 text-[clamp(1.625rem,5.2vw,3rem)] leading-[1.1] font-extrabold tracking-[-0.035em] text-curvis-ink">
            {titlePrefix}{' '}
            {titleAccent && <span className="text-[#216fc5]">{titleAccent}</span>}
          </h1>

          <p className="tabular-data mt-2 text-sm font-medium text-[#4d6680] md:text-base">
            NPSN {user.entityCode}
          </p>
        </div>
      </div>

      {/* Main Content Container */}
      <div className="landing-container relative -mt-8 space-y-6 md:-mt-9">
        {/* Overlapping 2-Tab Bar */}
        <div
          role="tablist"
          aria-label="Cara pemeriksaan sekolah"
          className="portal-panel grid grid-cols-2 gap-1.5 rounded-[1.25rem] p-1.5"
        >
          {(
            [
              { id: 'scan', label: 'Pindai QR', icon: QrCode },
              { id: 'unilateral', label: 'Cek mandiri', icon: ClipboardCheck },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = activeTab === id
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(id)}
                className={cn(
                  'flex min-h-12 items-center justify-center gap-2 rounded-[0.875rem] px-3 py-2 text-sm font-extrabold transition-all',
                  active
                    ? 'bg-[#e8f4ff] text-[#216fc5] shadow-[0_2px_0_#c6e1f7]'
                    : 'text-[#4e647c] hover:bg-[#f5faff] hover:text-curvis-ink',
                )}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </button>
            )
          })}
        </div>

        {activeTab === 'scan' ? (
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)]">
            {/* Left: QR Camera Scanner */}
            <section className="portal-panel p-5 sm:p-6">
              <QrCameraScanner onTokenDetected={handleDetectedToken} />
            </section>

            {/* Right: Pengiriman masuk */}
            <section className="portal-panel p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-extrabold tracking-tight text-curvis-ink sm:text-xl">
                  Pengiriman masuk
                </h2>
                {deliveries && deliveries.length > 0 && (
                  <span
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold',
                      pendingCount > 0
                        ? 'bg-[#fff6e5] text-[#b45309]'
                        : 'bg-[#e8f8ef] text-[#147a55]',
                    )}
                  >
                    {pendingCount > 0 ? (
                      <>
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {pendingCount === 1
                            ? 'Belum diperiksa'
                            : `${pendingCount} belum diperiksa`}
                        </span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Semua diperiksa</span>
                      </>
                    )}
                  </span>
                )}
              </div>

              {!deliveries ? (
                <div className="mt-4">
                  <SkeletonCard lines={3} />
                </div>
              ) : deliveries.length === 0 ? (
                <EmptyState
                  className="mt-4"
                  icon={<Utensils className="h-5 w-5" />}
                  title="Belum ada pengiriman ber-QR untuk sekolah ini"
                  description="Jika makanan sudah tiba tanpa paspor, lakukan pemeriksaan lewat tab Cek mandiri."
                  action={
                    <button
                      type="button"
                      onClick={() => setActiveTab('unilateral')}
                      className="btn-tactile-secondary px-4 text-sm font-bold text-[#216fc5]"
                    >
                      Buka cek mandiri
                    </button>
                  }
                />
              ) : (
                <div className="mt-5 divide-y divide-[#e8f0f7]">
                  {deliveries.map((item) => {
                    const isHold =
                      item.deliveryStatus === 'HOLD_LOCKED' ||
                      item.batchStatus === 'PRECAUTIONARY_HOLD' ||
                      item.batchStatus === 'AUTO_HOLD_EXPIRED' ||
                      item.batchStatus === 'OFFICIAL_RECALL_CLASS_I'

                    return (
                      <article
                        key={item.deliveryId}
                        className="space-y-4 py-5 first:pt-0 last:pb-0"
                      >
                        <div className="flex items-center gap-4">
                          <div className="flex h-16 w-24 shrink-0 items-center justify-center rounded-2xl bg-[#f3f9fe] p-1.5">
                            <img
                              src="/illustrations/dapur-ompreng-tray.svg"
                              alt=""
                              width={98}
                              height={58}
                              className="h-full w-full object-contain"
                            />
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <h3 className="text-base font-extrabold tracking-tight text-curvis-ink sm:text-lg">
                                {item.menuName}
                              </h3>
                              {item.existingPrecheck ? (
                                <span className="tabular-data inline-flex items-center gap-1 rounded-full bg-[#e8f8ef] px-2.5 py-0.5 text-[11px] font-extrabold text-[#147a55]">
                                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                  <span>PCI {item.existingPrecheck.pciScore}/100</span>
                                </span>
                              ) : isHold ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#fef0f0] px-2.5 py-0.5 text-[11px] font-extrabold text-[#c93636]">
                                  <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                                  <span>Distribusi ditahan</span>
                                </span>
                              ) : null}
                            </div>
                            <p className="tabular-data mt-0.5 text-xs font-medium text-[#5c748d] sm:text-sm">
                              {item.kitchenName} · {item.portionCount.toLocaleString('id-ID')} porsi
                              · {formatIdr(item.budgetTotalIdr)} per porsi
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#647a91]">
                          <span className="tabular-data font-mono text-curvis-ink">
                            {item.batchCode}
                          </span>
                          <span className="tabular-data">
                            Dikirim {formatWib(item.dispatchedAt)}
                          </span>
                        </div>

                        <HaccpCountdownGauge
                          cookingFinishedAt={item.cookingFinishedAt}
                          expiresAt={item.expiresAt}
                          holdingMethod={item.holdingMethod}
                          batchStatus={item.batchStatus}
                        />

                        <Link
                          to={`/scan/${encodeURIComponent(item.qrToken)}`}
                          className={cn(
                            'min-h-12 w-full px-5 text-sm',
                            item.existingPrecheck
                              ? 'btn-tactile-secondary font-bold text-curvis-ink'
                              : 'btn-tactile-primary',
                          )}
                        >
                          <ClipboardCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>
                            {item.existingPrecheck ? 'Lihat detail pemeriksaan' : 'Mulai SajiCheck'}
                          </span>
                        </Link>
                      </article>
                    )
                  })}
                </div>
              )}
            </section>
          </div>
        ) : (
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
        )}
      </div>
    </main>
  )
}
