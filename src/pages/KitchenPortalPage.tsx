import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { useAction, useMutation, useQuery } from 'convex/react'
import {
  AlertTriangle,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  CookingPot,
  MessageSquareText,
  Printer,
  QrCode,
  Send,
  ShieldAlert,
  ShieldBan,
  ShieldCheck,
  Thermometer,
  Trash2,
  X,
} from 'lucide-react'
import { Navigate } from 'react-router-dom'
import { toast } from 'sonner'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { getConvexErrorMessage, useAuth } from '@/app/authContext'
import { BatchPassportForm } from '@/components/BatchPassportForm'
import { BatchQrCard } from '@/components/BatchQrCard'
import { HaccpCountdownGauge } from '@/components/HaccpCountdownGauge'
import { EmptyState, ModalDrawer, SkeletonCard } from '@/components/ui'
import { stripExifAndCompressPhoto } from '@/lib/imagePrivacy'
import { getEffectiveSlhsStatus, type IklChecklist } from '@/lib/slhs'
import { cn, formatIdr, formatWib } from '@/lib/utils'

const IKL_DISPLAY_ROWS: Array<{
  key: keyof IklChecklist
  label: string
  iconSrc: string
  tileClass: string
}> = [
  {
    key: 'kitchenHygiene',
    label: 'Kebersihan dapur dan sanitasi',
    iconSrc: '/illustrations/dapur-ikl-sanitasi.svg',
    tileClass: 'bg-[#ebf5ff]',
  },
  {
    key: 'rawCookedSeparation',
    label: 'Pemisahan bahan mentah dan matang',
    iconSrc: '/illustrations/dapur-ikl-pemisahan.svg',
    tileClass: 'bg-[#eef8ef]',
  },
  {
    key: 'tempControlReady',
    label: 'Suhu masak minimal 60 °C',
    iconSrc: '/illustrations/dapur-ikl-suhu.svg',
    tileClass: 'bg-[#fff2ef]',
  },
  {
    key: 'cleanWaterVerified',
    label: 'Verifikasi air bersih',
    iconSrc: '/illustrations/dapur-ikl-air.svg',
    tileClass: 'bg-[#eaf6ff]',
  },
  {
    key: 'handlerCertified',
    label: 'Sertifikasi penjamah pangan',
    iconSrc: '/illustrations/dapur-ikl-penjamah.svg',
    tileClass: 'bg-[#edf9f3]',
  },
]

const dateOnlyFormatter = new Intl.DateTimeFormat('id-ID', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: 'Asia/Jakarta',
})

function splitKitchenTitle(name: string): { prefix: string; accent: string } {
  const match = name.match(/^(SPPG)\s+(.+)$/i)
  if (!match) return { prefix: name, accent: '' }
  return { prefix: match[1] ?? 'SPPG', accent: match[2] ?? '' }
}

