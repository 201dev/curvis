import { lazy, Suspense, useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { RegionSummary } from '@/components/ui/RegionSummary'
import { useQuery } from 'convex/react'
import {
  CheckCircle2,
  Map,
  RotateCcw,
  Search,
  SlidersHorizontal,
  School,
  Clock,
  Flag,
  MapPin,
  MessageSquareQuote,
  ShieldCheck,
  Utensils,
} from 'lucide-react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { useAuth } from '@/app/authContext'
import { JanjiVsSajiCard } from '@/components/JanjiVsSajiCard'
import { EmptyState, SemanticBadge, SkeletonCard, TouchButton } from '@/components/ui'

const SemarangCivicMap = lazy(() =>
  import('@/components/SemarangCivicMap').then((m) => ({ default: m.SemarangCivicMap })),
)
const AnonymousReportModal = lazy(() =>
  import('@/components/AnonymousReportModal').then((m) => ({ default: m.AnonymousReportModal })),
)
import type { SlhsStatus } from '@/lib/slhs'
import {
  getPublicCategoryLabel,
  getPublicNoteLabel,
  PUBLIC_REPORT_STATUS_META,
} from '@/lib/transparency'
import { cn, formatWib } from '@/lib/utils'

const PUBLIC_STATUS_FILTERS: ReadonlyArray<{ value: SlhsStatus | 'ALL'; label: string }> = [
  { value: 'ALL', label: 'Semua SLHS' },
  { value: 'VALID', label: 'SLHS Valid' },
  { value: 'SUSPENDED', label: 'Ditangguhkan' },
  { value: 'EXPIRED', label: 'Kedaluwarsa' },
  { value: 'UNVERIFIED', label: 'Belum terverifikasi' },
]

type ConditionFilter = 'ALL' | 'HOLD' | 'NORMAL'
type PciFilter = 'ALL' | 'COMPLIANT' | 'NEEDS_ATTENTION'

const CONDITION_FILTERS: ReadonlyArray<{ value: ConditionFilter; label: string }> = [
  { value: 'ALL', label: 'Semua Kondisi' },
  { value: 'HOLD', label: 'Ada Penundaan' },
  { value: 'NORMAL', label: 'Operasional Normal' },
]

const PCI_FILTERS: ReadonlyArray<{ value: PciFilter; label: string }> = [
  { value: 'ALL', label: 'Semua PCI' },
  { value: 'COMPLIANT', label: 'Patuh (≥85)' },
  { value: 'NEEDS_ATTENTION', label: 'Perlu Evaluasi (<85)' },
]

const HOLD_PUBLIC_STATUSES = new Set(['HOLD_VERIFICATION', 'HOLD_EXPIRED', 'OFFICIAL_RECALL'])

export function PublicTransparencyPage() {
  const { isConvexReady, isSandbox, user, sessionToken } = useAuth()
  const { hash } = useLocation()
  const view = hash === '#komparator' || hash === '#observasi' ? hash : '#peta'
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [statusFilter, setStatusFilter] = useState<SlhsStatus | 'ALL'>('ALL')
  const [conditionFilter, setConditionFilter] = useState<ConditionFilter>('ALL')
  const [pciFilter, setPciFilter] = useState<PciFilter>('ALL')
  const [districtFilter, setDistrictFilter] = useState('')
  const [selectedKitchenId, setSelectedKitchenId] = useState<Id<'sppgKitchens'> | null>(null)
  const [onlySelectedKitchenCards, setOnlySelectedKitchenCards] = useState(false)
  const [reportModalOpen, setReportModalOpen] = useState(false)
  const [reportTarget, setReportTarget] = useState<{
    kitchenId: Id<'sppgKitchens'> | null
    schoolId: Id<'schools'> | null
    deliveryId: Id<'batchDeliveries'> | null
  }>({ kitchenId: null, schoolId: null, deliveryId: null })
  const [nowMs] = useState(() => Date.now())

  const board = useQuery(
    api.transparency.getPublicBoard,
    isConvexReady
      ? {
          isSandbox,
          slhsStatus: view === '#observasi' || statusFilter === 'ALL' ? undefined : statusFilter,
          district: view === '#observasi' ? undefined : districtFilter.trim() || undefined,
        }
      : 'skip',
  )

  const filteredKitchens = useMemo(() => {
    if (!board) return []
    return board.kitchens.filter((k) => {
      const isHold = HOLD_PUBLIC_STATUSES.has(k.latestBatchPublicStatus)
      if (conditionFilter === 'HOLD' && !isHold) return false
      if (conditionFilter === 'NORMAL' && isHold) return false
      if (pciFilter === 'COMPLIANT' && (k.avgPciScore === null || k.avgPciScore < 85)) return false
      if (pciFilter === 'NEEDS_ATTENTION' && (k.avgPciScore === null || k.avgPciScore >= 85)) {
        return false
      }
      return true
    })
  }, [board, conditionFilter, pciFilter])

  const activeKitchenId = useMemo(() => {
    if (filteredKitchens.length === 0) return null
    if (selectedKitchenId && filteredKitchens.some((k) => k._id === selectedKitchenId)) {
      return selectedKitchenId
    }
    return filteredKitchens[0]!._id
  }, [filteredKitchens, selectedKitchenId])

  const visibleCards = useMemo(() => {
    if (!board) return []
    return board.janjiVsSajiCards.filter((card) => {
      if (onlySelectedKitchenCards && activeKitchenId && card.kitchenId !== activeKitchenId) {
        return false
      }
      const isHold = HOLD_PUBLIC_STATUSES.has(card.publicStatus)
      if (conditionFilter === 'HOLD' && !isHold) return false
      if (conditionFilter === 'NORMAL' && isHold) return false
      if (pciFilter === 'COMPLIANT' && (card.avgPciScore === null || card.avgPciScore < 85)) {
        return false
      }
      if (
        pciFilter === 'NEEDS_ATTENTION' &&
        (card.avgPciScore === null || card.avgPciScore >= 85)
      ) {
        return false
      }
      return true
    })
  }, [board, onlySelectedKitchenCards, activeKitchenId, conditionFilter, pciFilter])

  function handleOpenReport(
    kitchenId?: Id<'sppgKitchens'>,
    schoolId?: Id<'schools'>,
    deliveryId?: Id<'batchDeliveries'>,
  ) {
    setReportTarget({
      kitchenId: kitchenId ?? activeKitchenId ?? null,
      schoolId: schoolId ?? null,
      deliveryId: deliveryId ?? null,
    })
    setReportModalOpen(true)
  }

  function resetFilters() {
    setDistrictFilter('')
    setStatusFilter('ALL')
    setConditionFilter('ALL')
    setPciFilter('ALL')
    setOnlySelectedKitchenCards(false)
  }

  const hasFilters = Boolean(
    districtFilter ||
    statusFilter !== 'ALL' ||
    conditionFilter !== 'ALL' ||
    pciFilter !== 'ALL' ||
    onlySelectedKitchenCards,
  )

  return (
    <main className="site-container py-6 sm:pb-14">
      <div className="space-y-4 sm:space-y-6">
        <div className="flex items-center justify-between gap-3 sm:gap-6">
          <div>
            <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-curvis-blue-deep sm:text-sm">
              <MapPin size={16} /> Kota &amp; Kabupaten Semarang
            </p>
            <h1 className="portal-title">Papan Transparansi</h1>
            <p className="mt-2 max-w-lg text-sm leading-relaxed text-muted-foreground sm:text-base">
              Pantau dapur MBG dan bandingkan menu dengan porsi yang diterima sekolah.
            </p>
          </div>
          <img
            src="/illustrations/step-public-scene.svg"
            alt=""
            className="w-[26%] max-w-44 shrink-0 lg:mr-8"
          />
        </div>

        {board ? (
          <RegionSummary
            metrics={[
              {
                label: 'SLHS valid',
                value: board.summary.validSlhsCount + '/' + board.summary.totalKitchens,
                icon: ShieldCheck,
                tone: 'green',
              },
              {
                label: 'Sekolah penerima',
                value: board.summary.totalSchools,
                icon: School,
                tone: 'blue',
              },
              {
                label: 'Rata-rata PCI',
                value:
                  board.summary.avgPciScore === null ? '–' : board.summary.avgPciScore + '/100',
                icon: Utensils,
                tone: 'amber',
              },
              {
                label: 'Tepat waktu',
                value:
                  board.summary.onTimeRatePct === null ? '–' : board.summary.onTimeRatePct + '%',
                icon: Clock,
                tone: 'blue',
              },
            ]}
          />
        ) : (
          <div className="portal-panel h-36 animate-pulse lg:h-26" />
        )}

        <p className="text-sm text-muted-foreground">Rata-rata PCI dan ketepatan waktu dihitung dari hingga 250 pemeriksaan terbaru per dapur.</p>

        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <nav aria-label="Papan publik" className="portal-tabs flex-1 md:max-w-[34rem]">
            <Link to="#peta" aria-current={view === '#peta' ? 'location' : undefined}>
              <Map size={18} /> Peta dapur
            </Link>
            <Link to="#komparator" aria-current={view === '#komparator' ? 'location' : undefined}>
              <Utensils size={18} /> Janji vs. Saji
            </Link>
            <Link to="#observasi" aria-current={view === '#observasi' ? 'location' : undefined}>
              <MessageSquareQuote size={18} /> Laporan warga
            </Link>
          </nav>
          {board && board.kitchens.length > 0 && (
            <TouchButton onClick={() => handleOpenReport()}>
              <Flag size={17} /> Buat laporan anonim
            </TouchButton>
          )}
        </div>

        {view !== '#observasi' && (
          <div className="grid grid-cols-[1fr_auto] items-center gap-2 text-sm font-semibold lg:grid-cols-[2fr_3fr]">
            <label className="relative min-w-0">
              <Search
                size={18}
                aria-hidden="true"
                className="absolute top-1/2 left-4 -translate-y-1/2 text-muted-foreground"
              />
              <input
                type="search"
                aria-label="Cari kecamatan"
                value={districtFilter}
                onChange={(e) => setDistrictFilter(e.target.value)}
                placeholder="Cari kecamatan"
                className="w-full pr-3 pl-11 font-medium"
              />
            </label>
            <TouchButton
              variant="secondary"
              aria-expanded={filtersOpen}
              aria-controls="board-filters"
              onClick={() => setFiltersOpen(!filtersOpen)}
              className="px-3 lg:hidden"
            >
              <SlidersHorizontal size={17} /> Filter{hasFilters ? ' aktif' : ''}
            </TouchButton>
            <div
              id="board-filters"
              className={cn(
                'col-span-2 grid-cols-2 gap-2 lg:col-span-1 lg:grid lg:grid-cols-[1fr_1fr_1fr_auto]',
                filtersOpen ? 'grid' : 'hidden',
              )}
            >
              <select
                aria-label="Status SLHS"
                value={statusFilter}
                className="px-2"
                onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              >
                {PUBLIC_STATUS_FILTERS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
              <select
                aria-label="Kondisi distribusi"
                value={conditionFilter}
                className="px-2"
                onChange={(e) => setConditionFilter(e.target.value as ConditionFilter)}
              >
                {CONDITION_FILTERS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
              <select
                aria-label="Skor PCI"
                value={pciFilter}
                className="px-2"
                onChange={(e) => setPciFilter(e.target.value as PciFilter)}
              >
                {PCI_FILTERS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
              <TouchButton
                variant="ghost"
                disabled={!hasFilters}
                onClick={resetFilters}
                className="px-2"
              >
                <RotateCcw size={16} /> Reset
              </TouchButton>
            </div>
          </div>
        )}

        {!isConvexReady ? (
          <EmptyState
            title="Layanan data sedang tidak terhubung"
            description="Muat ulang halaman beberapa saat lagi untuk menampilkan papan transparansi publik."
          />
        ) : !board ? (
          <SkeletonCard lines={5} />
        ) : board.kitchens.length === 0 ? (
          <EmptyState
            action={
              <TouchButton variant="secondary" onClick={resetFilters}>
                Reset filter
              </TouchButton>
            }
            icon={<MapPin className="h-5 w-5" />}
            title="Tidak ada dapur SPPG yang cocok"
            description="Coba ubah filter status SLHS atau kata kunci kecamatan Semarang."
          />
        ) : (
          <>
            {view === '#peta' &&
              (filteredKitchens.length === 0 ? (
                <EmptyState
                  icon={<MapPin className="h-5 w-5" />}
                  title="Tidak ada dapur yang sesuai filter kondisi/PCI"
                  description="Reset filter kondisi atau skor PCI untuk melihat seluruh sebaran SPPG Semarang."
                  action={
                    <TouchButton
                      type="button"
                      variant="secondary"
                      onClick={() => {
                        setConditionFilter('ALL')
                        setPciFilter('ALL')
                      }}
                    >
                      Reset Filter Kondisi &amp; PCI
                    </TouchButton>
                  }
                />
              ) : (
                <Suspense fallback={<SkeletonCard lines={6} />}>
                  <SemarangCivicMap
                    kitchens={filteredKitchens}
                    selectedKitchenId={activeKitchenId}
                    onSelectKitchen={(id) => setSelectedKitchenId(id)}
                    onOpenReport={(kId, sId) => handleOpenReport(kId, sId)}
                    nowMs={nowMs}
                  />
                </Suspense>
              ))}

            {/* Janji vs. Saji Visual Comparator Section */}
            {view === '#komparator' && (
              <section id="komparator" aria-label="Janji versus Saji" className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-extrabold tracking-tight">
                      Janji vs. Saji ({visibleCards.length})
                    </h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Bandingkan anggaran, foto porsi, dan skor kesesuaian porsi (PCI).
                    </p>
                  </div>
                  {activeKitchenId && (
                    <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
                      <input
                        type="checkbox"
                        className="size-5"
                        checked={onlySelectedKitchenCards}
                        onChange={(e) => setOnlySelectedKitchenCards(e.target.checked)}
                      />
                      Hanya {filteredKitchens.find((k) => k._id === activeKitchenId)?.name}
                    </label>
                  )}
                </div>

                {visibleCards.length === 0 ? (
                  <EmptyState
                    icon={<Utensils className="h-5 w-5" />}
                    title="Belum ada batch terpublikasi untuk filter ini"
                    description="Tampilkan semua dapur untuk meninjau komparator foto menu acuan vs porsi sekolah."
                    action={
                      onlySelectedKitchenCards ? (
                        <TouchButton
                          type="button"
                          variant="secondary"
                          onClick={() => setOnlySelectedKitchenCards(false)}
                        >
                          Tampilkan Semua Dapur
                        </TouchButton>
                      ) : undefined
                    }
                  />
                ) : (
                  <div className="space-y-4">
                    {visibleCards.map((card) => {
                      const canClarify =
                        user?.role === 'sppg_operator' &&
                        user.kitchenId === card.kitchenId &&
                        Boolean(sessionToken)
                      return (
                        <JanjiVsSajiCard
                          key={card.batchId}
                          card={card}
                          canSubmitClarification={canClarify}
                          sessionToken={sessionToken}
                          onOpenReport={(kId, sId, dId) => handleOpenReport(kId, sId, dId)}
                        />
                      )
                    })}
                  </div>
                )}
              </section>
            )}
            {view === '#observasi' && (
              <section id="observasi" className="portal-panel p-5 sm:p-6">
                <h2 className="text-xl font-extrabold tracking-tight">
                  Laporan warga ({board.recentPublicReports.length})
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
                  <p>UKS meninjau setiap laporan anonim.</p>
                  <Link
                    className="inline-flex min-h-11 items-center gap-1.5 font-bold text-[#155f9f] hover:underline"
                    to="#komparator"
                  >
                    <MessageSquareQuote size={17} />
                    Lihat klarifikasi dapur ({board.summary.clarificationsCount})
                  </Link>
                </div>

                {board.recentPublicReports.length === 0 ? (
                  <EmptyState
                    className="mt-4"
                    icon={<MessageSquareQuote className="h-5 w-5" />}
                    title="Belum ada tiket observasi warga tercatat"
                    description="Orang tua atau komite sekolah dapat mengirim observasi porsi atau kesegaran makanan secara anonim kapan saja."
                  />
                ) : (
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    {board.recentPublicReports.map((report) => {
                      const statusMeta = PUBLIC_REPORT_STATUS_META[report.status]
                      const tone =
                        report.status === 'DITINDAKLANJUTI'
                          ? 'safe'
                          : report.status === 'DIVERIFIKASI'
                            ? 'caution'
                            : 'neutral'
                      return (
                        <article
                          key={report._id}
                          className="rounded-xl border border-border bg-background p-4 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="tabular-data rounded-md bg-secondary px-2 py-0.5 font-mono font-bold text-primary">
                              {report.kitchenCode}
                            </span>
                            <SemanticBadge tone={tone}>
                              {report.status === 'DITINDAKLANJUTI' ? (
                                <CheckCircle2 className="h-3 w-3" />
                              ) : (
                                <Clock className="h-3 w-3" />
                              )}
                              <span>{statusMeta.label}</span>
                            </SemanticBadge>
                          </div>

                          <p className="mt-2 font-bold text-primary">
                            {getPublicCategoryLabel(report.category)}
                          </p>
                          <p className="mt-0.5 text-muted-foreground">
                            {getPublicNoteLabel(report.noteCode)}
                          </p>

                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2 text-[11px] text-muted-foreground">
                            <span className="font-medium text-foreground">
                              {report.schoolName} · {report.kitchenName}
                            </span>
                            <span className="tabular-data">{formatWib(report.createdAt)}</span>
                          </div>
                        </article>
                      )
                    })}
                  </div>
                )}
              </section>
            )}

            {reportModalOpen && (
              <Suspense fallback={null}>
                <AnonymousReportModal
                  key={`${reportModalOpen}:${reportTarget.kitchenId ?? ''}:${reportTarget.schoolId ?? ''}`}
                  open={reportModalOpen}
                  onOpenChange={setReportModalOpen}
                  kitchens={board.kitchens}
                  initialKitchenId={reportTarget.kitchenId}
                  initialSchoolId={reportTarget.schoolId}
                  initialDeliveryId={reportTarget.deliveryId}
                  isSandbox={isSandbox}
                />
              </Suspense>
            )}
          </>
        )}
      </div>
    </main>
  )
}
