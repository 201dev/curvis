import { useState, type FormEvent } from 'react'
import { useMutation, useQuery } from 'convex/react'
import {
  Building2,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  CircleHelp,
  Clock,
  History,
  Info,
  Lock,
  Pencil,
  School,
  Search,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { getConvexErrorMessage } from '@/app/authContext'
import { EmptyState, ModalDrawer, SkeletonCard, TouchButton } from '@/components/ui'
import { getEffectiveSlhsStatus, IKL_ITEMS, type IklChecklist, type SlhsStatus } from '@/lib/slhs'
import { cn, formatWib, formatWibDate } from '@/lib/utils'

const STATUS_META: Record<SlhsStatus, { label: string; icon: LucideIcon; className: string }> = {
  VALID: { label: 'Valid', icon: ShieldCheck, className: 'bg-[#e6f8f0] text-[#147a55]' },
  SUSPENDED: { label: 'Ditangguhkan', icon: Lock, className: 'bg-[#fff4d8] text-[#8a5300]' },
  EXPIRED: { label: 'Kedaluwarsa', icon: Clock, className: 'bg-[#fdecec] text-[#bb3535]' },
  UNVERIFIED: {
    label: 'Belum terverifikasi',
    icon: CircleHelp,
    className: 'bg-[#e8f4ff] text-[#216fc5]',
  },
}

const STATUSES = Object.keys(STATUS_META) as SlhsStatus[]

const IKL_LABELS: Record<keyof IklChecklist, string> = {
  kitchenHygiene: 'Kebersihan dan sanitasi dapur',
  rawCookedSeparation: 'Pemisahan bahan mentah dan matang',
  tempControlReady: 'Suhu makanan matang minimal 60 °C',
  cleanWaterVerified: 'Ketersediaan air bersih',
  handlerCertified: 'Sertifikasi penjamah pangan',
}

function epochMsToDateInput(epochMs: number): string {
  return new Date(epochMs).toISOString().slice(0, 10)
}

function dateInputToEndOfDayWibMs(dateStr: string): number {
  const parsed = Date.parse(`${dateStr}T16:59:59.000Z`)
  return Number.isFinite(parsed) ? parsed : Date.now()
}

function StatusPill({ status }: { status: SlhsStatus }) {
  const { label, icon: Icon, className } = STATUS_META[status]
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold',
        className,
      )}
    >
      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
      {label}
    </span>
  )
}

type KitchenDetail = NonNullable<
  ReturnType<typeof useQuery<typeof api.kitchens.getKitchenDetail>>
>

