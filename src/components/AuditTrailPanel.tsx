import { useState } from 'react'
import { useQuery } from 'convex/react'
import {
  Check,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  ClipboardCheck,
  Copy,
  FileText,
  Flag,
  History,
  Lock,
  MessageSquare,
  OctagonAlert,
  Package,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  type LucideIcon,
} from 'lucide-react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { IncidentDossierModal } from '@/components/IncidentDossierModal'
import { ModalDrawer, SkeletonCard, TouchButton } from '@/components/ui'
import { getActorRoleLabel, getAuditEventMeta, type AuditEventDisplayMeta } from '@/lib/auditFormat'
import { verifyAuditChain } from '@/lib/hashChain'
import { cn, formatWibDate, formatWibTime } from '@/lib/utils'

type CategoryFilter = 'ALL' | AuditEventDisplayMeta['category']

const CATEGORY_FILTERS: ReadonlyArray<{ value: CategoryFilter; label: string }> = [
  { value: 'ALL', label: 'Semua peristiwa' },
  { value: 'HOLD', label: 'Penundaan & penarikan' },
  { value: 'BATCH', label: 'Segel paspor' },
  { value: 'PRECHECK', label: 'SajiCheck sekolah' },
  { value: 'SLHS', label: 'Status SLHS' },
  { value: 'CLARIFICATION', label: 'Hak jawab SPPG' },
  { value: 'CITIZEN', label: 'Laporan warga' },
]

const BLUE = 'bg-[#e8f4ff] text-[#216fc5]'
const GREEN = 'bg-[#e6f8f0] text-[#147a55]'
const AMBER = 'bg-[#fff4d8] text-[#8a5300]'
const RED = 'bg-[#fdecec] text-[#bb3535]'

const EVENTS: Record<string, { label: string; icon: LucideIcon; tone: string }> = {
  BATCH_SEALED: { label: 'Paspor disegel', icon: Package, tone: BLUE },
  PRECHECK_SUBMITTED: { label: 'SajiCheck dilaporkan', icon: ClipboardCheck, tone: BLUE },
  LOCAL_HOLD_TRIGGERED: { label: 'Penundaan di sekolah', icon: Lock, tone: AMBER },
  PRECAUTIONARY_HOLD_TRIGGERED: {
    label: 'Distribusi ditunda sementara',
    icon: OctagonAlert,
    tone: RED,
  },
  AUTO_HOLD_EXPIRED: { label: 'Batas konsumsi terlewati', icon: OctagonAlert, tone: RED },
  OMPRENG_SECURED_ACK: { label: 'Ompreng diamankan', icon: CircleCheck, tone: GREEN },
  OFFICIAL_RECALL_ISSUED: { label: 'Penarikan resmi', icon: OctagonAlert, tone: RED },
  BATCH_CLEARED: { label: 'Sampel terklarifikasi', icon: ShieldCheck, tone: GREEN },
  SPPG_CLARIFIED: { label: 'Hak jawab SPPG', icon: MessageSquare, tone: BLUE },
  SLHS_UPDATED: { label: 'SLHS diperbarui', icon: ShieldCheck, tone: BLUE },
  PUBLIC_REPORT_SUBMITTED: { label: 'Laporan warga', icon: Flag, tone: AMBER },
  PUBLIC_REPORT_UPDATED: { label: 'Tindak lanjut laporan warga', icon: Flag, tone: GREEN },
  PHOTO_VERIFIED: { label: 'Foto bebas EXIF terverifikasi', icon: ShieldCheck, tone: GREEN },
}

const ENTITY_LABELS: Record<string, string> = {
  foodBatches: 'Pengiriman',
  batchDeliveries: 'Pengiriman sekolah',
  schoolPrechecks: 'Pemeriksaan sekolah',
  recallEvents: 'Penundaan',
  sppgKitchens: 'Dapur SPPG',
  sppgClarifications: 'Hak jawab',
  publicReports: 'Laporan warga',
  verifiedPhotos: 'Foto bukti',
}

function eventMeta(eventType: string) {
  return (
    EVENTS[eventType] ?? { label: getAuditEventMeta(eventType).label, icon: History, tone: BLUE }
  )
}

