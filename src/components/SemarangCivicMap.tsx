import { useCallback, useRef, useState } from 'react'
import { LeafletCivicMap } from './LeafletCivicMap'
import { ChefHat, ChevronDown, Clock, Flag, MapPin, Maximize, School, ShieldCheck } from 'lucide-react'
import type { Id } from '../../convex/_generated/dataModel'
import { IklChecklistGrid, SlhsStatusBadge } from '@/components/StatusBadge'
import { SemanticBadge, TouchButton } from '@/components/ui'
import { getEffectiveSlhsStatus, type IklChecklist, type SlhsStatus } from '@/lib/slhs'
import type { PublicBatchStatus } from '@/lib/transparency'
import { cn, formatIdr, formatWib } from '@/lib/utils'

export interface CivicMapSchool {
  _id: Id<'schools'>
  npsn: string
  name: string
  district: string
  educationTier: 'SMALL_13K' | 'LARGE_15K'
  studentCount: number
  lat: number
  lng: number
}

export interface CivicMapKitchen {
  _id: Id<'sppgKitchens'>
  kitchenCode: string
  name: string
  district: string
  lat: number
  lng: number
  slhsStatus: SlhsStatus
  slhsNumber: string
  slhsExpiresAt: number
  dailyCapacity: number
  iklChecklist: IklChecklist
  iklScore: number
  assignedSchools: CivicMapSchool[]
  avgPciScore: number | null
  onTimeRatePct: number | null
  latestBatchPublicStatus: PublicBatchStatus
  latestBatchPublicLabel: string
  latestSlhsReason: string | null
  batchesCount: number
  clarificationsCount: number
  publicReportsCount: number
}

// Geographic bounding box covering Kota & Kabupaten Semarang (Semarang Tengah -> Ungaran)
const MAP_BOUNDS = {
  minLat: -7.175,
  maxLat: -6.94,
  minLng: 110.34,
  maxLng: 110.505,
  width: 684,
  height: 528,
  padX: 48,
  padY: 112,
} as const

function projectPoint(lat: number, lng: number): { x: number; y: number } {
  const usableW = MAP_BOUNDS.width - MAP_BOUNDS.padX * 2
  const usableH = MAP_BOUNDS.height - MAP_BOUNDS.padY - 40
  const xRatio = (lng - MAP_BOUNDS.minLng) / (MAP_BOUNDS.maxLng - MAP_BOUNDS.minLng)
  const yRatio = (MAP_BOUNDS.maxLat - lat) / (MAP_BOUNDS.maxLat - MAP_BOUNDS.minLat)
  return {
    x: MAP_BOUNDS.padX + Math.max(0, Math.min(1, xRatio)) * usableW,
    y: MAP_BOUNDS.padY + Math.max(0, Math.min(1, yRatio)) * usableH,
  }
}

// Offsets in map units keep district names clear of nearby delivery markers.
const DISTRICT_LABELS = [
  { label: 'Semarang Tengah', x: 202, y: 160 },
  { label: 'Pedurungan', x: 520, y: 198 },
  { label: 'Gunungpati', x: 190, y: 348 },
  { label: 'Tembalang', x: 505, y: 323 },
  { label: 'Ungaran', x: 319, y: 479 },
] as const

