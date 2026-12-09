import { Building2, Clock, Compass, Flag, MapPin, ShieldCheck } from 'lucide-react'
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

const DISTRICT_LABELS = [
  { label: 'Semarang Tengah', lat: -6.972, lng: 110.42 },
  { label: 'Pedurungan', lat: -7.015, lng: 110.472 },
  { label: 'Gunungpati', lat: -7.098, lng: 110.372 },
  { label: 'Banyumanik', lat: -7.078, lng: 110.415 },
  { label: 'Tembalang', lat: -7.048, lng: 110.455 },
  { label: 'Ungaran', lat: -7.148, lng: 110.41 },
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
  const selectedKitchen =
    kitchens.find((k) => k._id === selectedKitchenId) ?? kitchens[0] ?? null

  if (!selectedKitchen) return null

  const selectedPos = projectPoint(selectedKitchen.lat, selectedKitchen.lng)

  return (
    <section
      aria-label="Peta geospasial SPPG Kota dan Kabupaten Semarang"
      className="grid gap-5 lg:grid-cols-12"
    >
      {/* Left: Geospatial SVG Civic Map */}
      <div className="flex flex-col justify-between rounded-2xl border border-border bg-card p-4 sm:p-5 lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-safe">
              <Compass className="h-3.5 w-3.5" />
              <span>Peta Sebaran Geospasial SPPG</span>
            </p>
            <h2 className="mt-0.5 text-base font-bold text-primary sm:text-lg">
              Wilayah Kota &amp; Kabupaten Semarang
            </h2>
          </div>
          <span className="tabular-data rounded-full border border-border bg-secondary px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">
            {kitchens.length} Dapur ·{' '}
            {kitchens.reduce((sum, k) => sum + k.assignedSchools.length, 0)} Sekolah
          </span>
        </div>

        {/* Quick Kitchen Selector Pills (accessible on mobile 375px & keyboard) */}
        <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1">
          {kitchens.map((k) => {
            const eff = getEffectiveSlhsStatus(k.slhsStatus, k.slhsExpiresAt, nowMs)
            const active = k._id === selectedKitchen._id
            return (
              <button
                key={k._id}
                type="button"
                onClick={() => onSelectKitchen(k._id)}
                className={cn(
                  'inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition',
                  active
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-background text-primary hover:bg-secondary',
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'h-2 w-2 rounded-full',
                    eff === 'VALID' ? 'bg-safe' : 'bg-critical',
                    active && eff === 'VALID' && 'bg-emerald-300',
                    active && eff !== 'VALID' && 'bg-red-300',
                  )}
                />
                <span className="tabular-data">{k.kitchenCode}</span>
              </button>
            )
          })}
        </div>

        <div className="relative overflow-hidden rounded-xl border border-border bg-[#f6f5ef]">
          <svg
            viewBox={`0 0 ${MAP_BOUNDS.width} ${MAP_BOUNDS.height}`}
            role="img"
            aria-label="Peta interaktif lokasi dapur SPPG dan sekolah penerima MBG di Kota dan Kabupaten Semarang"
            className="h-auto w-full select-none"
          >
            {/* Subtle Java Sea north coast tint */}
            <path
              d="M 0 0 L 640 0 L 640 58 Q 490 74, 340 52 T 0 64 Z"
              fill="#e4eef5"
            />
            <text
              x="320"
              y="26"
              textAnchor="middle"
              fontSize="11"
              fontWeight="600"
              letterSpacing="2.5"
              fill="#557794"
            >
              LAUT JAWA
            </text>

            {/* Subtle elevation contours toward Semarang Atas / Ungaran */}
            <path
              d="M 0 215 Q 210 185, 420 225 T 640 205"
              fill="none"
              stroke="#e3e1d6"
              strokeWidth="1.5"
              strokeDasharray="4 4"
            />
            <path
              d="M 0 320 Q 260 285, 480 330 T 640 310"
              fill="none"
              stroke="#dfddd1"
              strokeWidth="1.5"
              strokeDasharray="4 4"
            />

            {/* Coordinate graticule */}
            {[-7.0, -7.06, -7.12].map((lat) => {
              const { y } = projectPoint(lat, MAP_BOUNDS.minLng)
              return (
                <g key={lat}>
                  <line
                    x1="0"
                    y1={y}
                    x2={MAP_BOUNDS.width}
                    y2={y}
                    stroke="#e7e5dc"
                    strokeWidth="1"
                  />
                  <text x="8" y={y - 4} fontSize="9" fill="#8b8a80" fontFamily="monospace">
                    {Math.abs(lat).toFixed(2)}°S
                  </text>
                </g>
              )
            })}
            {[110.38, 110.43, 110.48].map((lng) => {
              const { x } = projectPoint(MAP_BOUNDS.maxLat, lng)
              return (
                <g key={lng}>
                  <line
                    x1={x}
                    y1="56"
                    x2={x}
                    y2={MAP_BOUNDS.height}
                    stroke="#e7e5dc"
                    strokeWidth="1"
                  />
                  <text
                    x={x + 4}
                    y={MAP_BOUNDS.height - 8}
                    fontSize="9"
                    fill="#8b8a80"
                    fontFamily="monospace"
                  >
                    {lng.toFixed(2)}°E
                  </text>
                </g>
              )
            })}

            {/* District anchor labels */}
            {DISTRICT_LABELS.map((item) => {
              const pos = projectPoint(item.lat, item.lng)
              return (
                <text
                  key={item.label}
                  x={pos.x}
                  y={pos.y + 24}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="600"
                  fill="#7c8591"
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

              const fill =
                eff !== 'VALID'
                  ? '#c81e1e'
                  : isHold
                    ? '#b45309'
                    : '#0e7c5b'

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
                  className="cursor-pointer focus:outline-none"
                >
                  {/* Invisible 44px touch target */}
                  <circle cx={pos.x} cy={pos.y} r="22" fill="transparent" />

                  {isSelected && (
                    <circle
                      cx={pos.x}
                      cy={pos.y}
                      r="18"
                      fill={fill}
                      opacity="0.18"
                    />
                  )}
                  <circle
                    cx={pos.x}
                    cy={pos.y}
                    r={isSelected ? 11 : 8.5}
                    fill={fill}
                    stroke={isSelected ? '#0f2942' : '#ffffff'}
                    strokeWidth={isSelected ? 3 : 2}
                  />
                  <text
                    x={pos.x}
                    y={pos.y + 3.5}
                    textAnchor="middle"
                    fontSize="8.5"
                    fontWeight="700"
                    fill="#ffffff"
                    fontFamily="monospace"
                  >
                    {kitchen.kitchenCode.slice(-2)}
                  </text>

                  {isSelected && (
                    <g transform={`translate(${Math.min(Math.max(pos.x, 78), MAP_BOUNDS.width - 78)}, ${Math.max(pos.y - 26, 22)})`}>
                      <rect
                        x="-68"
                        y="-13"
                        width="136"
                        height="22"
                        rx="6"
                        fill="#0f2942"
                      />
                      <text
                        x="0"
                        y="1.5"
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="700"
                        fill="#faf9f6"
                      >
                        {kitchen.kitchenCode}
                      </text>
                    </g>
                  )}
                </g>
              )
            })}
          </svg>
        </div>

        {/* Map Legend */}
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-safe" />
            <span>SLHS Valid</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-critical" />
            <span>SLHS Ditangguhkan / Kedaluwarsa</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-caution" />
            <span>Penundaan Sementara</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border-2 border-primary bg-white" />
            <span>Sekolah Penerima (Terpilih)</span>
          </span>
        </div>
      </div>

      {/* Right: Selected SPPG Civic Scorecard */}
      <article className="flex flex-col justify-between rounded-2xl border border-border bg-card p-5 lg:col-span-5">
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
            <h3 className="mt-2.5 text-xl font-bold text-primary">{selectedKitchen.name}</h3>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
              <MapPin className="h-3.5 w-3.5 shrink-0" />
              <span>{selectedKitchen.district}</span>
              <span className="tabular-data">
                ({selectedKitchen.lat.toFixed(4)}, {selectedKitchen.lng.toFixed(4)})
              </span>
            </p>
          </div>

          {/* Performance Scorecard Strip */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-border bg-background p-2.5 text-center">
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
            <div className="rounded-xl border border-border bg-background p-2.5 text-center">
              <p className="text-[11px] text-muted-foreground">Tepat ≤4 Jam</p>
              <p className="tabular-data mt-0.5 text-lg font-bold text-primary">
                {selectedKitchen.onTimeRatePct !== null ? `${selectedKitchen.onTimeRatePct}%` : '—'}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-background p-2.5 text-center">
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
          <dl className="space-y-1.5 rounded-xl border border-border bg-background p-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-muted-foreground">Nomor Sertifikat SLHS</dt>
              <dd className="tabular-data font-semibold text-primary">
                {selectedKitchen.slhsNumber}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-muted-foreground">Masa Berlaku</dt>
              <dd className="tabular-data font-semibold text-primary">
                {formatWib(selectedKitchen.slhsExpiresAt)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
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
          <div>
            <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-primary">
              <ShieldCheck className="h-3.5 w-3.5 text-safe" />
              <span>Indikator Kebersihan Lingkungan (IKL)</span>
            </p>
            <IklChecklistGrid checklist={selectedKitchen.iklChecklist} />
          </div>

          <div>
            <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-primary">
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
            <span>Kirim Observasi Warga Anonim untuk SPPG Ini</span>
          </TouchButton>
        </div>
      </article>
    </section>
  )
}
