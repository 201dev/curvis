import { useEffect, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { useQuery } from 'convex/react'
import {
  Check,
  CheckCircle2,
  Copy,
  FileText,
  Printer,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { EmptyState, SkeletonCard, TouchButton } from '@/components/ui'
import { getActorRoleLabel, getAuditEventMeta } from '@/lib/auditFormat'
import { BGN_BUDGET_TIERS } from '@/lib/haccp'
import { formatIdr, formatWib } from '@/lib/utils'

const BATCH_STATUS_LABEL: Record<string, string> = {
  SEALED_SAFE: 'Tersegel & Aman',
  WARNING_WINDOW: 'Jendela Peringatan HACCP',
  LOCAL_HOLD: 'Penahanan Lokal (Tahap 1)',
  PRECAUTIONARY_HOLD: 'Penundaan Distribusi Sementara (Tahap 2)',
  AUTO_HOLD_EXPIRED: 'Kunci Otomatis — Melewati Batas Waktu HACCP',
  CLEARED_SERVED: 'Lolos SajiCheck & Disajikan',
  OFFICIAL_RECALL_CLASS_I: 'Penarikan Resmi Kelas I (PerBPOM 22/2025)',
  RESOLVED_CLEARED: 'Selesai & Terklarifikasi',
}

const DELIVERY_STATUS_LABEL: Record<string, string> = {
  IN_TRANSIT: 'Dalam Pengiriman',
  CLEARED_SERVED: 'Lolos & Disajikan',
  ANOMALY_REPORTED: 'Lapor Anomali',
  HOLD_LOCKED: 'Distribusi Dikunci',
  SECURED_ACK: 'Ompreng Diamankan',
}

export function IncidentDossierModal({
  batchId,
  onClose,
}: {
  batchId: Id<'foodBatches'> | null
  onClose: () => void
}) {
  const dossier = useQuery(
    api.auditTrail.getIncidentDossier,
    batchId ? { batchId } : 'skip',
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

  return (
    <Dialog.Root
      open={batchId !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="dossier-print-backdrop fixed inset-0 z-50 bg-primary/65 backdrop-blur-[2px]" />
        <Dialog.Content className="dossier-print-dialog fixed inset-3 z-50 mx-auto flex max-h-[94svh] max-w-4xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl focus:outline-none sm:inset-6">
          {/* Action Toolbar (hidden in print/PDF output) */}
          <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-border bg-secondary/70 px-4 py-3 sm:px-6">
            <div className="min-w-0">
              <Dialog.Title className="flex items-center gap-2 text-sm font-bold text-primary sm:text-base">
                <FileText className="h-4 w-4 shrink-0 text-safe" />
                <span className="truncate">
                  Incident &amp; Audit Dossier (Formulir 1 Permenkes No. 2/2013)
                </span>
              </Dialog.Title>
              <Dialog.Description className="text-xs text-muted-foreground">
                Siap cetak atau simpan sebagai PDF A4 (1–2 halaman) untuk BGN, Dinkes, BPOM, dan
                Puskesmas.
              </Dialog.Description>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {dossier && (
                <>
                  <button
                    type="button"
                    onClick={() => void handleCopyChecksum(dossier.dossierChecksumSha256)}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-border bg-card px-3 text-xs font-semibold text-primary hover:bg-background"
                  >
                    {copiedChecksum ? (
                      <Check className="h-3.5 w-3.5 text-safe" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{copiedChecksum ? 'Checksum Disalin' : 'Salin SHA-256'}</span>
                  </button>
                  <TouchButton type="button" variant="primary" onClick={handlePrintPdf}>
                    <Printer className="h-4 w-4" />
                    <span>Cetak / Simpan PDF</span>
                  </TouchButton>
                </>
              )}
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Tutup pratinjau dossier"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </Dialog.Close>
            </div>
          </div>

          {/* Scrollable Printable A4 Sheet */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            {dossier === undefined ? (
              <SkeletonCard lines={6} />
            ) : dossier === null ? (
              <EmptyState
                title="Data dossier batch tidak ditemukan"
                description="Pilih batch lain dari daftar audit atau pusat pengawasan."
              />
            ) : (
              <article className="dossier-print-sheet mx-auto max-w-[210mm] space-y-5 rounded-xl border border-border bg-white p-5 text-foreground sm:p-7">
                {/* Official Letterhead */}
                <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-primary pb-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-widest text-safe">
                      CURVIS · LAPORAN KEAMANAN PANGAN &amp; AUDIT MBG
                    </p>
                    <h1 className="mt-1 text-xl font-extrabold tracking-tight text-primary">
                      INCIDENT &amp; AUDIT DOSSIER (FORMULIR 1 PERMENKES 2/2013)
                    </h1>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Rujukan: Permenkes No. 2/2013 · SE Kepala BGN No. 16/2026 · PerBPOM No.
                      22/2025 · UU PDP No. 27/2022 (Zero-Child-PII)
                    </p>
                  </div>

                  <div className="rounded-xl border border-border bg-background px-3.5 py-2 text-right text-xs">
                    <p className="tabular-data font-mono font-bold text-primary">
                      {dossier.batch.batchCode}
                    </p>
                    <p className="tabular-data text-[11px] text-muted-foreground">
                      Layanan: {dossier.batch.serviceDate}
                    </p>
                    <p
                      className={
                        dossier.chainVerification.valid
                          ? 'mt-1 inline-flex items-center gap-1 font-bold text-safe'
                          : 'mt-1 inline-flex items-center gap-1 font-bold text-critical'
                      }
                    >
                      {dossier.chainVerification.valid ? (
                        <ShieldCheck className="h-3.5 w-3.5" />
                      ) : (
                        <ShieldAlert className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {dossier.chainVerification.valid
                          ? 'Rantai SHA-256 Terverifikasi'
                          : 'Peringatan Integritas Hash'}
                      </span>
                    </p>
                  </div>
                </header>

                {/* Section A: Batch Identity, SLHS & Bank Sampel */}
                <section className="space-y-2">
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-primary">
                    A. Identitas Kloter Masak, Kepatuhan SLHS &amp; Bank Sampel 2×24 Jam
                  </h2>
                  <dl className="grid gap-2.5 rounded-xl border border-border bg-background/60 p-3.5 text-xs sm:grid-cols-2">
                    <div>
                      <dt className="text-muted-foreground">Entitas Dapur SPPG (Kode Institusi)</dt>
                      <dd className="mt-0.5 font-bold text-primary">
                        {dossier.kitchen.kitchenCode} · {dossier.kitchen.name} (
                        {dossier.kitchen.district})
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Sertifikat SLHS &amp; Skor IKL</dt>
                      <dd className="tabular-data mt-0.5 font-semibold text-primary">
                        {dossier.kitchen.slhsNumber} ({dossier.kitchen.slhsStatus}) · IKL{' '}
                        {dossier.kitchen.iklScore}/5
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Menu Acuan &amp; Pagu Resmi BGN</dt>
                      <dd className="mt-0.5 font-semibold text-primary">
                        {dossier.batch.menuName} —{' '}
                        <span className="tabular-data">
                          {BGN_BUDGET_TIERS[dossier.batch.portionTier].label} (
                          {formatIdr(dossier.batch.budgetTotalIdr)}, bahan{' '}
                          {formatIdr(dossier.batch.rawFoodBudgetIdr)})
                        </span>
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Status Operasional Kloter</dt>
                      <dd className="mt-0.5 font-bold text-primary">
                        {BATCH_STATUS_LABEL[dossier.batch.status] ?? dossier.batch.status}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Kunci Waktu Server &amp; Batas HACCP</dt>
                      <dd className="tabular-data mt-0.5 font-semibold text-foreground">
                        Selesai Masak: {formatWib(dossier.batch.cookingFinishedAt)} · Batas:{' '}
                        {formatWib(dossier.batch.expiresAt)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Suhu Keluar &amp; Bank Sampel 2×24 Jam</dt>
                      <dd className="tabular-data mt-0.5 font-semibold text-safe">
                        {dossier.batch.dispatchTempC.toFixed(1)} °C ·{' '}
                        {dossier.batch.sampleBankStored
                          ? 'Bank Sampel Tersimpan (<5°C, 2×24 Jam)'
                          : 'Belum Tercatat'}
                      </dd>
                    </div>
                  </dl>
                </section>

                {/* Section B: Formulir 1 Permenkes 2/2013 Aggregate Summary */}
                <section className="space-y-2">
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-primary">
                    B. Ringkasan Formulir 1 Permenkes No. 2/2013 (Agregat Zero-Child-PII)
                  </h2>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    <div className="rounded-xl border border-border bg-background/60 p-3">
                      <p className="text-[11px] text-muted-foreground">Cakupan Distribusi</p>
                      <p className="tabular-data mt-0.5 text-base font-bold text-primary">
                        {dossier.formulir1Summary.totalRecipientSchools} Sekolah
                      </p>
                      <p className="tabular-data text-[11px] text-muted-foreground">
                        {dossier.formulir1Summary.totalPortionsDispatched} total porsi
                      </p>
                    </div>
                    <div className="rounded-xl border border-border bg-background/60 p-3">
                      <p className="text-[11px] text-muted-foreground">Laporan Anomali / Kuorum</p>
                      <p className="tabular-data mt-0.5 text-base font-bold text-critical">
                        {dossier.formulir1Summary.anomalySchoolCount} /{' '}
                        {dossier.formulir1Summary.requiredQuorum}
                      </p>
                      <p className="tabular-data text-[11px] text-muted-foreground">
                        Bergejala (agregat): {dossier.formulir1Summary.totalSymptomaticCount} siswa
                      </p>
                    </div>
                    <div className="rounded-xl border border-border bg-background/60 p-3">
                      <p className="text-[11px] text-muted-foreground">Rata-rata PCI &amp; Waktu</p>
                      <p className="tabular-data mt-0.5 text-base font-bold text-primary">
                        {dossier.formulir1Summary.avgPciScore !== null
                          ? `${dossier.formulir1Summary.avgPciScore}/100`
                          : '—'}
                      </p>
                      <p className="tabular-data text-[11px] text-muted-foreground">
                        Tepat waktu:{' '}
                        {dossier.formulir1Summary.onTimeRatePct !== null
                          ? `${dossier.formulir1Summary.onTimeRatePct}%`
                          : '—'}
                      </p>
                    </div>
                    <div className="rounded-xl border border-border bg-background/60 p-3">
                      <p className="text-[11px] text-muted-foreground">Pengamanan Sampel</p>
                      <p className="tabular-data mt-0.5 text-base font-bold text-safe">
                        {dossier.formulir1Summary.samplesSecuredAtSchoolsCount} Sampel UKS
                      </p>
                      <p className="tabular-data text-[11px] text-muted-foreground">
                        ACK Ompreng: {dossier.formulir1Summary.securedAckSchoolsCount}/
                        {dossier.formulir1Summary.totalRecipientSchools}
                      </p>
                    </div>
                  </div>
                </section>

                {/* Section C: Per-School Matrix */}
                <section className="space-y-2">
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-primary">
                    C. Matriks Pemeriksaan SajiCheck &amp; Skor PCI Sekolah Penerima
                  </h2>
                  <div className="overflow-x-auto rounded-xl border border-border">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead className="bg-secondary text-[11px] font-bold text-primary">
                        <tr>
                          <th className="px-3 py-2">NPSN &amp; Sekolah</th>
                          <th className="px-3 py-2 text-right">Porsi</th>
                          <th className="px-3 py-2">Status Kiriman</th>
                          <th className="px-3 py-2">SajiCheck</th>
                          <th className="px-3 py-2 text-right">PCI</th>
                          <th className="px-3 py-2">Sampel</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {dossier.deliveries.map((row) => (
                          <tr key={row.deliveryId}>
                            <td className="px-3 py-2">
                              <p className="font-semibold text-primary">{row.schoolName}</p>
                              <p className="tabular-data text-[10px] text-muted-foreground">
                                NPSN {row.npsn} · {row.district}
                              </p>
                            </td>
                            <td className="tabular-data px-3 py-2 text-right font-semibold">
                              {row.portionCount}
                            </td>
                            <td className="px-3 py-2">
                              {DELIVERY_STATUS_LABEL[row.deliveryStatus] ?? row.deliveryStatus}
                            </td>
                            <td className="px-3 py-2">
                              {row.precheck ? (
                                <span>
                                  {row.precheck.decision === 'PASS'
                                    ? 'Lolos'
                                    : row.precheck.decision === 'WARN'
                                      ? 'Deviasi Porsi'
                                      : 'Anomali'}
                                  {row.precheck.affectedCount > 0
                                    ? ` (${row.precheck.affectedCount} gejala)`
                                    : ''}
                                </span>
                              ) : (
                                <span className="text-muted-foreground">Belum diperiksa</span>
                              )}
                            </td>
                            <td className="tabular-data px-3 py-2 text-right font-bold">
                              {row.precheck ? `${row.precheck.pciScore}/100` : '—'}
                            </td>
                            <td className="px-3 py-2">
                              {row.precheck?.sampleSecured ? 'Diamankan' : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                {/* Section D: Chronology of Holds & Hak Jawab SPPG */}
                <section className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <h2 className="text-xs font-extrabold uppercase tracking-wider text-primary">
                      D1. Kronologi Penundaan / Penarikan
                    </h2>
                    {dossier.recallEvents.length === 0 ? (
                      <p className="rounded-xl border border-border bg-background/60 p-3 text-xs text-muted-foreground">
                        Tidak ada peristiwa penundaan atau penarikan pada batch ini.
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {dossier.recallEvents.map((ev) => (
                          <li
                            key={ev._id}
                            className="rounded-xl border border-border bg-background/60 p-3 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-primary">
                                {BATCH_STATUS_LABEL[ev.stage] ?? ev.stage}
                              </span>
                              <span className="tabular-data text-[10px] text-muted-foreground">
                                {formatWib(ev.triggeredAt)}
                              </span>
                            </div>
                            <p className="mt-1 text-foreground">{ev.triggerReason}</p>
                            {ev.clearanceNote && (
                              <p className="mt-1.5 border-t border-border pt-1.5 font-medium text-safe">
                                Berita Acara Klarifikasi: {ev.clearanceNote}
                              </p>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="space-y-2">
                    <h2 className="text-xs font-extrabold uppercase tracking-wider text-primary">
                      D2. Hak Jawab Resmi SPPG (Sejajar)
                    </h2>
                    {dossier.clarifications.length === 0 ? (
                      <p className="rounded-xl border border-border bg-background/60 p-3 text-xs text-muted-foreground">
                        Belum ada klarifikasi Hak Jawab tambahan yang dikirim oleh entitas SPPG.
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {dossier.clarifications.map((item) => (
                          <li
                            key={item._id}
                            className="rounded-xl border border-safe-border bg-safe-bg/50 p-3 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-primary">
                                {dossier.kitchen.kitchenCode}
                              </span>
                              <span className="tabular-data text-[10px] text-muted-foreground">
                                {formatWib(item.createdAt)}
                              </span>
                            </div>
                            <p className="mt-1 text-foreground">{item.responseText}</p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </section>

                {/* Section E: SHA-256 Audit Chain Evidence */}
                <section className="space-y-2 break-inside-avoid">
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-primary">
                    E. Jejak Rantai Audit SHA-256 Terkait ({dossier.relatedAuditEntries.length}{' '}
                    Entri)
                  </h2>
                  <div className="overflow-x-auto rounded-xl border border-border">
                    <table className="w-full border-collapse text-left text-[11px]">
                      <thead className="bg-secondary font-bold text-primary">
                        <tr>
                          <th className="px-2.5 py-1.5">#</th>
                          <th className="px-2.5 py-1.5">Waktu WIB</th>
                          <th className="px-2.5 py-1.5">Peristiwa &amp; Peran</th>
                          <th className="px-2.5 py-1.5">Checksum SHA-256</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {dossier.relatedAuditEntries.map((entry) => (
                          <tr key={entry._id}>
                            <td className="tabular-data px-2.5 py-1.5 font-mono font-bold">
                              #{entry.sequenceNumber}
                            </td>
                            <td className="tabular-data whitespace-nowrap px-2.5 py-1.5">
                              {formatWib(entry.createdAt)}
                            </td>
                            <td className="px-2.5 py-1.5">
                              <p className="font-semibold text-primary">
                                {getAuditEventMeta(entry.eventType).label}
                              </p>
                              <p className="text-[10px] text-muted-foreground">
                                {getActorRoleLabel(entry.actorRole)}
                              </p>
                            </td>
                            <td className="tabular-data px-2.5 py-1.5 font-mono text-[10px] text-muted-foreground">
                              {entry.sha256Hash.slice(0, 24)}…
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Verification Footer Box */}
                  <div className="rounded-xl border border-primary/30 bg-background p-3.5 text-[11px]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-bold text-primary">
                        <CheckCircle2 className="h-4 w-4 text-safe" />
                        <span>Ringkasan Bukti Integritas Kriptografis Dossier</span>
                      </span>
                      <span className="tabular-data font-mono text-safe">
                        {dossier.chainVerification.checkedCount} entri rantai diverifikasi
                      </span>
                    </div>
                    <p className="tabular-data mt-1.5 break-all font-mono text-[10px] text-foreground">
                      <strong>Dossier SHA-256:</strong> {dossier.dossierChecksumSha256}
                    </p>
                    <p className="tabular-data mt-0.5 break-all font-mono text-[10px] text-muted-foreground">
                      <strong>Batch Seal SHA-256:</strong> {dossier.batch.initialSha256}
                    </p>
                    <p className="mt-2 border-t border-border pt-1.5 text-[10px] text-muted-foreground">
                      Dokumen ini disusun otomatis sesuai prinsip Zero-Child-PII (UU PDP No.
                      27/2022) dan Zero-Individual-Naming (Putusan MK No. 105/PUU-XXII/2024): tanpa
                      identitas pribadi siswa maupun nama individu personel dapur.
                    </p>
                  </div>
                </section>
              </article>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
