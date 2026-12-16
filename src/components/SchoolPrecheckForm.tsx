import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { useAction, useMutation } from 'convex/react'
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  CloudUpload,
  Eraser,
  ShieldAlert,
  ShieldCheck,
  WifiOff,
  XCircle,
} from 'lucide-react'
import { toast } from 'sonner'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { TouchButton } from '@/components/ui'
import { getConvexErrorMessage, useAuth } from '@/app/authContext'
import { stripExifAndCompressPhoto, type SanitizedPhotoResult } from '@/lib/imagePrivacy'

const PrivacyPhotoBlurEditor = lazy(() =>
  import('@/components/PrivacyPhotoBlurEditor').then((m) => ({
    default: m.PrivacyPhotoBlurEditor,
  })),
)
import {
  enqueueOfflinePrecheck,
  loadOfflinePrecheckQueue,
  removeOfflinePrecheck,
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
import { cn } from '@/lib/utils'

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
    title: '1. Batas Waktu Aman (≤4 Jam / Label SE 16/2026)',
    detail: 'Sesuai jendela konsumsi aman sejak selesai masak.',
  },
  {
    key: 'containerIntactClean',
    title: '2. Integritas & Kebersihan Wadah Ompreng',
    detail: 'Wadah utuh, bersih, bebas bocor, benda asing, dan serangga.',
  },
  {
    key: 'colorNormal',
    title: '3. Warna & Penampilan Normal',
    detail: 'Tidak kusam, tidak berubah warna, dan tidak berjamur.',
  },
  {
    key: 'odorFresh',
    title: '4. Bau / Aroma Segar',
    detail: 'Bebas aroma asam, basi, menyengat, atau tengik.',
  },
  {
    key: 'textureCookedNormal',
    title: '5. Tekstur & Kematangan Normal',
    detail: 'Matang merata, tidak berlendir, dan tidak berbusa.',
  },
  {
    key: 'tasteCheckPassed',
    title: '6. Uji Cicip Guru (Ken-shoku)',
    detail: 'Hanya dilakukan setelah indikator #1–#5 lulus pemeriksaan.',
  },
]

const PROTEIN_OPTIONS: Array<{ value: ProteinLevel; label: string }> = [
  { value: 'FULL', label: 'Utuh (25)' },
  { value: 'MINIMAL', label: 'Minim (12)' },
  { value: 'MISSING', label: 'Kosong (0)' },
  { value: 'UPF_SUBSTITUTED', label: 'UPF (0)' },
]

const TRI_OPTIONS: Array<{ value: TriComponentLevel; label: string }> = [
  { value: 'FULL', label: 'Utuh' },
  { value: 'MINIMAL', label: 'Minim' },
  { value: 'MISSING', label: 'Kosong' },
]

