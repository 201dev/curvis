import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react'
import { useAction, useMutation } from 'convex/react'
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  ChefHat,
  ChevronDown,
  ClipboardCheck,
  CloudUpload,
  Eraser,
  ShieldAlert,
  LockKeyhole,
  X,
  WifiOff,
} from 'lucide-react'
import { toast } from 'sonner'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { extractConvexError, getConvexErrorMessage, useAuth } from '@/app/authContext'
import { stripExifAndCompressPhoto, type SanitizedPhotoResult } from '@/lib/imagePrivacy'
import { useVerifiedPhotoUpload } from '@/lib/useVerifiedPhotoUpload'
import {
  clearOfflinePrecheckQueue,
  enqueueOfflinePrecheck,
  flushOfflinePrecheckQueue,
  loadOfflinePrecheckQueue,
  type QueuedPrecheckItem,
} from '@/lib/offlinePrecheckQueue'
import {
  computePci,
  DEFAULT_PCI_INPUT,
  type FruitLevel,
  type PciInput,
  type ProteinLevel,
  type TriComponentLevel,
} from '@/lib/pci'
import type { CosignerRole, ReportType } from '@/lib/quorum'
import { ServingAlert } from '@/components/SajiCheckSummary'
import { cn } from '@/lib/utils'

const PrivacyPhotoBlurEditor = lazy(() =>
  import('@/components/PrivacyPhotoBlurEditor').then((m) => ({
    default: m.PrivacyPhotoBlurEditor,
  })),
)

interface SafetyChecksState {
  withinTimeWindow: boolean
  containerIntactClean: boolean
  colorNormal: boolean
  odorFresh: boolean
  textureCookedNormal: boolean
  tasteCheckPassed: boolean
}

interface DraftPayload {
  safetyChecks: SafetyChecksState
  pciBreakdown: PciInput
  noTimeLabel?: boolean
  reportType: ReportType
  affectedCount: string
  cosignedByRole: '' | CosignerRole
  sampleSecured: boolean
  noChildFaceConfirmed: boolean
  legalAttested: boolean
}

const SAFETY_ITEMS: Array<{
  key: keyof SafetyChecksState
  title: string
  detail: string
}> = [
  {
    key: 'withinTimeWindow',
    title: 'Batas waktu konsumsi',
    detail: 'Masih dalam batas waktu pada label.',
  },
  {
    key: 'containerIntactClean',
    title: 'Kondisi wadah',
    detail: 'Utuh, bersih, dan bebas kebocoran.',
  },
  {
    key: 'colorNormal',
    title: 'Warna dan tampilan',
    detail: 'Warna normal dan tidak berjamur.',
  },
  {
    key: 'odorFresh',
    title: 'Aroma',
    detail: 'Tidak berbau asam, basi, atau tengik.',
  },
  {
    key: 'textureCookedNormal',
    title: 'Tekstur dan kematangan',
    detail: 'Matang merata dan tidak berlendir.',
  },
  {
    key: 'tasteCheckPassed',
    title: 'Uji cicip guru',
    detail: 'Hanya jika lima pemeriksaan awal sesuai.',
  },
]

const PROTEIN_OPTIONS: Array<{ value: ProteinLevel; label: string }> = [
  { value: 'FULL', label: 'Utuh' },
  { value: 'MINIMAL', label: 'Minim' },
  { value: 'MISSING', label: 'Kosong' },
  { value: 'UPF_SUBSTITUTED', label: 'Olahan (UPF)' },
]

const TRI_OPTIONS: Array<{ value: TriComponentLevel; label: string }> = [
  { value: 'FULL', label: 'Utuh' },
  { value: 'MINIMAL', label: 'Minim' },
  { value: 'MISSING', label: 'Kosong' },
]

const FRUIT_OPTIONS: Array<{ value: FruitLevel; label: string }> = [
  { value: 'FULL', label: 'Segar' },
  { value: 'MISSING', label: 'Kosong' },
  { value: 'UPF_SUBSTITUTED', label: 'Kemasan (UPF)' },
]

function newQueueEntry() {
  const queuedAt = Date.now()
  return { id: `${queuedAt}-${Math.random().toString(36).slice(2, 8)}`, queuedAt }
}

function loadDraft(storageKey: string): DraftPayload | null {
  try {
    const raw = window.localStorage.getItem(storageKey)
    if (!raw) return null
    return JSON.parse(raw) as DraftPayload
  } catch {
    return null
  }
}

