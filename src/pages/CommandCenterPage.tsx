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
  Save,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { formatRoleLabel, getConvexErrorMessage, useAuth, type SafeUser } from '@/app/authContext'
import { IklChecklistGrid, SlhsStatusBadge } from '@/components/StatusBadge'
import { EmptyState, SkeletonCard } from '@/components/ui'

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
    <div className="min-w-0 rounded-2xl border border-border bg-card p-5 sm:p-6">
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
                  <Link
                    to="/masuk?tab=regulator"
                    className="inline-flex min-h-10 items-center rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground"
                  >
                    Masuk sebagai Pengawas
                  </Link>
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

            <button
              type="submit"
              disabled={saving || formReason.trim().length < 5}
              className={cn(
                'inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-white transition disabled:opacity-50',
                formStatus === 'VALID' ? 'bg-safe hover:opacity-95' : 'bg-critical hover:opacity-95',
              )}
            >
              {formStatus === 'VALID' ? (
                <CheckCircle2 className="h-4 w-4" />
              ) : (
                <ShieldAlert className="h-4 w-4" />
              )}
              <Save className="h-4 w-4" />
              <span>
                {saving
                  ? 'Menyimpan Perubahan...'
                  : `Simpan Status ${STATUS_SHORT_LABELS[formStatus]}`}
              </span>
            </button>
          </form>
        )}
      </div>
    </div>
  )
}

