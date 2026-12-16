import { lazy, Suspense, useMemo, useState, type FormEvent } from 'react'
import { useMutation, useQuery } from 'convex/react'
import {
  Building2,
  CheckCircle2,
  ClipboardList,
  Hash,
  Lock,
  MapPin,
  Network,
  School,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react'
import { Link, Navigate } from 'react-router-dom'
import { toast } from 'sonner'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { formatRoleLabel, getConvexErrorMessage, useAuth, type SafeUser } from '@/app/authContext'
import { IklChecklistGrid, SlhsStatusBadge } from '@/components/StatusBadge'
import { EmptyState, SkeletonCard, TouchButton } from '@/components/ui'
import { RegionSummary } from '@/components/ui/RegionSummary'

const AuditTrailPanel = lazy(() =>
  import('@/components/AuditTrailPanel').then((m) => ({ default: m.AuditTrailPanel })),
)
const BlastRadiusGraph = lazy(() =>
  import('@/components/BlastRadiusGraph').then((m) => ({ default: m.BlastRadiusGraph })),
)
import { getEffectiveSlhsStatus, type IklChecklist, type SlhsStatus } from '@/lib/slhs'
import { cn, formatWib } from '@/lib/utils'

const STATUS_FILTERS: ReadonlyArray<{ value: SlhsStatus | 'ALL'; label: string }> = [
  { value: 'ALL', label: 'Semua Status' },
  { value: 'VALID', label: 'Valid' },
  { value: 'SUSPENDED', label: 'Ditangguhkan' },
  { value: 'EXPIRED', label: 'Kedaluwarsa' },
  { value: 'UNVERIFIED', label: 'Belum Verifikasi' },
]

const STATUS_OPTIONS: ReadonlyArray<{ value: SlhsStatus; label: string }> = [
  { value: 'VALID', label: 'Valid (Aktif Operasional)' },
  { value: 'SUSPENDED', label: 'Ditangguhkan (Tunda Penerbitan Batch)' },
  { value: 'EXPIRED', label: 'Kedaluwarsa (Sertifikat Berakhir)' },
  { value: 'UNVERIFIED', label: 'Belum Terverifikasi' },
]

const STATUS_SHORT_LABELS: Record<SlhsStatus, string> = {
  VALID: 'Valid',
  SUSPENDED: 'Ditangguhkan',
  EXPIRED: 'Kedaluwarsa',
  UNVERIFIED: 'Belum Terverifikasi',
}

const REASON_PRESETS: readonly string[] = [
  'Penangguhan sementara menunggu verifikasi ulang kontrol suhu >60°C dan sanitasi IKL.',
  'Sertifikat SLHS telah diperpanjang dan seluruh 5 indikator IKL terverifikasi memenuhi syarat.',
  'Masa berlaku sertifikat SLHS berakhir; distribusi ditangguhkan sampai pembaruan dokumen Dinkes.',
]

function epochMsToDateInput(epochMs: number): string {
  const date = new Date(epochMs)
  const year = date.getUTCFullYear()
  const month = String(date.getUTCMonth() + 1).padStart(2, '0')
  const day = String(date.getUTCDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function dateInputToEndOfDayWibMs(dateStr: string): number {
  const parsed = Date.parse(`${dateStr}T16:59:59.000Z`)
  return Number.isFinite(parsed) ? parsed : Date.now()
}

type KitchenDetailPayload = NonNullable<
  ReturnType<typeof useQuery<typeof api.kitchens.getKitchenDetail>>
>

function KitchenControlCard({
  detail,
  nowMs,
  isRegulator,
  sessionToken,
  user,
}: {
  detail: KitchenDetailPayload
  nowMs: number
  isRegulator: boolean
  sessionToken: string | null
  user: SafeUser | null
}) {
  const updateSlhsMutation = useMutation(api.kitchens.updateSlhsStatus)
  const [formStatus, setFormStatus] = useState<SlhsStatus>(detail.kitchen.slhsStatus)
  const [formSlhsNumber, setFormSlhsNumber] = useState(detail.kitchen.slhsNumber)
  const [formExpiresDate, setFormExpiresDate] = useState(() =>
    epochMsToDateInput(detail.kitchen.slhsExpiresAt),
  )
  const [formIkl, setFormIkl] = useState<IklChecklist>(() => ({ ...detail.kitchen.iklChecklist }))
  const [formReason, setFormReason] = useState('')
  const [saving, setSaving] = useState(false)

  async function handleSaveSlhs(event: FormEvent) {
    event.preventDefault()
    if (!sessionToken) return
    setSaving(true)
    try {
      const res = await updateSlhsMutation({
        sessionToken,
        kitchenId: detail.kitchen._id,
        slhsStatus: formStatus,
        slhsNumber: formSlhsNumber.trim() || undefined,
        slhsExpiresAt: formExpiresDate ? dateInputToEndOfDayWibMs(formExpiresDate) : undefined,
        iklChecklist: formIkl,
        reason: formReason,
      })
      toast.success(
        `Status SLHS ${detail.kitchen.kitchenCode} diperbarui menjadi ${STATUS_SHORT_LABELS[res.slhsStatus]}.`,
      )
      setFormReason('')
    } catch (err) {
      toast.error(getConvexErrorMessage(err, 'Gagal memperbarui status SLHS.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="portal-panel p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="tabular-data rounded-md bg-primary px-2.5 py-0.5 text-xs font-bold text-primary-foreground">
              {detail.kitchen.kitchenCode}
            </span>
            <SlhsStatusBadge
              status={detail.kitchen.slhsStatus}
              expiresAt={detail.kitchen.slhsExpiresAt}
              nowMs={nowMs}
            />
          </div>
          <h2 className="mt-2 text-xl font-bold text-primary">{detail.kitchen.name}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">{detail.kitchen.district}</p>
        </div>
      </div>

      <dl className="mt-4 grid gap-3 rounded-xl border border-border bg-background p-3.5 text-xs sm:grid-cols-3">
        <div>
          <dt className="text-muted-foreground">Nomor Sertifikat SLHS</dt>
          <dd className="tabular-data mt-0.5 font-semibold text-primary">
            {detail.kitchen.slhsNumber}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Masa Berlaku SLHS</dt>
          <dd className="tabular-data mt-0.5 font-semibold text-primary">
            {formatWib(detail.kitchen.slhsExpiresAt)}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Koordinat Lokasi</dt>
          <dd className="tabular-data mt-0.5 font-semibold text-primary">
            {detail.kitchen.lat.toFixed(4)}, {detail.kitchen.lng.toFixed(4)}
          </dd>
        </div>
      </dl>

      <div className="mt-5">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-bold text-primary">
            <ClipboardList className="h-4 w-4 text-safe" />
            <span>Inspeksi Kesehatan Lingkungan (5 Indikator IKL)</span>
          </h3>
          <span className="tabular-data rounded-full bg-secondary px-2.5 py-0.5 text-xs font-semibold text-primary">
            {
              Object.values(isRegulator ? formIkl : detail.kitchen.iklChecklist).filter(Boolean)
                .length
            }
            /5 Lulus
          </span>
        </div>
        <IklChecklistGrid
          checklist={isRegulator ? formIkl : detail.kitchen.iklChecklist}
          interactive={isRegulator}
          onToggle={(key, nextVal) => setFormIkl((prev) => ({ ...prev, [key]: nextVal }))}
        />
      </div>

      <div className="mt-6 border-t border-border pt-5">
        <h3 className="flex items-center gap-2 text-sm font-bold text-primary">
          <ShieldCheck className="h-4 w-4 text-primary" />
          <span>Pembaruan Status SLHS</span>
        </h3>

        {!isRegulator ? (
          <div className="mt-3 rounded-xl border border-caution-border bg-caution-bg p-4 text-sm text-caution">
            <div className="flex items-start gap-2.5">
              <Lock className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="min-w-0 flex-1 space-y-2">
                <p className="font-semibold">
                  Perubahan status SLHS dan verifikasi IKL hanya dapat dilakukan oleh akun Pengawas
                  berwenang.
                </p>
                {user && (
                  <p className="text-xs">
                    Anda saat ini masuk sebagai {formatRoleLabel(user.role)} ({user.entityCode}).
                  </p>
                )}
                <div className="pt-1">
                  <TouchButton asChild variant="secondary">
                    <Link to="/masuk?tab=regulator">Masuk sebagai pengawas</Link>
                  </TouchButton>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSaveSlhs(e)} className="mt-3 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="slhs-status-select"
                  className="block text-xs font-semibold text-primary"
                >
                  Status Sertifikasi SLHS
                </label>
                <select
                  id="slhs-status-select"
                  value={formStatus}
                  onChange={(e) => setFormStatus(e.target.value as SlhsStatus)}
                  className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm"
                >
                  {STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="slhs-expiry-input"
                  className="block text-xs font-semibold text-primary"
                >
                  Berlaku Hingga
                </label>
                <input
                  id="slhs-expiry-input"
                  type="date"
                  value={formExpiresDate}
                  onChange={(e) => setFormExpiresDate(e.target.value)}
                  className="tabular-data mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="slhs-number-input"
                className="block text-xs font-semibold text-primary"
              >
                Nomor Sertifikat SLHS
              </label>
              <input
                id="slhs-number-input"
                type="text"
                value={formSlhsNumber}
                onChange={(e) => setFormSlhsNumber(e.target.value)}
                className="tabular-data mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="slhs-reason-input"
                className="block text-xs font-semibold text-primary"
              >
                Catatan Resmi Verifikasi
              </label>
              <textarea
                id="slhs-reason-input"
                required
                minLength={5}
                rows={2}
                value={formReason}
                onChange={(e) => setFormReason(e.target.value)}
                placeholder="Tuliskan dasar verifikasi IKL/SLHS dengan bahasa objektif dan netral..."
                className="mt-1 w-full rounded-xl border border-border bg-background p-3 text-sm"
              />
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {REASON_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setFormReason(preset)}
                    className="max-w-full truncate rounded-lg border border-border bg-secondary px-2.5 py-1 text-left text-[11px] text-muted-foreground hover:text-foreground"
                  >
                    {preset.slice(0, 44)}...
                  </button>
                ))}
              </div>
            </div>

            <TouchButton
              type="submit"
              disabled={saving || formReason.trim().length < 5}
              variant={formStatus === 'VALID' ? 'safe' : 'critical'}
              className="w-full"
            >
              {formStatus === 'VALID' ? (
                <CheckCircle2 className="h-4 w-4" />
              ) : (
                <ShieldAlert className="h-4 w-4" />
              )}
              <span>
                {saving
                  ? 'Menyimpan Perubahan...'
                  : `Simpan Status ${STATUS_SHORT_LABELS[formStatus]}`}
              </span>
            </TouchButton>
          </form>
        )}
      </div>
    </div>
  )
}

export function CommandCenterPage() {
  const { isConvexReady, sessionToken, user, isLoadingUser, isSandbox } = useAuth()
  const isRegulator = user?.role === 'regulator_auditor' && Boolean(sessionToken)

  const [statusFilter, setStatusFilter] = useState<SlhsStatus | 'ALL'>('ALL')
  const [districtFilter, setDistrictFilter] = useState('')
  const [selectedKitchenId, setSelectedKitchenId] = useState<Id<'sppgKitchens'> | null>(null)
  const [activeView, setActiveView] = useState<'blast' | 'registry' | 'audit'>('blast')
  const [nowMs] = useState(() => Date.now())

  const kitchens = useQuery(
    api.kitchens.listKitchens,
    isConvexReady && isRegulator
      ? {
          isSandbox,
          slhsStatus: statusFilter === 'ALL' ? undefined : statusFilter,
          district: districtFilter.trim() || undefined,
        }
      : 'skip',
  )

  const allKitchensInPartition = useQuery(
    api.kitchens.listKitchens,
    isConvexReady && isRegulator ? { isSandbox } : 'skip',
  )

  const activeKitchenId = useMemo(() => {
    if (!kitchens || kitchens.length === 0) return null
    if (selectedKitchenId && kitchens.some((k) => k._id === selectedKitchenId)) {
      return selectedKitchenId
    }
    return kitchens[0]._id
  }, [kitchens, selectedKitchenId])

  const detail = useQuery(
    api.kitchens.getKitchenDetail,
    isConvexReady && isRegulator && activeKitchenId ? { kitchenId: activeKitchenId } : 'skip',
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

  if (isConvexReady && !isLoadingUser && !isRegulator) {
    return <Navigate to="/masuk?tab=regulator" replace />
  }

  return (
    <main className="site-container py-6 sm:py-8">
      <div className="space-y-5 sm:space-y-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="portal-title">Pusat Pengawasan</h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
              Pantau distribusi ke sekolah, periksa sertifikat dapur, dan telusuri perubahan status.
            </p>
            {!isRegulator && isConvexReady && (
              <TouchButton asChild className="mt-4 px-3 text-[13px] sm:px-5 sm:text-sm">
                <Link to="/masuk?tab=regulator">
                  <ShieldCheck size={18} /> Masuk sebagai pengawas
                </Link>
              </TouchButton>
            )}
          </div>
          <img
            src="/illustrations/step-sajicheck-scene.svg"
            alt=""
            className="w-[26%] max-w-40 shrink-0 sm:mr-8"
          />
        </div>

        {!isConvexReady ? (
          <EmptyState
            title="Layanan data sedang tidak terhubung"
            description="Muat ulang halaman beberapa saat lagi untuk mengakses pusat pengawasan."
          />
        ) : isLoadingUser || !sessionToken ? (
          <SkeletonCard lines={4} />
        ) : (
          <>
            {allKitchensInPartition ? (
              <RegionSummary
                metrics={[
                  { label: 'Dapur SPPG', value: stats.total, icon: Building2, tone: 'blue' },
                  {
                    label: 'SLHS valid',
                    value: stats.validCount,
                    icon: ShieldCheck,
                    tone: 'green',
                  },
                  { label: 'Dapur terkunci', value: stats.lockedCount, icon: Lock, tone: 'amber' },
                  {
                    label: 'Sekolah penerima',
                    value: stats.totalSchools,
                    icon: School,
                    tone: 'blue',
                  },
                ]}
              />
            ) : (
              <SkeletonCard lines={2} />
            )}

            <div className="portal-tabs" role="group" aria-label="Bagian pengawasan">
              <button
                type="button"
                aria-pressed={activeView === 'blast'}
                onClick={() => setActiveView('blast')}
              >
                <Network size={19} /> Peta dampak
              </button>
              <button
                type="button"
                aria-pressed={activeView === 'registry'}
                onClick={() => setActiveView('registry')}
              >
                <ClipboardList size={19} /> Registri
              </button>
              <button
                type="button"
                aria-pressed={activeView === 'audit'}
                onClick={() => setActiveView('audit')}
              >
                <Hash size={19} /> Jejak audit
              </button>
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
                <AuditTrailPanel sessionToken={sessionToken} />
              </Suspense>
            ) : (
              <>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <h2 className="mr-auto text-lg font-extrabold">
                    Registri dapur {kitchens && `(${kitchens.length})`}
                  </h2>
                  <select
                    aria-label="Status SLHS"
                    value={statusFilter}
                    onChange={(event) => setStatusFilter(event.target.value as SlhsStatus | 'ALL')}
                    className="px-3 text-sm"
                  >
                    {STATUS_FILTERS.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="search"
                    aria-label="Cari kecamatan"
                    value={districtFilter}
                    onChange={(e) => setDistrictFilter(e.target.value)}
                    placeholder="Cari kecamatan"
                    className="px-3 text-sm sm:w-60"
                  />
                </div>

                <section className="grid gap-5 lg:grid-cols-12">
                  <div className="min-w-0 space-y-3 lg:col-span-5">
                    {!kitchens ? (
                      <div className="space-y-3">
                        <SkeletonCard lines={2} />
                        <SkeletonCard lines={2} />
                      </div>
                    ) : kitchens.length === 0 ? (
                      <EmptyState
                        icon={<Building2 className="h-5 w-5" />}
                        title="Tidak ada dapur SPPG yang cocok"
                        description="Ubah filter status SLHS atau pencarian kecamatan."
                      />
                    ) : (
                      <>
                        <select
                          aria-label="Pilih dapur SPPG"
                          className="w-full px-3 text-sm font-bold lg:hidden"
                          value={activeKitchenId ?? ''}
                          onChange={(e) =>
                            setSelectedKitchenId(e.target.value as Id<'sppgKitchens'>)
                          }
                        >
                          {kitchens.map((kitchen) => (
                            <option key={kitchen._id} value={kitchen._id}>
                              {kitchen.name} · {kitchen.kitchenCode}
                            </option>
                          ))}
                        </select>
                        {kitchens.map((kitchen) => {
                          const isSelected = kitchen._id === activeKitchenId
                          return (
                            <button
                              key={kitchen._id}
                              type="button"
                              aria-pressed={isSelected}
                              onClick={() => setSelectedKitchenId(kitchen._id)}
                              className={cn(
                                'hidden w-full rounded-2xl border p-4 text-left transition lg:block',
                                isSelected
                                  ? 'border-[#328ad2] bg-white ring-2 ring-[#bfe3ff]'
                                  : 'border-border bg-card hover:border-primary/40',
                              )}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="tabular-data rounded-md bg-secondary px-2 py-0.5 text-xs font-bold text-primary">
                                  {kitchen.kitchenCode}
                                </span>
                                <SlhsStatusBadge
                                  status={kitchen.slhsStatus}
                                  expiresAt={kitchen.slhsExpiresAt}
                                  nowMs={nowMs}
                                />
                              </div>
                              <h2 className="mt-2.5 text-base font-bold text-primary">
                                {kitchen.name}
                              </h2>
                              <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                                <MapPin className="h-3.5 w-3.5 shrink-0" />
                                <span>{kitchen.district}</span>
                              </p>
                              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5 text-xs text-muted-foreground">
                                <span className="tabular-data">
                                  IKL:{' '}
                                  <strong
                                    className={
                                      kitchen.iklScore === 5 ? 'text-safe' : 'text-caution'
                                    }
                                  >
                                    {kitchen.iklScore}/5
                                  </strong>
                                </span>
                                <span className="tabular-data">
                                  {kitchen.assignedSchoolCount} sekolah · {kitchen.dailyCapacity}{' '}
                                  porsi/hari
                                </span>
                              </div>
                            </button>
                          )
                        })}
                      </>
                    )}
                  </div>

                  {activeKitchenId && (
                    <div className="min-w-0 space-y-5 lg:col-span-7">
                      {!detail ? (
                        <SkeletonCard lines={5} />
                      ) : (
                        <>
                          <KitchenControlCard
                            key={`${detail.kitchen._id}:${detail.kitchen.slhsStatus}:${detail.kitchen.slhsExpiresAt}:${detail.kitchen.iklScore}`}
                            detail={detail}
                            nowMs={nowMs}
                            isRegulator={isRegulator}
                            sessionToken={sessionToken}
                            user={user}
                          />

                          <div className="portal-panel p-4 sm:p-6">
                            <h3 className="flex items-center gap-2 text-sm font-bold text-primary">
                              <Building2 className="h-4 w-4 text-primary" />
                              <span>Sekolah Binaan ({detail.assignedSchools.length})</span>
                            </h3>
                            <div className="mt-3 divide-y divide-border rounded-xl border border-border">
                              {detail.assignedSchools.map((school) => (
                                <div
                                  key={school._id}
                                  className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-sm"
                                >
                                  <div className="min-w-0">
                                    <p className="font-semibold text-primary">{school.name}</p>
                                    <p className="tabular-data text-xs text-muted-foreground">
                                      NPSN {school.npsn} · {school.district}
                                    </p>
                                  </div>
                                  <span className="tabular-data rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-primary">
                                    {school.educationTier === 'SMALL_13K' ? 'Rp13.000' : 'Rp15.000'}{' '}
                                    · {school.studentCount} siswa
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>

                          <div className="portal-panel p-4 sm:p-6">
                            <h3 className="flex items-center gap-2 text-sm font-bold text-primary">
                              <Hash className="h-4 w-4 text-safe" />
                              <span>Riwayat Audit SLHS (SHA-256)</span>
                            </h3>
                            {detail.slhsAuditHistory.length === 0 ? (
                              <p className="mt-2 text-xs text-muted-foreground">
                                Belum ada perubahan status SLHS yang dicatat untuk entitas dapur
                                ini.
                              </p>
                            ) : (
                              <ul className="mt-3 space-y-2.5">
                                {detail.slhsAuditHistory.map((entry) => (
                                  <li
                                    key={entry._id}
                                    className="rounded-xl border border-border bg-background p-3 text-xs"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <span className="font-bold text-primary">
                                        {entry.eventType === 'SLHS_UPDATED'
                                          ? 'Pembaruan Status SLHS'
                                          : entry.eventType}
                                        {entry.nextStatus
                                          ? ` → ${STATUS_SHORT_LABELS[entry.nextStatus as SlhsStatus] ?? entry.nextStatus}`
                                          : ''}
                                      </span>
                                      <span className="tabular-data text-muted-foreground">
                                        {formatWib(entry.createdAt)}
                                      </span>
                                    </div>
                                    {entry.reason && (
                                      <p className="mt-1 text-foreground">{entry.reason}</p>
                                    )}
                                    <p className="tabular-data mt-1.5 break-all text-[11px] text-muted-foreground">
                                      SHA-256: {entry.sha256Hash}
                                    </p>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </section>
              </>
            )}
          </>
        )}
      </div>
    </main>
  )
}