function parsePayload(json: string): Record<string, unknown> {
  try {
    return JSON.parse(json) as Record<string, unknown>
  } catch {
    return {}
  }
}

export function AuditTrailPanel({
  isSandbox,
  sessionToken,
}: {
  isSandbox: boolean
  sessionToken: string
}) {
  const auditData = useQuery(api.auditTrail.verifyChain, { sessionToken, limit: 60 })
  const batches = useQuery(api.killswitch.listBlastRadiusFeed, { sessionToken })
  const kitchens = useQuery(api.kitchens.listKitchens, { isSandbox })

  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('ALL')
  const [selectedBatchId, setSelectedBatchId] = useState<Id<'foodBatches'> | null>(null)
  const [dossierBatchId, setDossierBatchId] = useState<Id<'foodBatches'> | null>(null)
  const [inspectedId, setInspectedId] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [recheck, setRecheck] = useState<{ valid: boolean; reason: string | null; at: number } | null>(
    null,
  )

  if (!auditData) {
    return (
      <div className="space-y-4">
        <SkeletonCard lines={3} />
        <SkeletonCard lines={5} />
      </div>
    )
  }

  const activeBatch = batches?.find((b) => b.batchId === selectedBatchId) ?? batches?.[0]
  const entries =
    categoryFilter === 'ALL'
      ? auditData.entries
      : auditData.entries.filter(
          (entry) => getAuditEventMeta(entry.eventType).category === categoryFilter,
        )
  const inspected = auditData.entries.find((entry) => entry._id === inspectedId) ?? null
  const chainValid = auditData.valid && (recheck?.valid ?? true)
  const latestAt = auditData.entries.length
    ? Math.max(...auditData.entries.map((entry) => entry.createdAt))
    : null

  /** The school or kitchen a record is about, falling back to its batch code. */
  function subjectOf(payload: Record<string, unknown>): string {
    const npsn = payload.schoolNpsn
    if (typeof npsn === 'string') {
      const node = batches?.flatMap((b) => b.nodes).find((n) => n.npsn === npsn)
      return node?.schoolName ?? `NPSN ${npsn}`
    }
    const code = payload.kitchenCode ?? payload.sppgCode
    if (typeof code === 'string') {
      return kitchens?.find((k) => k.kitchenCode === code)?.name ?? code
    }
    const batchCode = payload.batchCode
    if (typeof batchCode === 'string') {
      return batches?.find((b) => b.batchCode === batchCode)?.kitchen.name ?? batchCode
    }
    return ''
  }

  function handleRecheck() {
    if (!auditData) return
    const check = verifyAuditChain(
      auditData.chainRecords.map((row) => ({
        prevHash: row.prevHash,
        eventType: row.eventType,
        entityType: row.entityType,
        entityId: row.entityId,
        actorRole: row.actorRole,
        payloadCanonical: row.payloadJson,
        createdAt: row.createdAt,
        sha256Hash: row.sha256Hash,
      })),
    )
    setRecheck({ valid: check.valid, reason: check.reason, at: Date.now() })
  }

  async function handleCopy(hash: string) {
    try {
      await navigator.clipboard.writeText(hash)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // Ignore clipboard unavailability
    }
  }

  const inspectedPayload = inspected ? parsePayload(inspected.payloadJson) : {}
  const inspectedMeta = inspected ? eventMeta(inspected.eventType) : null

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.62fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-5">
      <section
        aria-label="Riwayat audit"
        className="portal-panel order-2 p-4 lg:order-none lg:row-span-2 lg:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-1 items-baseline justify-between gap-2 sm:block">
            <h2 className="text-lg font-extrabold tracking-tight lg:text-[1.375rem]">
              Riwayat audit
            </h2>
            {latestAt && <p className="text-xs font-bold text-[#506984]">{formatWibDate(latestAt)}</p>}
          </div>
          <label className="public-select relative w-full sm:w-52">
            <SlidersHorizontal
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[#506984]"
              aria-hidden="true"
            />
            <select
              aria-label="Jenis peristiwa"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as CategoryFilter)}
              className="w-full text-sm font-bold"
            >
              {CATEGORY_FILTERS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2"
              aria-hidden="true"
            />
          </label>
        </div>

        {entries.length === 0 ? (
          <p className="py-8 text-center text-sm text-[#506984]">
            Belum ada catatan untuk jenis peristiwa ini.
          </p>
        ) : (
          <ol className="mt-3">
            {entries.map((entry) => {
              const meta = eventMeta(entry.eventType)
              const Icon = meta.icon
              const subject = subjectOf(parsePayload(entry.payloadJson))
              return (
                <li
                  key={entry._id}
                  className="relative before:absolute before:top-0 before:bottom-0 before:left-[1.125rem] before:w-px before:bg-[#d6e6f5] first:before:top-1/2 last:before:bottom-1/2"
                >
                  <button
                    type="button"
                    onClick={() => setInspectedId(entry._id)}
                    className="relative flex w-full items-center gap-3 rounded-xl py-2.5 text-left hover:bg-[#f5faff]"
                  >
                    <span
                      className={cn(
                        'relative grid size-9 shrink-0 place-items-center rounded-xl',
                        meta.tone,
                      )}
                    >
                      <Icon className="size-[1.125rem]" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold">{meta.label}</span>
                      <span className="block truncate text-xs text-[#506984]">{subject}</span>
                    </span>
                    <span className="tabular-nums shrink-0 text-xs font-bold text-[#506984]">
                      {formatWibTime(entry.createdAt)}
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-[#506984]" aria-hidden="true" />
                  </button>
                </li>
              )
            })}
          </ol>
        )}
      </section>

      <section
        aria-label="Integritas rantai audit"
        className="portal-panel order-1 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 p-4 lg:order-none lg:block lg:p-5 lg:text-center"
      >
        <img
          src="/illustrations/pengawas-audit-shield.svg"
          width={121}
          height={115}
          alt=""
          className={cn('h-auto w-12 lg:mx-auto lg:w-[7.5rem]', !chainValid && 'grayscale')}
        />
        <div role="status">
          <h2 className={cn('font-extrabold lg:mt-3 lg:text-xl', !chainValid && 'text-[#bb3535]')}>
            {chainValid ? 'Rantai audit terverifikasi' : 'Ada catatan yang perlu diperiksa'}
          </h2>
          <p className="mt-0.5 text-xs text-[#506984] lg:mt-1.5 lg:text-sm">
            {chainValid
              ? `${auditData.checkedCount} catatan sesuai dan berurutan.`
              : (recheck?.reason ?? auditData.reason ?? 'Checksum SHA-256 tidak konsisten.')}
          </p>
          {recheck && (
            <p className="mt-1 text-xs font-bold text-[#147a55]">
              Diperiksa ulang di perangkat ini pukul {formatWibTime(recheck.at)}.
            </p>
          )}
        </div>
        <TouchButton
          type="button"
          variant="secondary"
          className="col-span-2 mt-3 w-full lg:mt-6"
          onClick={handleRecheck}
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Verifikasi ulang
        </TouchButton>
      </section>

      <section aria-label="Laporan insiden" className="portal-panel order-3 p-4 lg:order-none lg:p-5">
        <h2 className="text-lg font-extrabold tracking-tight lg:text-xl">Laporan insiden</h2>
        {!activeBatch ? (
          <p className="mt-2 text-sm text-[#506984]">Belum ada pengiriman untuk dilaporkan.</p>
        ) : (
          <>
            <p className="mt-1 text-sm font-bold text-[#506984]">{activeBatch.kitchen.name}</p>
            <label htmlFor="dossier-batch" className="mt-4 block text-xs font-bold text-[#506984]">
              Pengiriman
            </label>
            <div className="public-select relative mt-1.5">
              <Package
                className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[#506984] max-sm:hidden"
                aria-hidden="true"
              />
              <select
                id="dossier-batch"
                value={activeBatch.batchId}
                onChange={(e) => setSelectedBatchId(e.target.value as Id<'foodBatches'>)}
                className="w-full text-sm font-bold max-sm:!pl-3.5"
              >
                {batches?.map((batch) => (
                  <option key={batch.batchId} value={batch.batchId}>
                    {batch.batchCode} · {formatWibDate(batch.cookingFinishedAt)}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2"
                aria-hidden="true"
              />
            </div>
            <TouchButton
              type="button"
              className="mt-4 w-full"
              onClick={() => setDossierBatchId(activeBatch.batchId)}
            >
              <FileText className="h-4 w-4" aria-hidden="true" />
              Pratinjau laporan PDF
            </TouchButton>
          </>
        )}
      </section>

      <IncidentDossierModal
        batchId={dossierBatchId}
        sessionToken={sessionToken}
        onClose={() => setDossierBatchId(null)}
      />

      <ModalDrawer
        open={inspected !== null}
        onOpenChange={(open) => {
          if (!open) setInspectedId(null)
        }}
        headerIcon={<History className="size-5" aria-hidden="true" />}
        title={inspected ? `Detail audit #${inspected.sequenceNumber}` : 'Detail audit'}
      >
        {inspected && inspectedMeta && (
          <div className="text-sm">
            <div
              className={cn(
                'flex items-center justify-between gap-3 rounded-xl px-4 py-3',
                inspectedMeta.tone,
              )}
            >
              <div className="min-w-0">
                <p className="flex items-center gap-2 font-bold">
                  <inspectedMeta.icon className="size-4 shrink-0" aria-hidden="true" />
                  {inspectedMeta.label}
                </p>
                <p className="pl-6 text-xs font-bold text-curvis-ink">
                  {subjectOf(inspectedPayload)}
                </p>
              </div>
              <span className="tabular-nums shrink-0 text-xs font-bold">
                {formatWibTime(inspected.createdAt)}
              </span>
            </div>

            <dl className="mt-3 space-y-2.5 text-xs">
              {[
                ['Waktu', formatWibDate(inspected.createdAt)],
                ['Pelaksana', getActorRoleLabel(inspected.actorRole)],
                ['Pengiriman', String(inspectedPayload.batchCode ?? '—')],
              ].map(([term, value]) => (
                <div key={term} className="flex justify-between gap-3">
                  <dt className="text-[#506984]">{term}</dt>
                  <dd className="text-right font-bold">{value}</dd>
                </div>
              ))}
            </dl>

            {[
              ['Hash sebelumnya', inspected.prevHash],
              ['Hash entri ini · SHA-256', inspected.sha256Hash],
            ].map(([label, hash]) => (
              <div key={label} className="mt-3">
                <p className="text-xs font-bold">{label}</p>
                <p className="tabular-data mt-1.5 rounded-xl bg-[#f2f8fe] px-3 py-2.5 text-[11px] break-all">
                  {hash}
                </p>
              </div>
            ))}

            <details className="group mt-4 border-t border-[#e4eff8]">
              <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2.5 text-xs font-bold [&::-webkit-details-marker]:hidden">
                <FileText className="size-4 text-[#216fc5]" aria-hidden="true" />
                Data asli (JSON)
                <ChevronDown
                  className="ml-auto size-4 transition group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              <div className="flex justify-between gap-3 pb-2 text-xs">
                <span className="text-[#506984]">Entitas</span>
                <span className="font-bold">
                  {ENTITY_LABELS[inspected.entityType] ?? inspected.entityType}
                </span>
              </div>
              <pre className="tabular-data mb-3 max-h-56 overflow-auto rounded-xl bg-[#f2f8fe] p-3 text-[11px] leading-relaxed">
                {JSON.stringify(inspectedPayload, null, 2)}
              </pre>
            </details>

            <TouchButton
              type="button"
              variant="secondary"
              className="w-full"
              onClick={() => void handleCopy(inspected.sha256Hash)}
            >
              {copied ? (
                <Check className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Copy className="h-4 w-4" aria-hidden="true" />
              )}
              {copied ? 'Hash disalin' : 'Salin hash entri'}
            </TouchButton>
          </div>
        )}
      </ModalDrawer>
    </div>
  )
}