const FRUIT_OPTIONS: Array<{ value: FruitLevel; label: string }> = [
  { value: 'FULL', label: 'Buah Segar (10)' },
  { value: 'MISSING', label: 'Kosong (0)' },
  { value: 'UPF_SUBSTITUTED', label: 'UPF/Kemasan (0)' },
]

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
  kitchenOptions,
  recipientCount,
  isTimeExpired = false,
  isBatchLocked = false,
  onSubmitted,
}: {
  sessionToken: string
  mode: 'PASSPORT' | 'UNILATERAL'
  deliveryId?: Id<'batchDeliveries'>
  kitchenId?: Id<'sppgKitchens'>
  kitchenOptions?: Array<{ _id: Id<'sppgKitchens'>; kitchenCode: string; name: string }>
  recipientCount?: number
  isTimeExpired?: boolean
  isBatchLocked?: boolean
  onSubmitted?: (result: {
    decision: 'PASS' | 'WARN' | 'ANOMALY'
    pciScore: number
    holdStage: 'NONE' | 'LOCAL_HOLD' | 'PRECAUTIONARY_HOLD'
    batchStatus: string | null
  }) => void
}) {
  const generateUploadUrl = useMutation(api.media.generateUploadUrl)
  const verifyUploadedPhoto = useAction(api.media.verifyUploadedPhoto)
  const submitPrecheck = useMutation(api.prechecks.submitPrecheck)
  const loginCosigner = useAction(api.auth.loginSchoolPic)
  const logoutCosigner = useMutation(api.auth.logout)
  const { user } = useAuth()

  const draftKey = `curvis_precheck_draft_v1:${mode}:${deliveryId ?? kitchenId ?? 'unilateral'}`
  const [initialDraft] = useState<DraftPayload | null>(() => loadDraft(draftKey))

  const [selectedKitchenId, setSelectedKitchenId] = useState<Id<'sppgKitchens'> | ''>(
    kitchenId ?? kitchenOptions?.[0]?._id ?? '',
  )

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
  const [cosignedByRole, setCosignedByRole] = useState<'' | CosignerRole>(
    '',
  )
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
    const pending = loadOfflinePrecheckQueue()
    if (pending.length === 0) return

    flushingRef.current = true
    setSyncingQueue(true)
    let syncedCount = 0

    try {
      for (const item of pending) {
        try {
          const res = await submitPrecheck({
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
          })
          const nextQueue = removeOfflinePrecheck(item.id)
          setQueuedItems(nextQueue)
          try {
            window.localStorage.removeItem(item.draftKey)
          } catch {
            // Ignore cleanup failure
          }
          syncedCount += 1
          if (item.deliveryId === deliveryId) {
            onSubmitted?.({
              decision: res.decision,
              pciScore: res.pciScore,
              holdStage: res.holdStage,
              batchStatus: res.batchStatus,
            })
          }
        } catch (err) {
          const msg = getConvexErrorMessage(err, 'Sebagian draf luring belum dapat dikirim.')
          toast.error(msg)
          break
        }
      }

      if (syncedCount > 0) {
        toast.success(`${syncedCount} draf pemeriksaan luring berhasil dikirim otomatis.`)
      }
    } finally {
      flushingRef.current = false
      setSyncingQueue(false)
    }
  }, [deliveryId, onSubmitted, sessionToken, submitPrecheck])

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

  // Persist form draft locally for offline resilience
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

  const allSixPassed = priorFivePassed && effectiveSafety.tasteCheckPassed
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
      // Auto-disable Ken-shoku taste check if any of #1-#5 fails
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
    const uploadUrl = await generateUploadUrl({ sessionToken })
    const res = await fetch(uploadUrl, {
      method: 'POST',
      headers: { 'Content-Type': meta.contentType },
      body: meta.blob,
    })
    if (!res.ok) throw new Error('Gagal mengunggah foto porsi ke server.')
    const data = (await res.json()) as { storageId?: Id<'_storage'> }
    if (!data.storageId) throw new Error('ID penyimpanan foto tidak tersedia.')

    await verifyUploadedPhoto({
      sessionToken,
      storageId: data.storageId,
      clientSha256: meta.sha256Hex,
      exifStripped: meta.exifStripped,
      width: meta.width,
      height: meta.height,
    })

    setPhoto((prev) => {
      if (prev) URL.revokeObjectURL(prev.previewUrl)
      return {
        storageId: data.storageId!,
        previewUrl: URL.createObjectURL(meta.blob),
        meta,
      }
    })
    toast.success(
      `Foto ompreng siap (${Math.round(meta.sizeBytes / 1024)} KB · metadata dihapus).`,
    )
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
      toast.error(msg)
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
        'Konfirmasi bahwa foto hanya menampilkan ompreng tanpa wajah atau identitas siswa (UU PDP).',
      )
      return
    }

    if (!legalAttested) {
      setFormError('Centang pernyataan pemeriksaan beritikad baik sebelum mengirim laporan.')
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
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        queuedAt: Date.now(),
        draftKey,
        mode,
        deliveryId: mode === 'PASSPORT' ? deliveryId : undefined,
        kitchenId:
          mode === 'UNILATERAL' ? ((selectedKitchenId || kitchenId) ?? undefined) : undefined,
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
      toast.info(
        'Laporan disimpan di antrean luring dan akan dikirim otomatis saat koneksi kembali.',
      )
      return
    }

    setSubmitting(true)
    let cosignerSessionToken: string | undefined
    try {
      if (cosignedByRole) {
        if (!user?.schoolId || !cosignerPin) throw new Error('Masukkan PIN pendamping.')
        cosignerSessionToken = (await loginCosigner({ schoolId: user.schoolId, pin: cosignerPin })).sessionToken
      }
      const res = await submitPrecheck({
        sessionToken,
        mode,
        deliveryId: mode === 'PASSPORT' ? deliveryId : undefined,
        kitchenId:
          mode === 'UNILATERAL'
            ? ((selectedKitchenId || kitchenId) as Id<'sppgKitchens'> | undefined)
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
        toast.error(
          'Penundaan Distribusi Sementara aktif untuk seluruh sekolah penerima batch ini.',
        )
      } else if (res.holdStage === 'LOCAL_HOLD') {
        toast.warning(
          'Penahanan lokal tercatat. Amankan 1 ompreng sampel; notifikasi internal dikirim ke sekolah serumpun.',
        )
      } else {
        toast.success(`Pemeriksaan tersimpan (Skor PCI ${res.pciScore}/100).`)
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
      toast.error(msg)
    } finally {
      if (cosignerSessionToken) await logoutCosigner({ sessionToken: cosignerSessionToken }).catch(() => {})
      setCosignerPin('')
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
      {!isOnline && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-caution-border bg-caution-bg p-3.5 text-xs text-caution"
        >
          <WifiOff className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Perangkat sedang luring. Anda tetap dapat menekan kirim — laporan akan masuk ke antrean
            lokal dan terkirim otomatis begitu koneksi kembali.
          </span>
        </div>
      )}

      {queuedItems.length > 0 && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-safe-border bg-safe-bg p-3.5 text-xs text-safe"
        >
          <span className="inline-flex items-center gap-2 font-semibold">
            <CloudUpload className="h-4 w-4 shrink-0" />
            <span>
              {queuedItems.length} laporan pemeriksaan menunggu sinkronisasi luring
              {syncingQueue ? ' (sedang mengirim...)' : '.'}
            </span>
          </span>
          {isOnline && (
            <button
              type="button"
              disabled={syncingQueue}
              onClick={() => void flushOfflineQueue()}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-safe px-3 font-bold text-white hover:opacity-95 disabled:opacity-50"
            >
              <span>{syncingQueue ? 'Menyinkronkan...' : 'Kirim Sekarang'}</span>
            </button>
          )}
        </div>
      )}

      {mode === 'UNILATERAL' && (
        <div className="portal-panel space-y-3 p-4 sm:p-6">
          {kitchenOptions && kitchenOptions.length > 0 && (
            <div>
              <label htmlFor="unilateral-kitchen" className="block text-xs font-bold text-primary">
                Dapur pengirim
              </label>
              <select
                id="unilateral-kitchen"
                value={selectedKitchenId}
                onChange={(e) => setSelectedKitchenId(e.target.value as Id<'sppgKitchens'>)}
                className="mt-1.5 min-h-11 w-full rounded-xl border border-border bg-card px-3 text-sm"
              >
                {kitchenOptions.map((k) => (
                  <option key={k._id} value={k._id}>
                    {k.kitchenCode} · {k.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <label className="flex min-h-11 cursor-pointer items-start gap-2.5 rounded-xl border border-caution-border bg-caution-bg/70 p-3 text-xs text-foreground">
            <input
              type="checkbox"
              checked={noTimeLabel}
              onChange={(e) => handleToggleNoTimeLabel(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-primary"
            />
            <span>
              <strong className="text-caution">Tanpa Label Waktu SE BGN 16/2026:</strong> Centang
              bila wadah ompreng tidak mencantumkan jam selesai masak / batas konsumsi fisik. Sistem
              otomatis menandai ketidaksesuaian batas waktu dan kelengkapan label.
            </span>
          </label>
        </div>
      )}

      {/* Instrumen 1: SajiCheck 15 Detik (Exception-First, Default PASS) */}
      <section className="portal-panel p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-safe">
              01 · SajiCheck
            </p>
            <h3 className="mt-1 text-lg font-extrabold text-primary">
              Keamanan makanan
            </h3>
          </div>
          <span
            className={cn(
              'rounded-full px-3 py-1 text-xs font-bold',
              allSixPassed
                ? 'border border-safe-border bg-safe-bg text-safe'
                : 'border border-critical-border bg-critical-bg text-critical',
            )}
          >
            {allSixPassed ? '6/6 Indikator Aman' : 'Indikasi Anomali Terdeteksi'}
          </span>
        </div>

        <p className="mt-1 text-xs text-muted-foreground">
          Periksa keenam indikator. Ketuk yang tidak sesuai untuk menandai anomali.
        </p>

        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {SAFETY_ITEMS.map((item) => {
            const passed =
              item.key === 'tasteCheckPassed'
                ? priorFivePassed && effectiveSafety.tasteCheckPassed
                : effectiveSafety[item.key]
            const disabled =
              (item.key === 'withinTimeWindow' && effectiveTimeExpired) ||
              (item.key === 'tasteCheckPassed' && !priorFivePassed)

            return (
              <button
                key={item.key}
                type="button"
                role="switch"
                aria-checked={passed}
                disabled={disabled}
                onClick={() => toggleSafetyItem(item.key)}
                className={cn(
                  'flex min-h-14 w-full items-start gap-3 rounded-xl border p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-70',
                  passed
                    ? 'border-safe-border bg-safe-bg/60'
                    : 'border-critical-border bg-critical-bg/80',
                )}
              >
                {passed ? (
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-safe" />
                ) : (
                  <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-critical" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-primary sm:text-sm">{item.title}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{item.detail}</p>
                </div>
                <span
                  className={cn(
                    'shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold',
                    passed ? 'bg-safe text-white' : 'bg-critical text-white',
                  )}
                >
                  {passed ? 'AMAN' : 'ANOMALI'}
                </span>
              </button>
            )
          })}
        </div>

        {/* Anomaly / Clinical Override panel */}
        <div className="mt-4 space-y-3 rounded-xl border border-border bg-background p-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-primary">Jenis Laporan:</span>
            {(['ORGANOLEPTIC', 'SYMPTOMATIC'] as const).map((type) => (
              <button
                key={type}
                type="button"
                aria-pressed={reportType === type}
                onClick={() => setReportType(type)}
                className={cn(
                  'min-h-10 rounded-lg border px-3 text-xs font-semibold transition',
                  reportType === type
                    ? type === 'SYMPTOMATIC'
                      ? 'border-critical bg-critical-bg text-critical'
                      : 'portal-choice-active'
                    : 'border-border bg-card text-muted-foreground',
                )}
              >
                {type === 'ORGANOLEPTIC'
                  ? 'Pemeriksaan Fisik / Organoleptik'
                  : 'Keluhan Gejala Klinis Siswa'}
              </button>
            ))}
          </div>

          {(reportType === 'SYMPTOMATIC' ||
            (derivedDecision === 'ANOMALY' && recipientCount === 1)) && (
            <div className="grid gap-3 rounded-xl border border-critical-border bg-critical-bg/60 p-3 sm:grid-cols-2">
              {reportType === 'SYMPTOMATIC' && (
                <div>
                  <label htmlFor="affected-count" className="block text-xs font-bold text-critical">
                    Jumlah Agregat Siswa Bergejala (Tanpa Nama/NISN) *
                  </label>
                  <input
                    id="affected-count"
                    type="number"
                    min={1}
                    max={5000}
                    value={affectedCount}
                    onChange={(e) => setAffectedCount(e.target.value)}
                    placeholder="Contoh: 2"
                    className="tabular-data mt-1 min-h-11 w-full rounded-xl border border-critical-border bg-card px-3 text-sm font-bold"
                  />
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Sesuai UU PDP, hanya angka agregat yang dicatat — dilarang mengisi identitas anak.
                  </p>
                </div>
              )}
              <div className={reportType === 'SYMPTOMATIC' ? undefined : 'sm:col-span-2'}>
                <label htmlFor="cosign-role" className="block text-xs font-bold text-critical">
                  Verifikasi Ganda (Permenkes No. 2/2013)
                </label>
                <select
                  id="cosign-role"
                  value={cosignedByRole}
                  onChange={(e) => setCosignedByRole(e.target.value as '' | CosignerRole)}
                  className="mt-1 min-h-11 w-full rounded-xl border border-critical-border bg-card px-3 text-sm"
                >
                  <option value="">Belum ada persetujuan ganda</option>
                  <option value="KEPALA_SEKOLAH">Disetujui Kepala Sekolah</option>
                  <option value="PUSKESMAS">Disetujui Petugas Puskesmas</option>
                </select>
                {cosignedByRole && <input type="password" inputMode="numeric" autoComplete="off" value={cosignerPin} onChange={(e) => setCosignerPin(e.target.value)} placeholder="PIN pendamping" aria-label="PIN pendamping" className="mt-2 min-h-11 w-full rounded-xl border border-critical-border bg-card px-3 text-sm" />}
              </div>
            </div>
          )}

          {derivedDecision === 'ANOMALY' && (
            <label className="flex min-h-11 cursor-pointer items-start gap-2.5 text-xs font-medium text-foreground">
              <input
                type="checkbox"
                checked={sampleSecured}
                onChange={(e) => setSampleSecured(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-primary"
              />
              <span>
                1 ompreng sampel telah dipisahkan dan diamankan di sekolah untuk verifikasi
                Dinkes/BPOM.
              </span>
            </label>
          )}
        </div>
      </section>

      {/* Instrumen 2: Portion Compliance Index (PCI 0-100%) */}
      <section className="portal-panel p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-primary">
              02 · Skor PCI
            </p>
            <h3 className="mt-1 text-lg font-extrabold text-primary">
              Kelengkapan lima komponen porsi
            </h3>
          </div>
          <div
            className={cn(
              'tabular-data rounded-xl border px-3 py-1.5 text-right',
              pci.band === 'COMPLIANT'
                ? 'border-safe-border bg-safe-bg text-safe'
                : pci.band === 'NEEDS_REVIEW'
                  ? 'border-caution-border bg-caution-bg text-caution'
                  : 'border-critical-border bg-critical-bg text-critical',
            )}
          >
            <p className="font-mono text-lg font-bold leading-none">{pci.score}/100</p>
            <p className="mt-0.5 text-[10px] font-bold">{pci.label}</p>
          </div>
        </div>

        <div className="mt-4 space-y-3.5">
          <div>
            <p className="text-xs font-bold text-primary">1. Lauk Hewani (Bobot 25)</p>
            <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {PROTEIN_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={pciBreakdown.animalProtein === opt.value}
                  onClick={() => setPciBreakdown((p) => ({ ...p, animalProtein: opt.value }))}
                  className={cn(
                    'min-h-11 rounded-xl border px-2.5 text-xs font-semibold transition',
                    pciBreakdown.animalProtein === opt.value
                      ? 'portal-choice-active'
                      : 'border-border bg-background text-foreground hover:bg-secondary',
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            {(
              [
                { key: 'staple', label: '2. Makanan Pokok (15)' },
                { key: 'vegetable', label: '3. Sayur (15)' },
                { key: 'plantProtein', label: '4. Lauk Nabati (10)' },
              ] as const
            ).map(({ key, label }) => (
              <div key={key}>
                <p className="text-xs font-bold text-primary">{label}</p>
                <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                  {TRI_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={pciBreakdown[key] === opt.value}
                      onClick={() => setPciBreakdown((p) => ({ ...p, [key]: opt.value }))}
                      className={cn(
                        'min-h-11 rounded-xl border px-2 text-xs font-semibold transition',
                        pciBreakdown[key] === opt.value
                          ? 'portal-choice-active'
                          : 'border-border bg-background text-foreground hover:bg-secondary',
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div>
            <p className="text-xs font-bold text-primary">5. Buah Segar Non-UPF (Bobot 10)</p>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              {FRUIT_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={pciBreakdown.fruit === opt.value}
                  onClick={() => setPciBreakdown((p) => ({ ...p, fruit: opt.value }))}
                  className={cn(
                    'min-h-11 rounded-xl border px-2.5 text-xs font-semibold transition',
                    pciBreakdown.fruit === opt.value
                      ? 'portal-choice-active'
                      : 'border-border bg-background text-foreground hover:bg-secondary',
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            <label className="flex min-h-12 cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-background p-3 text-xs font-semibold text-primary">
              <input
                type="checkbox"
                checked={pciBreakdown.menuMatchesPlan}
                onChange={(e) =>
                  setPciBreakdown((p) => ({ ...p, menuMatchesPlan: e.target.checked }))
                }
                className="h-4 w-4 accent-primary"
              />
              <span>Menu riil sesuai rencana Janji vs. Saji (15 poin)</span>
            </label>
            <label className="flex min-h-12 cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-background p-3 text-xs font-semibold text-primary">
              <input
                type="checkbox"
                checked={pciBreakdown.quotaAndLabelComplete}
                onChange={(e) =>
                  setPciBreakdown((p) => ({ ...p, quotaAndLabelComplete: e.target.checked }))
                }
                className="h-4 w-4 accent-primary"
              />
              <span>Kuota porsi &amp; label waktu/alergen lengkap (10 poin)</span>
            </label>
          </div>
        </div>
      </section>

      {/* Foto Bukti Ompreng (WebP <= 300KB, EXIF Strip 100%, Privasi Anak UU PDP) */}
      <section className="portal-panel p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-safe">
              03 · Dokumentasi
            </p>
            <h3 className="mt-1 text-lg font-extrabold text-primary">
              Foto porsi yang diterima (opsional)
            </h3>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full border border-safe-border bg-safe-bg px-2.5 py-1 text-[11px] font-bold text-safe">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Metadata dihapus otomatis</span>
          </span>
        </div>

        <div className="mt-3 rounded-xl border border-caution-border bg-caution-bg p-3 text-xs text-caution">
          <p className="font-bold">Foto hanya makanan di dalam ompreng</p>
          <p className="mt-0.5">
            Hindari wajah, nama pada seragam, atau identitas siswa lainnya. Informasi lokasi dan
            perangkat dihapus sebelum foto diunggah.
          </p>
        </div>

        <label className="mt-3 flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-primary/50 bg-background px-4 text-xs font-semibold text-primary hover:bg-secondary">
          <Camera className="h-4 w-4" />
          <span>
            {uploadingPhoto
              ? 'Menyiapkan foto…'
              : photo
                ? 'Ambil Ulang Foto Ompreng'
                : 'Ambil / Unggah Foto Ompreng'}
          </span>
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
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-safe-border bg-safe-bg p-2.5">
              <img
                src={photo.previewUrl}
                alt="Pratinjau foto porsi ompreng"
                className="h-16 w-16 rounded-lg object-cover"
              />
              <div className="min-w-0 flex-1 text-xs text-safe">
                <p className="font-bold">Foto siap diunggah</p>
                <p className="tabular-data text-[11px]">
                  {Math.round(photo.meta.sizeBytes / 1024)} KB · {photo.meta.width}×
                  {photo.meta.height}px · WebP
                </p>
                <p className="tabular-data truncate font-mono text-[10px] opacity-80">
                  SHA-256: {photo.meta.sha256Hex.slice(0, 24)}…
                </p>
              </div>
              {rawPhotoFile && (
                <button
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={() => setBlurEditorOpen(true)}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-safe-border bg-card px-3 text-xs font-bold text-primary hover:bg-secondary disabled:opacity-50"
                >
                  <Eraser className="h-3.5 w-3.5 text-safe" />
                  <span>Kuas Blur Privasi</span>
                </button>
              )}
            </div>

            <label className="flex min-h-11 cursor-pointer items-start gap-2.5 text-xs font-medium text-foreground">
              <input
                type="checkbox"
                checked={noChildFaceConfirmed}
                onChange={(e) => setNoChildFaceConfirmed(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-primary"
              />
              <span>
                Saya memastikan foto di atas hanya menampilkan ompreng makanan dan tidak memuat
                wajah atau data pribadi siswa.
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
      </section>

      {/* Legal Attestation & Submit */}
      <section className="portal-panel p-4 sm:p-6">
        <label className="flex min-h-11 cursor-pointer items-start gap-2.5 text-xs text-foreground">
          <input
            type="checkbox"
            checked={legalAttested}
            onChange={(e) => setLegalAttested(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-primary"
          />
          <span>
            Laporan pemeriksaan ini diisi secara objektif dan beritikad baik untuk keselamatan
            penerima manfaat MBG sesuai prosedur sekolah.
          </span>
        </label>

        {formError && (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-xl border border-critical-border bg-critical-bg p-3 text-xs font-medium text-critical"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs">
            <span className="text-muted-foreground">Keputusan otomatis: </span>
            <strong
              className={cn(
                derivedDecision === 'PASS'
                  ? 'text-safe'
                  : derivedDecision === 'WARN'
                    ? 'text-caution'
                    : 'text-critical',
              )}
            >
              {derivedDecision === 'PASS'
                ? 'LOLOS & SIAP DISAJIKAN'
                : derivedDecision === 'WARN'
                  ? 'CATATAN DEVIASI PORSI'
                  : 'TAHAN & LAPOR ANOMALI'}
            </strong>
          </div>

          <TouchButton
            type="submit"
            disabled={submitting || uploadingPhoto}
            variant={derivedDecision === 'ANOMALY' ? 'critical' : 'primary'}
            className="w-full sm:w-auto"
          >
            {derivedDecision === 'ANOMALY' ? (
              <ShieldAlert className="h-4 w-4" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
            <span>
              {submitting
                ? 'Menyimpan Pemeriksaan...'
                : derivedDecision === 'ANOMALY'
                  ? 'Kirim Laporan Anomali & Tahan Lokal'
                  : 'Simpan Hasil SajiCheck'}
            </span>
          </TouchButton>
        </div>
      </section>
    </form>
  )
}
