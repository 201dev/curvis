import { useEffect, useRef, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { useMutation, useQuery } from 'convex/react'
import { AlertTriangle, CheckCircle2, Volume2 } from 'lucide-react'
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
  const titleRef = useRef<HTMLHeadingElement>(null)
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
      toast.success('Pengamanan ompreng berhasil dicatat.')
    } catch (err) {
      toast.error(getConvexErrorMessage(err, 'Gagal mencatat konfirmasi pengamanan ompreng.'))
    } finally {
      setConfirmingId(null)
    }
  }

  if (!alerts || alerts.length === 0) return null

  return (
    <>
      <Dialog.Root open={Boolean(blockingAlert)}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[60] bg-linear-to-b from-[#df353e] to-[#ba1629]" />
          <Dialog.Content
            key={blockingAlert?.deliveryId}
            role="alertdialog"
            onOpenAutoFocus={(event) => {
              event.preventDefault()
              titleRef.current?.focus({ preventScroll: true })
            }}
            onEscapeKeyDown={(e) => e.preventDefault()}
            onInteractOutside={(e) => e.preventDefault()}
            className="portal-dialog fixed inset-0 z-[60] flex flex-col overflow-y-auto overscroll-contain px-3 py-5 text-curvis-ink outline-none sm:p-6"
          >
            {blockingAlert && (
              <div className="m-auto w-full max-w-[744px] shrink-0 overflow-hidden rounded-3xl bg-white shadow-[0_4px_0_#d5e5f5,0_9px_0_#9c132585]">
                <header className="relative flex min-h-36 items-center overflow-hidden bg-[#e4f5ff] py-5 pr-[46%] pl-[18px] sm:min-h-[178px] sm:pr-[36%] sm:pl-8">
                  <svg aria-hidden="true" viewBox="0 0 430 178" className="absolute right-0 bottom-0 w-[65%] sm:w-[58%]">
                    <path d="M0 178C88 176 157 105 250 121S360 93 430 83V178Z" fill="#c2ebf7" />
                    <path d="M79 178Q155 137 235 150T355 136Q388 119 430 125V178Z" fill="#a2e0ed" />
                    <path className="hidden md:block" d="M96 42q0-5 8-5c0-7 8-11 14-8c7-16 31-11 30 4q10-3 13 4q7 0 8 5Z" fill="white" />
                  </svg>
                  <img
                    src="/illustrations/step-hold-scene.svg#alert"
                    alt=""
                    width={440}
                    height={343}
                    className="pointer-events-none absolute right-[3%] bottom-3 w-[44%] max-w-48 select-none sm:right-[4.5%] sm:w-[31%] sm:max-w-none"
                  />
                  <div className="relative">
                    <Dialog.Title ref={titleRef} tabIndex={-1} className="text-[clamp(1.25rem,6.4vw,1.5rem)] leading-[1.17] font-extrabold tracking-[-0.035em] text-[#bb202e] outline-none sm:text-[clamp(1.65rem,4.2vw,2.0625rem)]">
                      Jangan sajikan <span className="max-sm:block max-sm:text-curvis-ink">makanan ini</span>
                    </Dialog.Title>
                    <Dialog.Description className="mt-2 text-[13px] leading-[1.45] font-medium tracking-[-0.01em] text-[#435e7e] sm:text-sm md:text-base">
                      {blockingAlert.stage === 'OFFICIAL_RECALL_CLASS_I'
                        ? 'Penarikan resmi Kelas I. Ikuti arahan pengawas.'
                        : blockingAlert.stage === 'AUTO_HOLD_EXPIRED'
                          ? 'Batas waktu aman konsumsi telah terlewati.'
                          : 'Tunggu hasil verifikasi sampel Dinkes atau BPOM.'}
                    </Dialog.Description>
                  </div>
                </header>

                <div className="space-y-5 px-[18px] pt-[18px] pb-4 wrap-anywhere sm:space-y-6 sm:px-8 sm:pt-6 sm:pb-[34px]">
                  <div className="grid divide-[#cddfef] rounded-2xl bg-[#f1f8ff] px-3 text-[15px] leading-snug font-extrabold max-sm:divide-y sm:grid-cols-2 sm:divide-x sm:p-4 md:text-lg">
                    <div className="flex items-center gap-3 py-[11px] sm:gap-3.5 sm:py-0 sm:pr-4">
                      <img src="/icons/sajicheck-delivery.svg" alt="" className="size-[42px] shrink-0 md:size-[52px]" />
                      <div>
                        <span className="sr-only">Kode pengiriman </span>{blockingAlert.batchCode}
                        <p className="text-[13px] font-semibold text-[#435e7e] md:text-sm">
                          <span className="sr-only">Dapur </span>{blockingAlert.kitchenCode}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 py-[11px] sm:py-0 sm:pl-3 md:gap-3.5 md:pl-6">
                      <img src="/illustrations/public-metric-schools.svg" alt="" className="size-[42px] shrink-0 md:size-[52px]" />
                      <div>
                        {blockingAlert.affectedSchoolsCount} sekolah terdampak
                        <p className="text-[13px] font-semibold text-balance text-[#435e7e] md:text-sm">
                          Sejak {formatWib(blockingAlert.triggeredAt)}
                        </p>
                      </div>
                    </div>
                  </div>

                  <dl className="space-y-4 text-sm font-extrabold sm:space-y-5 sm:text-base">
                    <div>
                      <dt>Menu pengiriman</dt>
                      <dd className="mt-1 text-[13.5px] font-medium text-[#435e7e] sm:text-[15px]">{blockingAlert.menuName}</dd>
                    </div>
                    <div>
                      <dt>{blockingAlert.stage === 'OFFICIAL_RECALL_CLASS_I' ? 'Alasan penarikan' : 'Alasan penundaan'}</dt>
                      <dd className="mt-1 text-[13.5px] font-medium text-[#435e7e] sm:text-[15px]">{blockingAlert.triggerReason}</dd>
                    </div>
                  </dl>

                  <div className="flex items-center gap-3 rounded-2xl border border-[#ffc9cb] bg-[#fff1f1] p-3 sm:gap-5 sm:px-[18px] sm:py-3.5">
                    <img src="/illustrations/dapur-ompreng-tray.svg" alt="" className="w-[51px] shrink-0 sm:w-[68px]" />
                    <div>
                      <p className="text-sm font-extrabold text-[#bb202e] sm:text-base">Pisahkan semua ompreng</p>
                      <p className="mt-1 text-[12.5px] font-medium sm:text-[15px]">
                        Simpan di tempat aman dan sisihkan 1&nbsp;sampel untuk verifikasi.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-between">
                    <TouchButton
                      type="button"
                      variant="secondary"
                      onClick={playHoldAlertChime}
                      aria-label="Bunyikan ulang sinyal peringatan"
                      className="text-[#215fae] max-sm:border-0 max-sm:shadow-none sm:min-w-[190px] sm:text-[15px]"
                    >
                      <Volume2 aria-hidden="true" className="size-5" />
                      Bunyikan sinyal
                    </TouchButton>
                    <TouchButton
                      type="button"
                      disabled={confirmingId === blockingAlert.deliveryId}
                      onClick={() => void handleConfirmSecured(blockingAlert.deliveryId)}
                      className="bg-[#2271c9] px-2 shadow-[0_4px_0_#114f9b] before:bg-[#7bc1fa]/20 hover:bg-[#1c64b5] active:shadow-[0_2px_0_#114f9b] sm:min-w-80 sm:text-[15px]"
                    >
                      <CheckCircle2 aria-hidden="true" className="size-5 shrink-0" />
                      {confirmingId === blockingAlert.deliveryId
                        ? 'Mencatat konfirmasi…'
                        : 'Konfirmasi ompreng diamankan'}
                    </TouchButton>
                  </div>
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