export function SemarangCivicMap({
  kitchens,
  selectedKitchenId,
  onSelectKitchen,
  onOpenReport,
  nowMs,
}: {
  kitchens: CivicMapKitchen[]
  selectedKitchenId: Id<'sppgKitchens'> | null
  onSelectKitchen: (kitchenId: Id<'sppgKitchens'>) => void
  onOpenReport: (kitchenId: Id<'sppgKitchens'>, schoolId?: Id<'schools'>) => void
  nowMs: number
}) {
  const mapCanvas = useRef<HTMLDivElement>(null)
  const [mapFailed, setMapFailed] = useState(false)
  const handleMapError = useCallback(() => setMapFailed(true), [])
  const mapKey = import.meta.env.VITE_MAPTILER_KEY as string | undefined
  const selectedKitchen = kitchens.find((k) => k._id === selectedKitchenId) ?? kitchens[0] ?? null

  if (!selectedKitchen) return null

  const selectedPos = projectPoint(selectedKitchen.lat, selectedKitchen.lng)
  const hasTiles = Boolean(mapKey && !mapFailed)
  const tooltipX = Math.max(130, Math.min(554, selectedPos.x))

  return (
    <section
      aria-label="Peta geospasial SPPG Kota dan Kabupaten Semarang"
      className="grid gap-5 lg:grid-cols-[minmax(0,1.53fr)_minmax(0,1fr)]"
    >
      <div className="portal-panel flex flex-col p-4 md:p-[1.35rem]">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-extrabold tracking-tight">Sebaran dapur</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {kitchens.length} dapur · {kitchens.reduce((sum, kitchen) => sum + kitchen.assignedSchools.length, 0)} sekolah
            </p>
          </div>
          <label className="public-select relative w-full min-w-0 md:w-[min(100%,16.25rem)]">
            <ChefHat className="absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-[#216fc5]" aria-hidden="true" />
            <select
              className="text-sm font-bold"
              aria-label="Pilih dapur di peta"
              value={selectedKitchen._id}
              onChange={(event) => onSelectKitchen(event.target.value as Id<'sppgKitchens'>)}
            >
              {kitchens.map((kitchen) => (
                <option key={kitchen._id} value={kitchen._id}>{kitchen.name}</option>
              ))}
            </select>
            <ChevronDown className="absolute top-1/2 right-3.5 size-4 -translate-y-1/2" aria-hidden="true" />
          </label>
        </div>

        <div ref={mapCanvas} className="public-map-canvas relative isolate overflow-hidden rounded-2xl border border-border bg-[#eaf2ed]">
          {mapKey && hasTiles ? (
            <LeafletCivicMap
              kitchens={kitchens}
              selectedKitchen={selectedKitchen}
              onSelectKitchen={onSelectKitchen}
              nowMs={nowMs}
              apiKey={mapKey}
              onError={handleMapError}
            />
          ) : (
            <>
              <svg
                viewBox={`0 0 ${MAP_BOUNDS.width} ${MAP_BOUNDS.height}`}
                preserveAspectRatio="none"
                role="group"
                aria-label="Peta skematis lokasi dapur dan sekolah penerima"
                className="size-full select-none"
              >
                <image href="/illustrations/public-map-landscape.svg" width={684} height={528} aria-hidden="true" />
                <g aria-hidden="true" fill="#395978" textAnchor="middle" fontSize="15" fontWeight="700">
                  <text x="342" y="44" letterSpacing="2">LAUT JAWA</text>
                  {DISTRICT_LABELS.map(({ label, x, y }) => <text key={label} x={x} y={y}>{label}</text>)}
                </g>
                {selectedKitchen.assignedSchools.map((school) => {
                  const position = projectPoint(school.lat, school.lng)
                  return (
                    <g key={school._id}>
                      <line x1={selectedPos.x} y1={selectedPos.y} x2={position.x} y2={position.y}
                        stroke="#1763ac" strokeWidth="2" strokeDasharray="5 4" vectorEffect="non-scaling-stroke" />
                      <circle cx={position.x} cy={position.y} r="6" fill="#fff" stroke="#1763ac" strokeWidth="2" vectorEffect="non-scaling-stroke" />
                      <title>{school.name}</title>
                    </g>
                  )
                })}
                {kitchens.map((kitchen) => {
                  const position = projectPoint(kitchen.lat, kitchen.lng)
                  const valid = getEffectiveSlhsStatus(kitchen.slhsStatus, kitchen.slhsExpiresAt, nowMs) === 'VALID'
                  const isSelected = kitchen._id === selectedKitchen._id
                  const isHold = kitchen.latestBatchPublicStatus === 'HOLD_VERIFICATION'
                    || kitchen.latestBatchPublicStatus === 'HOLD_EXPIRED'
                    || kitchen.latestBatchPublicStatus === 'OFFICIAL_RECALL'
                  const fill = !valid ? '#c81e1e' : isHold ? '#b45309' : '#0b916a'

                  return (
                    <g
                      key={kitchen._id}
                      transform={`translate(${position.x} ${position.y})`}
                      role="button"
                      tabIndex={0}
                      aria-label={`Pilih ${kitchen.name}, ${kitchen.district}`}
                      aria-pressed={isSelected}
                      onClick={() => onSelectKitchen(kitchen._id)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault()
                          onSelectKitchen(kitchen._id)
                        }
                      }}
                      className="cursor-pointer"
                    >
                      <circle r="22" fill="transparent" stroke="transparent" strokeWidth="30" vectorEffect="non-scaling-stroke" />
                      <path
                        d="M0-38a19 19 0 0 1 19 19C19-9 11 0 0 10-11 0-19-9-19-19A19 19 0 0 1 0-38Z"
                        fill={fill}
                        stroke={isSelected ? '#152942' : '#fff'}
                        strokeWidth={isSelected ? 3 : 2}
                        vectorEffect="non-scaling-stroke"
                      />
                      <text y="-13" fill="white" textAnchor="middle" fontSize="17" fontWeight="800">
                        {kitchen.kitchenCode.slice(-2)}
                      </text>
                      <title>{kitchen.name}</title>
                    </g>
                  )
                })}
                <g aria-hidden="true" className="hidden md:block" pointerEvents="none">
                  <rect x={tooltipX - 122} y={selectedPos.y - 85} width="244" height="34" rx="10" fill="white" stroke="#c9e0f3" />
                  <text x={tooltipX} y={selectedPos.y - 63} textAnchor="middle" fontSize="14" fontWeight="800" fill="#152942">
                    {selectedKitchen.name}
                  </text>
                </g>
              </svg>
              <span className="absolute bottom-1 right-1 rounded bg-white/95 px-2 py-1 text-[0.6875rem] font-semibold text-muted-foreground">Peta skematis</span>
            </>
          )}
          {document.fullscreenEnabled && (
            <button
              type="button"
              aria-label="Ubah ukuran tampilan peta"
              className="absolute top-3 left-3 z-[1000] grid size-11 place-items-center rounded-xl bg-white text-curvis-ink shadow-[0_3px_0_#d7e9f7] hover:bg-secondary"
              onClick={() => {
                const fullscreen = document.fullscreenElement
                  ? document.exitFullscreen()
                  : mapCanvas.current?.requestFullscreen()
                void fullscreen?.catch(() => {})
              }}
            >
              <Maximize className="size-5" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Map Legend */}
        <div className="mt-5 grid grid-cols-2 gap-x-3 gap-y-2 text-xs font-semibold text-muted-foreground xl:flex xl:justify-between">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-safe" />
            <span>SLHS valid</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-critical" />
            <span>SLHS tidak aktif</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-caution" />
            <span>Penundaan sementara</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border-2 border-primary bg-white" />
            <span>Sekolah penerima</span>
          </span>
        </div>
      </div>

      {/* Right: Selected SPPG Civic Scorecard */}
      <article className="portal-panel flex flex-col p-4 sm:p-6">
        <div className="space-y-4">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-lg bg-secondary px-3 py-1 text-xs font-extrabold text-[#1763ac] tabular-nums">
                {selectedKitchen.kitchenCode}
              </span>
              <SlhsStatusBadge
                status={selectedKitchen.slhsStatus}
                expiresAt={selectedKitchen.slhsExpiresAt}
                nowMs={nowMs}
              />
            </div>
            <h3 className="mt-3 text-2xl font-extrabold tracking-tight text-primary">
              {selectedKitchen.name}
            </h3>
            <p className="mt-1 flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
              <MapPin className="h-3.5 w-3.5 shrink-0" />
              <span>{selectedKitchen.district}</span>
            </p>
          </div>

          {/* Performance Scorecard Strip */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-background px-1 py-3 text-center">
              <p className="text-xs font-semibold text-muted-foreground">Rata-rata PCI</p>
              <p
                className={cn(
                  'mt-0.5 text-lg font-extrabold tabular-nums',
                  selectedKitchen.avgPciScore === null
                    ? 'text-muted-foreground'
                    : selectedKitchen.avgPciScore >= 85
                      ? 'text-safe'
                      : selectedKitchen.avgPciScore >= 70
                        ? 'text-caution'
                        : 'text-critical',
                )}
              >
                {selectedKitchen.avgPciScore !== null ? `${selectedKitchen.avgPciScore}/100` : '—'}
              </p>
            </div>
            <div className="rounded-xl bg-background px-1 py-3 text-center">
              <p className="text-xs font-semibold text-muted-foreground">Tepat waktu</p>
              <p className="mt-0.5 text-lg font-extrabold text-primary tabular-nums">
                {selectedKitchen.onTimeRatePct !== null ? `${selectedKitchen.onTimeRatePct}%` : '—'}
              </p>
            </div>
            <div className="rounded-xl bg-background px-1 py-3 text-center">
              <p className="text-xs font-semibold text-muted-foreground">Skor IKL</p>
              <p
                className={cn(
                  'mt-0.5 text-lg font-extrabold tabular-nums',
                  selectedKitchen.iklScore === 5 ? 'text-safe' : 'text-caution',
                )}
              >
                {selectedKitchen.iklScore}/5
              </p>
            </div>
          </div>

          {/* Certification Metadata */}
          <dl className="space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <dt className="text-muted-foreground">Nomor SLHS</dt>
              <dd className="font-bold text-primary tabular-nums">
                {selectedKitchen.slhsNumber}
              </dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <dt className="text-muted-foreground">Berlaku hingga</dt>
              <dd className="font-bold text-primary tabular-nums">
                {formatWib(selectedKitchen.slhsExpiresAt)}
              </dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <dt className="text-muted-foreground">Status distribusi</dt>
              <dd>
                <SemanticBadge
                  tone={
                    selectedKitchen.latestBatchPublicStatus === 'OFFICIAL_RECALL'
                      ? 'critical'
                      : selectedKitchen.latestBatchPublicStatus === 'HOLD_VERIFICATION' ||
                          selectedKitchen.latestBatchPublicStatus === 'HOLD_EXPIRED'
                        ? 'caution'
                        : 'safe'
                  }
                >
                  <Clock className="h-3 w-3" />
                  <span>{selectedKitchen.latestBatchPublicLabel}</span>
                </SemanticBadge>
              </dd>
            </div>
          </dl>

          {selectedKitchen.latestSlhsReason && (
            <p className="rounded-xl border border-caution-border bg-caution-bg px-3 py-2 text-xs text-caution">
              <strong>Catatan Pengawas:</strong> {selectedKitchen.latestSlhsReason}
            </p>
          )}

          {/* Compact IKL & Recipient Schools */}
          <details className="group border-y border-border">
            <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 text-sm font-bold text-primary [&::-webkit-details-marker]:hidden">
              <ShieldCheck className="h-3.5 w-3.5 text-safe" />
              <span>Inspeksi kesehatan lingkungan</span>
              <ChevronDown size={18} className="ml-auto shrink-0 group-open:rotate-180" />
            </summary>
            <IklChecklistGrid checklist={selectedKitchen.iklChecklist} />
          </details>

          <div>
            <p className="mb-3 flex items-center gap-2 text-sm font-bold text-primary">
              <School className="size-5 text-[#216fc5]" aria-hidden="true" />
              <span>Sekolah penerima</span>
              <span className="rounded-lg bg-secondary px-2 py-0.5 text-xs text-[#1763ac]">{selectedKitchen.assignedSchools.length}</span>
            </p>
            <div className="space-y-1.5">
              {selectedKitchen.assignedSchools.map((school) => (
                <div
                  key={school._id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-background px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-primary">{school.name}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                      NPSN {school.npsn} · {school.studentCount} siswa
                    </p>
                  </div>
                  <span className="shrink-0 rounded-lg bg-secondary px-2 py-1 text-xs font-bold text-[#235685] tabular-nums">
                    {formatIdr(school.educationTier === 'SMALL_13K' ? 13000 : 15000)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-auto pt-4">
          <TouchButton
            type="button"
            variant="secondary"
            className="w-full border-[#b9d4ec] text-[#1763ac]"
            onClick={() =>
              onOpenReport(selectedKitchen._id, selectedKitchen.assignedSchools[0]?._id)
            }
          >
            <Flag className="h-4 w-4" />
            <span>Laporkan kondisi dapur ini</span>
          </TouchButton>
        </div>
      </article>
    </section>
  )
}
