import { useEffect, useState, type ReactNode } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { useQuery } from 'convex/react'
import {
  Check,
  ChevronDown,
  Copy,
  FileText,
  Link2,
  MessageSquare,
  OctagonAlert,
  Package,
  Printer,
  ShieldAlert,
  ShieldCheck,
  X,
  type LucideIcon,
} from 'lucide-react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { EmptyState, SkeletonCard, TouchButton } from '@/components/ui'
import { getAuditEventMeta } from '@/lib/auditFormat'
import { cn, formatIdr, formatWib, formatWibDate, formatWibTime } from '@/lib/utils'

const BATCH_STATUS_LABEL: Record<string, string> = {
  SEALED_SAFE: 'Tersegel dan aman',
  WARNING_WINDOW: 'Mendekati batas konsumsi',
  LOCAL_HOLD: 'Ditahan di sekolah',
  PRECAUTIONARY_HOLD: 'Distribusi ditunda sementara',
  AUTO_HOLD_EXPIRED: 'Batas konsumsi terlewati',
  CLEARED_SERVED: 'Lolos dan disajikan',
  OFFICIAL_RECALL_CLASS_I: 'Penarikan resmi Kelas I',
  RESOLVED_CLEARED: 'Selesai dan terklarifikasi',
}

const SAFE_STATUSES = new Set(['SEALED_SAFE', 'CLEARED_SERVED', 'RESOLVED_CLEARED'])
const CAUTION_STATUSES = new Set(['WARNING_WINDOW', 'LOCAL_HOLD'])

const SLHS_LABEL: Record<string, string> = {
  VALID: 'Valid',
  SUSPENDED: 'Ditangguhkan',
  EXPIRED: 'Kedaluwarsa',
  UNVERIFIED: 'Belum terverifikasi',
}

const DECISION = {
  PASS: { label: 'Lolos', className: 'text-[#147a55]' },
  WARN: { label: 'Deviasi porsi', className: 'text-[#8a5300]' },
  ANOMALY: { label: 'Anomali', className: 'text-[#bb3535]' },
} as const

function Section({ icon: Icon, title, meta, children }: {
  icon: LucideIcon
  title: string
  meta?: string
  children: ReactNode
}) {
  return (
    <details className="group border-t border-[#e4eff8]">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2.5 text-[0.8125rem] font-bold [&::-webkit-details-marker]:hidden">
        <Icon className="size-4 text-[#216fc5]" aria-hidden="true" />
        {title}
        {meta && <span className="ml-auto text-xs font-medium text-[#506984]">{meta}</span>}
        <ChevronDown
          className={cn('no-print size-4 transition group-open:rotate-180', !meta && 'ml-auto')}
          aria-hidden="true"
        />
      </summary>
      <div className="pb-4">{children}</div>
    </details>
  )
}

