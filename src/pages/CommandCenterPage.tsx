import { lazy, Suspense, useMemo, useState } from 'react'
import { useQuery } from 'convex/react'
import { ClipboardList, History, MapPin, Network } from 'lucide-react'
import { Navigate } from 'react-router-dom'
import { api } from '../../convex/_generated/api'
import { useAuth } from '@/app/authContext'
import { EmptyState, SkeletonCard } from '@/components/ui'

const AuditTrailPanel = lazy(() =>
  import('@/components/AuditTrailPanel').then((m) => ({ default: m.AuditTrailPanel })),
)
const BlastRadiusGraph = lazy(() =>
  import('@/components/BlastRadiusGraph').then((m) => ({ default: m.BlastRadiusGraph })),
)
const RegistryPanel = lazy(() =>
  import('@/components/RegistryPanel').then((m) => ({ default: m.RegistryPanel })),
)
import { resolvePortalRedirect } from '@/lib/navigation'
import { getEffectiveSlhsStatus } from '@/lib/slhs'
import { cn } from '@/lib/utils'

export function CommandCenterPage() {
  const { isConvexReady, sessionToken, user, isLoadingUser, isSandbox } = useAuth()
  const isRegulator = user?.role === 'regulator_auditor' && Boolean(sessionToken)

  const [activeView, setActiveView] = useState<'blast' | 'registry' | 'audit'>('blast')
  const [nowMs] = useState(() => Date.now())

  const allKitchensInPartition = useQuery(
    api.kitchens.listKitchens,
    isConvexReady && isRegulator ? { isSandbox } : 'skip',
  )

  const stats = useMemo(() => {
    const list = allKitchensInPartition ?? []
    const validCount = list.filter(
      (k) => getEffectiveSlhsStatus(k.slhsStatus, k.slhsExpiresAt, nowMs) === 'VALID',
    ).length
    const lockedCount = list.length - validCount
    const totalSchools = list.reduce((sum, k) => sum + k.assignedSchoolCount, 0)
    return { total: list.length, validCount, lockedCount, totalSchools }
  }, [allKitchensInPartition, nowMs])

  const views = [
    { id: 'blast', label: 'Peta dampak', icon: Network },
    { id: 'registry', label: 'Registri', icon: ClipboardList },
    { id: 'audit', label: 'Jejak audit', icon: History },
  ] as const

  const redirectTo = resolvePortalRedirect({
    requiredRole: 'regulator_auditor',
    userRole: user?.role,
    hasSession: Boolean(sessionToken),
    isLoadingUser,
    isConvexReady,
  })
  if (redirectTo) {
    return <Navigate to={redirectTo} replace />
  }

  return (
    <main className="public-board pb-10 md:pb-8">
      <div className="print-hide portal-scenic-hero">
        <img
          src="/illustrations/pengawas-hero-landscape.svg"
          alt=""
          width={2880}
          height={296}
          fetchPriority="high"
          className="portal-scenic-hero-art"
        />
        <div className="landing-container relative pt-5 pb-14 text-center md:pt-10 md:pb-16 md:text-left">
          <p className="inline-flex min-h-8 items-center gap-2 rounded-full bg-white px-3 text-xs font-bold text-[#1763ac] md:min-h-9 md:px-4 md:text-sm">
            <MapPin size={17} aria-hidden="true" /> Kota &amp; Kabupaten Semarang
          </p>
          <h1 className="public-hero-title mt-2.5 font-extrabold text-curvis-ink md:mt-4">
            Pusat <span className="text-[#216fc5]">Pengawasan</span>
          </h1>
          <p className="mt-1.5 text-sm font-bold text-[#4d6680] md:text-base">
            {allKitchensInPartition
              ? `${stats.total} dapur SPPG · ${stats.totalSchools} sekolah penerima`
              : 'Memuat ringkasan wilayah…'}
          </p>
        </div>
      </div>

      <div className="landing-container relative -mt-8 space-y-5 md:-mt-9 md:space-y-6">
        {!isConvexReady ? (
          <EmptyState
            title="Layanan data sedang tidak terhubung"
            description="Muat ulang halaman beberapa saat lagi untuk mengakses pusat pengawasan."
          />
        ) : isLoadingUser || !sessionToken ? (
          <SkeletonCard lines={4} />
        ) : (
          <>
            <div
              role="group"
              aria-label="Bagian pengawasan"
              className="print-hide portal-panel grid grid-cols-3 gap-1.5 rounded-[1.25rem] p-1.5"
            >
              {views.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={activeView === id}
                  onClick={() => setActiveView(id)}
                  className={cn(
                    'flex min-h-12 items-center justify-center gap-2 rounded-[0.875rem] px-2 py-2 text-xs font-extrabold transition-all sm:text-sm',
                    activeView === id
                      ? 'bg-[#e8f4ff] text-[#216fc5] shadow-[0_2px_0_#c6e1f7]'
                      : 'text-[#4e647c] hover:bg-[#f5faff] hover:text-curvis-ink',
                  )}
                >
                  <Icon className="hidden h-4 w-4 shrink-0 sm:block" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            {activeView === 'blast' ? (
              <Suspense fallback={<SkeletonCard lines={5} />}>
                <BlastRadiusGraph
                  isRegulator={isRegulator}
                  sessionToken={sessionToken}
                />
              </Suspense>
            ) : activeView === 'audit' ? (
              <Suspense fallback={<SkeletonCard lines={5} />}>
                <AuditTrailPanel isSandbox={isSandbox} sessionToken={sessionToken} />
              </Suspense>
            ) : (
              <Suspense fallback={<SkeletonCard lines={5} />}>
                <RegistryPanel
                  isSandbox={isSandbox}
                  sessionToken={sessionToken}
                  nowMs={nowMs}
                  validCount={stats.validCount}
                  lockedCount={stats.lockedCount}
                />
              </Suspense>
            )}
          </>
        )}
      </div>
    </main>
  )
}