export function KitchenPortalPage() {
  const { isConvexReady, sessionToken, user, isLoadingUser } = useAuth()
  const [view, setView] = useState<'create' | 'cards' | 'profile'>('create')
  const [selectedBatchId, setSelectedBatchId] = useState<Id<'foodBatches'> | null>(null)
  const [nowMs, setNowMs] = useState(() => Date.now())

  const submitClarification = useMutation(api.transparency.submitSppgClarification)
  const generateUploadUrl = useMutation(api.media.generateUploadUrl)
  const verifyUploadedPhoto = useAction(api.media.verifyUploadedPhoto)

  const [clarifyTarget, setClarifyTarget] = useState<{
    batchId: Id<'foodBatches'>
    batchCode: string
    menuName: string
  } | null>(null)
  const [clarifyText, setClarifyText] = useState('')
  const [clarifyError, setClarifyError] = useState<string | null>(null)
  const [clarifyPhoto, setClarifyPhoto] = useState<{
    storageId: Id<'_storage'>
    previewUrl: string
    sizeKb: number
  } | null>(null)
  const [uploadingClarifyPhoto, setUploadingClarifyPhoto] = useState(false)
  const [submittingClarify, setSubmittingClarify] = useState(false)

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  async function handleClarifyPhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file || !sessionToken) return
    setClarifyError(null)
    setUploadingClarifyPhoto(true)
    try {
      const meta = await stripExifAndCompressPhoto(file)
      const uploadUrl = await generateUploadUrl({ sessionToken })
      const res = await fetch(uploadUrl, {
        method: 'POST',
        headers: { 'Content-Type': meta.contentType },
        body: meta.blob,
      })
      if (!res.ok) throw new Error('Gagal mengunggah foto pendukung.')
      const data = (await res.json()) as { storageId?: Id<'_storage'> }
      if (!data.storageId) throw new Error('ID foto pendukung tidak ditemukan.')
      await verifyUploadedPhoto({
        sessionToken,
        storageId: data.storageId,
        clientSha256: meta.sha256Hex,
        exifStripped: meta.exifStripped,
        width: meta.width,
        height: meta.height,
      })
      setClarifyPhoto((prev) => {
        if (prev) URL.revokeObjectURL(prev.previewUrl)
        return {
          storageId: data.storageId!,
          previewUrl: URL.createObjectURL(meta.blob),
          sizeKb: Math.round(meta.sizeBytes / 1024),
        }
      })
      toast.success('Foto pendukung siap', {
        description: 'Metadata lokasi dan perangkat telah dihapus otomatis.',
      })
    } catch (err) {
      const msg = getConvexErrorMessage(err, 'Gagal memproses foto pendukung.')
      setClarifyError(msg)
      toast.error('Gagal mengunggah foto', { description: msg })
    } finally {
      setUploadingClarifyPhoto(false)
      event.target.value = ''
    }
  }

  async function handleSubmitClarification(
    event: FormEvent<HTMLFormElement>,
    kitchenId: Id<'sppgKitchens'>,
  ) {
    event.preventDefault()
    if (!sessionToken || !clarifyTarget) return
    const trimmed = clarifyText.trim()
    if (trimmed.length < 15) {
      setClarifyError('Tanggapan resmi minimal 15 karakter agar jelas bagi warga.')
      return
    }
    setClarifyError(null)
    setSubmittingClarify(true)
    try {
      await submitClarification({
        sessionToken,
        sppgId: kitchenId,
        targetBatchId: clarifyTarget.batchId,
        responseText: trimmed,
        supportingPhotoId: clarifyPhoto?.storageId,
      })
      toast.success('Hak jawab dipublikasikan', {
        description: `Tanggapan untuk ${clarifyTarget.batchCode} kini tampil di Papan Transparansi.`,
      })
      setClarifyText('')
      if (clarifyPhoto) URL.revokeObjectURL(clarifyPhoto.previewUrl)
      setClarifyPhoto(null)
      setClarifyTarget(null)
    } catch (err) {
      const msg = getConvexErrorMessage(err, 'Gagal mengirim Hak Jawab SPPG.')
      setClarifyError(msg)
      toast.error('Gagal memublikasikan hak jawab', { description: msg })
    } finally {
      setSubmittingClarify(false)
    }
  }

  function closeClarifyModal() {
    setClarifyTarget(null)
    setClarifyError(null)
  }

  const isOperator = user?.role === 'sppg_operator' && Boolean(sessionToken)

  const gateData = useQuery(
    api.kitchens.getMyKitchenGateStatus,
    isConvexReady && isOperator && sessionToken ? { sessionToken } : 'skip',
  )

  const batches = useQuery(
    api.batches.listMyKitchenBatches,
    isConvexReady && isOperator && sessionToken && gateData
      ? { sessionToken, kitchenId: gateData.kitchen._id }
      : 'skip',
  )

  if (isConvexReady && !isLoadingUser && !isOperator) {
    return <Navigate to="/masuk?tab=sppg" replace />
  }

  if (!isConvexReady) {
    return (
      <main className="public-board py-8">
        <div className="landing-container">
          <EmptyState
            title="Layanan data sedang tidak terhubung"
            description="Muat ulang halaman beberapa saat lagi."
          />
        </div>
      </main>
    )
  }

  if (isLoadingUser || !gateData) {
    return (
      <main className="public-board py-8">
        <div className="landing-container space-y-5">
          <SkeletonCard lines={3} />
          <SkeletonCard lines={5} />
        </div>
      </main>
    )
  }

  const { kitchen, assignedSchools } = gateData
  const effectiveStatus = getEffectiveSlhsStatus(
    kitchen.slhsStatus,
    kitchen.slhsExpiresAt,
    nowMs,
  )
  const isGateBlocked = effectiveStatus !== 'VALID'
  const { prefix: titlePrefix, accent: titleAccent } = splitKitchenTitle(kitchen.name)
  const totalRegisteredStudents = assignedSchools.reduce(
    (sum, school) => sum + school.studentCount,
    0,
  )
  const activeBatch =
    batches && batches.length > 0
      ? (batches.find((b) => b._id === selectedBatchId) ?? batches[0])
      : null

  const slhsBadgeMeta =
    effectiveStatus === 'VALID'
      ? {
          label: 'SLHS valid',
          icon: ShieldCheck,
          className: 'bg-white text-[#147a55] border-[#d3eadc]',
        }
      : effectiveStatus === 'SUSPENDED'
        ? {
            label: 'SLHS ditangguhkan',
            icon: ShieldBan,
            className: 'bg-[#fef2f2] text-[#c93636] border-[#f4cccc]',
          }
        : effectiveStatus === 'EXPIRED'
          ? {
              label: 'SLHS kedaluwarsa',
              icon: ShieldAlert,
              className: 'bg-[#fef2f2] text-[#c93636] border-[#f4cccc]',
            }
          : {
              label: 'SLHS belum terverifikasi',
              icon: AlertTriangle,
              className: 'bg-[#fff7e6] text-[#b45309] border-[#f4dcaa]',
            }
  const SlhsBadgeIcon = slhsBadgeMeta.icon

  return (
    <main className="public-board pb-10 md:pb-8">
      {/* Scenic Sky Hero */}
      <div className="print-hide relative overflow-hidden bg-[#e3f4fe] min-h-[17rem] md:min-h-[18.125rem]">
        <img
          src="/illustrations/dapur-hero-landscape.svg"
          alt=""
          width={1440}
          height={278}
          fetchPriority="high"
          className="pointer-events-none absolute bottom-0 left-[calc(50%-6.5rem)] w-[48rem] max-w-none -translate-x-1/2 select-none md:left-1/2 md:w-[max(100%,86rem)]"
        />
        <div className="landing-container relative pt-6 pb-14 md:pt-10 md:pb-16">
          <span
            className={cn(
              'inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3.5 text-xs font-extrabold shadow-[0_2px_0_rgba(21,41,66,0.05)] md:min-h-9 md:text-sm',
              slhsBadgeMeta.className,
            )}
          >
            <SlhsBadgeIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{slhsBadgeMeta.label}</span>
          </span>

          <h1 className="mt-3 text-[clamp(1.75rem,5.5vw,3.125rem)] leading-[1.1] font-extrabold tracking-[-0.035em] text-curvis-ink">
            {titlePrefix}{' '}
            {titleAccent && <span className="text-[#216fc5]">{titleAccent}</span>}
          </h1>

          <p className="mt-2 max-w-[26rem] text-sm font-medium text-[#4d6680] md:text-base">
            Berlaku hingga {formatWib(kitchen.slhsExpiresAt)}
          </p>
        </div>
      </div>

      {/* Main Content Container */}
      <div className="landing-container relative -mt-8 space-y-6 md:-mt-9">
        {/* Overlapping White Pill Tab Bar */}
        <div
          role="tablist"
          aria-label="Portal dapur SPPG"
          className="print-hide portal-panel grid grid-cols-3 gap-1.5 rounded-[1.25rem] p-1.5"
        >
          {(
            [
              { id: 'create', label: 'Buat paspor', icon: CookingPot },
              { id: 'cards', label: 'Kartu QR', icon: QrCode },
              { id: 'profile', label: 'Profil dapur', icon: Building2 },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = view === id
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setView(id)}
                className={cn(
                  'flex min-h-12 flex-col items-center justify-center gap-1 rounded-[0.875rem] px-2 py-2 text-xs font-extrabold transition-all sm:flex-row sm:gap-2 sm:text-sm',
                  active
                    ? 'bg-[#e8f4ff] text-[#216fc5] shadow-[0_2px_0_#c6e1f7]'
                    : 'text-[#4e647c] hover:bg-[#f5faff] hover:text-curvis-ink',
                )}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </button>
            )
          })}
        </div>

        {/* SLHS Blocked Alert Banner (if suspended / expired / unverified) */}
        {isGateBlocked && (
          <section
            role="alert"
            aria-live="assertive"
            className="print-hide rounded-[1.5rem] border-2 border-[#e56464] bg-[#fef2f2] p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#dc2626] text-white">
                <ShieldBan className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <h2 className="text-lg font-extrabold text-[#b91c1c] sm:text-xl">
                  Penerbitan paspor QR dihentikan sementara
                </h2>
                <p className="text-sm leading-relaxed text-[#4b5563]">
                  Sesuai <strong>Perbadan BGN No. 4/2026</strong> dan{' '}
                  <strong>SE Kemenkes HK.02.02/C.I/4202/2025</strong>, dapur dengan status SLHS{' '}
                  <strong>
                    {effectiveStatus === 'SUSPENDED'
                      ? 'Ditangguhkan'
                      : effectiveStatus === 'EXPIRED'
                        ? 'Kedaluwarsa'
                        : 'Belum terverifikasi'}
                  </strong>{' '}
                  tidak diizinkan menerbitkan paspor batch baru hingga status SLHS kembali
                  terverifikasi <strong className="text-[#147a55]">Valid</strong>.
                </p>
                <div className="rounded-2xl border border-[#f5cccc] bg-white p-3.5 text-xs">
                  <p className="font-bold text-curvis-ink">Catatan pengawas terakhir:</p>
                  <p className="mt-1 text-[#4c6178]">
                    {kitchen.latestSlhsReason ??
                      'Status sertifikat SLHS tidak aktif atau telah melewati masa berlaku.'}
                  </p>
                  {kitchen.latestSlhsUpdatedAt && (
                    <p className="tabular-data mt-1 text-[#6e849b]">
                      Diperbarui pada {formatWib(kitchen.latestSlhsUpdatedAt)} · Sertifikat{' '}
                      {kitchen.slhsNumber}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* TAB 1: BUAT PASPOR */}
        <div hidden={view !== 'create'}>
          <BatchPassportForm
            sessionToken={sessionToken!}
            kitchenId={kitchen._id}
            assignedSchools={assignedSchools}
            isBlocked={isGateBlocked}
            onCreated={() => {
              setSelectedBatchId(null)
              setView('cards')
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
          />
        </div>

        {/* TAB 2: KARTU QR */}
        {view === 'cards' && (
          <div className="space-y-6">
            {!batches ? (
              <SkeletonCard lines={4} />
            ) : batches.length === 0 ? (
              <section className="portal-panel p-6">
                <EmptyState
                  icon={<QrCode className="h-5 w-5" />}
                  title="Belum ada paspor batch diterbitkan"
                  description="Buka tab Buat paspor untuk menyegel batch dan menerbitkan kartu QR sekolah."
                />
              </section>
            ) : (
              activeBatch && (
                <>
                  {/* Batch Selector Pill Strip (only shown when >1 batch exists) */}
                  {batches.length > 1 && (
                    <div className="print-hide flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-[#5c748d]">Pilih batch:</span>
                      {batches.map((b) => {
                        const isSelected = b._id === activeBatch._id
                        return (
                          <button
                            key={b._id}
                            type="button"
                            onClick={() => setSelectedBatchId(b._id)}
                            className={cn(
                              'tabular-data min-h-9 rounded-full border px-3.5 text-xs font-bold transition-colors',
                              isSelected
                                ? 'border-[#429be8] bg-[#eaf5ff] text-[#216fc5]'
                                : 'border-[#d6e4f1] bg-white text-[#526981] hover:border-[#b3d4ef]',
                            )}
                          >
                            {b.batchCode}
                          </button>
                        )
                      })}
                    </div>
                  )}

                  {/* Active Batch Hero Summary Card */}
                  <section className="portal-panel p-5 sm:p-6">
                    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-center">
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                        <div className="flex h-20 w-28 shrink-0 items-center justify-center rounded-2xl bg-[#f3f9fe] p-2">
                          <img
                            src="/illustrations/dapur-ompreng-tray.svg"
                            alt=""
                            width={98}
                            height={58}
                            className="h-full w-full object-contain"
                          />
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="tabular-data text-xs font-semibold text-[#647a91]">
                            <span className="font-mono">{activeBatch.batchCode}</span> ·{' '}
                            {dateOnlyFormatter.format(new Date(activeBatch.cookingFinishedAt))}
                          </p>
                          <h2 className="mt-1 text-xl font-extrabold tracking-tight text-curvis-ink sm:text-2xl">
                            {activeBatch.menuName}
                          </h2>
                          <p className="tabular-data mt-1 text-xs font-medium text-[#5c748d] sm:text-sm">
                            {activeBatch.deliveries
                              .reduce((sum, d) => sum + d.portionCount, 0)
                              .toLocaleString('id-ID')}{' '}
                            {activeBatch.portionTier === 'SMALL_13K' ? 'porsi kecil' : 'porsi besar'}{' '}
                            · {formatIdr(activeBatch.budgetTotalIdr)} per porsi ·{' '}
                            {activeBatch.recipientCount} sekolah
                          </p>

                          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-bold">
                            <span className="tabular-data inline-flex items-center gap-1 text-[#216fc5]">
                              <Thermometer className="h-3.5 w-3.5" aria-hidden="true" />
                              {activeBatch.dispatchTempC.toFixed(1).replace('.', ',')} °C
                            </span>
                            {activeBatch.sampleBankStored && (
                              <span className="inline-flex items-center gap-1 text-[#147a55]">
                                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                Sampel tersimpan
                              </span>
                            )}
                            {activeBatch.allergens.length > 0 && (
                              <span className="inline-flex items-center gap-1 text-[#b45309]">
                                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                                Mengandung {activeBatch.allergens.join(' dan ').toLowerCase()}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <HaccpCountdownGauge
                        cookingFinishedAt={activeBatch.cookingFinishedAt}
                        expiresAt={activeBatch.expiresAt}
                        holdingMethod={activeBatch.holdingMethod}
                        batchStatus={activeBatch.status}
                      />
                    </div>
                  </section>

                  {/* Section Header: Kartu QR sekolah + Hak jawab publik + Cetak semua */}
                  <div className="print-hide flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-lg font-extrabold tracking-tight text-curvis-ink sm:text-xl">
                      Kartu QR sekolah
                    </h3>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setClarifyText('')
                          setClarifyError(null)
                          setClarifyTarget({
                            batchId: activeBatch._id,
                            batchCode: activeBatch.batchCode,
                            menuName: activeBatch.menuName,
                          })
                        }}
                        className="btn-tactile-secondary min-h-11 px-4 text-xs font-bold text-curvis-ink sm:text-sm"
                      >
                        <MessageSquareText
                          className="h-4 w-4 text-[#216fc5]"
                          aria-hidden="true"
                        />
                        <span>Hak jawab publik</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="btn-tactile-secondary min-h-11 px-4 text-xs font-bold text-curvis-ink sm:text-sm"
                      >
                        <Printer className="h-4 w-4 text-[#216fc5]" aria-hidden="true" />
                        <span>Cetak semua</span>
                      </button>
                    </div>
                  </div>

                  {/* 2-Column QR Cards Grid */}
                  <div className="grid gap-5 md:grid-cols-2">
                    {activeBatch.deliveries.map((delivery) => (
                      <BatchQrCard
                        key={delivery._id}
                        qrToken={delivery.qrToken}
                        schoolName={delivery.schoolName}
                        npsn={delivery.npsn}
                        portionCount={delivery.portionCount}
                        batchCode={activeBatch.batchCode}
                        menuName={activeBatch.menuName}
                        budgetTotalIdr={activeBatch.budgetTotalIdr}
                        cookingFinishedAt={activeBatch.cookingFinishedAt}
                        expiresAt={activeBatch.expiresAt}
                        dispatchTempC={activeBatch.dispatchTempC}
                        allergens={activeBatch.allergens}
                        deliveryStatus={delivery.deliveryStatus}
                      />
                    ))}
                  </div>
                </>
              )
            )}
          </div>
        )}

        {/* TAB 3: PROFIL DAPUR */}
        {view === 'profile' && (
          <div className="print-hide space-y-5">
            {/* Top 3-Column Info Card */}
            <section className="portal-panel grid divide-y divide-[#e4eff8] p-2 sm:p-3 md:grid-cols-3 md:divide-x md:divide-y-0">
              <div className="flex items-center gap-4 px-4 py-4">
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#eaf5ff]">
                  <img
                    src="/illustrations/dapur-icon-wilayah.svg"
                    alt=""
                    width={32}
                    height={42}
                    className="h-9 w-9 object-contain"
                  />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#647a91]">Wilayah</p>
                  <p className="mt-0.5 text-sm font-extrabold text-curvis-ink sm:text-base">
                    {kitchen.district}, Kota Semarang
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4 px-4 py-4">
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#fff8e6]">
                  <img
                    src="/illustrations/dapur-icon-slhs.svg"
                    alt=""
                    width={34}
                    height={43}
                    className="h-9 w-9 object-contain"
                  />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#647a91]">Nomor sertifikat SLHS</p>
                  <p className="tabular-data mt-0.5 truncate font-mono text-sm font-extrabold text-curvis-ink sm:text-base">
                    {kitchen.slhsNumber}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4 px-4 py-4">
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#eaf5ff]">
                  <img
                    src="/illustrations/dapur-icon-kapasitas.svg"
                    alt=""
                    width={40}
                    height={33}
                    className="h-9 w-9 object-contain"
                  />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#647a91]">Kapasitas harian</p>
                  <p className="tabular-data mt-0.5 text-sm font-extrabold text-curvis-ink sm:text-base">
                    {kitchen.dailyCapacity.toLocaleString('id-ID')} porsi
                  </p>
                </div>
              </div>
            </section>

            {/* Bottom 2-Column Grid: IKL + Sekolah Penerima */}
            <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
              {/* Inspeksi kesehatan lingkungan */}
              <section className="portal-panel p-5 sm:p-7">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-lg font-extrabold tracking-tight text-curvis-ink">
                    Inspeksi kesehatan lingkungan
                  </h2>
                  <span className="tabular-data inline-flex items-center gap-1.5 rounded-full bg-[#e8f8ef] px-3 py-1.5 text-xs font-extrabold text-[#147a55]">
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    <span>{kitchen.iklScore}/5</span>
                  </span>
                </div>

                <ul className="mt-5 divide-y divide-[#eaf1f8]">
                  {IKL_DISPLAY_ROWS.map((row) => {
                    const passed = kitchen.iklChecklist[row.key]
                    return (
                      <li
                        key={row.key}
                        className="flex items-center justify-between gap-3.5 py-3.5 first:pt-0 last:pb-0"
                      >
                        <div className="flex min-w-0 items-center gap-3.5">
                          <span
                            className={cn(
                              'flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl',
                              row.tileClass,
                            )}
                          >
                            <img
                              src={row.iconSrc}
                              alt=""
                              width={32}
                              height={32}
                              className="h-8 w-8 object-contain"
                            />
                          </span>
                          <span className="text-sm font-bold text-curvis-ink">{row.label}</span>
                        </div>

                        {passed ? (
                          <span
                            aria-label="Memenuhi standar"
                            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#169b6c] text-white"
                          >
                            <Check className="h-3.5 w-3.5 stroke-[3]" aria-hidden="true" />
                          </span>
                        ) : (
                          <span
                            aria-label="Perlu perbaikan"
                            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#dc2626] text-white"
                          >
                            <X className="h-3.5 w-3.5 stroke-[3]" aria-hidden="true" />
                          </span>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </section>

              {/* Sekolah penerima */}
              <section className="portal-panel p-5 sm:p-7">
                <div>
                  <h2 className="text-lg font-extrabold tracking-tight text-curvis-ink">
                    Sekolah penerima
                  </h2>
                  <p className="mt-0.5 text-xs font-semibold text-[#647a91]">
                    {assignedSchools.length} sekolah terdaftar
                  </p>
                </div>

                <ul className="mt-4 divide-y divide-[#eaf1f8]">
                  {assignedSchools.map((school) => (
                    <li
                      key={school._id}
                      className="flex items-center justify-between gap-3 py-4 first:pt-1"
                    >
                      <div className="flex min-w-0 items-center gap-3.5">
                        <img
                          src="/illustrations/dapur-icon-school.svg"
                          alt=""
                          width={56}
                          height={56}
                          className="h-14 w-14 shrink-0 object-contain"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-extrabold text-curvis-ink">
                            {school.name}
                          </p>
                          <p className="tabular-data mt-0.5 text-xs font-medium text-[#647a91]">
                            NPSN {school.npsn}
                          </p>
                          <p className="tabular-data mt-1 text-xs font-bold text-[#216fc5]">
                            {school.educationTier === 'SMALL_13K'
                              ? 'Porsi kecil · Rp13.000'
                              : 'Porsi besar · Rp15.000'}
                          </p>
                        </div>
                      </div>

                      <span className="tabular-data shrink-0 text-sm font-extrabold text-curvis-ink">
                        {school.studentCount.toLocaleString('id-ID')} siswa
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-[#eef7ff] px-4 py-3 text-sm font-extrabold text-[#216fc5]">
                  <span>Total siswa</span>
                  <span className="tabular-data">
                    {totalRegisteredStudents.toLocaleString('id-ID')} siswa
                  </span>
                </div>
              </section>
            </div>
          </div>
        )}

        {/* MODAL: HAK JAWAB SPPG */}
        <ModalDrawer
          open={clarifyTarget !== null}
          onOpenChange={(open) => {
            if (!open) closeClarifyModal()
          }}
          title="Hak jawab SPPG"
          description="Tanggapan dapur akan tampil di Papan Transparansi."
          headerArtSrc="/illustrations/modal-vico-koki.svg"
        >
          <form
            onSubmit={(e) => void handleSubmitClarification(e, kitchen._id)}
            className="space-y-4"
          >
            {clarifyTarget && (
              <div className="flex items-center gap-3.5 rounded-2xl bg-[#eef6fd] p-3.5">
                <img
                  src="/illustrations/dapur-ompreng-tray.svg"
                  alt=""
                  width={84}
                  height={50}
                  className="h-12 w-20 shrink-0 object-contain"
                />
                <div className="min-w-0">
                  <p className="tabular-data truncate font-mono text-xs font-bold text-[#5c748d]">
                    {clarifyTarget.batchCode}
                  </p>
                  <p className="mt-0.5 text-sm font-extrabold text-curvis-ink sm:text-base">
                    {clarifyTarget.menuName}
                  </p>
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="kitchen-clarify-text"
                className="block text-sm font-extrabold text-curvis-ink"
              >
                Tanggapan resmi
              </label>
              <textarea
                id="kitchen-clarify-text"
                required
                minLength={15}
                maxLength={1200}
                rows={4}
                value={clarifyText}
                onChange={(e) => {
                  setClarifyText(e.target.value)
                  if (clarifyError) setClarifyError(null)
                }}
                placeholder="Tuliskan penjelasan objektif terkait porsi, bahan pengganti, atau hasil pemeriksaan sampel..."
                className="mt-2 min-h-[7.25rem] w-full rounded-2xl border-[1.5px] border-[#c5d7e8] bg-white p-3.5 text-sm leading-relaxed text-curvis-ink"
              />
              <div className="mt-1.5 flex items-center justify-between gap-2 text-xs">
                {clarifyError ? (
                  <span role="alert" className="font-semibold text-[#c93636]">
                    {clarifyError}
                  </span>
                ) : (
                  <span className="text-[#6e849b]">Minimal 15 karakter</span>
                )}
                <span className="tabular-data font-semibold text-[#5c748d]">
                  {clarifyText.length.toLocaleString('id-ID')} / 1.200
                </span>
              </div>
            </div>

            <div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-sm font-extrabold text-curvis-ink">Foto pendukung</span>
                <span className="text-xs font-medium text-[#6e849b]">(opsional)</span>
              </div>

              {clarifyPhoto ? (
                <div className="mt-2 flex items-center gap-3.5 rounded-2xl border border-[#b9e6cb] bg-[#f1fbf5] p-3">
                  <img
                    src={clarifyPhoto.previewUrl}
                    alt="Pratinjau foto pendukung"
                    className="h-14 w-[4.75rem] shrink-0 rounded-xl border border-[#d6efe0] bg-white object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#147a55]">
                      <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Foto siap</span>
                    </p>
                    <label className="mt-1.5 inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold text-[#216fc5] hover:underline">
                      <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{uploadingClarifyPhoto ? 'Mengunggah...' : 'Ganti foto'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploadingClarifyPhoto}
                        onChange={(e) => void handleClarifyPhotoChange(e)}
                        className="sr-only"
                      />
                    </label>
                  </div>
                  <button
                    type="button"
                    aria-label="Hapus foto pendukung"
                    onClick={() => {
                      URL.revokeObjectURL(clarifyPhoto.previewUrl)
                      setClarifyPhoto(null)
                    }}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#f5d0d0] bg-white text-[#c93636] transition-colors hover:bg-[#fef2f2]"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <label className="mt-2 flex cursor-pointer items-center gap-4 rounded-2xl border border-dashed border-[#c2d8ec] bg-[#f7fbff] px-4 py-3.5 transition-colors hover:border-[#429be8] hover:bg-[#eff7ff]">
                  <img
                    src="/illustrations/dapur-ompreng-tray.svg"
                    alt=""
                    width={72}
                    height={44}
                    className="h-11 w-[4.5rem] shrink-0 object-contain"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-[#5c748d]">
                      Foto porsi atau bukti pemeriksaan dapur, tanpa wajah.
                    </p>
                    <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-bold text-[#216fc5]">
                      <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {uploadingClarifyPhoto ? 'Memproses & mengunggah...' : 'Pilih atau ambil foto'}
                      </span>
                    </p>
                  </div>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploadingClarifyPhoto}
                    onChange={(e) => void handleClarifyPhotoChange(e)}
                    className="sr-only"
                  />
                </label>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#e8f0f7] pt-4">
              <button
                type="button"
                onClick={closeClarifyModal}
                className="btn-tactile-secondary min-h-12 px-6 text-sm font-bold text-curvis-ink"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submittingClarify || uploadingClarifyPhoto}
                className="btn-tactile-primary min-h-12 px-6 text-sm disabled:opacity-50"
              >
                <Send className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{submittingClarify ? 'Memublikasikan...' : 'Publikasikan'}</span>
              </button>
            </div>
          </form>
        </ModalDrawer>
      </div>
    </main>
  )
}
