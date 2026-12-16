import { lazy, Suspense, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useMutation, useQuery } from 'convex/react'
import { toast } from 'sonner'
import {
  CalendarDays,
  ChefHat,
  CheckCircle2,
  ChevronDown,
  Clock,
  Flag,
  Info,
  Map,
  MapPin,
  MessageSquareText,
  RotateCcw,
  School,
  Search,
  SlidersHorizontal,
  Utensils,
} from 'lucide-react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { getConvexErrorMessage, useAuth } from '@/app/authContext'
import { JanjiVsSajiCard } from '@/components/JanjiVsSajiCard'
import { EmptyState, SemanticBadge, SkeletonCard, TouchButton } from '@/components/ui'
import { getPublicComparison } from '@/lib/publicComparison'
import type { SlhsStatus } from '@/lib/slhs'
import { getPublicNoteLabel } from '@/lib/transparency'
import { cn, formatWib } from '@/lib/utils'
import '@/public-transparency.css'

const SemarangCivicMap = lazy(() =>
  import('@/components/SemarangCivicMap').then((m) => ({ default: m.SemarangCivicMap })),
)
const AnonymousReportModal = lazy(() =>
  import('@/components/AnonymousReportModal').then((m) => ({ default: m.AnonymousReportModal })),
)

const ReportReplyModal = lazy(() =>
  import('@/components/AnonymousReportModal').then((m) => ({ default: m.ReportReplyModal })),
)

const PUBLIC_TABS = [
  { hash: '#peta', label: 'Peta dapur', icon: Map },
  { hash: '#komparator', label: 'Janji vs. Saji', icon: Utensils },
  { hash: '#observasi', label: 'Laporan warga', icon: MessageSquareText },
] as const

const SLHS_FILTERS = {
  ALL: 'Semua SLHS',
  VALID: 'SLHS valid',
  SUSPENDED: 'Ditangguhkan',
  EXPIRED: 'Kedaluwarsa',
  UNVERIFIED: 'Belum terverifikasi',
} satisfies Record<SlhsStatus | 'ALL', string>

const CONDITION_FILTERS = {
  ALL: 'Semua kondisi',
  HOLD: 'Ada penundaan',
  NORMAL: 'Operasional normal',
} as const

const PCI_FILTERS = {
  ALL: 'Semua PCI',
  COMPLIANT: 'Patuh (≥85)',
  NEEDS_ATTENTION: 'Perlu evaluasi (<85)',
} as const

const HOLD_PUBLIC_STATUSES = new Set(['HOLD_VERIFICATION', 'HOLD_EXPIRED', 'OFFICIAL_RECALL'])
const REPORT_CATEGORY = {
  PORTION_MISMATCH: { label: 'Kesesuaian porsi', illustration: '/illustrations/public-report-portion.svg' },
  SENSORY_CONCERN: { label: 'Kondisi makanan', illustration: '/illustrations/public-report-sensory.svg' },
  POST_MEAL_SYMPTOM_NOTE: { label: 'Keluhan setelah makan', illustration: '/illustrations/public-report-health.svg' },
} as const
const REPORT_STATUS = {
  DILAPORKAN: { label: 'Dilaporkan', tone: 'neutral', icon: Clock },
  DIVERIFIKASI: { label: 'Diverifikasi', tone: 'caution', icon: Clock },
  DITINDAKLANJUTI: { label: 'Ditindaklanjuti', tone: 'safe', icon: CheckCircle2 },
} as const
const serviceDateFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeZone: 'Asia/Jakarta' })
const filtersInitial = { kitchen: '', school: null, date: '' }

