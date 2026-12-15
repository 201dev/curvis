import { useCallback, useState } from 'react'
import { LeafletCivicMap } from './LeafletCivicMap'
import { Building2, ChevronDown, Clock, Flag, MapPin, ShieldCheck } from 'lucide-react'
import type { Id } from '../../convex/_generated/dataModel'
import { IklChecklistGrid, SlhsStatusBadge } from '@/components/StatusBadge'
import { SemanticBadge, TouchButton } from '@/components/ui'
import { getEffectiveSlhsStatus, type IklChecklist, type SlhsStatus } from '@/lib/slhs'
import type { PublicBatchStatus } from '@/lib/transparency'
import { cn, formatWib } from '@/lib/utils'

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
  width: 640,
  height: 410,
  padX: 44,
  padY: 36,
} as const

function projectPoint(lat: number, lng: number): { x: number; y: number } {
  const usableW = MAP_BOUNDS.width - MAP_BOUNDS.padX * 2
  const usableH = MAP_BOUNDS.height - MAP_BOUNDS.padY * 2
  const xRatio = (lng - MAP_BOUNDS.minLng) / (MAP_BOUNDS.maxLng - MAP_BOUNDS.minLng)
  const yRatio = (MAP_BOUNDS.maxLat - lat) / (MAP_BOUNDS.maxLat - MAP_BOUNDS.minLat)
  return {
    x: MAP_BOUNDS.padX + Math.max(0, Math.min(1, xRatio)) * usableW,
    y: MAP_BOUNDS.padY + Math.max(0, Math.min(1, yRatio)) * usableH,
  }
}