export function IncidentDossierModal({
  batchId,
  sessionToken,
  onClose,
}: {
  batchId: Id<'foodBatches'> | null
  sessionToken: string | null
  onClose: () => void
}) {
  const dossier = useQuery(
    api.auditTrail.getIncidentDossier,
    batchId && sessionToken ? { sessionToken, batchId } : 'skip',
  )
  const [copiedChecksum, setCopiedChecksum] = useState(false)

  useEffect(() => {
    const clearPrintClass = () => {
      document.body.classList.remove('dossier-print-active')
    }
    window.addEventListener('afterprint', clearPrintClass)
    return () => {
      window.removeEventListener('afterprint', clearPrintClass)
      clearPrintClass()
    }
  }, [])

  function handlePrintPdf() {
    // Collapsed sections would otherwise be left out of the printed report.
    for (const section of document.querySelectorAll<HTMLDetailsElement>(
      '.dossier-print-sheet details',
    )) {
      section.open = true
    }
    document.body.classList.add('dossier-print-active')
    window.print()
    window.setTimeout(() => {
      document.body.classList.remove('dossier-print-active')
    }, 800)
  }

  async function handleCopyChecksum(checksum: string) {
    try {
      await navigator.clipboard.writeText(checksum)
      setCopiedChecksum(true)
      window.setTimeout(() => setCopiedChecksum(false), 1800)
    } catch {
      // Ignore clipboard unavailability
    }
  }

  const latestRecall = dossier?.recallEvents.reduce<(typeof dossier.recallEvents)[number] | null>(
    (latest, event) => (!latest || event.triggeredAt > latest.triggeredAt ? event : latest),
    null,
  )
  const status = dossier?.batch.status ?? ''
  const summary = dossier?.formulir1Summary

  return (
    <Dialog.Root
      open={batchId !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="dossier-print-backdrop fixed inset-0 z-50 bg-[#152942]/55 backdrop-blur-[2px]" />
        <Dialog.Content className="portal-dialog dossier-print-dialog fixed inset-x-0 bottom-0 z-50 flex max-h-[92svh] flex-col overflow-hidden rounded-t-[1.75rem] border border-[#d6e6f5] bg-white shadow-2xl focus:outline-none sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-[calc(100%-2rem)] sm:max-w-[52rem] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[1.75rem]">
          <div className="no-print flex items-center gap-3 bg-[#e6f5ff] px-5 py-4 sm:px-7">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white text-[#216fc5]">
              <FileText className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <Dialog.Title className="text-lg font-extrabold tracking-tight sm:text-xl">
                Laporan insiden &amp; audit
              </Dialog.Title>
              <Dialog.Description className="sr-only">
                Formulir 1 Permenkes No. 2/2013
              </Dialog.Description>
            </div>
            <Dialog.Close
              aria-label="Tutup pratinjau laporan"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-[#506984] hover:text-curvis-ink"
            >
              <X className="h-5 w-5" />
            </Dialog.Close>
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-7">
            {dossier === undefined ? (
              <SkeletonCard lines={6} />
            ) : dossier === null || !summary ? (
              <EmptyState
                title="Data laporan tidak ditemukan"
                description="Pilih pengiriman lain dari pusat pengawasan."
              />
            ) : (
              <article className="dossier-print-sheet text-curvis-ink">
                <div className="mb-3 hidden border-b-2 border-curvis-ink pb-2 print:block">
                  <p className="text-sm font-extrabold">
                    CURVIS · LAPORAN KEAMANAN PANGAN &amp; AUDIT MBG
                  </p>
                  <p className="text-[10px]">
                    Rujukan: Permenkes No. 2/2013 · SE Kepala BGN No. 16/2026 · PerBPOM No. 22/2025
                    · UU PDP No. 27/2022
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-xl font-extrabold tracking-tight">{dossier.kitchen.name}</h2>
                  <span
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold',
                      dossier.chainVerification.valid
                        ? 'bg-[#e6f8f0] text-[#147a55]'
                        : 'bg-[#fdecec] text-[#bb3535]',
                    )}
                  >
                    {dossier.chainVerification.valid ? (
                      <ShieldCheck className="size-3.5" aria-hidden="true" />
                    ) : (
                      <ShieldAlert className="size-3.5" aria-hidden="true" />
                    )}
                    {dossier.chainVerification.valid
                      ? dossier.chainVerification.verifiedFromGenesis
                        ? 'Audit terverifikasi'
                        : `Audit terverifikasi (${dossier.chainVerification.checkedCount} catatan terbaru)`
                      : 'Audit perlu diperiksa'}
                  </span>
                </div>
                <p className="tabular-nums mt-1 text-xs font-bold text-[#506984]">
                  {dossier.batch.batchCode} · {formatWibDate(dossier.batch.cookingFinishedAt)}
                </p>
                <p className="mt-0.5 text-xs text-[#506984]">Formulir 1 Permenkes No. 2/2013</p>

                <div
                  className={cn(
                    'mt-4 flex flex-col gap-1 rounded-xl px-4 py-3 text-sm font-bold sm:flex-row sm:items-center sm:justify-between',
                    SAFE_STATUSES.has(status)
                      ? 'bg-[#e6f8f0] text-[#147a55]'
                      : CAUTION_STATUSES.has(status)
                        ? 'bg-[#fff4d8] text-[#8a5300]'
                        : 'bg-[#fdecec] text-[#bb3535]',
                  )}
                >
                  <span className="flex items-center gap-2">
                    <OctagonAlert className="size-4 shrink-0" aria-hidden="true" />
                    {BATCH_STATUS_LABEL[status] ?? status}
                  </span>
                  {summary.anomalySchoolCount > 0 && (
                    <span className="text-xs text-curvis-ink">
                      {summary.anomalySchoolCount} sekolah melapor
                      {latestRecall ? ` · ${formatWibTime(latestRecall.triggeredAt)}` : ''}
                    </span>
                  )}
                </div>

                <table className="mt-4 w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="bg-[#f2f8fe] text-[#506984]">
                      <th className="rounded-l-lg px-2 py-2.5 font-medium">Sekolah penerima</th>
                      <th className="px-2 py-2.5 text-right font-medium">
                        {summary.totalPortionsDispatched.toLocaleString('id-ID')} porsi
                      </th>
                      <th className="px-2 py-2.5 font-medium max-sm:hidden">SajiCheck</th>
                      <th className="rounded-r-lg px-2 py-2.5 text-right font-medium max-sm:hidden">
                        Ompreng
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e4eff8]">
                    {dossier.deliveries.map((row) => {
                      const decision = row.precheck ? DECISION[row.precheck.decision] : null
                      const check = decision ? (
                        <span className={cn('font-bold', decision.className)}>
                          {decision.label}
                          <span className="font-medium text-[#506984]">
                            {' '}
                            · PCI {row.precheck!.pciScore}
                            {row.precheck!.affectedCount > 0 &&
                              ` · ${row.precheck!.affectedCount} bergejala`}
                          </span>
                        </span>
                      ) : (
                        <span className="text-[#506984]">Belum diperiksa</span>
                      )
                      const tray =
                        row.deliveryStatus === 'SECURED_ACK' ? (
                          <span className="font-bold text-[#147a55]">Diamankan</span>
                        ) : row.deliveryStatus === 'HOLD_LOCKED' ? (
                          <span className="font-bold text-[#8a5300]">Menunggu</span>
                        ) : (
                          <span className="text-[#506984]">—</span>
                        )
                      return (
                        <tr key={row.deliveryId}>
                          <td className="px-2 py-2.5">
                            <p className="font-bold">{row.schoolName}</p>
                            <p className="mt-1 flex flex-wrap gap-x-3 sm:hidden">
                              {check}
                              {tray}
                            </p>
                          </td>
                          <td className="tabular-nums px-2 py-2.5 text-right align-top font-bold">
                            {row.portionCount} porsi
                          </td>
                          <td className="px-2 py-2.5 max-sm:hidden">{check}</td>
                          <td className="px-2 py-2.5 text-right max-sm:hidden">{tray}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>

                <div className="mt-3">
                  <Section icon={Package} title="Pengiriman & sampel">
                    <dl className="grid gap-x-6 rounded-xl bg-[#f5faff] px-4 py-2 text-xs sm:grid-cols-2">
                      {[
                        ['Menu', dossier.batch.menuName],
                        [
                          'SLHS · IKL',
                          `${SLHS_LABEL[dossier.kitchen.slhsStatus] ?? dossier.kitchen.slhsStatus} · ${dossier.kitchen.iklScore}/5`,
                        ],
                        ['Nomor SLHS', dossier.kitchen.slhsNumber],
                        ['Pagu per porsi', formatIdr(dossier.batch.budgetTotalIdr)],
                        ['Bahan baku per porsi', formatIdr(dossier.batch.rawFoodBudgetIdr)],
                        ['Selesai masak', formatWibTime(dossier.batch.cookingFinishedAt)],
                        ['Batas konsumsi', formatWibTime(dossier.batch.expiresAt)],
                        [
                          'Suhu saat dikirim',
                          `${dossier.batch.dispatchTempC.toLocaleString('id-ID', { maximumFractionDigits: 1 })} °C`,
                        ],
                        [
                          'Bank sampel',
                          dossier.batch.sampleBankStored ? 'Tersimpan · 2 × 24 jam' : 'Belum tercatat',
                        ],
                        [
                          'Rata-rata PCI',
                          summary.avgPciScore !== null ? `${summary.avgPciScore}/100` : '—',
                        ],
                        [
                          'Tepat waktu',
                          summary.onTimeRatePct !== null ? `${summary.onTimeRatePct}%` : '—',
                        ],
                        ['Sampel UKS', `${summary.samplesSecuredAtSchoolsCount} sekolah`],
                        [
                          'Ompreng diamankan',
                          `${summary.securedAckSchoolsCount}/${summary.totalRecipientSchools} sekolah`,
                        ],
                        [
                          'Laporan anomali / kuorum',
                          `${summary.anomalySchoolCount}/${summary.requiredQuorum}`,
                        ],
                        ['Siswa bergejala (agregat)', String(summary.totalSymptomaticCount)],
                      ].map(([term, value]) => (
                        <div key={term} className="flex justify-between gap-3 py-1.5">
                          <dt className="text-[#506984]">{term}</dt>
                          <dd className="tabular-nums text-right font-bold">{value}</dd>
                        </div>
                      ))}
                    </dl>
                  </Section>

                  <Section icon={MessageSquare} title="Kronologi & hak jawab">
                    {dossier.recallEvents.length === 0 ? (
                      <p className="text-xs text-[#506984]">
                        Tidak ada penundaan atau penarikan pada pengiriman ini.
                      </p>
                    ) : (
                      <ul className="space-y-2 text-xs">
                        {dossier.recallEvents.map((event) => (
                          <li key={event._id} className="flex gap-3">
                            <span className="tabular-nums w-20 shrink-0 text-[#506984]">
                              {formatWibTime(event.triggeredAt)}
                            </span>
                            <span className="min-w-0">
                              <span className="block font-bold">
                                {BATCH_STATUS_LABEL[event.stage] ?? event.stage}
                              </span>
                              {event.triggerReason}
                              {event.clearanceNote && (
                                <span className="mt-1 block text-[#147a55]">
                                  Berita acara: {event.clearanceNote}
                                </span>
                              )}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                    <div className="mt-3 space-y-2 rounded-xl bg-[#f5faff] px-4 py-3 text-xs">
                      {dossier.clarifications.length === 0 ? (
                        <p className="text-[#506984]">SPPG belum mengirim hak jawab.</p>
                      ) : (
                        dossier.clarifications.map((item) => (
                          <div key={item._id}>
                            <p className="font-bold">
                              Hak jawab {dossier.kitchen.kitchenCode} · {formatWib(item.createdAt)}
                            </p>
                            <p className="mt-0.5">{item.responseText}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </Section>

                  <Section
                    icon={Link2}
                    title="Bukti audit"
                    meta={`${dossier.relatedAuditEntries.length} catatan terkait`}
                  >
                    <p
                      className={cn(
                        'mb-2.5 text-[11px]',
                        dossier.chainVerification.valid
                          ? 'text-[#506984]'
                          : 'font-bold text-[#bb3535]',
                      )}
                    >
                      {dossier.chainVerification.valid
                        ? dossier.chainVerification.verifiedFromGenesis
                          ? `Seluruh ${dossier.chainVerification.checkedCount} catatan rantai audit terverifikasi sejak awal.`
                          : `${dossier.chainVerification.checkedCount} catatan audit terbaru terverifikasi berurutan (verifikasi penuh tersedia di panel Riwayat audit).`
                        : (dossier.chainVerification.reason ??
                          'Verifikasi rantai audit menemukan ketidaksesuaian.')}
                    </p>
                    <ul className="space-y-2 text-xs">
                      {dossier.relatedAuditEntries.map((entry) => (
                        <li
                          key={entry._id}
                          className="grid grid-cols-[3rem_minmax(0,1fr)_auto] items-baseline gap-x-2 sm:grid-cols-[3rem_minmax(0,1fr)_minmax(0,1fr)_auto]"
                        >
                          <span
                            className={cn(
                              'tabular-nums font-bold',
                              entry.sequenceNumber !== null ? 'text-[#216fc5]' : 'text-[#506984]',
                            )}
                          >
                            {entry.sequenceNumber !== null ? `#${entry.sequenceNumber}` : '—'}
                          </span>
                          <span className="font-bold">{getAuditEventMeta(entry.eventType).label}</span>
                          <span className="tabular-data col-start-2 row-start-2 truncate text-[10px] text-[#506984] sm:col-start-auto sm:row-start-auto">
                            {entry.sha256Hash.slice(0, 24)}…
                          </span>
                          <span className="tabular-nums col-start-3 row-start-1 text-right sm:col-start-auto sm:row-start-auto">
                            {formatWibTime(entry.createdAt)}
                          </span>
                        </li>
                      ))}
                    </ul>
                    <p className="tabular-data mt-3 text-[10px] break-all text-[#506984]">
                      Segel paspor SHA-256: {dossier.batch.initialSha256}
                    </p>
                  </Section>
                </div>

                <div className="border-t border-[#e4eff8] pt-3 text-[11px]">
                  <p className="font-bold">SHA-256 laporan</p>
                  <p className="tabular-data mt-1 break-all">{dossier.dossierChecksumSha256}</p>
                  <p className="mt-2 text-[#506984]">
                    Tanpa identitas siswa maupun nama individu personel dapur (UU PDP No. 27/2022,
                    Putusan MK No. 105/PUU-XXII/2024).
                  </p>
                </div>
              </article>
            )}
          </div>

          {dossier && (
            <div className="no-print flex items-center justify-between gap-3 border-t border-[#e4eff8] px-5 py-4 sm:px-7">
              <TouchButton
                type="button"
                variant="secondary"
                className="px-3 text-xs sm:px-5 sm:text-sm"
                onClick={() => void handleCopyChecksum(dossier.dossierChecksumSha256)}
              >
                {copiedChecksum ? (
                  <Check className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Copy className="h-4 w-4" aria-hidden="true" />
                )}
                {copiedChecksum ? 'Disalin' : 'Salin SHA-256'}
              </TouchButton>
              <TouchButton
                type="button"
                className="px-3 text-xs sm:px-5 sm:text-sm"
                onClick={handlePrintPdf}
              >
                <Printer className="h-4 w-4" aria-hidden="true" />
                Cetak atau simpan PDF
              </TouchButton>
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