function SlhsForm({
  kitchen,
  sessionToken,
  onDone,
}: {
  kitchen: KitchenDetail['kitchen']
  sessionToken: string
  onDone: () => void
}) {
  const updateSlhsMutation = useMutation(api.kitchens.updateSlhsStatus)
  const [status, setStatus] = useState<SlhsStatus>(kitchen.slhsStatus)
  const [slhsNumber, setSlhsNumber] = useState(kitchen.slhsNumber)
  const [expiresDate, setExpiresDate] = useState(() => epochMsToDateInput(kitchen.slhsExpiresAt))
  const [ikl, setIkl] = useState<IklChecklist>(() => ({ ...kitchen.iklChecklist }))
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const passed = Object.values(ikl).filter(Boolean).length
  const ready = reason.trim().length >= 5

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    try {
      const res = await updateSlhsMutation({
        sessionToken,
        kitchenId: kitchen._id,
        slhsStatus: status,
        slhsNumber: slhsNumber.trim() || undefined,
        slhsExpiresAt: expiresDate ? dateInputToEndOfDayWibMs(expiresDate) : undefined,
        iklChecklist: ikl,
        reason,
      })
      toast.success(
        `Status SLHS ${kitchen.kitchenCode} diperbarui menjadi ${STATUS_META[res.slhsStatus].label}.`,
      )
      onDone()
    } catch (err) {
      toast.error(getConvexErrorMessage(err, 'Gagal memperbarui status SLHS.'))
    } finally {
      setSaving(false)
    }
  }

  const fieldLabel = 'mb-1.5 block text-[0.8125rem] font-bold'

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
      <div>
        <label htmlFor="slhs-number" className={fieldLabel}>
          Nomor sertifikat SLHS
        </label>
        <input
          id="slhs-number"
          value={slhsNumber}
          onChange={(e) => setSlhsNumber(e.target.value)}
          className="w-full px-3.5 text-sm font-bold"
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="slhs-status" className={fieldLabel}>
            Status SLHS
          </label>
          <select
            id="slhs-status"
            value={status}
            onChange={(e) => setStatus(e.target.value as SlhsStatus)}
            className="w-full px-3 text-sm font-bold"
          >
            {STATUSES.map((value) => (
              <option key={value} value={value}>
                {STATUS_META[value].label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="slhs-expiry" className={fieldLabel}>
            Berlaku hingga
          </label>
          <input
            id="slhs-expiry"
            type="date"
            value={expiresDate}
            onChange={(e) => setExpiresDate(e.target.value)}
            className="w-full px-3 text-sm font-bold"
          />
        </div>
      </div>

      <fieldset>
        <div className="flex items-center justify-between gap-2">
          <legend className="float-left text-[0.9375rem] font-bold">Inspeksi lingkungan</legend>
          <span
            className={cn(
              'text-xs font-bold',
              passed === IKL_ITEMS.length ? 'text-[#147a55]' : 'text-[#8a5300]',
            )}
          >
            {passed}/{IKL_ITEMS.length} lulus
          </span>
        </div>
        <div className="clear-both pt-1">
          {IKL_ITEMS.map(({ key }) => (
            <label key={key} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={ikl[key]}
                onChange={(e) => setIkl((prev) => ({ ...prev, [key]: e.target.checked }))}
                className="size-[1.125rem] shrink-0"
              />
              {IKL_LABELS[key]}
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <div className="flex items-end justify-between gap-2">
          <label htmlFor="slhs-reason" className="text-[0.9375rem] font-bold">
            Catatan verifikasi
          </label>
          <span className="text-xs text-[#506984]">Minimal 5 karakter</span>
        </div>
        <textarea
          id="slhs-reason"
          required
          minLength={5}
          rows={2}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Tuliskan hasil pemeriksaan dan alasannya."
          className="mt-1.5 w-full p-3 text-sm"
        />
      </div>

      <div className="flex justify-end gap-3 border-t border-[#e4eff8] pt-4">
        <TouchButton type="button" variant="secondary" onClick={onDone}>
          Batal
        </TouchButton>
        <TouchButton
          type="submit"
          className="flex-1 disabled:bg-[#e6eef6] disabled:text-[#5b7390] disabled:opacity-100 disabled:shadow-none disabled:before:hidden sm:flex-none"
          disabled={saving || !ready}
        >
          {saving
            ? 'Menyimpan…'
            : ready
              ? `Simpan status ${STATUS_META[status].label.toLowerCase()}`
              : 'Simpan perubahan'}
        </TouchButton>
      </div>
    </form>
  )
}

const DISCLOSURE =
  'group border-t border-[#e4eff8] [&_summary]:flex [&_summary]:min-h-[3.75rem] [&_summary]:cursor-pointer [&_summary]:list-none [&_summary]:items-center [&_summary]:gap-3 [&_summary]:text-sm [&_summary]:font-bold [&_summary::-webkit-details-marker]:hidden'

export function RegistryPanel({
  isSandbox,
  isRegulator,
  sessionToken,
  nowMs,
  validCount,
  lockedCount,
}: {
  isSandbox: boolean
  isRegulator: boolean
  sessionToken: string | null
  nowMs: number
  validCount: number
  lockedCount: number
}) {
  const [statusFilter, setStatusFilter] = useState<SlhsStatus | 'ALL'>('ALL')
  const [districtFilter, setDistrictFilter] = useState('')
  const [selectedId, setSelectedId] = useState<Id<'sppgKitchens'> | null>(null)
  const [editing, setEditing] = useState(false)

  const results = useQuery(api.kitchens.listKitchens, {
    isSandbox,
    slhsStatus: statusFilter === 'ALL' ? undefined : statusFilter,
    district: districtFilter.trim() || undefined,
  })

  const effective = (kitchen: { slhsStatus: SlhsStatus; slhsExpiresAt: number }) =>
    getEffectiveSlhsStatus(kitchen.slhsStatus, kitchen.slhsExpiresAt, nowMs)

  // Kitchens that need attention come first.
  const kitchens =
    results &&
    [...results].sort(
      (a, b) => Number(effective(a) === 'VALID') - Number(effective(b) === 'VALID'),
    )
  const activeId = kitchens?.find((k) => k._id === selectedId)?._id ?? kitchens?.[0]?._id ?? null
  const detail = useQuery(
    api.kitchens.getKitchenDetail,
    activeId ? { kitchenId: activeId } : 'skip',
  )

  const passed = detail ? Object.values(detail.kitchen.iklChecklist).filter(Boolean).length : 0

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start lg:gap-6">
      <section aria-label="Daftar dapur" className="portal-panel hidden p-4 lg:block lg:p-[1.125rem]">
        <div className="flex items-center justify-between gap-3 px-2 pt-2">
          <h2 className="text-[1.375rem] font-extrabold tracking-tight">Daftar dapur</h2>
          <p className="text-[0.8125rem] font-bold text-[#506984]">
            {validCount} SLHS valid · {lockedCount} terkunci
          </p>
        </div>
        <div className="mt-4 grid grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] gap-3 px-1">
          <label className="relative block">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[#506984]"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Cari kecamatan"
              value={districtFilter}
              onChange={(e) => setDistrictFilter(e.target.value)}
              placeholder="Cari kecamatan"
              className="w-full pr-3 pl-10 text-sm"
            />
          </label>
          <select
            aria-label="Status SLHS"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as SlhsStatus | 'ALL')}
            className="w-full px-3 text-sm font-bold"
          >
            <option value="ALL">Semua SLHS</option>
            {STATUSES.map((value) => (
              <option key={value} value={value}>
                {STATUS_META[value].label}
              </option>
            ))}
          </select>
        </div>

        <ul className="mt-4">
          {!kitchens ? (
            <SkeletonCard lines={4} />
          ) : kitchens.length === 0 ? (
            <li className="px-2 py-6 text-center text-sm text-[#506984]">
              Tidak ada dapur SPPG yang cocok.
            </li>
          ) : (
            kitchens.map((kitchen) => {
              const selected = kitchen._id === activeId
              return (
                <li key={kitchen._id} className="border-b border-[#e4eff8] last:border-b-0">
                  <button
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setSelectedId(kitchen._id)}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-2xl border-2 px-4 py-3.5 text-left transition',
                      selected
                        ? 'border-[#56abf4] bg-[#eef7ff]'
                        : 'border-transparent hover:bg-[#f5faff]',
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      <span
                        className={cn('block font-bold', selected && 'text-[#216fc5]')}
                      >
                        {kitchen.name}
                      </span>
                      <span className="mt-0.5 block text-[0.8125rem] text-[#506984]">
                        IKL {kitchen.iklScore}/5 · {kitchen.assignedSchoolCount} sekolah
                      </span>
                    </span>
                    <StatusPill status={effective(kitchen)} />
                    <ChevronRight className="size-4 shrink-0 text-[#506984]" aria-hidden="true" />
                  </button>
                </li>
              )
            })
          )}
        </ul>
      </section>

      <label className="relative block lg:hidden">
        <Search
          className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[#506984]"
          aria-hidden="true"
        />
        <select
          aria-label="Pilih dapur SPPG"
          value={activeId ?? ''}
          onChange={(e) => setSelectedId(e.target.value as Id<'sppgKitchens'>)}
          className="w-full appearance-none pr-10 pl-10 text-sm font-bold"
        >
          {kitchens?.map((kitchen) => (
            <option key={kitchen._id} value={kitchen._id}>
              {kitchen.name}
            </option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2"
          aria-hidden="true"
        />
      </label>

      {!activeId ? (
        kitchens && (
          <EmptyState
            icon={<Building2 className="h-5 w-5" />}
            title="Tidak ada dapur SPPG yang cocok"
            description="Ubah filter status SLHS atau pencarian kecamatan."
          />
        )
      ) : !detail ? (
        <SkeletonCard lines={6} />
      ) : (
        <section aria-label={`Sertifikat ${detail.kitchen.name}`} className="portal-panel p-4 lg:p-7">
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-lg font-extrabold tracking-tight lg:text-[1.375rem]">
              <span className="lg:hidden">Sertifikat SLHS</span>
              <span className="hidden lg:inline">{detail.kitchen.name}</span>
            </h2>
            <StatusPill status={effective(detail.kitchen)} />
          </div>
          <p className="mt-2 text-[0.8125rem] text-[#506984] lg:text-sm">
            <span className="font-bold lg:font-normal">{detail.kitchen.slhsNumber}</span>
            <span className="hidden lg:inline"> · </span>
            <span className="block lg:inline">
              Berlaku hingga {formatWibDate(detail.kitchen.slhsExpiresAt)}
            </span>
          </p>

          {detail.kitchen.latestSlhsReason && (
            <p
              className={cn(
                'mt-4 flex items-start gap-3 rounded-xl px-4 py-3.5 text-[0.8125rem] font-bold lg:text-sm',
                effective(detail.kitchen) === 'VALID'
                  ? 'bg-[#eef7ff] text-[#1763ac]'
                  : 'bg-[#fff4d8] text-[#8a5300]',
              )}
            >
              <Info className="mt-px size-[1.125rem] shrink-0" aria-hidden="true" />
              {detail.kitchen.latestSlhsReason}
            </p>
          )}

          <div className="mt-5 flex items-center justify-between gap-2">
            <h3 className="text-[0.9375rem] font-bold lg:text-[1.0625rem]">Inspeksi lingkungan</h3>
            <span
              className={cn(
                'text-[0.8125rem] font-bold',
                passed === IKL_ITEMS.length ? 'text-[#147a55]' : 'text-[#8a5300]',
              )}
            >
              {passed}/{IKL_ITEMS.length} lulus
            </span>
          </div>
          <ul className="mt-2 mb-4">
            {IKL_ITEMS.map(({ key }) => {
              const ok = detail.kitchen.iklChecklist[key]
              return (
                <li
                  key={key}
                  className={cn(
                    'flex items-center gap-3 py-2.5 text-[0.8125rem] font-bold lg:text-sm',
                    !ok && 'text-[#8a5300]',
                  )}
                >
                  {ok ? (
                    <CircleCheck className="size-5 shrink-0 fill-[#17a673] text-white" aria-hidden="true" />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="grid size-5 shrink-0 place-items-center rounded-full bg-[#fff4d8] text-xs font-extrabold"
                    >
                      !
                    </span>
                  )}
                  {IKL_LABELS[key]}
                  <span className="sr-only">{ok ? 'lulus' : 'perlu diperiksa'}</span>
                </li>
              )
            })}
          </ul>

          <details className={DISCLOSURE}>
            <summary>
              <School className="size-5 text-[#216fc5]" aria-hidden="true" />
              Sekolah binaan ({detail.assignedSchools.length})
              <ChevronDown className="ml-auto size-4 transition group-open:rotate-180" aria-hidden="true" />
            </summary>
            <ul className="mb-4 divide-y divide-[#e4eff8] rounded-xl bg-[#f5faff] px-4">
              {detail.assignedSchools.map((school) => (
                <li key={school._id} className="py-3">
                  <p className="text-sm font-bold">{school.name}</p>
                  <p className="tabular-nums text-xs text-[#506984]">
                    NPSN {school.npsn} · {school.studentCount} siswa ·{' '}
                    {school.educationTier === 'SMALL_13K' ? 'Rp13.000' : 'Rp15.000'}
                  </p>
                </li>
              ))}
            </ul>
          </details>

          <details className={DISCLOSURE}>
            <summary>
              <History className="size-5 text-[#216fc5]" aria-hidden="true" />
              Riwayat SLHS
              <ChevronDown className="ml-auto size-4 transition group-open:rotate-180" aria-hidden="true" />
            </summary>
            {detail.slhsAuditHistory.length === 0 ? (
              <p className="mb-4 text-xs text-[#506984]">
                Belum ada perubahan status SLHS yang dicatat.
              </p>
            ) : (
              <ul className="mb-4 space-y-2">
                {detail.slhsAuditHistory.map((entry) => (
                  <li key={entry._id} className="rounded-xl bg-[#f5faff] p-3 text-xs">
                    <div className="flex flex-wrap justify-between gap-2">
                      <span className="font-bold">
                        {STATUS_META[entry.nextStatus as SlhsStatus]?.label ?? 'Pembaruan SLHS'}
                      </span>
                      <span className="tabular-nums text-[#506984]">
                        {formatWib(entry.createdAt)}
                      </span>
                    </div>
                    {entry.reason && <p className="mt-1">{entry.reason}</p>}
                    <p className="tabular-data mt-1.5 text-[11px] break-all text-[#506984]">
                      SHA-256: {entry.sha256Hash}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </details>

          {isRegulator && sessionToken ? (
            <>
              <TouchButton type="button" className="mt-2 w-full" onClick={() => setEditing(true)}>
                <Pencil className="h-4 w-4" aria-hidden="true" />
                Perbarui SLHS &amp; IKL
              </TouchButton>
              <ModalDrawer
                open={editing}
                onOpenChange={setEditing}
                headerArtSrc="/illustrations/modal-vico-slhs.svg"
                compactArt
                title="Perbarui SLHS & IKL"
                description={detail.kitchen.name}
              >
                <SlhsForm
                  key={detail.kitchen._id}
                  kitchen={detail.kitchen}
                  sessionToken={sessionToken}
                  onDone={() => setEditing(false)}
                />
              </ModalDrawer>
            </>
          ) : (
            <p className="mt-2 flex items-center gap-2 rounded-xl bg-[#f5faff] px-4 py-3 text-xs font-bold text-[#506984]">
              <Lock className="size-4 shrink-0" aria-hidden="true" />
              Perubahan status hanya untuk akun Pengawas.
            </p>
          )}
        </section>
      )}
    </div>
  )
}
