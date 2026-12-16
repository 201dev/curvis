import { useState, type FormEvent } from 'react'
import { useMutation, useQuery } from 'convex/react'
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileText,
  Network,
  ShieldAlert,
  ShieldCheck,
  Utensils,
} from 'lucide-react'
import { toast } from 'sonner'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { getConvexErrorMessage } from '@/app/authContext'
import { IncidentDossierModal } from '@/components/IncidentDossierModal'
import {
  EmptyState,
  HaccpCountdownTimer,
  ModalDrawer,
  SemanticBadge,
  SkeletonCard,
  TouchButton,
  type SemanticTone,
} from '@/components/ui'
import { cn, formatWib } from '@/lib/utils'

const BATCH_STATUS_META: Record<string, { label: string; tone: SemanticTone; stroke: string }> = {
  OFFICIAL_RECALL_CLASS_I: {
    label: 'Penarikan Resmi Kelas I',
    tone: 'critical',
    stroke: '#c81e1e',
  },
  PRECAUTIONARY_HOLD: {
    label: 'Penundaan Sementara',
    tone: 'critical',
    stroke: '#c81e1e',
  },
  AUTO_HOLD_EXPIRED: {
    label: 'Batas waktu terlewati',
    tone: 'critical',
    stroke: '#c81e1e',
  },
  LOCAL_HOLD: {
    label: 'Ditahan di sekolah',
    tone: 'caution',
    stroke: '#b45309',
  },
  WARNING_WINDOW: {
    label: 'Jendela Peringatan',
    tone: 'caution',
    stroke: '#b45309',
  },
  SEALED_SAFE: {
    label: 'Tersegel & Aman',
    tone: 'safe',
    stroke: '#0e7c5b',
  },
  CLEARED_SERVED: {
    label: 'Lolos & Disajikan',
    tone: 'safe',
    stroke: '#0e7c5b',
  },
  RESOLVED_CLEARED: {
    label: 'Selesai & Terklarifikasi',
    tone: 'safe',
    stroke: '#0e7c5b',
  },
}

const NODE_STATUS_META: Record<string, { label: string; tone: SemanticTone; stroke: string }> = {
  HOLD_LOCKED: { label: 'Distribusi Dikunci', tone: 'critical', stroke: '#c81e1e' },
  ANOMALY_REPORTED: { label: 'Melapor Anomali', tone: 'critical', stroke: '#c81e1e' },
  SECURED_ACK: { label: 'Ompreng Diamankan', tone: 'safe', stroke: '#0e7c5b' },
  CLEARED_SERVED: { label: 'Lolos SajiCheck', tone: 'safe', stroke: '#0e7c5b' },
  IN_TRANSIT: { label: 'Dalam Pengiriman', tone: 'neutral', stroke: '#1f4f7a' },
}

