import { useMemo, useState } from 'react'
import { useQuery } from 'convex/react'
import {
  Check,
  CheckCircle2,
  Code2,
  Copy,
  FileText,
  Hash,
  Link2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { IncidentDossierModal } from '@/components/IncidentDossierModal'
import {
  EmptyState,
  ModalDrawer,
  SemanticBadge,
  SkeletonCard,
  TouchButton,
} from '@/components/ui'
import {
  getActorRoleLabel,
  getAuditEventMeta,
  summarizeAuditPayload,
  type AuditEventDisplayMeta,
} from '@/lib/auditFormat'
import { verifyAuditChain } from '@/lib/hashChain'
import { cn, formatWib } from '@/lib/utils'

type CategoryFilter = 'ALL' | AuditEventDisplayMeta['category']

const CATEGORY_FILTERS: ReadonlyArray<{ value: CategoryFilter; label: string }> = [
  { value: 'ALL', label: 'Semua Peristiwa' },
  { value: 'HOLD', label: 'Penundaan & Penarikan' },
  { value: 'BATCH', label: 'Segel Batch' },
  { value: 'PRECHECK', label: 'SajiCheck Sekolah' },
  { value: 'SLHS', label: 'Status SLHS' },
  { value: 'CLARIFICATION', label: 'Hak Jawab SPPG' },
  { value: 'CITIZEN', label: 'Observasi Warga' },
]

export function AuditTrailPanel({ isSandbox }: { isSandbox: boolean }) {
  const auditData = useQuery(api.auditTrail.verifyChain, { isSandbox, limit: 60 })
  const batches = useQuery(api.killswitch.listBlastRadiusFeed, { isSandbox })

  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('ALL')
  const [selectedDossierBatchId, setSelectedDossierBatchId] = useState<Id<'foodBatches'> | null>(
    null,
  )
  const [dossierModalBatchId, setDossierModalBatchId] = useState<Id<'foodBatches'> | null>(null)
  const [copiedHead, setCopiedHead] = useState(false)
  const [copiedEntryId, setCopiedEntryId] = useState<string | null>(null)
  const [inspectedEntryId, setInspectedEntryId] = useState<string | null>(null)
  const [clientVerifyResult, setClientVerifyResult] = useState<{
    valid: boolean
    checkedCount: number
    durationMs: number
    verifiedAt: number
    reason: string | null
  } | null>(null)

  const effectiveDossierBatchId = useMemo(() => {
    if (!batches || batches.length === 0) return null
    if (selectedDossierBatchId && batches.some((b) => b.batchId === selectedDossierBatchId)) {
      return selectedDossierBatchId
    }
    return batches[0]!.batchId
  }, [batches, selectedDossierBatchId])

  const filteredEntries = useMemo(() => {
    if (!auditData) return []
    if (categoryFilter === 'ALL') return auditData.entries
    return auditData.entries.filter(
      (entry) => getAuditEventMeta(entry.eventType).category === categoryFilter,
    )
  }, [auditData, categoryFilter])

  function handleRunClientVerification() {
    if (!auditData) return
    const t0 = performance.now()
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
    const durationMs = Math.max(0.1, Math.round((performance.now() - t0) * 10) / 10)
    setClientVerifyResult({
      valid: check.valid,
      checkedCount: check.checkedCount,
      durationMs,
      verifiedAt: Date.now(),
      reason: check.reason,
    })
  }

  async function handleCopyHeadHash(hash: string) {
    try {
      await navigator.clipboard.writeText(hash)
      setCopiedHead(true)
      window.setTimeout(() => setCopiedHead(false), 1800)
    } catch {
      // Ignore clipboard unavailability
    }
  }

  async function handleCopyEntryHash(entryId: string, hash: string) {
    try {
      await navigator.clipboard.writeText(hash)
      setCopiedEntryId(entryId)
      window.setTimeout(() => setCopiedEntryId(null), 1800)
    } catch {
      // Ignore clipboard unavailability
    }
  }

  const inspectedEntry = useMemo(
    () => auditData?.entries.find((e) => e._id === inspectedEntryId) ?? null,
    [auditData, inspectedEntryId],
  )

  const inspectedPayloadPretty = useMemo(() => {
    if (!inspectedEntry) return ''
    try {
      return JSON.stringify(JSON.parse(inspectedEntry.payloadJson), null, 2)
    } catch {
      return inspectedEntry.payloadJson
    }
  }, [inspectedEntry])

  if (!auditData) {
    return (
      <div className="space-y-4">
        <SkeletonCard lines={3} />
        <SkeletonCard lines={5} />
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {/* Top Row: SHA-256 Chain Integrity Verifier + Incident Dossier PDF Exporter */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* SHA-256 Hash-Chain Verifier Widget */}
        <section
          aria-label="Verifier integritas rantai audit SHA-256"
          className={cn(
            'rounded-2xl border-2 bg-card p-5 lg:col-span-7',
            auditData.valid ? 'border-safe-border' : 'border-critical',
          )}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div
                className={cn(
                  'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white',
                  auditData.valid ? 'bg-safe' : 'bg-critical',
                )}
              >
                {auditData.valid ? (
                  <ShieldCheck className="h-6 w-6" />
                ) : (
                  <ShieldAlert className="h-6 w-6" />
                )}
              </div>
              <div>
                <p
                  className={cn(
                    'text-xs font-bold uppercase tracking-wider',
                    auditData.valid ? 'text-safe' : 'text-critical',
                  )}
                >
                  Audit Trail Berantai SHA-256 (Append-Only)
                </p>
                <h2 className="mt-0.5 text-lg font-bold text-primary">
                  {auditData.valid
                    ? 'Integritas Rantai SHA-256 Terverifikasi Utuh'
                    : 'Indikasi Perubahan Data Terdeteksi pada Rantai'}
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {auditData.valid
                    ? `Seluruh ${auditData.checkedCount} entri audit cocok berurutan dari Genesis Hash tanpa celah atau modifikasi mundur.`
                    : (auditData.reason ?? 'Checksum SHA-256 tidak konsisten.')}
                </p>
              </div>
            </div>

            <TouchButton
              type="button"
              variant="secondary"
              onClick={handleRunClientVerification}
            >
              <RefreshCw className="h-4 w-4" />
              <span>Verifikasi di Browser</span>
            </TouchButton>
          </div>

          {clientVerifyResult && (
            <div
              role="status"
              className={cn(
                'mt-3.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs',
                clientVerifyResult.valid
                  ? 'border-safe-border bg-safe-bg text-safe'
                  : 'border-critical-border bg-critical-bg text-critical',
              )}
            >
              <span className="inline-flex items-center gap-1.5 font-bold">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>
                  {clientVerifyResult.valid
                    ? `Verifikasi independen browser lulus: ${clientVerifyResult.checkedCount}/${clientVerifyResult.checkedCount} tautan hash sah (${clientVerifyResult.durationMs} ms).`
                    : (clientVerifyResult.reason ?? 'Verifikasi browser menemukan ketidaksesuaian.')}
                </span>
              </span>
              <span className="tabular-data text-[11px] opacity-85">
                {formatWib(clientVerifyResult.verifiedAt)}
              </span>
            </div>
          )}

          {/* Cryptographic Head Hash & Counts */}
          <div className="mt-4 space-y-2.5 rounded-xl border border-border bg-background p-3.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-muted-foreground">
                Head Hash Terbaru (Entri #{auditData.checkedCount})
              </span>
              {auditData.headHash && (
                <button
                  type="button"
                  onClick={() => void handleCopyHeadHash(auditData.headHash!)}
                  className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-border bg-card px-2.5 text-[11px] font-semibold text-primary hover:bg-secondary"
                >
                  {copiedHead ? (
                    <Check className="h-3 w-3 text-safe" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  <span>{copiedHead ? 'Disalin' : 'Salin Hash'}</span>
                </button>
              )}
            </div>
            <p className="tabular-data break-all font-mono text-[11px] text-primary">
              {auditData.headHash ?? auditData.genesisHash}
            </p>
            <div className="grid grid-cols-2 gap-2 border-t border-border pt-2.5 sm:grid-cols-4">
              <div>
                <p className="text-[10px] text-muted-foreground">Segel Batch</p>
                <p className="tabular-data font-mono text-sm font-bold text-primary">
                  {auditData.eventCounts.batchesSealed}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-muted-foreground">SajiCheck</p>
                <p className="tabular-data font-mono text-sm font-bold text-primary">
                  {auditData.eventCounts.prechecksSubmitted}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-muted-foreground">Penundaan / Recall</p>
                <p className="tabular-data font-mono text-sm font-bold text-critical">
                  {auditData.eventCounts.holdsTriggered +
                    auditData.eventCounts.recallsOrClearances}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-muted-foreground">Hak Jawab / SLHS</p>
                <p className="tabular-data font-mono text-sm font-bold text-safe">
                  {auditData.eventCounts.clarifications + auditData.eventCounts.slhsUpdates}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Incident & Audit Dossier PDF Exporter */}
        <section
          aria-label="Ekspor Incident Dossier PDF"
          className="flex flex-col justify-between rounded-2xl border border-border bg-card p-5 lg:col-span-5"
        >
          <div className="space-y-3">
            <div>
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-safe">
                <FileText className="h-3.5 w-3.5" />
                <span>Formulir 1 Permenkes No. 2/2013</span>
              </p>
              <h2 className="mt-0.5 text-lg font-bold text-primary">
                Ekspor Incident &amp; Audit Dossier PDF
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Menghasilkan laporan siap cetak A4 (1–2 halaman) berisi kepatuhan SLHS, status Bank
                Sampel 2×24 jam, log PCI sekolah, Hak Jawab SPPG, dan checksum SHA-256 tanpa PII
                siswa.
              </p>
            </div>

            {!batches ? (
              <SkeletonCard lines={2} />
            ) : batches.length === 0 ? (
              <p className="rounded-xl border border-border bg-background p-3 text-xs text-muted-foreground">
                Belum ada batch pangan yang tersedia untuk diekspor.
              </p>
            ) : (
              <div>
                <label htmlFor="dossier-batch-select" className="block text-xs font-bold text-primary">
                  Pilih Batch Pangan untuk Dossier
                </label>
                <select
                  id="dossier-batch-select"
                  value={effectiveDossierBatchId ?? ''}
                  onChange={(e) => setSelectedDossierBatchId(e.target.value as Id<'foodBatches'>)}
                  className="mt-1.5 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm"
                >
                  {batches.map((b) => (
                    <option key={b.batchId} value={b.batchId}>
                      {b.batchCode} · {b.kitchen.kitchenCode} ({b.recipientCount} sekolah)
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="mt-4 border-t border-border pt-4">
            <TouchButton
              type="button"
              variant="primary"
              className="w-full"
              disabled={!effectiveDossierBatchId}
              onClick={() => {
                if (effectiveDossierBatchId) {
                  setDossierModalBatchId(effectiveDossierBatchId)
                }
              }}
            >
              <FileText className="h-4 w-4" />
              <span>Buka Pratinjau &amp; Unduh Dossier PDF</span>
            </TouchButton>
          </div>
        </section>
      </div>

      {/* Chronological Hash-Chained Audit Timeline */}
      <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-primary">
              <Hash className="h-4 w-4 text-safe" />
              <span>Linimasa Audit Trail Berantai ({filteredEntries.length} Entri)</span>
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Setiap transisi status dicatat atomik dalam transaksi server yang sama dan ditautkan
              ke hash entri sebelumnya.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {CATEGORY_FILTERS.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setCategoryFilter(item.value)}
                className={cn(
                  'min-h-9 rounded-lg px-2.5 text-xs font-semibold transition',
                  categoryFilter === item.value
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-secondary text-muted-foreground hover:text-foreground',
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {filteredEntries.length === 0 ? (
          <EmptyState
            className="mt-4"
            icon={<Hash className="h-5 w-5" />}
            title="Belum ada entri audit pada kategori ini"
            description="Pilih kategori lain untuk melihat seluruh riwayat transaksi SHA-256."
          />
        ) : (
          <ol className="mt-4 space-y-3">
            {filteredEntries.map((entry) => {
              const meta = getAuditEventMeta(entry.eventType)
              return (
                <li
                  key={entry._id}
                  className="rounded-xl border border-border bg-background p-4 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="tabular-data rounded-md bg-primary px-2 py-0.5 font-mono text-[11px] font-bold text-primary-foreground">
                        #{entry.sequenceNumber}
                      </span>
                      <SemanticBadge tone={meta.tone}>
                        <span>{meta.label}</span>
                      </SemanticBadge>
                      <span className="rounded-md border border-border bg-card px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                        {getActorRoleLabel(entry.actorRole)}
                      </span>
                    </div>
                    <span className="tabular-data text-[11px] text-muted-foreground">
                      {formatWib(entry.createdAt)}
                    </span>
                  </div>

                  <p className="mt-2 text-sm font-medium text-primary">
                    {summarizeAuditPayload(entry.payloadJson)}
                  </p>

                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] text-muted-foreground">
                      <span className="tabular-data inline-flex items-center gap-1">
                        <Link2 className="h-3 w-3 text-safe" />
                        <span>prev: {entry.prevHash.slice(0, 14)}…</span>
                      </span>
                      <span className="tabular-data text-primary">
                        sha256: {entry.sha256Hash.slice(0, 24)}…
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleCopyEntryHash(entry._id, entry.sha256Hash)}
                        className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-border bg-card px-2.5 text-[11px] font-semibold text-primary hover:bg-secondary"
                      >
                        {copiedEntryId === entry._id ? (
                          <Check className="h-3 w-3 text-safe" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        <span>{copiedEntryId === entry._id ? 'Disalin' : 'Salin Hash'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setInspectedEntryId(entry._id)}
                        className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-border bg-card px-2.5 text-[11px] font-semibold text-primary hover:bg-secondary"
                      >
                        <Code2 className="h-3 w-3 text-safe" />
                        <span>Detail Payload</span>
                      </button>
                    </div>
                  </div>
                </li>
              )
            })}
          </ol>
        )}
      </section>

      <IncidentDossierModal
        batchId={dossierModalBatchId}
        onClose={() => setDossierModalBatchId(null)}
      />

      <ModalDrawer
        open={inspectedEntry !== null}
        onOpenChange={(open) => {
          if (!open) setInspectedEntryId(null)
        }}
        title={
          inspectedEntry
            ? `Detail Entri Audit #${inspectedEntry.sequenceNumber}`
            : 'Detail Entri Audit'
        }
        description={
          inspectedEntry
            ? `${getAuditEventMeta(inspectedEntry.eventType).label} · ${getActorRoleLabel(inspectedEntry.actorRole)} · ${formatWib(inspectedEntry.createdAt)}`
            : undefined
        }
        className="sm:max-w-2xl"
      >
        {inspectedEntry && (
          <div className="space-y-4 text-xs">
            <dl className="grid gap-3 rounded-xl border border-border bg-background p-3.5 sm:grid-cols-2">
              <div>
                <dt className="text-muted-foreground">Jenis Entitas</dt>
                <dd className="tabular-data mt-0.5 font-mono font-bold text-primary">
                  {inspectedEntry.entityType}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">ID Entitas</dt>
                <dd className="tabular-data mt-0.5 break-all font-mono font-semibold text-primary">
                  {inspectedEntry.entityId}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-muted-foreground">Previous Hash (Tautan Sebelumnya)</dt>
                <dd className="tabular-data mt-0.5 break-all font-mono text-[11px] text-muted-foreground">
                  {inspectedEntry.prevHash}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">SHA-256 Hash Entri Ini</dt>
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopyEntryHash(inspectedEntry._id, inspectedEntry.sha256Hash)
                    }
                    className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-border bg-card px-2.5 text-[11px] font-semibold text-primary hover:bg-secondary"
                  >
                    {copiedEntryId === inspectedEntry._id ? (
                      <Check className="h-3 w-3 text-safe" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    <span>{copiedEntryId === inspectedEntry._id ? 'Disalin' : 'Salin Hash'}</span>
                  </button>
                </div>
                <dd className="tabular-data mt-0.5 break-all font-mono text-[11px] font-bold text-safe">
                  {inspectedEntry.sha256Hash}
                </dd>
              </div>
            </dl>

            <div>
              <p className="font-bold text-primary">Payload Kanonis (JSON)</p>
              <pre className="tabular-data mt-1.5 max-h-64 overflow-auto rounded-xl border border-border bg-background p-3.5 font-mono text-[11px] leading-relaxed text-foreground">
                {inspectedPayloadPretty}
              </pre>
            </div>
          </div>
        )}
      </ModalDrawer>
    </div>
  )
}