export function SchoolPrecheckForm({
  sessionToken,
  mode,
  deliveryId,
  kitchenId,
  kitchenName,
  recipientCount,
  isTimeExpired = false,
  isBatchLocked = false,
  holdReason,
  deliverySummary,
  referenceMenu,
  menuNames,
  onSubmitted,
}: {
  sessionToken: string
  mode: 'PASSPORT' | 'UNILATERAL'
  deliveryId?: Id<'batchDeliveries'>
  kitchenId?: Id<'sppgKitchens'>
  /** Display only: the server pins a self-check to the school's assigned kitchen. */
  kitchenName?: string
  recipientCount?: number
  isTimeExpired?: boolean
  isBatchLocked?: boolean
  holdReason?: string
  deliverySummary?: ReactNode
  referenceMenu?: ReactNode
  menuNames?: Record<'animalProtein' | 'stapleCarb' | 'vegetable' | 'plantProtein' | 'freshFruit', string>
  onSubmitted?: (result: {
    decision: 'PASS' | 'WARN' | 'ANOMALY'
    pciScore: number
    holdStage: 'NONE' | 'LOCAL_HOLD' | 'PRECAUTIONARY_HOLD'
    batchStatus: string | null
  }) => void
}) {
  const { uploadSanitized } = useVerifiedPhotoUpload()
  const submitPrecheck = useMutation(api.prechecks.submitPrecheck)
  const loginCosigner = useAction(api.auth.loginSchoolPic)
  const logoutCosigner = useMutation(api.auth.logout)
  const { user } = useAuth()

  const draftKey = `curvis_precheck_draft_v1:${mode}:${deliveryId ?? kitchenId ?? 'unilateral'}`
  const [initialDraft] = useState<DraftPayload | null>(() => loadDraft(draftKey))


  const [safetyChecks, setSafetyChecks] = useState<SafetyChecksState>(() => {
    if (initialDraft) {
      return {
        ...initialDraft.safetyChecks,
        withinTimeWindow: isTimeExpired ? false : initialDraft.safetyChecks.withinTimeWindow,
      }
    }
    return {
      withinTimeWindow: !isTimeExpired,
      containerIntactClean: true,
      colorNormal: true,
      odorFresh: true,
      textureCookedNormal: true,
      tasteCheckPassed: !isTimeExpired,
    }
  })

  const [pciBreakdown, setPciBreakdown] = useState<PciInput>(
    () => initialDraft?.pciBreakdown ?? { ...DEFAULT_PCI_INPUT },
  )
  const [noTimeLabel, setNoTimeLabel] = useState<boolean>(
    () => initialDraft?.noTimeLabel ?? false,
  )
  const [reportType, setReportType] = useState<ReportType>(
    () => initialDraft?.reportType ?? 'ORGANOLEPTIC',
  )
  const [affectedCount, setAffectedCount] = useState<string>(
    () => initialDraft?.affectedCount ?? '',
  )
  const [cosignedByRole, setCosignedByRole] = useState<'' | CosignerRole>('')
  const [cosignerPin, setCosignerPin] = useState('')
  const [sampleSecured, setSampleSecured] = useState<boolean>(
    () => initialDraft?.sampleSecured ?? false,
  )
  const [noChildFaceConfirmed, setNoChildFaceConfirmed] = useState<boolean>(
    () => initialDraft?.noChildFaceConfirmed ?? true,
  )
  const [legalAttested, setLegalAttested] = useState<boolean>(
    () => initialDraft?.legalAttested ?? true,
  )

  const [photo, setPhoto] = useState<{
    storageId: Id<'_storage'>
    previewUrl: string
    meta: SanitizedPhotoResult
  } | null>(null)
  const [rawPhotoFile, setRawPhotoFile] = useState<File | null>(null)
  const [blurEditorOpen, setBlurEditorOpen] = useState(false)
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [syncingQueue, setSyncingQueue] = useState(false)
  const [queuedItems, setQueuedItems] = useState<QueuedPrecheckItem[]>(() =>
    loadOfflinePrecheckQueue(),
  )
  const [formError, setFormError] = useState<string | null>(null)
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  )
  const flushingRef = useRef(false)

  const flushOfflineQueue = useCallback(async () => {
    if (flushingRef.current) return
    if (loadOfflinePrecheckQueue().length === 0) return

    flushingRef.current = true
    setSyncingQueue(true)

    try {
      const result = await flushOfflinePrecheckQueue(
        (item) =>
          submitPrecheck({
            sessionToken,
            mode: item.mode,
            deliveryId: item.deliveryId as Id<'batchDeliveries'> | undefined,
            kitchenId: item.kitchenId as Id<'sppgKitchens'> | undefined,
            safetyChecks: item.safetyChecks,
            pciBreakdown: item.pciBreakdown,
            decision: item.decision,
            reportType: item.reportType,
            affectedCount: item.affectedCount,
            actualPhotoId: item.actualPhotoId as Id<'_storage'> | undefined,
            photoSha256: item.photoSha256,
            sampleSecured: item.sampleSecured,
            cosignedByRole: undefined,
            legalAttested: item.legalAttested,
          }),
        {
          classifyError: (err) =>
            extractConvexError(err, 'Sebagian draf luring belum dapat dikirim.'),
          onQueueChange: setQueuedItems,
          onItemSynced: (item, res) => {
            try {
              window.localStorage.removeItem(item.draftKey)
            } catch {
              // Ignore cleanup failure
            }
            if (item.deliveryId === deliveryId) {
              onSubmitted?.({
                decision: res.decision,
                pciScore: res.pciScore,
                holdStage: res.holdStage,
                batchStatus: res.batchStatus,
              })
            }
          },
        },
      )

      if (result.droppedItems.length > 0) {
        for (const dropped of result.droppedItems) {
          try {
            window.localStorage.removeItem(dropped.item.draftKey)
          } catch {
            // Ignore cleanup failure
          }
        }
        toast.warning('Draf luring kedaluwarsa dilewati', {
          description:
            result.droppedItems.length === 1
              ? result.droppedItems[0]!.reason
              : `${result.droppedItems.length} draf ditolak server dan dihapus dari antrean agar draf lain tetap terkirim.`,
        })
      }

      if (result.stoppedByTransientError) {
        toast.error('Sinkronisasi tertunda', { description: result.stoppedByTransientError })
      }

      if (result.syncedCount > 0) {
        toast.success('Draf luring tersinkronisasi', {
          description: `${result.syncedCount} pemeriksaan berhasil dikirim otomatis.`,
        })
      }
    } finally {
      flushingRef.current = false
      setSyncingQueue(false)
    }
  }, [deliveryId, onSubmitted, sessionToken, submitPrecheck])

  const handleClearOfflineQueue = useCallback(() => {
    const items = loadOfflinePrecheckQueue()
    for (const item of items) {
      try {
        window.localStorage.removeItem(item.draftKey)
      } catch {
        // Ignore cleanup failure
      }
    }
    setQueuedItems(clearOfflinePrecheckQueue())
    toast.info('Antrean luring dibersihkan', {
      description: 'Draf pemeriksaan yang menunggu sinkronisasi telah dibuang.',
    })
  }, [])

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true)
      void flushOfflineQueue()
    }
    const onOffline = () => setIsOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)

    let initialSyncTimer: number | undefined
    if (
      typeof navigator !== 'undefined' &&
      navigator.onLine &&
      loadOfflinePrecheckQueue().length > 0
    ) {
      initialSyncTimer = window.setTimeout(() => {
        void flushOfflineQueue()
      }, 0)
    }

    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      if (initialSyncTimer !== undefined) {
        window.clearTimeout(initialSyncTimer)
      }
    }
  }, [flushOfflineQueue])

  useEffect(() => {
    const payload: DraftPayload = {
      safetyChecks,
      pciBreakdown,
      noTimeLabel,
      reportType,
      affectedCount,
      cosignedByRole,
      sampleSecured,
      noChildFaceConfirmed,
      legalAttested,
    }
    try {
      window.localStorage.setItem(draftKey, JSON.stringify(payload))
    } catch {
      // Ignore storage quota errors in restricted browsing modes
    }
  }, [
    draftKey,
    safetyChecks,
    pciBreakdown,
    noTimeLabel,
    reportType,
    affectedCount,
    cosignedByRole,
    sampleSecured,
    noChildFaceConfirmed,
    legalAttested,
  ])

  const effectiveTimeExpired = isTimeExpired || (mode === 'UNILATERAL' && noTimeLabel)

  const effectiveSafety: SafetyChecksState = {
    ...safetyChecks,
    withinTimeWindow: effectiveTimeExpired ? false : safetyChecks.withinTimeWindow,
  }
  const priorFivePassed =
    effectiveSafety.withinTimeWindow &&
    effectiveSafety.containerIntactClean &&
    effectiveSafety.colorNormal &&
    effectiveSafety.odorFresh &&
    effectiveSafety.textureCookedNormal

  const failedItem = SAFETY_ITEMS.find(({ key }) => !effectiveSafety[key])
  const allSixPassed = priorFivePassed && effectiveSafety.tasteCheckPassed
  const passedCount = [
    effectiveSafety.withinTimeWindow,
    effectiveSafety.containerIntactClean,
    effectiveSafety.colorNormal,
    effectiveSafety.odorFresh,
    effectiveSafety.textureCookedNormal,
    priorFivePassed && effectiveSafety.tasteCheckPassed,
  ].filter(Boolean).length

  const pci = computePci(pciBreakdown)

  const derivedDecision: 'PASS' | 'WARN' | 'ANOMALY' =
    !allSixPassed || reportType === 'SYMPTOMATIC' || isBatchLocked
      ? 'ANOMALY'
      : pci.score < 70
        ? 'WARN'
        : 'PASS'

  function handleToggleNoTimeLabel(checked: boolean) {
    setNoTimeLabel(checked)
    if (checked) {
      setSafetyChecks((prev) => ({
        ...prev,
        withinTimeWindow: false,
        tasteCheckPassed: false,
      }))
      setPciBreakdown((prev) => ({ ...prev, quotaAndLabelComplete: false }))
    }
  }

  function toggleSafetyItem(key: keyof SafetyChecksState) {
    if (key === 'withinTimeWindow' && effectiveTimeExpired) return
    if (key === 'tasteCheckPassed' && !priorFivePassed) return

    setSafetyChecks((prev) => {
      const nextVal = !prev[key]
      const next = { ...prev, [key]: nextVal }
      if (
        !next.withinTimeWindow ||
        !next.containerIntactClean ||
        !next.colorNormal ||
        !next.odorFresh ||
        !next.textureCookedNormal
      ) {
        next.tasteCheckPassed = false
      }
      return next
    })
  }

  async function uploadSanitizedResult(meta: SanitizedPhotoResult) {
    const uploaded = await uploadSanitized(meta, sessionToken)

    setPhoto((prev) => {
      if (prev) URL.revokeObjectURL(prev.previewUrl)
      return uploaded
    })
    toast.success('Foto porsi siap', {
      description: `${Math.round(meta.sizeBytes / 1024)} KB · Metadata lokasi dihapus.`,
    })
  }

  async function handlePhotoUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    setFormError(null)
    setRawPhotoFile(file)
    setUploadingPhoto(true)
    try {
      const meta = await stripExifAndCompressPhoto(file)
      await uploadSanitizedResult(meta)
    } catch (err) {
      const msg = getConvexErrorMessage(err, 'Gagal memproses foto porsi.')
      setFormError(msg)
      toast.error('Gagal mengunggah foto', { description: msg })
    } finally {
      setUploadingPhoto(false)
      event.target.value = ''
    }
  }

  async function handleBlurConfirm(sanitized: SanitizedPhotoResult) {
    setFormError(null)
    setUploadingPhoto(true)
    try {
      await uploadSanitizedResult(sanitized)
    } finally {
      setUploadingPhoto(false)
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)

    if (photo && !noChildFaceConfirmed) {
      setFormError(
        'Konfirmasi bahwa foto hanya menampilkan ompreng tanpa wajah atau identitas siswa.',
      )
      return
    }

    if (!legalAttested) {
      setFormError('Centang pernyataan pemeriksaan objektif sebelum menyimpan hasil.')
      return
    }

    const parsedAffected =
      reportType === 'SYMPTOMATIC' && affectedCount.trim() !== ''
        ? Math.floor(Number(affectedCount))
        : undefined

    if (reportType === 'SYMPTOMATIC' && (!parsedAffected || parsedAffected < 1)) {
      setFormError('Masukkan jumlah agregat siswa bergejala (minimal 1, tanpa nama/NISN).')
      return
    }

    const normalizedSafety = {
      ...effectiveSafety,
      tasteCheckPassed: priorFivePassed ? effectiveSafety.tasteCheckPassed : false,
    }

    if (!isOnline) {
      if (cosignedByRole) {
        setFormError('Persetujuan pendamping memerlukan koneksi internet.')
        return
      }
      const nextQueue = enqueueOfflinePrecheck({
        ...newQueueEntry(),
        draftKey,
        mode,
        deliveryId: mode === 'PASSPORT' ? deliveryId : undefined,
        kitchenId:
          mode === 'UNILATERAL' ? kitchenId : undefined,
        safetyChecks: normalizedSafety,
        pciBreakdown,
        decision: derivedDecision,
        reportType,
        affectedCount: parsedAffected,
        actualPhotoId: photo?.storageId,
        photoSha256: photo?.meta.sha256Hex,
        sampleSecured,
        cosignedByRole: cosignedByRole || undefined,
        legalAttested,
      })
      setQueuedItems(nextQueue)
      toast.info('Disimpan di antrean luring', {
        description: 'Laporan akan terkirim otomatis saat koneksi kembali.',
      })
      return
    }

    setSubmitting(true)
    let cosignerSessionToken: string | undefined
    try {
      if (cosignedByRole) {
        if (!user?.schoolId || !cosignerPin) throw new Error('Masukkan PIN pendamping.')
        cosignerSessionToken = (
          await loginCosigner({ schoolId: user.schoolId, pin: cosignerPin })
        ).sessionToken
      }
      const res = await submitPrecheck({
        sessionToken,
        mode,
        deliveryId: mode === 'PASSPORT' ? deliveryId : undefined,
        kitchenId:
          mode === 'UNILATERAL'
            ? kitchenId
            : undefined,
        safetyChecks: normalizedSafety,
        pciBreakdown,
        decision: derivedDecision,
        reportType,
        affectedCount: parsedAffected,
        actualPhotoId: photo?.storageId,
        photoSha256: photo?.meta.sha256Hex,
        sampleSecured,
        cosignedByRole: cosignedByRole || undefined,
        cosignerSessionToken,
        legalAttested,
      })

      try {
        window.localStorage.removeItem(draftKey)
      } catch {
        // Ignore cleanup failure
      }

      if (res.holdStage === 'PRECAUTIONARY_HOLD') {
        toast.error('Penundaan distribusi aktif', {
          description: 'Seluruh sekolah penerima batch ini menerima peringatan tahan ompreng.',
        })
      } else if (res.holdStage === 'LOCAL_HOLD') {
        toast.warning('Penahanan lokal tercatat', {
          description: 'Amankan 1 ompreng sampel; notifikasi internal dikirim ke sekolah serumpun.',
        })
      } else {
        toast.success('Hasil SajiCheck tersimpan', {
          description: `Skor kelengkapan porsi PCI ${res.pciScore}/100.`,
        })
      }

      onSubmitted?.({
        decision: res.decision,
        pciScore: res.pciScore,
        holdStage: res.holdStage,
        batchStatus: res.batchStatus,
      })
    } catch (err) {
      const msg = getConvexErrorMessage(err, 'Gagal mengirim hasil pemeriksaan.')
      setFormError(msg)
      toast.error('Gagal menyimpan pemeriksaan', { description: msg })
    } finally {
      if (cosignerSessionToken) {
        await logoutCosigner({ sessionToken: cosignerSessionToken }).catch(() => {})
      }
      setCosignerPin('')
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 lg:space-y-5" data-decision={derivedDecision}>
      {!isOnline && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-2xl border border-[#f4deb1] bg-[#fff8eb] px-4 py-3.5 text-xs font-medium text-[#9a550c]"
        >
          <WifiOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Perangkat sedang luring. Laporan tetap bisa disimpan ke antrean lokal dan terkirim
            otomatis saat koneksi kembali.
          </span>
        </div>
      )}

      {queuedItems.length > 0 && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#cdebd8] bg-[#edf9f2] px-4 py-3.5 text-xs font-semibold text-[#147a55]"
        >
          <span className="inline-flex items-center gap-2">
            <CloudUpload className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {queuedItems.length} laporan pemeriksaan menunggu sinkronisasi luring
              {syncingQueue ? ' (sedang mengirim…)' : '.'}
            </span>
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {isOnline && (
              <button
                type="button"
                disabled={syncingQueue}
                onClick={() => void flushOfflineQueue()}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-[#148a60] px-3.5 font-bold text-white hover:opacity-95 disabled:opacity-50"
              >
                <span>{syncingQueue ? 'Menyinkronkan…' : 'Kirim sekarang'}</span>
              </button>
            )}
            <button
              type="button"
              disabled={syncingQueue}
              onClick={handleClearOfflineQueue}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-[#b7dfc8] bg-white px-3 font-bold text-[#147a55] hover:bg-[#f6fcf8] disabled:opacity-50"
            >
              <span>Buang antrean</span>
            </button>
          </div>
        </div>
      )}

      {/* Top Origin Card (UNILATERAL / Cek mandiri) */}
      {mode === 'UNILATERAL' && (
        <section className="portal-panel grid gap-4 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-center lg:gap-0 lg:divide-x lg:divide-[#e6eff7]">
          <div className="lg:pr-7">
            <p className="block text-xs font-extrabold text-curvis-ink">Dapur pengirim</p>
            <div className="relative mt-2">
              <ChefHat
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#429be8]"
                aria-hidden="true"
              />
              <p className="flex min-h-12 items-center rounded-[0.875rem] border border-[#d6e4f1] bg-[#f5faff] pr-3 pl-10 text-sm font-bold text-curvis-ink">
                {kitchenName ?? 'Dapur yang melayani sekolah ini'}
              </p>
            </div>
          </div>

          <div className="lg:pl-7">
            <label className="flex cursor-pointer items-start gap-3 text-sm leading-relaxed font-medium text-[#4a627a]">
              <input
                type="checkbox"
                checked={noTimeLabel}
                onChange={(e) => handleToggleNoTimeLabel(e.target.checked)}
                className="mt-1 h-5 w-5 shrink-0 rounded-md border-[#c5d7e8] accent-[#216fc5]"
              />
              <span>
                Wadah tidak mencantumkan jam selesai masak atau batas konsumsi.
              </span>
            </label>
          </div>
        </section>
      )}

      {deliverySummary}
      {mode === 'PASSPORT' && derivedDecision === 'ANOMALY' && (
        <ServingAlert>
          {isBatchLocked ? holdReason : (
            <>
              {reportType === 'SYMPTOMATIC' ? 'Ada keluhan siswa.' : failedItem?.title + ' tidak sesuai.'}
              {' '}{!priorFivePassed || reportType === 'SYMPTOMATIC'
                ? 'Lewati uji cicip dan amankan 1 ompreng sampel.'
                : 'Amankan 1 ompreng sampel.'}
            </>
          )}
        </ServingAlert>
      )}
      {referenceMenu}

      {/* 2-Column Middle Grid: Keamanan makanan + Kelengkapan porsi */}
      <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
        {/* Card Left: Keamanan makanan */}
        <section className="portal-panel min-w-0 p-4 sm:px-6 sm:py-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-lg font-bold tracking-tight text-curvis-ink sm:text-2xl">
              Keamanan makanan
            </h3>
            <span
              className={cn(
                'rounded-full px-3 py-1 text-xs font-bold sm:text-[13px]',
                allSixPassed
                  ? 'bg-[#e8f8ef] text-[#147a55]'
                  : 'bg-[#fef0f0] text-[#c93636]',
              )}
            >
              {passedCount}/6 sesuai
            </span>
          </div>

          {/* Segmented control: Pemeriksaan fisik / Keluhan siswa */}
          <div
            role="group"
            aria-label="Jenis laporan"
            className="mt-4 grid grid-cols-2 gap-1 rounded-2xl bg-[#eaf4fd] p-1"
          >
            {(
              [
                { value: 'ORGANOLEPTIC', label: 'Pemeriksaan fisik' },
                { value: 'SYMPTOMATIC', label: 'Keluhan siswa' },
              ] as const
            ).map((opt) => {
              const active = reportType === opt.value
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setReportType(opt.value)}
                  className={cn(
                    'min-h-11 rounded-xl px-1 text-xs font-bold transition-all sm:text-sm',
                    active
                      ? opt.value === 'SYMPTOMATIC'
                        ? 'bg-white text-[#c93636] shadow-[0_2px_0_#f2cccc]'
                        : 'bg-white text-[#216fc5] shadow-[0_2px_0_#c6e1f7]'
                      : 'text-[#4e647c] hover:text-curvis-ink',
                  )}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>

          {/* Clinical override inputs when SYMPTOMATIC */}
          {(reportType === 'SYMPTOMATIC' ||
            (derivedDecision === 'ANOMALY' && recipientCount === 1)) && (
            <div className="mt-4 grid gap-3 rounded-2xl border border-[#f5cccc] bg-[#fef4f4] p-4 sm:grid-cols-2">
              {reportType === 'SYMPTOMATIC' && (
              <div>
                <label htmlFor="affected-count" className="block text-xs font-extrabold text-[#b91c1c]">
                  Jumlah siswa bergejala *
                </label>
                <input
                  id="affected-count"
                  type="number"
                  min={1}
                  max={5000}
                  value={affectedCount}
                  onChange={(e) => setAffectedCount(e.target.value)}
                  placeholder="Contoh: 2"
                  className="tabular-data mt-1.5 min-h-11 w-full px-3 text-sm font-bold"
                />
                <p className="mt-1 text-[11px] font-medium text-[#7f4646]">
                  Isi angka agregat saja, tanpa nama atau NISN.
                </p>
              </div>
              )}
              <div className={reportType === 'SYMPTOMATIC' ? undefined : 'sm:col-span-2'}>
                <label htmlFor="cosign-role" className="block text-xs font-extrabold text-[#b91c1c]">
                  Verifikasi ganda (opsional)
                </label>
                <select
                  id="cosign-role"
                  value={cosignedByRole}
                  onChange={(e) => setCosignedByRole(e.target.value as '' | CosignerRole)}
                  className="mt-1.5 min-h-11 w-full px-3 text-sm"
                >
                  <option value="">Belum ada persetujuan ganda</option>
                  <option value="KEPALA_SEKOLAH">Disetujui Kepala Sekolah</option>
                  <option value="PUSKESMAS">Disetujui Petugas Puskesmas</option>
                </select>
                {cosignedByRole && (
                  <input
                    type="password"
                    inputMode="numeric"
                    autoComplete="off"
                    value={cosignerPin}
                    onChange={(e) => setCosignerPin(e.target.value)}
                    placeholder="PIN pendamping"
                    aria-label="PIN pendamping"
                    className="mt-2 min-h-11 w-full px-3 text-sm"
                  />
                )}
              </div>
            </div>
          )}

          <p className="mt-3 text-sm font-medium text-[#49627e]">
            Matikan indikator yang tidak sesuai.
          </p>

          {/* 6 Switch Rows */}
          <div className="mt-2 divide-y divide-[#eaf1f8]">
            {SAFETY_ITEMS.map((item) => {
              const passed =
                item.key === 'tasteCheckPassed'
                  ? priorFivePassed && effectiveSafety.tasteCheckPassed
                  : effectiveSafety[item.key]
              const disabled =
                (item.key === 'withinTimeWindow' && effectiveTimeExpired) ||
                (item.key === 'tasteCheckPassed' && !priorFivePassed)

              return (
                <div
                  key={item.key}
                  className={cn('flex min-h-[60px] items-center justify-between gap-3 py-2',
                    !passed && !disabled && '-mx-1 rounded-xl bg-[#fff0f0] px-1 text-[#ac292f]')}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold sm:text-[15px]">{item.title}</p>
                    <p className="text-xs text-[#49627e] sm:text-[13px]">
                      {disabled && item.key === 'tasteCheckPassed'
                        ? 'Dilewati karena ' + failedItem?.title.toLowerCase() + ' tidak sesuai.'
                        : !passed ? item.title + ' tidak sesuai.'
                        : item.key === 'withinTimeWindow' && mode === 'PASSPORT'
                          ? 'Masih dalam batas waktu paspor.' : item.detail}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={passed}
                    aria-label={item.title}
                    disabled={disabled}
                    onClick={() => toggleSafetyItem(item.key)}
                    className="flex min-h-11 shrink-0 items-center rounded-xl"
                  >
                    <span className={cn('flex h-7 w-12 items-center rounded-full p-1',
                      disabled ? 'bg-[#dce6ef] text-[#49627e]' : passed
                        ? 'bg-[#09856a] text-[#08664d]' : 'bg-[#c93636] text-[#ac292f]')}>
                      <span className={cn('grid size-5 place-items-center rounded-full bg-white motion-safe:transition-transform',
                        passed && 'translate-x-5')} aria-hidden="true">
                        {disabled ? <LockKeyhole size={13} /> : passed ? <Check size={14} /> : <X size={14} />}
                      </span>
                    </span>
                  </button>
                </div>
              )
            })}
          </div>

          {derivedDecision === 'ANOMALY' && (
            <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-2xl border border-[#f5cccc] bg-[#fef4f4] p-3.5 text-xs leading-relaxed font-semibold text-[#9b2c2c]">
              <input
                type="checkbox"
                checked={sampleSecured}
                onChange={(e) => setSampleSecured(e.target.checked)}
                className="size-5 shrink-0 accent-[#b52d32]!"
              />
              <span>
                Saya sudah memisahkan dan mengamankan 1 ompreng sampel.
              </span>
            </label>
          )}
        </section>

        {/* Card Right: Kelengkapan porsi (PCI 0-100) */}
        <section className="portal-panel min-w-0 p-4 sm:px-6 sm:py-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-lg font-bold tracking-tight text-curvis-ink sm:text-2xl">
              Kelengkapan porsi
            </h3>
            <span
              className={cn(
                'rounded-full px-3 py-1 text-xs font-bold sm:text-[13px]',
                pci.band === 'COMPLIANT'
                  ? 'bg-[#e8f8ef] text-[#147a55]'
                  : pci.band === 'NEEDS_REVIEW'
                    ? 'bg-[#fff6e5] text-[#b45309]'
                    : 'bg-[#fef0f0] text-[#c93636]',
              )}
            >
              PCI {pci.score}/100
            </span>
          </div>

          <div className="mt-3 space-y-3 lg:space-y-5">
            {/* 1. Lauk hewani */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#fff4ee]">
                  <img
                    src="/illustrations/food-animal-protein.svg"
                    alt=""
                    width={32}
                    height={32}
                    className="h-8 w-8 object-contain"
                  />
                </span>
                <label htmlFor="pci-animal" className="text-sm font-bold text-curvis-ink sm:text-[15px]">
                  Lauk hewani
                  {menuNames && <span className="block text-xs font-normal text-[#49627e] sm:text-[13px]">{menuNames.animalProtein}</span>}
                </label>
              </div>
              <div className="relative w-[35%] max-w-[138px] shrink-0">
                <select
                  id="pci-animal"
                  value={pciBreakdown.animalProtein}
                  onChange={(e) =>
                    setPciBreakdown((p) => ({
                      ...p,
                      animalProtein: e.target.value as ProteinLevel,
                    }))
                  }
                  className="min-h-11 w-full appearance-none border-[#c4ddf5]! bg-[#f8fbff]! pr-6 pl-2 text-[13px]! font-bold text-curvis-ink sm:pl-3 sm:text-sm!"
                >
                  {PROTEIN_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-[#5c748d]"
                  aria-hidden="true"
                />
              </div>
            </div>

            {/* 2. Makanan pokok */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#eef7ff]">
                  <img
                    src="/illustrations/food-staple-carb.svg"
                    alt=""
                    width={32}
                    height={32}
                    className="h-8 w-8 object-contain"
                  />
                </span>
                <label htmlFor="pci-staple" className="text-sm font-bold text-curvis-ink sm:text-[15px]">
                  Makanan pokok
                  {menuNames && <span className="block text-xs font-normal text-[#49627e] sm:text-[13px]">{menuNames.stapleCarb}</span>}
                </label>
              </div>
              <div className="relative w-[35%] max-w-[138px] shrink-0">
                <select
                  id="pci-staple"
                  value={pciBreakdown.staple}
                  onChange={(e) =>
                    setPciBreakdown((p) => ({
                      ...p,
                      staple: e.target.value as TriComponentLevel,
                    }))
                  }
                  className="min-h-11 w-full appearance-none border-[#c4ddf5]! bg-[#f8fbff]! pr-6 pl-2 text-[13px]! font-bold text-curvis-ink sm:pl-3 sm:text-sm!"
                >
                  {TRI_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-[#5c748d]"
                  aria-hidden="true"
                />
              </div>
            </div>

            {/* 3. Sayur */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#eef9f0]">
                  <img
                    src="/illustrations/food-vegetable.svg"
                    alt=""
                    width={32}
                    height={32}
                    className="h-8 w-8 object-contain"
                  />
                </span>
                <label htmlFor="pci-veg" className="text-sm font-bold text-curvis-ink sm:text-[15px]">
                  Sayur
                  {menuNames && <span className="block text-xs font-normal text-[#49627e] sm:text-[13px]">{menuNames.vegetable}</span>}
                </label>
              </div>
              <div className="relative w-[35%] max-w-[138px] shrink-0">
                <select
                  id="pci-veg"
                  value={pciBreakdown.vegetable}
                  onChange={(e) =>
                    setPciBreakdown((p) => ({
                      ...p,
                      vegetable: e.target.value as TriComponentLevel,
                    }))
                  }
                  className="min-h-11 w-full appearance-none border-[#c4ddf5]! bg-[#f8fbff]! pr-6 pl-2 text-[13px]! font-bold text-curvis-ink sm:pl-3 sm:text-sm!"
                >
                  {TRI_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-[#5c748d]"
                  aria-hidden="true"
                />
              </div>
            </div>

            {/* 4. Lauk nabati */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#fff8e8]">
                  <img
                    src="/illustrations/food-plant-protein.svg"
                    alt=""
                    width={32}
                    height={32}
                    className="h-8 w-8 object-contain"
                  />
                </span>
                <label htmlFor="pci-plant" className="text-sm font-bold text-curvis-ink sm:text-[15px]">
                  Lauk nabati
                  {menuNames && <span className="block text-xs font-normal text-[#49627e] sm:text-[13px]">{menuNames.plantProtein}</span>}
                </label>
              </div>
              <div className="relative w-[35%] max-w-[138px] shrink-0">
                <select
                  id="pci-plant"
                  value={pciBreakdown.plantProtein}
                  onChange={(e) =>
                    setPciBreakdown((p) => ({
                      ...p,
                      plantProtein: e.target.value as TriComponentLevel,
                    }))
                  }
                  className="min-h-11 w-full appearance-none border-[#c4ddf5]! bg-[#f8fbff]! pr-6 pl-2 text-[13px]! font-bold text-curvis-ink sm:pl-3 sm:text-sm!"
                >
                  {TRI_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-[#5c748d]"
                  aria-hidden="true"
                />
              </div>
            </div>

            {/* 5. Buah */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#fff3ec]">
                  <img
                    src="/illustrations/food-fruit.svg"
                    alt=""
                    width={32}
                    height={32}
                    className="h-8 w-8 object-contain"
                  />
                </span>
                <label htmlFor="pci-fruit" className="text-sm font-bold text-curvis-ink sm:text-[15px]">
                  Buah
                  {menuNames && <span className="block text-xs font-normal text-[#49627e] sm:text-[13px]">{menuNames.freshFruit}</span>}
                </label>
              </div>
              <div className="relative w-[35%] max-w-[138px] shrink-0">
                <select
                  id="pci-fruit"
                  value={pciBreakdown.fruit}
                  onChange={(e) =>
                    setPciBreakdown((p) => ({
                      ...p,
                      fruit: e.target.value as FruitLevel,
                    }))
                  }
                  className="min-h-11 w-full appearance-none border-[#c4ddf5]! bg-[#f8fbff]! pr-6 pl-2 text-[13px]! font-bold text-curvis-ink sm:pl-3 sm:text-sm!"
                >
                  {FRUIT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-[#5c748d]"
                  aria-hidden="true"
                />
              </div>
            </div>
          </div>

          <div className="mt-6 space-y-3 border-t border-[#eaf1f8] pt-5">
            <label className="flex cursor-pointer items-center gap-3 text-sm font-semibold text-curvis-ink">
              <input
                type="checkbox"
                checked={pciBreakdown.menuMatchesPlan}
                onChange={(e) =>
                  setPciBreakdown((p) => ({ ...p, menuMatchesPlan: e.target.checked }))
                }
                className="h-5 w-5 shrink-0 rounded-md border-[#c5d7e8] accent-[#216fc5]"
              />
              <span>Menu sesuai rencana.</span>
            </label>
            <label className="flex cursor-pointer items-center gap-3 text-sm font-semibold text-curvis-ink">
              <input
                type="checkbox"
                checked={pciBreakdown.quotaAndLabelComplete}
                onChange={(e) =>
                  setPciBreakdown((p) => ({ ...p, quotaAndLabelComplete: e.target.checked }))
                }
                className="h-5 w-5 shrink-0 rounded-md border-[#c5d7e8] accent-[#216fc5]"
              />
              <span>Jumlah porsi sesuai. Label waktu dan alergen lengkap.</span>
            </label>
          </div>
        </section>
      </div>

      {/* Bottom Split Card: Foto porsi + Pernyataan & Submit */}
      <section className="portal-panel grid gap-5 p-4 sm:p-6 lg:grid-cols-2 lg:items-start lg:gap-0 lg:divide-x lg:divide-[#e6eff7]">
        {/* Left: Foto porsi (opsional) */}
        <div className="lg:pr-6">
          <div className="flex items-baseline gap-1.5">
            <span className="text-sm font-bold text-curvis-ink sm:text-[15px]">Foto porsi</span>
            <span className="text-xs font-medium text-[#6e849b]">(opsional)</span>
          </div>

          <label
            className={cn(
              'mt-2 flex min-h-24 cursor-pointer items-center gap-3 rounded-2xl border p-3 focus-within:ring-2 transition-colors',
              photo
                ? 'border-[#b9e6cb] bg-[#f1fbf5]'
                : 'border-dashed border-[#c2d8ec] bg-[#f7fbff] hover:border-[#429be8] hover:bg-[#eff7ff]',
            )}
          >
            {photo ? (
              <img
                src={photo.previewUrl}
                alt="Pratinjau foto porsi ompreng"
                className="h-16 w-20 shrink-0 rounded-xl border border-[#d6efe0] bg-white object-cover"
              />
            ) : (
              <img
                src="/illustrations/dapur-ompreng-tray.svg"
                alt=""
                width={84}
                height={50}
                className="h-12 w-20 shrink-0 object-contain"
              />
            )}

            <div className="min-w-0 flex-1">
              {uploadingPhoto ? (
                <p className="text-sm font-bold text-[#216fc5]">Menyiapkan foto…</p>
              ) : photo ? (
                <>
                  <p className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#147a55]">
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Foto siap · Metadata dihapus</span>
                  </p>
                  <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-bold text-[#216fc5]">
                    <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Ganti foto</span>
                  </p>
                </>
              ) : (
                <>
                  <p className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[#216fc5]">
                    <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Ambil atau unggah foto</span>
                  </p>
                  <p className="mt-0.5 text-xs font-medium text-[#647a91]">
                    Hindari wajah dan identitas siswa.
                  </p>
                </>
              )}
            </div>

            <input
              type="file"
              accept="image/*"
              capture="environment"
              disabled={uploadingPhoto}
              onChange={(e) => void handlePhotoUpload(e)}
              className="sr-only"
            />
          </label>

          {photo && (
            <div className="mt-3 space-y-2.5">
              {rawPhotoFile && (
                <button
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={() => setBlurEditorOpen(true)}
                  className="btn-tactile-secondary min-h-10 px-3.5 text-xs font-bold text-curvis-ink disabled:opacity-50"
                >
                  <Eraser className="h-3.5 w-3.5 text-[#147a55]" aria-hidden="true" />
                  <span>Kuas blur privasi</span>
                </button>
              )}

              <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed font-medium text-[#4a627a]">
                <input
                  type="checkbox"
                  checked={noChildFaceConfirmed}
                  onChange={(e) => setNoChildFaceConfirmed(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#216fc5]"
                />
                <span>
                  Saya memastikan foto hanya menampilkan makanan dan tanpa wajah atau identitas
                  siswa.
                </span>
              </label>
            </div>
          )}

          {blurEditorOpen && rawPhotoFile && (
            <Suspense fallback={null}>
              <PrivacyPhotoBlurEditor
                file={rawPhotoFile}
                open={blurEditorOpen}
                onOpenChange={setBlurEditorOpen}
                onConfirmSanitized={handleBlurConfirm}
              />
            </Suspense>
          )}
        </div>

        {/* Right: Attestation, Derived Status, Submit */}
        <div className="space-y-3.5 lg:pl-6">
          <label className="flex cursor-pointer items-start gap-3 text-sm leading-relaxed font-semibold text-curvis-ink">
            <input
              type="checkbox"
              checked={legalAttested}
              onChange={(e) => setLegalAttested(e.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0 rounded-md border-[#c5d7e8] accent-[#216fc5]"
            />
            <span>Saya sudah memeriksa makanan sesuai prosedur sekolah.</span>
          </label>

          <div
            className={cn(
              'flex items-center gap-2 text-sm font-extrabold',
              derivedDecision === 'PASS'
                ? 'text-[#147a55]'
                : derivedDecision === 'WARN'
                  ? 'text-[#b45309]'
                  : 'text-[#c93636]',
            )}
          >
            {derivedDecision === 'PASS' ? (
              <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
            ) : derivedDecision === 'WARN' ? (
              <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
            ) : (
              <ShieldAlert className="h-5 w-5 shrink-0" aria-hidden="true" />
            )}
            <span>
              {derivedDecision === 'PASS'
                ? 'Lolos dan siap disajikan'
                : derivedDecision === 'WARN'
                  ? 'Catatan deviasi porsi'
                  : 'Tahan dan lapor anomali'}
            </span>
          </div>

          {formError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#f5c8c8] bg-[#fef2f2] p-3 text-xs font-semibold text-[#b91c1c]"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || uploadingPhoto}
            className={cn(
              'min-h-12 w-full px-5 text-sm disabled:opacity-50',
              derivedDecision === 'ANOMALY'
                ? 'inline-flex items-center justify-center gap-2 rounded-2xl border-b-4 border-[#9f1d1d] bg-[#dc2626] font-extrabold text-white shadow-xs transition-all hover:bg-[#c81e1e] active:translate-y-0.5'
                : 'btn-tactile-primary',
            )}
          >
            {derivedDecision === 'ANOMALY' ? (
              <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <ClipboardCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>
              {submitting
                ? 'Menyimpan pemeriksaan…'
                : derivedDecision === 'ANOMALY'
                  ? 'Kirim laporan anomali & tahan lokal'
                  : 'Simpan hasil SajiCheck'}
            </span>
          </button>
        </div>
      </section>
    </form>
  )
}