export function PublicTransparencyPage() {
  const { isConvexReady, isSandbox, user, sessionToken } = useAuth()
  const { hash } = useLocation()
  const view = hash === '#komparator' || hash === '#observasi' ? hash : '#peta'
  const isMap = view === '#peta'
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [statusFilter, setStatusFilter] = useState<keyof typeof SLHS_FILTERS>('ALL')
  const [conditionFilter, setConditionFilter] = useState<keyof typeof CONDITION_FILTERS>('ALL')
  const [pciFilter, setPciFilter] = useState<keyof typeof PCI_FILTERS>('ALL')
  const [districtFilter, setDistrictFilter] = useState('')
  const [selectedKitchenId, setSelectedKitchenId] = useState<Id<'sppgKitchens'> | null>(null)
  const [comparisonSelection, setComparisonSelection] = useState<{
    kitchen: string
    school: string | null
    date: string
  }>(filtersInitial)
  const [reportTarget, setReportTarget] = useState<{
    kitchenId: Id<'sppgKitchens'> | null
    schoolId: Id<'schools'> | null
    deliveryId: Id<'batchDeliveries'> | null
  } | null>(null)
  const [replyId, setReplyId] = useState<Id<'publicReports'> | null>(null)
  const reportTrigger = useRef<HTMLElement | null>(null)
  const [nowMs] = useState(() => Date.now())
  const updateReportStatus = useMutation(api.transparency.updatePublicReportStatus)
  const [updatingReportId, setUpdatingReportId] = useState<Id<'publicReports'> | null>(null)

  async function handleAdvanceReportStatus(
    reportId: Id<'publicReports'>,
    nextStatus: 'DIVERIFIKASI' | 'DITINDAKLANJUTI',
  ) {
    if (!sessionToken) return
    setUpdatingReportId(reportId)
    try {
      await updateReportStatus({ sessionToken, reportId, status: nextStatus })
      toast.success(
        nextStatus === 'DIVERIFIKASI'
          ? 'Laporan ditandai diverifikasi.'
          : 'Laporan ditandai telah ditindaklanjuti.',
      )
    } catch (err) {
      toast.error(getConvexErrorMessage(err, 'Gagal memperbarui status laporan.'))
    } finally {
      setUpdatingReportId(null)
    }
  }

  const board = useQuery(
    api.transparency.getPublicBoard,
    isConvexReady
      ? {
          isSandbox,
          slhsStatus: isMap && statusFilter !== 'ALL' ? statusFilter : undefined,
          district: isMap ? districtFilter.trim() || undefined : undefined,
          includeCards: !isMap,
        }
      : 'skip',
  )

  const filteredKitchens = isMap
    ? board?.kitchens.filter((kitchen) => {
        const isHold = HOLD_PUBLIC_STATUSES.has(kitchen.latestBatchPublicStatus)
        if (conditionFilter === 'HOLD' && !isHold) return false
        if (conditionFilter === 'NORMAL' && isHold) return false
        if (pciFilter === 'COMPLIANT') return kitchen.avgPciScore !== null && kitchen.avgPciScore >= 85
        if (pciFilter === 'NEEDS_ATTENTION') return kitchen.avgPciScore !== null && kitchen.avgPciScore < 85
        return true
      }) ?? []
    : []
  const activeKitchen = filteredKitchens.find((kitchen) => kitchen._id === selectedKitchenId)
    ?? filteredKitchens[0]
  const comparison = view === '#komparator'
    ? getPublicComparison(board?.janjiVsSajiCards ?? [], comparisonSelection)
    : null
  const summary = board?.summary
  const metrics = [
    { icon: 'slhs', label: 'SLHS valid', value: summary && `${summary.validSlhsCount}/${summary.totalKitchens}` },
    { icon: 'schools', label: 'Sekolah penerima', value: summary?.totalSchools },
    { icon: 'pci', label: 'Rata-rata PCI', value: summary?.avgPciScore == null ? '—' : `${summary.avgPciScore}/100` },
    { icon: 'time', label: 'Tepat waktu', value: summary?.onTimeRatePct == null ? '—' : `${summary.onTimeRatePct}%` },
  ]

  function handleOpenReport(
    kitchenId?: Id<'sppgKitchens'>,
    schoolId?: Id<'schools'>,
    deliveryId?: Id<'batchDeliveries'>,
  ) {
    reportTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setReportTarget({
      kitchenId: kitchenId ?? activeKitchen?._id ?? null,
      schoolId: schoolId ?? null,
      deliveryId: deliveryId ?? null,
    })
  }

  function resetFilters() {
    setDistrictFilter('')
    setStatusFilter('ALL')
    setConditionFilter('ALL')
    setPciFilter('ALL')
  }

  const hasFilters = districtFilter.trim() !== '' || statusFilter !== 'ALL'
    || conditionFilter !== 'ALL' || pciFilter !== 'ALL'

  return (
    <main className="public-board pb-10 md:pb-7">
      <div className="public-hero">
        <img
          src="/illustrations/public-hero-landscape.svg"
          alt=""
          width={2880}
          height={378}
          fetchPriority="high"
          className="public-hero-art"
        />
        <div className="landing-container relative pt-5 text-center md:pt-[3.55rem] md:text-left">
          <p className="inline-flex min-h-8 items-center gap-2 rounded-full bg-white px-3 text-xs font-bold text-[#1763ac] md:min-h-9 md:px-4 md:text-sm">
            <MapPin size={17} aria-hidden="true" /> Kota &amp; Kabupaten Semarang
          </p>
          <h1 className="public-hero-title mt-2.5 font-extrabold text-curvis-ink md:mt-4">
            Papan <span className="md:text-[#216fc5]">Transparansi</span>
          </h1>
          <p className="mx-auto mt-1 max-w-[18.5rem] text-sm leading-relaxed text-muted-foreground md:mx-0 md:mt-2 md:max-w-[27rem] md:text-lg">
            Pantau dapur MBG dan bandingkan menu dengan porsi yang diterima sekolah.
          </p>
        </div>
      </div>

      <div className="landing-container relative -mt-5 md:-mt-[4.375rem]">
        <dl aria-label="Ringkasan wilayah" aria-busy={!summary} className="public-metrics portal-panel relative grid grid-cols-2 gap-y-8 px-3.5 py-5 md:grid-cols-4 md:gap-0 md:px-0 md:py-6">
          {metrics.map(({ icon, label, value }) => (
            <div key={icon} className="relative grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2 even:border-l even:pl-2.5 md:not-first:border-l md:gap-x-4 md:px-4 lg:px-[clamp(1rem,2.1vw,2rem)]">
              <dt className="col-start-2 row-start-2 self-start text-[0.6875rem] font-bold text-muted-foreground md:text-sm">
                {label}
              </dt>
              <dd className="col-start-2 row-start-1 text-xl leading-tight font-extrabold tracking-tight tabular-nums md:text-[clamp(1.35rem,2.15vw,1.875rem)]">
                {value ?? '—'}
              </dd>
              <img
                src={`/illustrations/public-metric-${icon}.svg`}
                width={64}
                height={64}
                alt=""
                className="col-start-1 row-span-2 row-start-1 size-10 md:size-[clamp(2.5rem,4.45vw,4rem)]"
              />
            </div>
          ))}
        </dl>

        <p className="mt-3.5 flex min-h-8 items-start gap-2 text-xs leading-relaxed text-muted-foreground md:mt-4 md:min-h-6 md:items-center">
          <Info size={15} className="mt-0.5 shrink-0 md:mt-0" aria-hidden="true" />
          Rata-rata PCI dan ketepatan waktu dihitung dari hingga 250 pemeriksaan terbaru per dapur.
        </p>

        <div className="public-controls mt-3 md:mt-5">
          <nav aria-label="Papan publik" className="public-tablist portal-tabs md:w-[min(100%,36.75rem)]">
            {PUBLIC_TABS.map(({ hash: tab, label, icon: Icon }) => (
              <Link key={tab} to={tab} aria-current={view === tab ? 'location' : undefined}>
                <Icon size={19} aria-hidden="true" className="hidden md:block" /> {label}
              </Link>
            ))}
          </nav>

          {isMap && (
            <div className="public-filters grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2.5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.69fr)] lg:gap-3">
              <label className="relative min-w-0">
                <Search size={20} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="search"
                  aria-label="Cari kecamatan"
                  value={districtFilter}
                  onChange={(event) => setDistrictFilter(event.target.value)}
                  placeholder="Cari kecamatan"
                  className="public-input h-12 pr-3 pl-11 text-sm"
                />
              </label>
              <TouchButton
                variant="outline"
                aria-expanded={filtersOpen}
                aria-controls="board-filters"
                onClick={() => setFiltersOpen((open) => !open)}
                className="border-[1.5px] border-[#b9d4ec] px-3.5 text-[#1763ac] lg:hidden"
              >
                <SlidersHorizontal size={17} aria-hidden="true" /> Filter{hasFilters ? ' aktif' : ''}
              </TouchButton>
              <div
                id="board-filters"
                className={cn(
                  'col-span-2 grid-cols-2 gap-2.5 lg:col-span-1 lg:grid lg:grid-cols-[repeat(3,minmax(0,1fr))_auto] lg:gap-3',
                  filtersOpen ? 'grid' : 'hidden',
                )}
              >
                <select aria-label="Status SLHS" value={statusFilter} className="public-input px-2.5 text-sm font-bold" onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)}>
                  {Object.entries(SLHS_FILTERS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
                <select aria-label="Kondisi distribusi" value={conditionFilter} className="public-input px-2.5 text-sm font-bold" onChange={(event) => setConditionFilter(event.target.value as typeof conditionFilter)}>
                  {Object.entries(CONDITION_FILTERS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
                <select aria-label="Skor PCI" value={pciFilter} className="public-input px-2.5 text-sm font-bold" onChange={(event) => setPciFilter(event.target.value as typeof pciFilter)}>
                  {Object.entries(PCI_FILTERS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
                <TouchButton variant="ghost" disabled={!hasFilters} onClick={resetFilters} className="px-2.5">
                  <RotateCcw size={16} aria-hidden="true" /> Reset
                </TouchButton>
              </div>
            </div>
          )}

          {comparison && comparison.batches.length > 0 && (
            <div className="public-filters grid grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] gap-2.5 md:grid-cols-[1fr_1fr_0.55fr] md:gap-3.5">
              <label className="public-select relative min-w-0">
                <ChefHat size={19} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-[#216fc5]" aria-hidden="true" />
                <select aria-label="Dapur SPPG" value={comparison.kitchen} className="text-sm font-bold"
                  onChange={(event) => setComparisonSelection({ ...filtersInitial, kitchen: event.target.value })}>
                  {[...comparison.kitchens].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                </select>
                <ChevronDown size={16} className="absolute top-1/2 right-3.5 -translate-y-1/2" aria-hidden="true" />
              </label>
              <label className="public-select relative min-w-0 max-md:col-span-2 max-md:row-start-2">
                <School size={19} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-[#216fc5]" aria-hidden="true" />
                <select aria-label="Sekolah penerima" value={comparison.school} className="text-sm font-bold"
                  onChange={(event) => setComparisonSelection({ kitchen: comparison.kitchen, school: event.target.value, date: '' })}>
                  <option value="">Semua sekolah</option>
                  {[...comparison.schools].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                </select>
                <ChevronDown size={16} className="absolute top-1/2 right-3.5 -translate-y-1/2" aria-hidden="true" />
              </label>
              <label className="public-select public-date-select relative min-w-0 max-md:col-start-2 max-md:row-start-1">
                <CalendarDays size={19} className="absolute top-1/2 left-3.5 hidden -translate-y-1/2 text-[#216fc5] md:block" aria-hidden="true" />
                <select aria-label="Tanggal distribusi" value={comparison.date} className="text-sm font-bold"
                  onChange={(event) => setComparisonSelection({ kitchen: comparison.kitchen, school: comparison.school, date: event.target.value })}>
                  {comparison.dates.map((date) => (
                    <option key={date} value={date}>{serviceDateFormat.format(new Date(`${date}T00:00:00+07:00`))}</option>
                  ))}
                </select>
                <ChevronDown size={16} className="absolute top-1/2 right-3.5 -translate-y-1/2" aria-hidden="true" />
              </label>
            </div>
          )}

          {board && board.kitchens.length > 0 && (
            <TouchButton
              className="w-full md:col-start-2 md:row-start-1 md:w-auto md:min-w-[13.625rem] md:self-center"
              onClick={() => {
                const card = comparison?.batches[0]
                const school = card?.schoolSamples.find((sample) => sample.schoolId === comparison?.school)
                handleOpenReport(card?.kitchenId, school?.schoolId, school?.deliveryId ?? undefined)
              }}
            >
              <Flag size={17} aria-hidden="true" /> Buat laporan anonim
            </TouchButton>
          )}
        </div>

        <div className="mt-5">
          {!isConvexReady ? (
            <EmptyState title="Layanan data sedang tidak terhubung" />
          ) : !board ? (
            <SkeletonCard lines={6} />
          ) : isMap ? (
            activeKitchen ? (
              <Suspense fallback={<SkeletonCard lines={6} />}>
                <SemarangCivicMap
                  kitchens={filteredKitchens}
                  selectedKitchenId={activeKitchen._id}
                  onSelectKitchen={setSelectedKitchenId}
                  onOpenReport={handleOpenReport}
                  nowMs={nowMs}
                />
              </Suspense>
            ) : (
              <EmptyState
                icon={<MapPin className="size-5" aria-hidden="true" />}
                title="Tidak ada dapur SPPG yang cocok"
                description="Coba ubah filter atau kata kunci kecamatan."
                action={hasFilters && <TouchButton variant="secondary" onClick={resetFilters}>Reset filter</TouchButton>}
              />
            )
          ) : comparison ? (
            <section id="komparator" aria-label="Janji versus Saji" className="space-y-5">
              {comparison.batches.length > 0 ? (
                comparison.batches.map((card) => (
                  <JanjiVsSajiCard
                    key={card.batchId}
                    card={card}
                    schoolId={comparison.school}
                    canSubmitClarification={user?.role === 'sppg_operator' && user.kitchenId === card.kitchenId && Boolean(sessionToken)}
                    sessionToken={sessionToken}
                    onOpenReport={handleOpenReport}
                  />
                ))
              ) : (
                <EmptyState icon={<Utensils className="size-5" aria-hidden="true" />} title="Belum ada perbandingan porsi yang dipublikasikan" />
              )}
            </section>
          ) : (
            <section id="observasi" aria-label="Laporan warga">
              {board.recentPublicReports.length === 0 ? (
                <EmptyState
                  icon={<MessageSquareText className="size-5" aria-hidden="true" />}
                  title="Belum ada laporan warga"
                  description="Orang tua dan komite sekolah dapat melaporkan kondisi makanan secara anonim."
                />
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 sm:gap-5">
                  {board.recentPublicReports.map((report) => {
                    const category = REPORT_CATEGORY[report.category]
                    const label = report.noteCode === 'AROMA_UNUSUAL_REPORTED' ? 'Aroma makanan' : category.label
                    const status = REPORT_STATUS[report.status]
                    const clarification = report.deliveryId
                      ? board.janjiVsSajiCards.find((card) => card.kitchenId === report.sppgId
                          && card.schoolSamples.some((sample) => sample.deliveryId === report.deliveryId))
                          ?.clarifications[0]
                      : undefined
                    return (
                      <article key={report._id} className="portal-panel space-y-4 p-4 sm:p-6">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2.5 sm:gap-4">
                            {category.illustration ? (
                              <img src={category.illustration} width={56} height={56} alt="" className="size-11 shrink-0 sm:size-14" />
                            ) : (
                              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-secondary text-[#216fc5] sm:size-14">
                                <MessageSquareText size={22} aria-hidden="true" />
                              </span>
                            )}
                            <div>
                              <h2 className="text-sm font-extrabold sm:text-lg">{label}</h2>
                              <time className="text-xs text-muted-foreground" dateTime={new Date(report.createdAt).toISOString()}>{formatWib(report.createdAt)}</time>
                            </div>
                          </div>
                          <SemanticBadge tone={status.tone}>
                            <status.icon className="size-3.5 shrink-0" aria-hidden="true" /> {status.label}
                          </SemanticBadge>
                        </div>
                        <p className="text-sm font-semibold">{getPublicNoteLabel(report.noteCode)}</p>
                        <div className="space-y-2 text-sm text-muted-foreground">
                          <p className="flex items-center gap-2"><School size={17} className="shrink-0" aria-hidden="true" /> {report.schoolName}</p>
                          <p className="flex items-center gap-2"><ChefHat size={17} className="shrink-0" aria-hidden="true" /> {report.kitchenName}</p>
                        </div>
                        {report.reply ? (
                          <div className="space-y-2 rounded-xl bg-[#edf7ff] p-4 text-sm">
                            <h3 className="font-bold text-[#1763ac]">Balasan {report.kitchenName}</h3>
                            <p className="wrap-anywhere whitespace-pre-wrap">{report.reply.text}</p>
                            {report.reply.photoUrl && (
                              <a href={report.reply.photoUrl} target="_blank" rel="noreferrer" className="block">
                                <img src={report.reply.photoUrl} alt="Foto pendukung balasan dapur" loading="lazy"
                                  className="max-h-60 rounded-xl object-contain" />
                              </a>
                            )}
                            <p className="text-xs text-[#49627e]">{formatWib(report.reply.createdAt)}</p>
                          </div>
                        ) : user?.role === 'sppg_operator' && user.kitchenId === report.sppgId && sessionToken && (
                          <>
                            <TouchButton type="button" variant="secondary" onClick={event => {
                              reportTrigger.current = event.currentTarget
                              setReplyId(report._id)
                            }}>
                              <MessageSquareText size={16} aria-hidden="true" /> Balas laporan
                            </TouchButton>
                            {replyId === report._id && (
                              <Suspense fallback={null}>
                                <ReportReplyModal report={report} sessionToken={sessionToken} onClose={() => {
                                  setReplyId(null)
                                  requestAnimationFrame(() => reportTrigger.current?.focus())
                                }} />
                              </Suspense>
                            )}
                          </>
                        )}
                        {clarification && (
                          <div className="border-t border-border pt-3 text-sm">
                            <h3 className="font-bold text-[#1763ac]">Tanggapan dapur untuk batch ini</h3>
                            <p className="mt-1 leading-relaxed text-muted-foreground">{clarification.responseText}</p>
                          </div>
                        )}
                        {sessionToken &&
                          report.status !== 'DITINDAKLANJUTI' &&
                          (user?.role === 'regulator_auditor' ||
                            (user?.role === 'school_pic' && user.schoolId === report.schoolId)) && (
                            <div className="flex flex-wrap gap-2 border-t border-border pt-3">
                              {report.status === 'DILAPORKAN' && (
                                <TouchButton
                                  type="button"
                                  variant="secondary"
                                  disabled={updatingReportId === report._id}
                                  onClick={() =>
                                    void handleAdvanceReportStatus(report._id, 'DIVERIFIKASI')
                                  }
                                >
                                  Verifikasi laporan
                                </TouchButton>
                              )}
                              <TouchButton
                                type="button"
                                variant="safe"
                                disabled={updatingReportId === report._id}
                                onClick={() =>
                                  void handleAdvanceReportStatus(report._id, 'DITINDAKLANJUTI')
                                }
                              >
                                Tandai ditindaklanjuti
                              </TouchButton>
                            </div>
                          )}
                      </article>
                    )
                  })}
                </div>
              )}
            </section>
          )}
        </div>

        {board && reportTarget && (
          <Suspense fallback={null}>
            <AnonymousReportModal
              open
              onOpenChange={(open) => {
                if (!open) {
                  setReportTarget(null)
                  requestAnimationFrame(() => reportTrigger.current?.focus())
                }
              }}
              kitchens={board.kitchens}
              initialKitchenId={reportTarget.kitchenId}
              initialSchoolId={reportTarget.schoolId}
              initialDeliveryId={reportTarget.deliveryId}
              isSandbox={isSandbox}
            />
          </Suspense>
        )}
      </div>
    </main>
  )
}
