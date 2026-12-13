import { lazy, Suspense, useMemo, useState } from 'react'
import { useQuery } from 'convex/react'
import {
  CheckCircle2,
  ClipboardList,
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
  { value: 'ALL', label: 'Semua SPPG' },
  { value: 'VALID', label: 'SLHS Valid' },
  { value: 'SUSPENDED', label: 'Ditangguhkan' },
  { value: 'EXPIRED', label: 'Kedaluwarsa' },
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
          slhsStatus: statusFilter === 'ALL' ? undefined : statusFilter,
          district: districtFilter.trim() || undefined,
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

  return (
    <main className="site-container py-6 sm:py-8">
      <div className="space-y-6">
        {/* Editorial Hero & Filter Header */}
        <section className="rounded-2xl border border-border bg-card p-5 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-3xl">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-widest text-safe">
                <ShieldCheck className="h-4 w-4" />
                <span>Papan Transparansi Publik · Akses Terbuka Tanpa Login</span>
              </div>
              <h1 className="mt-2 text-2xl font-bold tracking-tight text-primary sm:text-3xl">
                Peta SPPG, Komparator Janji vs. Saji &amp; Hak Jawab MBG Semarang
              </h1>
              <p className="mt-1.5 text-sm text-muted-foreground">
                Pantau validitas sertifikat SLHS, ketepatan jendela konsumsi 4 jam, perbandingan foto
                menu acuan terhadap porsi riil sekolah (Skor PCI 0–100%), serta klarifikasi resmi
                SPPG secara terbuka.
              </p>
            </div>

            {board && board.kitchens.length > 0 && (
              <TouchButton
                type="button"
                variant="primary"
                onClick={() => handleOpenReport()}
              >
                <Flag className="h-4 w-4" />
                <span>Observasi Warga Anonim</span>
              </TouchButton>
            )}
          </div>

          <div className="mt-5 space-y-3 border-t border-border pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {PUBLIC_STATUS_FILTERS.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setStatusFilter(item.value)}
                    className={cn(
                      'min-h-10 rounded-lg px-3 text-xs font-semibold transition',
                      statusFilter === item.value
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-secondary text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <input
                type="search"
                aria-label="Filter kecamatan Semarang"
                value={districtFilter}
                onChange={(e) => setDistrictFilter(e.target.value)}
                placeholder="Filter kecamatan (Tembalang, Banyumanik, Ungaran...)"
                className="min-h-10 w-full rounded-lg border border-border bg-background px-3 text-sm sm:w-80"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-semibold text-muted-foreground">Kondisi:</span>
                {CONDITION_FILTERS.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setConditionFilter(item.value)}
                    className={cn(
                      'min-h-9 rounded-lg border px-2.5 text-xs font-semibold transition',
                      conditionFilter === item.value
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-background text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-semibold text-muted-foreground">Skor PCI:</span>
                {PCI_FILTERS.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setPciFilter(item.value)}
                    className={cn(
                      'min-h-9 rounded-lg border px-2.5 text-xs font-semibold transition',
                      pciFilter === item.value
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-background text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {!isConvexReady ? (
          <EmptyState
            title="Layanan data sedang tidak terhubung"
            description="Muat ulang halaman beberapa saat lagi untuk menampilkan papan transparansi publik."
          />
        ) : !board ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <SkeletonCard lines={2} />
              <SkeletonCard lines={2} />
              <SkeletonCard lines={2} />
              <SkeletonCard lines={2} />
            </div>
            <SkeletonCard lines={5} />
          </div>
        ) : board.kitchens.length === 0 ? (
          <EmptyState
            icon={<MapPin className="h-5 w-5" />}
            title="Tidak ada dapur SPPG yang cocok"
            description="Coba ubah filter status SLHS atau kata kunci kecamatan Semarang."
          />
        ) : (
          <>
            {/* 4-KPI Summary Strip */}
            <section
              aria-label="Ringkasan capaian kepatuhan wilayah"
              className="grid grid-cols-2 gap-3 lg:grid-cols-4"
            >
              <div className="rounded-xl border border-safe-border bg-safe-bg p-4">
                <p className="text-xs font-medium text-safe">SLHS Valid Aktif</p>
                <p className="tabular-data mt-1 text-2xl font-bold text-safe">
                  {board.summary.validSlhsCount}/{board.summary.totalKitchens}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Melayani {board.summary.totalSchools} sekolah
                </p>
              </div>
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-xs font-medium text-muted-foreground">Rata-rata Skor PCI</p>
                <p className="tabular-data mt-1 text-2xl font-bold text-primary">
                  {board.summary.avgPciScore !== null ? `${board.summary.avgPciScore}/100` : '—'}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Kesesuaian 5 komponen wajib BGN
                </p>
              </div>
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-xs font-medium text-muted-foreground">Ketepatan Waktu ≤4 Jam</p>
                <p className="tabular-data mt-1 text-2xl font-bold text-primary">
                  {board.summary.onTimeRatePct !== null ? `${board.summary.onTimeRatePct}%` : '—'}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Kepatuhan jendela aman HACCP
                </p>
              </div>
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-xs font-medium text-muted-foreground">Hak Jawab &amp; Tiket</p>
                <p className="tabular-data mt-1 text-2xl font-bold text-primary">
                  {board.summary.clarificationsCount} · {board.recentPublicReports.length}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Klarifikasi SPPG · observasi warga
                </p>
              </div>
            </section>

            {/* Interactive Geospatial Semarang Civic Map + Scorecard */}
            {filteredKitchens.length === 0 ? (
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
            )}

            {/* Janji vs. Saji Visual Comparator Section */}
            <section id="komparator" aria-label="Komparator Janji versus Saji" className="scroll-mt-24 space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-safe">
                    <Utensils className="h-3.5 w-3.5" />
                    <span>Transparansi Porsi &amp; Pagu Resmi BGN</span>
                  </p>
                  <h2 className="mt-0.5 text-xl font-bold text-primary">
                    Komparator Visual Janji vs. Saji ({visibleCards.length})
                  </h2>
                </div>

                {activeKitchenId && (
                  <div className="inline-flex rounded-xl border border-border bg-card p-1 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setOnlySelectedKitchenCards(false)}
                      className={cn(
                        'min-h-9 rounded-lg px-3 transition',
                        !onlySelectedKitchenCards
                          ? 'bg-primary text-primary-foreground'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      Semua Dapur ({board.janjiVsSajiCards.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setOnlySelectedKitchenCards(true)}
                      className={cn(
                        'min-h-9 rounded-lg px-3 transition',
                        onlySelectedKitchenCards
                          ? 'bg-primary text-primary-foreground'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      Hanya Dapur Terpilih
                    </button>
                  </div>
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

            {/* Anonymous Citizen Report Queue & Legal Safeguards */}
            <section
              id="observasi"
              aria-label="Antrean observasi warga anonim"
              className="scroll-mt-24 rounded-2xl border border-border bg-card p-5 sm:p-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
                <div>
                  <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary">
                    <ClipboardList className="h-3.5 w-3.5 text-safe" />
                    <span>Pengawasan Partisipatif Berbasis Bukti (Zero-PII)</span>
                  </p>
                  <h2 className="mt-0.5 text-lg font-bold text-primary">
                    Status Antrean Tiket Observasi Warga ({board.recentPublicReports.length})
                  </h2>
                  <p className="mt-1 max-w-2xl text-xs text-muted-foreground">
                    Setiap tiket warga berstatus anonim (tanpa data pribadi sesuai UU PDP),
                    diteruskan ke verifikasi UKS sekolah, dan ditampilkan sejajar dengan Hak Jawab
                    SPPG.
                  </p>
                </div>

                <TouchButton
                  type="button"
                  variant="secondary"
                  onClick={() => handleOpenReport()}
                >
                  <Flag className="h-4 w-4" />
                  <span>Buat Tiket Anonim</span>
                </TouchButton>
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