export function CommandCenterPage() {
  const { isConvexReady, sessionToken, user, isSandbox } = useAuth()

  const [statusFilter, setStatusFilter] = useState<SlhsStatus | 'ALL'>('ALL')
  const [districtFilter, setDistrictFilter] = useState('')
  const [selectedKitchenId, setSelectedKitchenId] = useState<Id<'sppgKitchens'> | null>(null)
  const [activeView, setActiveView] = useState<'blast' | 'registry' | 'audit'>('blast')
  const [nowMs] = useState(() => Date.now())

  const kitchens = useQuery(
    api.kitchens.listKitchens,
    isConvexReady
      ? {
          isSandbox,
          slhsStatus: statusFilter === 'ALL' ? undefined : statusFilter,
          district: districtFilter.trim() || undefined,
        }
      : 'skip',
  )

  const allKitchensInPartition = useQuery(
    api.kitchens.listKitchens,
    isConvexReady ? { isSandbox } : 'skip',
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
    isConvexReady && activeKitchenId ? { kitchenId: activeKitchenId } : 'skip',
  )

  const isRegulator = user?.role === 'regulator_auditor' && Boolean(sessionToken)

  const stats = useMemo(() => {
    const list = allKitchensInPartition ?? []
    const validCount = list.filter(
      (k) => getEffectiveSlhsStatus(k.slhsStatus, k.slhsExpiresAt, nowMs) === 'VALID',
    ).length
    const lockedCount = list.length - validCount
    const totalSchools = list.reduce((sum, k) => sum + k.assignedSchoolCount, 0)
    return { total: list.length, validCount, lockedCount, totalSchools }
  }, [allKitchensInPartition, nowMs])

  return (
    <main className="site-container py-6 sm:py-8">
      <div className="space-y-5">
        <section className="flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-border bg-card p-5 sm:p-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-safe">
              Pusat Pengawasan Wilayah
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-primary sm:text-3xl">
              Registri Dapur SPPG, Checklist IKL &amp; Kepatuhan SLHS
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
              Kelola validitas sertifikat SLHS dan kelengkapan sanitasi IKL secara real-time.
              Penangguhan status SLHS otomatis menghentikan penerbitan batch di portal dapur dan
              memperbarui informasi publik.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/dapur"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-border bg-secondary px-3.5 text-xs font-semibold text-primary hover:bg-background"
            >
              <span>Portal Dapur SPPG</span>
            </Link>
            <Link
              to="/transparansi"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-primary px-3.5 text-xs font-semibold text-primary-foreground hover:opacity-95"
            >
              <span>Papan Publik</span>
            </Link>
          </div>
        </section>

        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-border bg-card p-4">
            <p className="text-xs font-medium text-muted-foreground">Total Entitas SPPG</p>
            <p className="tabular-data mt-1 text-2xl font-bold text-primary">{stats.total}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">Kota &amp; Kab. Semarang</p>
          </div>
          <div className="rounded-xl border border-safe-border bg-safe-bg p-4">
            <p className="text-xs font-medium text-safe">SLHS Valid Aktif</p>
            <p className="tabular-data mt-1 text-2xl font-bold text-safe">{stats.validCount}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">Beroperasi normal</p>
          </div>
          <div className="rounded-xl border border-critical-border bg-critical-bg p-4">
            <p className="text-xs font-medium text-critical">Distribusi Ditangguhkan</p>
            <p className="tabular-data mt-1 text-2xl font-bold text-critical">
              {stats.lockedCount}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">SLHS tidak valid / kedaluwarsa</p>
          </div>
          <div className="rounded-xl border border-border bg-card p-4">
            <p className="text-xs font-medium text-muted-foreground">Sekolah Binaan</p>
            <p className="tabular-data mt-1 text-2xl font-bold text-primary">
              {stats.totalSchools}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">Satuan pendidikan penerima</p>
          </div>
        </section>

        {!isConvexReady ? (
          <EmptyState
            title="Layanan data sedang tidak terhubung"
            description="Muat ulang halaman beberapa saat lagi untuk mengakses pusat pengawasan."
          />
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setActiveView('blast')}
                className={cn(
                  'inline-flex min-h-12 items-center gap-2 rounded-xl border px-4 text-xs font-bold transition sm:text-sm',
                  activeView === 'blast'
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-card text-primary hover:bg-secondary',
                )}
              >
                <Network className="h-4 w-4" />
                <span>Peta Dampak &amp; Penundaan Lintas Sekolah</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveView('registry')}
                className={cn(
                  'inline-flex min-h-12 items-center gap-2 rounded-xl border px-4 text-xs font-bold transition sm:text-sm',
                  activeView === 'registry'
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-card text-primary hover:bg-secondary',
                )}
              >
                <ShieldCheck className="h-4 w-4" />
                <span>Registri SPPG &amp; Gerbang SLHS</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveView('audit')}
                className={cn(
                  'inline-flex min-h-12 items-center gap-2 rounded-xl border px-4 text-xs font-bold transition sm:text-sm',
                  activeView === 'audit'
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-card text-primary hover:bg-secondary',
                )}
              >
                <Hash className="h-4 w-4" />
                <span>Audit Trail SHA-256 &amp; Dossier PDF</span>
              </button>
            </div>

            {activeView === 'blast' ? (
              <Suspense fallback={<SkeletonCard lines={5} />}>
                <BlastRadiusGraph
                  isSandbox={isSandbox}
                  isRegulator={isRegulator}
                  sessionToken={sessionToken}
                />
              </Suspense>
            ) : activeView === 'audit' ? (
              <Suspense fallback={<SkeletonCard lines={5} />}>
                <AuditTrailPanel isSandbox={isSandbox} />
              </Suspense>
            ) : (
              <>
            <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3.5">
              <div className="flex flex-wrap gap-1.5">
                {STATUS_FILTERS.map((item) => (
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
                placeholder="Cari kecamatan (Tembalang, Ungaran...)"
                className="min-h-10 w-full rounded-lg border border-border bg-background px-3 text-sm sm:w-72"
              />
            </section>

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
                  kitchens.map((kitchen) => {
                    const isSelected = kitchen._id === activeKitchenId
                    return (
                      <button
                        key={kitchen._id}
                        type="button"
                        onClick={() => setSelectedKitchenId(kitchen._id)}
                        className={cn(
                          'w-full rounded-2xl border p-4 text-left transition',
                          isSelected
                            ? 'border-primary bg-card ring-2 ring-primary/15'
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
                        <h2 className="mt-2.5 text-base font-bold text-primary">{kitchen.name}</h2>
                        <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                          <MapPin className="h-3.5 w-3.5 shrink-0" />
                          <span>{kitchen.district}</span>
                        </p>
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5 text-xs text-muted-foreground">
                          <span className="tabular-data">
                            IKL:{' '}
                            <strong
                              className={kitchen.iklScore === 5 ? 'text-safe' : 'text-caution'}
                            >
                              {kitchen.iklScore}/5
                            </strong>
                          </span>
                          <span className="tabular-data">
                            {kitchen.assignedSchoolCount} sekolah · {kitchen.dailyCapacity} porsi/hr
                          </span>
                        </div>
                      </button>
                    )
                  })
                )}
              </div>

              <div className="min-w-0 space-y-5 lg:col-span-7">
                {!detail ? (
                  <EmptyState
                    icon={<ClipboardList className="h-5 w-5" />}
                    title="Pilih entitas dapur SPPG"
                    description="Pilih salah satu dapur di panel kiri untuk melihat detail IKL, status SLHS, dan jejak audit SHA-256."
                  />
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

                    <div className="rounded-2xl border border-border bg-card p-5">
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
                              {school.educationTier === 'SMALL_13K' ? 'Rp13.000' : 'Rp15.000'} ·{' '}
                              {school.studentCount} siswa
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-2xl border border-border bg-card p-5">
                      <h3 className="flex items-center gap-2 text-sm font-bold text-primary">
                        <Hash className="h-4 w-4 text-safe" />
                        <span>Riwayat Audit SLHS (SHA-256)</span>
                      </h3>
                      {detail.slhsAuditHistory.length === 0 ? (
                        <p className="mt-2 text-xs text-muted-foreground">
                          Belum ada perubahan status SLHS yang dicatat untuk entitas dapur ini.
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
            </section>
              </>
            )}
          </>
        )}
      </div>
    </main>
  )
}