// Offsets in map units keep district names clear of nearby delivery markers.
const DISTRICT_LABELS = [
  { label: 'Semarang Tengah', x: 180, y: 101 },
  { label: 'Pedurungan', x: 492, y: 175 },
  { label: 'Gunungpati', x: 123, y: 281 },
  { label: 'Banyumanik', x: 228, y: 222 },
  { label: 'Tembalang', x: 463, y: 218 },
  { label: 'Ungaran', x: 338, y: 330 },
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
  const [mapFailed, setMapFailed] = useState(false)
  const handleMapError = useCallback(() => setMapFailed(true), [])
  const mapKey = import.meta.env.VITE_MAPTILER_KEY as string | undefined
  const selectedKitchen = kitchens.find((k) => k._id === selectedKitchenId) ?? kitchens[0] ?? null

  if (!selectedKitchen) return null

  const selectedPos = projectPoint(selectedKitchen.lat, selectedKitchen.lng)

  return (
    <section
      aria-label="Peta geospasial SPPG Kota dan Kabupaten Semarang"
      className="grid gap-5 lg:grid-cols-12"
    >
      <div className="portal-panel self-start p-4 sm:p-5 lg:sticky lg:top-28 lg:col-span-7">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-extrabold tracking-tight">Sebaran dapur</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {kitchens.length} dapur ·{' '}
              {kitchens.reduce((sum, k) => sum + k.assignedSchools.length, 0)} sekolah
            </p>
          </div>
          <select
            className="w-full px-3 text-sm font-semibold sm:w-auto"
            aria-label="Pilih dapur di peta"
            value={selectedKitchen._id}
            onChange={(event) => onSelectKitchen(event.target.value as Id<'sppgKitchens'>)}
          >
            {kitchens.map((k) => (
              <option key={k._id} value={k._id}>
                {k.name}
              </option>
            ))}
          </select>
        </div>

        <div className="relative overflow-hidden rounded-2xl border border-border bg-[#edf7e9]">
          {mapKey && !mapFailed ? (
            <LeafletCivicMap kitchens={kitchens} selectedKitchen={selectedKitchen} onSelectKitchen={onSelectKitchen} nowMs={nowMs} apiKey={mapKey} onError={handleMapError} />
          ) : (
          <svg
            viewBox={`0 0 ${MAP_BOUNDS.width} ${MAP_BOUNDS.height}`}
            role="group"
            aria-label="Peta interaktif lokasi dapur SPPG dan sekolah penerima MBG di Kota dan Kabupaten Semarang"
            className="h-auto w-full select-none"
          >
            <defs>
              <pattern id="map-grid" width="32" height="32" patternUnits="userSpaceOnUse">
                <circle cx="1" cy="1" r="1.3" fill="#bfdcce" />
              </pattern>
            </defs>
            <g aria-hidden="true">
              <path d="M0 127 Q90 148 140 222 T380 307 T640 271 V410 H0Z" fill="#d8efd6" />
              <path d="M0 193 Q80 182 124 264 T357 356 T640 316 V410 H0Z" fill="#c4e7c8" />
              <path d="M0 298 Q90 289 144 361 T381 405 T640 365 V410 H0Z" fill="#acdcb8" />
              <rect width="640" height="410" fill="url(#map-grid)" />
              <path
                d="M0 0 H640 V64 Q532 44 420 57 T211 45 T0 80Z"
                fill="#afdefc"
                stroke="white"
                strokeWidth="5"
              />
              <path d="M0 0 H640 V38 Q532 19 420 34 T211 20 T0 52Z" fill="#91cdf7" />
              <text
                x="330"
                y="33"
                textAnchor="middle"
                fontSize="13"
                fontWeight="700"
                letterSpacing="3"
                fill="#225886"
              >
                LAUT JAWA
              </text>
            </g>

            {/* District anchor labels */}
            {DISTRICT_LABELS.map((item) => {
              return (
                <text
                  key={item.label}
                  x={item.x}
                  y={item.y}
                  textAnchor="middle"
                  fontSize="17"
                  fontWeight="700"
                  fill="#395978"
                >
                  {item.label}
                </text>
              )
            })}

            {/* Selected SPPG -> Recipient School links & school pins */}
            {selectedKitchen.assignedSchools.map((school) => {
              const sPos = projectPoint(school.lat, school.lng)
              return (
                <g key={school._id}>
                  <line
                    x1={selectedPos.x}
                    y1={selectedPos.y}
                    x2={sPos.x}
                    y2={sPos.y}
                    stroke="#1f4f7a"
                    strokeWidth="1.75"
                    strokeDasharray="4 3"
                    opacity="0.7"
                  />
                  <circle
                    cx={sPos.x}
                    cy={sPos.y}
                    r="5.5"
                    fill="#ffffff"
                    stroke="#0f2942"
                    strokeWidth="2"
                  />
                  <title>{`${school.name} (NPSN ${school.npsn})`}</title>
                </g>
              )
            })}

            {/* SPPG Kitchen interactive markers */}
            {kitchens.map((kitchen) => {
              const pos = projectPoint(kitchen.lat, kitchen.lng)
              const eff = getEffectiveSlhsStatus(kitchen.slhsStatus, kitchen.slhsExpiresAt, nowMs)
              const isSelected = kitchen._id === selectedKitchen._id
              const isHold =
                kitchen.latestBatchPublicStatus === 'HOLD_VERIFICATION' ||
                kitchen.latestBatchPublicStatus === 'HOLD_EXPIRED' ||
                kitchen.latestBatchPublicStatus === 'OFFICIAL_RECALL'

              const fill = eff !== 'VALID' ? '#c81e1e' : isHold ? '#b45309' : '#0e7c5b'

              return (
                <g
                  key={kitchen._id}
                  role="button"
                  tabIndex={0}
                  aria-label={`Pilih ${kitchen.name}, ${kitchen.district}`}
                  aria-pressed={isSelected}
                  onClick={() => onSelectKitchen(kitchen._id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      onSelectKitchen(kitchen._id)
                    }
                  }}
                  className="cursor-pointer"
                >
                  {/* Invisible 44px touch target */}
                  <circle
                    cx={pos.x}
                    cy={pos.y}
                    r="22"
                    fill="transparent"
                    stroke="transparent"
                    strokeWidth="24"
                    vectorEffect="non-scaling-stroke"
                  />

                  {isSelected && <circle cx={pos.x} cy={pos.y} r="23" fill={fill} opacity="0.18" />}
                  <circle
                    cx={pos.x}
                    cy={pos.y}
                    r={isSelected ? 15 : 13}
                    fill={fill}
                    stroke={isSelected ? '#0f2942' : '#ffffff'}
                    strokeWidth={isSelected ? 3 : 2}
                  />
                  <text
                    x={pos.x}
                    y={pos.y + 3.5}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fill="#ffffff"
                    fontFamily="monospace"
                  >
                    {kitchen.kitchenCode.slice(-2)}
                  </text>

                  <title>{kitchen.name}</title>
                </g>
              )
            })}
          </svg>
          )}
        </div>

        {/* Map Legend */}
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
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
      <article className="portal-panel self-start p-4 sm:p-6 lg:col-span-5">
        <div className="space-y-4">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="tabular-data rounded-md bg-primary px-2.5 py-0.5 font-mono text-xs font-bold text-primary-foreground">
                {selectedKitchen.kitchenCode}
              </span>
              <SlhsStatusBadge
                status={selectedKitchen.slhsStatus}
                expiresAt={selectedKitchen.slhsExpiresAt}
                nowMs={nowMs}
              />
            </div>
            <h3 className="mt-3 text-xl font-extrabold tracking-tight text-primary">
              {selectedKitchen.name}
            </h3>
            <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              <MapPin className="h-3.5 w-3.5 shrink-0" />
              <span>{selectedKitchen.district}</span>
              <span className="tabular-data">
                ({selectedKitchen.lat.toFixed(4)}, {selectedKitchen.lng.toFixed(4)})
              </span>
            </p>
          </div>

          {/* Performance Scorecard Strip */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-background px-1 py-3 text-center">
              <p className="text-[11px] text-muted-foreground">Rata-rata PCI</p>
              <p
                className={cn(
                  'tabular-data mt-0.5 text-lg font-bold',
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
              <p className="text-[11px] text-muted-foreground">Tepat ≤4 Jam</p>
              <p className="tabular-data mt-0.5 text-lg font-bold text-primary">
                {selectedKitchen.onTimeRatePct !== null ? `${selectedKitchen.onTimeRatePct}%` : '—'}
              </p>
            </div>
            <div className="rounded-xl bg-background px-1 py-3 text-center">
              <p className="text-[11px] text-muted-foreground">Skor IKL</p>
              <p
                className={cn(
                  'tabular-data mt-0.5 text-lg font-bold',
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
              <dt className="text-muted-foreground">Nomor Sertifikat SLHS</dt>
              <dd className="tabular-data font-semibold text-primary">
                {selectedKitchen.slhsNumber}
              </dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <dt className="text-muted-foreground">Masa Berlaku</dt>
              <dd className="tabular-data font-semibold text-primary">
                {formatWib(selectedKitchen.slhsExpiresAt)}
              </dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <dt className="text-muted-foreground">Status Distribusi Terkini</dt>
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
          <details className="group border-t border-border">
            <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 text-sm font-bold text-primary">
              <ShieldCheck className="h-3.5 w-3.5 text-safe" />
              <span>Inspeksi kesehatan lingkungan</span>
              <ChevronDown size={18} className="ml-auto shrink-0 group-open:rotate-180" />
            </summary>
            <IklChecklistGrid checklist={selectedKitchen.iklChecklist} />
          </details>

          <div>
            <p className="mb-3 flex items-center gap-2 text-sm font-bold text-primary">
              <Building2 className="h-3.5 w-3.5 text-primary" />
              <span>Sekolah Penerima ({selectedKitchen.assignedSchools.length})</span>
            </p>
            <div className="space-y-1.5">
              {selectedKitchen.assignedSchools.map((school) => (
                <div
                  key={school._id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-background px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-primary">{school.name}</p>
                    <p className="tabular-data text-[11px] text-muted-foreground">
                      NPSN {school.npsn} · {school.studentCount} siswa
                    </p>
                  </div>
                  <span className="tabular-data rounded-md bg-secondary px-2 py-0.5 text-[11px] font-semibold text-primary">
                    {school.educationTier === 'SMALL_13K' ? 'Rp13.000' : 'Rp15.000'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-4 border-t border-border pt-4">
          <TouchButton
            type="button"
            variant="secondary"
            className="w-full"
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