const ESCALATABLE = new Set(['LOCAL_HOLD', 'PRECAUTIONARY_HOLD', 'AUTO_HOLD_EXPIRED'])
const CLEARABLE = new Set([
  'LOCAL_HOLD',
  'PRECAUTIONARY_HOLD',
  'AUTO_HOLD_EXPIRED',
  'OFFICIAL_RECALL_CLASS_I',
])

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

  const activeIndex = Math.max(0, feed.findIndex((item) => item.batchId === selectedBatchId))
  const activeBatch = feed[activeIndex]!
  const batchMeta = BATCH_STATUS_META[activeBatch.status] ?? {
    label: activeBatch.status,
    tone: 'neutral' as SemanticTone,
    stroke: '#1f4f7a',
  }
  const isCriticalActive =
    activeBatch.status === 'PRECAUTIONARY_HOLD' ||
    activeBatch.status === 'OFFICIAL_RECALL_CLASS_I' ||
    activeBatch.status === 'AUTO_HOLD_EXPIRED'

  async function handleActionSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!sessionToken || !modalKind) return
    setSubmitting(true)
    try {
      if (modalKind === 'recall') {
        await escalateMutation({
          sessionToken,
          batchId: activeBatch.batchId,
          reason: noteInput,
        })
        toast.error(`Penarikan resmi ditetapkan untuk batch ${activeBatch.batchCode}.`)
      } else {
        await clearMutation({
          sessionToken,
          batchId: activeBatch.batchId,
          clearanceNote: noteInput,
        })
        toast.success(`Batch ${activeBatch.batchCode} dinyatakan selesai & terklarifikasi.`)
      }
      setNoteInput('')
      setModalKind(null)
    } catch (err) {
      toast.error(getConvexErrorMessage(err, 'Gagal memperbarui status penundaan batch.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <label htmlFor="monitored-delivery" className="mr-auto flex items-center gap-2 font-extrabold">
          Pengiriman
          <span className="tabular-data text-sm font-medium text-muted-foreground">
            {activeIndex + 1} dari {feed.length}
          </span>
        </label>
        <select
          id="monitored-delivery"
          className="order-last w-full px-3 text-sm sm:order-none sm:w-auto sm:max-w-[54%]"
          value={activeBatch.batchId}
          onChange={(event) => setSelectedBatchId(event.target.value as Id<'foodBatches'>)}
        >
          {feed.map((item) => (
            <option key={item.batchId} value={item.batchId}>
              {item.batchCode} · {BATCH_STATUS_META[item.status]?.label ?? 'Menunggu status'}
            </option>
          ))}
        </select>
        <TouchButton
          type="button"
          size="icon"
          variant="secondary"
          aria-label="Pengiriman sebelumnya"
          disabled={activeIndex === 0}
          onClick={() => setSelectedBatchId(feed[activeIndex - 1]!.batchId)}
        >
          <ChevronLeft size={20} />
        </TouchButton>
        <TouchButton
          type="button"
          size="icon"
          variant="secondary"
          aria-label="Pengiriman berikutnya"
          disabled={activeIndex === feed.length - 1}
          onClick={() => setSelectedBatchId(feed[activeIndex + 1]!.batchId)}
        >
          <ChevronRight size={20} />
        </TouchButton>
      </div>

      {/* Topology Canvas: 1 Dapur SPPG -> N Sekolah */}
      <section
        className={cn(
          'min-w-0 rounded-3xl border-2 bg-card p-4 shadow-[var(--portal-shadow)] sm:p-6',
          isCriticalActive ? 'border-critical' : 'border-border',
        )}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <SemanticBadge tone={batchMeta.tone}>
                {isCriticalActive ? (
                  <ShieldAlert className="h-3.5 w-3.5" />
                ) : (
                  <ShieldCheck className="h-3.5 w-3.5" />
                )}
                <span>{batchMeta.label}</span>
              </SemanticBadge>
              <span className="tabular-data rounded-md bg-secondary px-2 py-0.5 font-mono text-xs font-bold text-primary">
                {activeBatch.batchCode}
              </span>
              <span className="tabular-data text-xs text-muted-foreground">
                Ambang kuorum {activeBatch.requiredQuorum} dari {activeBatch.recipientCount} sekolah
              </span>
            </div>

            <div className="flex items-center gap-2">
              <div
                className={cn(
                  'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white',
                  isCriticalActive ? 'bg-critical' : 'bg-primary',
                )}
              >
                <Utensils className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-lg font-extrabold text-primary">
                  {activeBatch.kitchen.name}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {activeBatch.kitchen.kitchenCode} · {activeBatch.menuName} · Suhu pengiriman {activeBatch.dispatchTempC.toFixed(1)} °C
                </p>
              </div>
            </div>
          </div>

          <div className="w-full sm:w-80">
            <HaccpCountdownTimer
              cookingFinishedAt={activeBatch.cookingFinishedAt}
              expiresAt={activeBatch.expiresAt}
              holdingMethod={activeBatch.holdingMethod}
              batchStatus={activeBatch.status}
            />
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="mt-4 grid grid-cols-3 gap-1.5 sm:gap-3">
          <div className="rounded-xl bg-background px-1 py-3 text-center sm:px-3">
            <p className="text-xs text-muted-foreground">Sekolah penerima</p>
            <p className="tabular-data mt-0.5 text-lg font-bold text-primary">
              {activeBatch.recipientCount}
            </p>
          </div>
          <div className="rounded-xl bg-background px-1 py-3 text-center sm:px-3">
            <p className="text-xs text-muted-foreground">Laporan anomali</p>
            <p
              className={cn(
                'tabular-data mt-0.5 text-lg font-bold',
                activeBatch.anomalySchoolCount > 0 ? 'text-critical' : 'text-safe',
              )}
            >
              {activeBatch.anomalySchoolCount}/{activeBatch.requiredQuorum}
            </p>
          </div>
          <div className="rounded-xl bg-background px-1 py-3 text-center sm:px-3">
            <p className="text-xs text-muted-foreground">Ompreng diamankan</p>
            <p className="tabular-data mt-0.5 text-lg font-bold text-safe">
              {activeBatch.securedAckCount}/{activeBatch.recipientCount}
            </p>
          </div>
        </div>

        {activeBatch.latestRecall && (
          <div
            className={cn(
              'mt-4 rounded-xl border p-3.5 text-xs',
              activeBatch.status === 'RESOLVED_CLEARED'
                ? 'border-safe-border bg-safe-bg text-foreground'
                : 'border-critical-border bg-critical-bg text-foreground',
            )}
          >
            <p className="font-bold text-primary">
              Catatan Insiden ({formatWib(activeBatch.latestRecall.triggeredAt)}):
            </p>
            <p className="mt-1">{activeBatch.latestRecall.triggerReason}</p>
            {activeBatch.latestRecall.clearanceNote && (
              <p className="mt-2 border-t border-safe-border pt-2 font-medium text-safe">
                Berita Acara Klarifikasi: {activeBatch.latestRecall.clearanceNote}
              </p>
            )}
          </div>
        )}

        {/* Fan-out SVG Connector (1 Dapur SPPG -> N Sekolah) */}
        {activeBatch.nodes.length > 0 && (
          <div className="my-2 hidden sm:block" aria-hidden="true">
            <svg viewBox="0 0 600 52" className="h-12 w-full">
              {activeBatch.nodes.map((node, index) => {
                const count = activeBatch.nodes.length
                const targetX = count === 1 ? 300 : 80 + (index * 440) / (count - 1)
                const nodeMeta = NODE_STATUS_META[node.deliveryStatus] ?? {
                  stroke: batchMeta.stroke,
                }
                return (
                  <path
                    key={node.deliveryId}
                    d={`M 300 4 C 300 28, ${targetX} 24, ${targetX} 48`}
                    fill="none"
                    stroke={nodeMeta.stroke}
                    strokeWidth={isCriticalActive ? 3 : 2}
                    strokeDasharray={node.deliveryStatus === 'HOLD_LOCKED' ? '6 4' : undefined}
                    opacity={0.9}
                  />
                )
              })}
              <circle cx="300" cy="6" r="5" fill={batchMeta.stroke} />
            </svg>
          </div>
        )}

        {/* Child Recipient School Nodes */}
        <div className="mt-3 grid gap-3 sm:mt-0 sm:grid-cols-2 lg:grid-cols-3">
          {activeBatch.nodes.map((node) => {
            const nodeMeta = NODE_STATUS_META[node.deliveryStatus] ?? {
              label: node.deliveryStatus,
              tone: 'neutral' as SemanticTone,
              stroke: '#1f4f7a',
            }
            const highlighted =
              node.deliveryStatus === 'HOLD_LOCKED' || node.deliveryStatus === 'ANOMALY_REPORTED'
            return (
              <article
                key={node.deliveryId}
                className={cn(
                  'rounded-xl border p-3.5 transition',
                  highlighted
                    ? 'border-critical bg-critical-bg/60'
                    : node.deliveryStatus === 'SECURED_ACK' ||
                        node.deliveryStatus === 'CLEARED_SERVED'
                      ? 'border-safe-border bg-safe-bg/50'
                      : 'border-border bg-background',
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                    <Building2 className="h-3.5 w-3.5 shrink-0" />
                    <span className="tabular-data">NPSN {node.npsn}</span>
                  </div>
                  <SemanticBadge tone={nodeMeta.tone}>{nodeMeta.label}</SemanticBadge>
                </div>

                <h3 className="mt-2 text-sm font-bold text-primary">{node.schoolName}</h3>
                <p className="tabular-data mt-1 text-xs text-muted-foreground">
                  {node.portionCount} porsi · Kirim {formatWib(node.dispatchedAt)}
                </p>
                {node.securedAckAt && (
                  <p className="tabular-data mt-1.5 flex items-center gap-1 text-[11px] font-semibold text-safe">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    <span>Diamankan {formatWib(node.securedAckAt)}</span>
                  </p>
                )}
              </article>
            )
          })}
        </div>

        {/* Stage 3 Regulator Escalation / Clearance & Incident Dossier PDF Controls */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2.5 border-t border-border pt-4">
          <TouchButton
            type="button"
            variant="secondary"
            onClick={() => setDossierBatchId(activeBatch.batchId)}
          >
            <FileText className="h-4 w-4" />
            <span>Buka laporan PDF</span>
          </TouchButton>

          {isRegulator &&
            (ESCALATABLE.has(activeBatch.status) || CLEARABLE.has(activeBatch.status)) && (
              <div className="flex flex-wrap items-center gap-2.5">
                {ESCALATABLE.has(activeBatch.status) && (
                  <TouchButton
                    type="button"
                    variant="critical"
                    onClick={() => {
                      setNoteInput('')
                      setModalKind('recall')
                    }}
                  >
                    <AlertTriangle className="h-4 w-4" />
                    <span>Tetapkan Penarikan Resmi (PerBPOM)</span>
                  </TouchButton>
                )}
                {CLEARABLE.has(activeBatch.status) && (
                  <TouchButton
                    type="button"
                    variant="safe"
                    onClick={() => {
                      setNoteInput('')
                      setModalKind('clear')
                    }}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Nyatakan Aman &amp; Klarifikasi</span>
                  </TouchButton>
                )}
              </div>
            )}
        </div>
      </section>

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
        title={
          modalKind === 'recall'
            ? 'Tetapkan Penarikan Resmi Kelas I'
            : 'Berita Acara Klarifikasi & Penyelesaian'
        }
        description={
          modalKind === 'recall'
            ? `Batch ${activeBatch.batchCode} akan ditetapkan sebagai Penarikan Resmi Kelas I sesuai PerBPOM No. 22/2025 dan tercatat di audit SHA-256.`
            : `Batch ${activeBatch.batchCode} akan dinyatakan Selesai & Terklarifikasi setelah hasil pemeriksaan sampel diverifikasi aman.`
        }
      >
        <form onSubmit={(e) => void handleActionSubmit(e)} className="space-y-4">
          <div>
            <label htmlFor="regulator-note" className="block text-xs font-bold text-primary">
              {modalKind === 'recall'
                ? 'Dasar & Alasan Penarikan Resmi (minimal 10 karakter) *'
                : 'Berita Acara Verifikasi Sampel & Klarifikasi (minimal 10 karakter) *'}
            </label>
            <textarea
              id="regulator-note"
              required
              minLength={10}
              rows={4}
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder={
                modalKind === 'recall'
                  ? 'Contoh: Hasil pemeriksaan cepat Dinkes mengonfirmasi indikasi kerusakan organoleptik pada Bank Sampel...'
                  : 'Contoh: Pemeriksaan ulang Bank Sampel 4°C oleh petugas Dinkes menyatakan bahan aman dan bebas kontaminasi...'
              }
              className="mt-1.5 w-full rounded-xl border border-border bg-background p-3 text-sm"
            />
          </div>

          <div className="flex flex-wrap justify-end gap-2">
            <TouchButton
              type="button"
              variant="secondary"
              onClick={() => setModalKind(null)}
            >
              Batal
            </TouchButton>
            <TouchButton
              type="submit"
              variant={modalKind === 'recall' ? 'critical' : 'safe'}
              disabled={submitting || noteInput.trim().length < 10}
            >
              <span>
                {submitting
                  ? 'Menyimpan...'
                  : modalKind === 'recall'
                    ? 'Konfirmasi Penarikan Resmi'
                    : 'Simpan Klarifikasi Selesai'}
              </span>
            </TouchButton>
          </div>
        </form>
      </ModalDrawer>
    </div>
  )
}
