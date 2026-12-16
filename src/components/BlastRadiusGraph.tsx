import { useEffect, useState, type FormEvent } from 'react'
import { useMutation, useQuery } from 'convex/react'
import {
  ChevronDown,
  CircleCheck,
  Clock,
  FileText,
  Network,
  OctagonAlert,
  Package,
  School,
  ShieldCheck,
  TriangleAlert,
  Truck,
  type LucideIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { getConvexErrorMessage } from '@/app/authContext'
import { IncidentDossierModal } from '@/components/IncidentDossierModal'
import { EmptyState, ModalDrawer, SkeletonCard, TouchButton } from '@/components/ui'
import { cn, formatWibDate, formatWibTime } from '@/lib/utils'

type Tone = 'safe' | 'caution' | 'critical' | 'neutral'

const PILL_TONES: Record<Tone, string> = {
  safe: 'bg-[#e6f8f0] text-[#147a55]',
  caution: 'bg-[#fff4d8] text-[#8a5300]',
  critical: 'bg-[#fdecec] text-[#bb3535]',
  neutral: 'bg-[#e8f4ff] text-[#216fc5]',
}

const DOT_TONES: Record<Tone, string> = {
  safe: 'bg-[#17a673]',
  caution: 'bg-[#f29a2e]',
  critical: 'bg-[#dc2626]',
  neutral: 'bg-[#2e7dc9]',
}

const NODE_STATUS_META: Record<string, { label: string; tone: Tone; icon: LucideIcon }> = {
  HOLD_LOCKED: { label: 'Menunggu konfirmasi', tone: 'caution', icon: Clock },
  ANOMALY_REPORTED: { label: 'Melaporkan anomali', tone: 'critical', icon: TriangleAlert },
  SECURED_ACK: { label: 'Ompreng diamankan', tone: 'safe', icon: CircleCheck },
  CLEARED_SERVED: { label: 'Lolos SajiCheck', tone: 'safe', icon: CircleCheck },
  IN_TRANSIT: { label: 'Dalam pengiriman', tone: 'neutral', icon: Truck },
}

const ESCALATABLE = new Set(['LOCAL_HOLD', 'PRECAUTIONARY_HOLD', 'AUTO_HOLD_EXPIRED'])
const CLEARABLE = new Set([
  'LOCAL_HOLD',
  'PRECAUTIONARY_HOLD',
  'AUTO_HOLD_EXPIRED',
  'OFFICIAL_RECALL_CLASS_I',
])
const HOLD_STATUSES = CLEARABLE
const CLOSED_STATUSES = new Set(['CLEARED_SERVED', 'RESOLVED_CLEARED'])

function describeBatch(
  batch: {
    status: string
    expiresAt: number
    anomalySchoolCount: number
    requiredQuorum: number
    latestRecall?: { triggerReason: string; clearanceNote?: string | null } | null
  },
  nowMs: number,
): { tone: Tone; title: string; message: string } {
  const reason = batch.latestRecall?.triggerReason
  if (batch.status === 'OFFICIAL_RECALL_CLASS_I') {
    return {
      tone: 'critical',
      title: 'Penarikan resmi Kelas I',
      message: reason ?? 'Seluruh porsi ditarik dari sekolah penerima.',
    }
  }
  if (batch.status === 'PRECAUTIONARY_HOLD') {
    return {
      tone: 'critical',
      title: 'Distribusi ditunda sementara',
      message:
        reason ??
        `${batch.anomalySchoolCount} sekolah melaporkan anomali. Menunggu verifikasi sampel.`,
    }
  }
  // Seeded or missed schedules can leave an expired batch on a safe status.
  if (
    batch.status === 'AUTO_HOLD_EXPIRED' ||
    (nowMs > batch.expiresAt && !CLOSED_STATUSES.has(batch.status))
  ) {
    return {
      tone: 'critical',
      title: 'Batas konsumsi terlewati',
      message: 'Makanan tidak boleh disajikan.',
    }
  }
  if (batch.status === 'LOCAL_HOLD') {
    return {
      tone: 'caution',
      title: 'Ditahan di sekolah',
      message: `${batch.anomalySchoolCount} dari ${batch.requiredQuorum} laporan untuk penundaan lintas sekolah.`,
    }
  }
  if (batch.status === 'RESOLVED_CLEARED') {
    return {
      tone: 'safe',
      title: 'Selesai dan terklarifikasi',
      message: batch.latestRecall?.clearanceNote ?? 'Sampel dinyatakan aman.',
    }
  }
  if (batch.status === 'CLEARED_SERVED') {
    return {
      tone: 'safe',
      title: 'Lolos dan disajikan',
      message: 'Pemeriksaan sekolah tidak menemukan anomali.',
    }
  }
  if (batch.status === 'WARNING_WINDOW') {
    return { tone: 'caution', title: 'Mendekati batas konsumsi', message: 'Segera sajikan.' }
  }
  return { tone: 'safe', title: 'Tersegel dan aman', message: 'Masih dalam batas konsumsi.' }
}

export function BlastRadiusGraph({
  isRegulator,
  sessionToken,
}: {
  isRegulator: boolean
  sessionToken: string | null
}) {
  const feed = useQuery(
    api.killswitch.listBlastRadiusFeed,
    sessionToken ? { sessionToken } : 'skip',
  )
  const escalateMutation = useMutation(api.killswitch.escalateOfficialRecall)
  const clearMutation = useMutation(api.killswitch.clearBatchWithNote)

  const [selectedBatchId, setSelectedBatchId] = useState<Id<'foodBatches'> | null>(null)
  const [modalKind, setModalKind] = useState<'recall' | 'clear' | null>(null)
  const [dossierBatchId, setDossierBatchId] = useState<Id<'foodBatches'> | null>(null)
  const [noteInput, setNoteInput] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  if (!feed) {
    return (
      <div className="space-y-4">
        <SkeletonCard lines={3} />
        <SkeletonCard lines={4} />
      </div>
    )
  }

  if (feed.length === 0) {
    return (
      <EmptyState
        icon={<Network className="h-5 w-5" />}
        title="Belum ada batch distribusi aktif"
        description="Daftar sekolah penerima akan muncul setelah dapur menerbitkan paspor pengiriman."
      />
    )
  }

  const batch = feed.find((item) => item.batchId === selectedBatchId) ?? feed[0]!
  const notice = describeBatch(batch, nowMs)
  const totalPortions = batch.nodes.reduce((sum, node) => sum + node.portionCount, 0)
  const columns = Math.min(Math.max(batch.nodes.length, 1), 3)
  const dispatchedAt = batch.nodes.length
    ? Math.min(...batch.nodes.map((node) => node.dispatchedAt))
    : null
  const times = [
    { label: 'Selesai masak', value: formatWibTime(batch.cookingFinishedAt) },
    { label: 'Dikirim', value: dispatchedAt ? formatWibTime(dispatchedAt) : '—' },
    { label: 'Batas konsumsi', value: formatWibTime(batch.expiresAt) },
  ]
  const canEscalate = isRegulator && ESCALATABLE.has(batch.status)
  const canClear = isRegulator && CLEARABLE.has(batch.status)

  function openModal(kind: 'recall' | 'clear') {
    setNoteInput('')
    setModalKind(kind)
  }

  async function handleActionSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!sessionToken || !modalKind) return
    setSubmitting(true)
    try {
      if (modalKind === 'recall') {
        await escalateMutation({ sessionToken, batchId: batch.batchId, reason: noteInput })
        toast.error(`Penarikan resmi ditetapkan untuk batch ${batch.batchCode}.`)
      } else {
        await clearMutation({ sessionToken, batchId: batch.batchId, clearanceNote: noteInput })
        toast.success(`Batch ${batch.batchCode} dinyatakan selesai & terklarifikasi.`)
      }
      setNoteInput('')
      setModalKind(null)
    } catch (err) {
      toast.error(getConvexErrorMessage(err, 'Gagal memperbarui status penundaan batch.'))
    } finally {
      setSubmitting(false)
    }
  }

  const isRecall = modalKind === 'recall'

  return (
    <div className="flex flex-col gap-4 md:grid md:grid-cols-[auto_minmax(0,22rem)_minmax(0,1fr)] md:items-center">
      <h2 className="hidden text-[1.375rem] font-extrabold tracking-tight md:block md:pr-2">
        Pengiriman
      </h2>
      <label className="public-select relative block min-w-0">
        <Package
          className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[#506984]"
          aria-hidden="true"
        />
        <select
          className="tabular-nums text-sm font-bold"
          aria-label="Pilih pengiriman"
          value={batch.batchId}
          onChange={(event) => setSelectedBatchId(event.target.value as Id<'foodBatches'>)}
        >
          {feed.map((item) => (
            <option key={item.batchId} value={item.batchId}>
              {item.batchCode} · {formatWibDate(item.cookingFinishedAt)}
            </option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2"
          aria-hidden="true"
        />
      </label>
      <TouchButton
        type="button"
        variant="secondary"
        className="order-last w-full md:order-none md:w-auto md:justify-self-end"
        onClick={() => setDossierBatchId(batch.batchId)}
      >
        <FileText className="h-4 w-4" aria-hidden="true" />
        Buka laporan PDF
      </TouchButton>

      <div className="md:col-span-3">
        <section aria-label="Status pengiriman" className="portal-panel p-4 md:p-[1.125rem]">
          <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-3 lg:grid-cols-[auto_minmax(0,1fr)_auto]">
            <img
              src="/illustrations/pengawas-dapur.svg"
              width={135}
              height={71}
              alt=""
              className="h-auto w-16 md:w-[8.4375rem]"
            />
            <div className="min-w-0">
              <h3 className="text-lg font-bold md:text-[1.4375rem]">{batch.kitchen.name}</h3>
              <p className="mt-0.5 text-[0.8125rem] leading-snug md:text-[0.9375rem] md:font-bold">
                {batch.menuName}
              </p>
              <p className="tabular-nums mt-0.5 text-xs text-[#506984] md:text-sm">
                {totalPortions.toLocaleString('id-ID')} porsi · Suhu saat dikirim{' '}
                {batch.dispatchTempC.toLocaleString('id-ID', { maximumFractionDigits: 1 })} °C
              </p>
            </div>
            <dl className="col-span-2 grid grid-cols-3 gap-2 border-t border-[#e4eff8] pt-3 lg:col-span-1 lg:flex lg:gap-0 lg:border-t-0 lg:pt-0">
              {times.map((time) => (
                <div key={time.label} className="lg:border-l lg:border-[#d6e6f5] lg:px-7">
                  <dt className="text-xs text-[#506984] md:text-sm">{time.label}</dt>
                  <dd className="tabular-nums mt-1 text-[0.9375rem] font-bold md:text-[1.1875rem]">
                    {time.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
          <div
            role={notice.tone === 'critical' ? 'alert' : 'status'}
            className={cn(
              'mt-4 flex flex-col gap-1.5 rounded-xl px-4 py-3.5 md:flex-row md:items-center md:gap-9 md:px-5 md:py-4',
              PILL_TONES[notice.tone],
            )}
          >
            <p className="flex shrink-0 items-center gap-2.5 font-bold md:text-[1.0625rem]">
              {notice.tone === 'safe' ? (
                <ShieldCheck className="size-5 shrink-0" aria-hidden="true" />
              ) : (
                <OctagonAlert className="size-5 shrink-0" aria-hidden="true" />
              )}
              {notice.title}
            </p>
            <p className="min-w-0 text-[0.8125rem] text-curvis-ink md:text-[0.9375rem]">
              {notice.message}
            </p>
          </div>
        </section>

        {/* Kitchen -> schools connector */}
        <div aria-hidden="true" className="relative hidden h-[3.25rem] md:block">
          <span className="absolute top-0 left-1/2 h-1/2 w-0.5 -translate-x-1/2 bg-[#7db8e8]" />
          {columns > 1 && (
            <span
              className="absolute top-1/2 h-1/2 rounded-t-xl border-x-2 border-t-2 border-[#7db8e8]"
              style={{ left: `${50 / columns}%`, right: `${50 / columns}%` }}
            />
          )}
          {columns !== 2 && (
            <span className="absolute top-1/2 left-1/2 h-1/2 w-0.5 -translate-x-1/2 bg-[#7db8e8]" />
          )}
          <span className="absolute top-1/2 left-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#2e7dc9]" />
        </div>

        <ul
          aria-label="Sekolah penerima"
          className={cn(
            'relative mt-3 grid gap-3 md:mt-0 md:gap-4',
            batch.nodes.length > 0 && 'max-md:border-l-2 max-md:border-[#7db8e8] max-md:pl-5',
            columns === 2 && 'md:grid-cols-2',
            columns === 3 && 'md:grid-cols-3',
          )}
        >
          {batch.nodes.map((node) => {
            const meta = NODE_STATUS_META[node.deliveryStatus] ?? {
              label: 'Menunggu status',
              tone: 'neutral' as Tone,
              icon: Clock,
            }
            const Icon = meta.icon
            const stampedAt = node.securedAckAt
            return (
              <li key={node.deliveryId} className="portal-panel relative p-4 md:p-5">
                <span
                  aria-hidden="true"
                  className={cn(
                    'absolute top-1/2 -left-[1.6875rem] size-2.5 rounded-full md:hidden',
                    DOT_TONES[meta.tone],
                  )}
                />
                <div className="flex items-center gap-3">
                  <span className="hidden size-[2.875rem] shrink-0 place-items-center rounded-xl bg-[#e8f4ff] text-[#216fc5] md:grid">
                    <School className="size-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold md:text-base">{node.schoolName}</h3>
                    <p className="tabular-nums mt-0.5 text-xs text-[#506984]">
                      {node.portionCount.toLocaleString('id-ID')} porsi
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between gap-2 md:mt-4 md:border-t md:border-[#e4eff8] md:pt-3.5">
                  <span
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold',
                      PILL_TONES[meta.tone],
                    )}
                  >
                    <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                    {meta.label}
                  </span>
                  {stampedAt && (
                    <span className="tabular-nums text-xs font-bold">
                      {formatWibTime(stampedAt)}
                    </span>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      </div>

      {(HOLD_STATUSES.has(batch.status) || canEscalate || canClear) && (
        <div className="flex flex-col gap-3 md:col-span-3 md:mt-2 md:flex-row md:items-center">
          <p className="flex items-center gap-2.5 text-sm font-bold md:mr-auto">
            <ShieldCheck className="size-5 shrink-0 text-[#147a55]" aria-hidden="true" />
            {batch.securedAckCount} dari {batch.recipientCount} sekolah sudah mengamankan ompreng.
          </p>
          {canEscalate && (
            <TouchButton
              type="button"
              variant="secondary"
              className="border-[#f0b4b4] text-[#bb3535] shadow-[0_4px_0_#f7d4d4]"
              onClick={() => openModal('recall')}
            >
              <TriangleAlert className="h-4 w-4" aria-hidden="true" />
              Tetapkan penarikan resmi
            </TouchButton>
          )}
          {canClear && (
            <TouchButton
              type="button"
              variant="secondary"
              className="border-[#a9e0c6] text-[#147a55] shadow-[0_4px_0_#cfeedd]"
              onClick={() => openModal('clear')}
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              Nyatakan aman &amp; klarifikasi
            </TouchButton>
          )}
        </div>
      )}

      <IncidentDossierModal
        batchId={dossierBatchId}
        sessionToken={sessionToken}
        onClose={() => setDossierBatchId(null)}
      />

      <ModalDrawer
        open={modalKind !== null}
        onOpenChange={(open) => {
          if (!open) setModalKind(null)
        }}
        headerArtSrc={
          isRecall
            ? '/illustrations/modal-vico-penarikan.svg'
            : '/illustrations/modal-vico-klarifikasi.svg'
        }
        compactArt
        title={isRecall ? 'Penarikan resmi' : 'Klarifikasi sampel'}
        description={
          isRecall
            ? `Kelas I untuk ${totalPortions.toLocaleString('id-ID')} porsi di ${batch.recipientCount} sekolah penerima.`
            : 'Tutup kasus setelah sampel dinyatakan aman.'
        }
      >
        <form onSubmit={(e) => void handleActionSubmit(e)} className="space-y-4">
          <div className="flex items-center gap-4 rounded-2xl bg-[#f2f8fe] px-3 py-3">
            <img src="/illustrations/pengawas-dapur.svg" width={135} height={71} alt="" className="h-auto w-[4.5rem]" />
            <div className="min-w-0 flex-1">
              <p className="font-bold">{batch.kitchen.name}</p>
              <p className="tabular-nums text-xs font-bold text-[#506984]">{batch.batchCode}</p>
            </div>
            <p className="hidden text-xs font-bold text-[#506984] sm:block">
              {formatWibDate(batch.cookingFinishedAt)}
            </p>
          </div>
          <div>
            <div className="flex items-end justify-between gap-2">
              <label htmlFor="regulator-note" className="text-sm font-bold">
                {isRecall ? 'Dasar penarikan' : 'Berita acara klarifikasi'}
              </label>
              <span className="text-xs text-[#506984]">Minimal 10 karakter</span>
            </div>
            <textarea
              id="regulator-note"
              required
              minLength={10}
              rows={3}
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder={
                isRecall
                  ? 'Cantumkan temuan dan rujukan resmi yang mendasari penarikan.'
                  : 'Tuliskan hasil verifikasi sampel dan rujukan berita acara pemeriksaan.'
              }
              className="mt-1.5 w-full p-3 text-sm"
            />
          </div>
          <div className="flex justify-end gap-3 border-t border-[#e4eff8] pt-4">
            <TouchButton type="button" variant="secondary" onClick={() => setModalKind(null)}>
              Batal
            </TouchButton>
            <TouchButton
              type="submit"
              variant={isRecall ? 'critical' : 'safe'}
              className="flex-1 disabled:bg-[#e6eef6] disabled:text-[#5b7390] disabled:opacity-100 disabled:shadow-none sm:flex-none"
              disabled={submitting || noteInput.trim().length < 10}
            >
              {submitting
                ? 'Menyimpan…'
                : isRecall
                  ? 'Tetapkan penarikan'
                  : 'Simpan klarifikasi'}
            </TouchButton>
          </div>
        </form>
      </ModalDrawer>
    </div>
  )
}
