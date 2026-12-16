import { useEffect, useRef, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { useMutation, useQuery } from 'convex/react'
import { AlertTriangle, CheckCircle2, ShieldAlert, Volume2 } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { getConvexErrorMessage, useAuth } from '@/app/authContext'
import { TouchButton } from '@/components/ui'
import { playHoldAlertChime } from '@/lib/alertSound'
import { formatWib } from '@/lib/utils'

const BLOCKING_STAGES = new Set([
  'PRECAUTIONARY_HOLD',
  'AUTO_HOLD_EXPIRED',
  'OFFICIAL_RECALL_CLASS_I',
])

export function SchoolHoldOverlay() {
  const { isConvexReady, sessionToken, user } = useAuth()
  if (!isConvexReady || user?.role !== 'school_pic' || !sessionToken) {
    return null
  }
  return <ConnectedSchoolHoldOverlay sessionToken={sessionToken} />
}

function ConnectedSchoolHoldOverlay({ sessionToken }: { sessionToken: string }) {
  const alerts = useQuery(api.prechecks.getSchoolActiveAlerts, { sessionToken })

  const confirmSecured = useMutation(api.prechecks.confirmOmprengSecured)
  const [confirmingId, setConfirmingId] = useState<Id<'batchDeliveries'> | null>(null)
  const chimedIdsRef = useRef<Set<string>>(new Set())

  const blockingAlert = alerts?.find(
    (a) => BLOCKING_STAGES.has(a.stage) && a.deliveryStatus !== 'SECURED_ACK',
  )
  const localHoldAlerts =
    alerts?.filter((a) => a.stage === 'LOCAL_HOLD' && a.deliveryStatus !== 'SECURED_ACK') ?? []

  useEffect(() => {
    if (!blockingAlert) return
    if (chimedIdsRef.current.has(blockingAlert.deliveryId)) return
    chimedIdsRef.current.add(blockingAlert.deliveryId)
    playHoldAlertChime()
  }, [blockingAlert])

  async function handleConfirmSecured(deliveryId: Id<'batchDeliveries'>) {
    setConfirmingId(deliveryId)
    try {
      await confirmSecured({ sessionToken, deliveryId })
      toast.success('Pengamanan ompreng tercatat di log audit SHA-256.')
    } catch (err) {
      toast.error(getConvexErrorMessage(err, 'Gagal mencatat konfirmasi pengamanan ompreng.'))
    } finally {
      setConfirmingId(null)
    }
  }

  if (!alerts || alerts.length === 0) return null

  return (
    <>
      {/* Full-Screen High-Contrast Red Overlay for Stage 2/3 Hold & Auto-Expiry */}
      <Dialog.Root open={Boolean(blockingAlert)}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-critical" />
          <Dialog.Content
            role="alertdialog"
            onEscapeKeyDown={(e) => e.preventDefault()}
            onInteractOutside={(e) => e.preventDefault()}
            onPointerDownOutside={(e) => e.preventDefault()}
            className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-critical p-4 text-white outline-none sm:p-8"
          >
            {blockingAlert && (
              <div className="w-full max-w-2xl rounded-2xl border-2 border-white/30 bg-critical p-6 shadow-2xl sm:p-8">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-critical">
                    <ShieldAlert className="h-4 w-4" />
                    <span>
                      {blockingAlert.stage === 'OFFICIAL_RECALL_CLASS_I'
                        ? 'Penarikan Resmi Kelas I (PerBPOM 22/2025)'
                        : blockingAlert.stage === 'AUTO_HOLD_EXPIRED'
                          ? 'Batas Waktu Aman HACCP Terlampaui'
                          : 'Rem Darurat Preventif Lintas Sekolah'}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => playHoldAlertChime()}
                    aria-label="Bunyikan ulang sinyal peringatan"
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-white/40 px-3 text-xs font-semibold text-white hover:bg-white/10"
                  >
                    <Volume2 className="h-4 w-4" />
                    <span>Bunyikan Sinyal</span>
                  </button>
                </div>

                <Dialog.Title className="mt-4 text-2xl font-extrabold tracking-tight sm:text-3xl">
                  PENUNDAAN DISTRIBUSI SEMENTARA — HOLD &amp; INSPECT
                </Dialog.Title>

                <Dialog.Description className="mt-3 text-sm leading-relaxed text-white/95 sm:text-base">
                  Hentikan pembagian makanan untuk kloter ini dan jangan sajikan kepada siswa hingga
                  hasil verifikasi sampel Dinkes/BPOM diterbitkan.
                </Dialog.Description>

                <dl className="mt-5 grid gap-3 rounded-xl border border-white/25 bg-black/20 p-4 text-xs sm:grid-cols-2">
                  <div>
                    <dt className="text-white/75">Kode Batch &amp; Dapur</dt>
                    <dd className="tabular-data mt-0.5 font-mono text-sm font-bold">
                      {blockingAlert.batchCode} · {blockingAlert.kitchenCode}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-white/75">Sekolah Terdampak / Waktu Pemicu</dt>
                    <dd className="tabular-data mt-0.5 font-semibold">
                      {blockingAlert.affectedSchoolsCount} sekolah · {formatWib(blockingAlert.triggeredAt)}
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-white/75">Menu Kloter</dt>
                    <dd className="mt-0.5 text-sm font-semibold">{blockingAlert.menuName}</dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-white/75">Alasan Penundaan</dt>
                    <dd className="mt-0.5 text-sm">{blockingAlert.triggerReason}</dd>
                  </div>
                </dl>

                <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs text-white/90">
                    Pisahkan seluruh wadah ompreng di ruang aman dan sisihkan 1 sampel verifikasi.
                  </p>
                  <TouchButton
                    type="button"
                    disabled={confirmingId === blockingAlert.deliveryId}
                    onClick={() => void handleConfirmSecured(blockingAlert.deliveryId)}
                    className="w-full bg-white text-critical hover:bg-white/90 sm:w-auto"
                  >
                    <CheckCircle2 className="h-5 w-5" />
                    <span>
                      {confirmingId === blockingAlert.deliveryId
                        ? 'Mencatat Konfirmasi...'
                        : 'Konfirmasi Ompreng Diamankan'}
                    </span>
                  </TouchButton>
                </div>
              </div>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Silent Internal Priority-Inspect Prompt for Stage 1 LOCAL_HOLD (Zero Panic) */}
      {!blockingAlert && localHoldAlerts.length > 0 && (
        <div
          role="status"
          className="border-b border-caution-border bg-caution-bg text-caution"
        >
          <div className="site-container flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                <strong>Perhatian Internal Sekolah:</strong> Batch{' '}
                <strong className="tabular-data">{localHoldAlerts[0]!.batchCode}</strong> memiliki
                catatan pemeriksaan pada 1 sekolah serumpun. Lakukan SajiCheck prioritas sebelum
                penyajian.
              </span>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
