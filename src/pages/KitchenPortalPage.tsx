import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { useAction, useMutation, useQuery } from 'convex/react'
import {
  Building2,
  Camera,
  MessageSquareQuote,
  Printer,
  QrCode,
  Send,
  ShieldBan,
  CookingPot,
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
import { IklChecklistGrid, SlhsStatusBadge } from '@/components/StatusBadge'
import { EmptyState, ModalDrawer, SkeletonCard, TouchButton } from '@/components/ui'
import { stripExifAndCompressPhoto } from '@/lib/imagePrivacy'
import { getEffectiveSlhsStatus } from '@/lib/slhs'
import { formatIdr, formatWib } from '@/lib/utils'

export function KitchenPortalPage() {
  const { isConvexReady, sessionToken, user, isLoadingUser } = useAuth()
  const [view, setView] = useState<'create' | 'cards' | 'profile'>('create')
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
      toast.success('Foto pendukung siap', { description: 'Metadata foto telah dihapus.' })
    } catch (err) {
      toast.error('Foto gagal diunggah', { description: getConvexErrorMessage(err, 'Pilih ulang foto dan coba lagi.') })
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
    setSubmittingClarify(true)
    try {
      await submitClarification({
        sessionToken,
        sppgId: kitchenId,
        targetBatchId: clarifyTarget.batchId,
        responseText: clarifyText,
        supportingPhotoId: clarifyPhoto?.storageId,
      })
      toast.success('Hak jawab dipublikasikan', { description: 'Tanggapan tampil di Papan Transparansi.' })
      setClarifyText('')
      if (clarifyPhoto) URL.revokeObjectURL(clarifyPhoto.previewUrl)
      setClarifyPhoto(null)
      setClarifyTarget(null)
    } catch (err) {
      toast.error('Hak jawab belum terkirim', { description: getConvexErrorMessage(err, 'Periksa koneksi lalu coba lagi.') })
    } finally {
      setSubmittingClarify(false)
    }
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

  return (
    <main className="site-container py-6 sm:py-8">
      <div className="space-y-6">
        {!isConvexReady ? (
          <EmptyState
            title="Layanan data sedang tidak terhubung"
            description="Muat ulang halaman beberapa saat lagi."
          />
        ) : isLoadingUser ? (
          <SkeletonCard lines={3} />
        ) : !gateData ? (
          <SkeletonCard lines={4} />
        ) : (
          (() => {
            const { kitchen, assignedSchools } = gateData
            const effectiveStatus = getEffectiveSlhsStatus(
              kitchen.slhsStatus,
              kitchen.slhsExpiresAt,
              nowMs,
            )
            const isGateBlocked = effectiveStatus !== 'VALID'

            return (
              <>
                {isGateBlocked ? (
                  <section
                    role="alert"
                    aria-live="assertive"
                    className="print-hide rounded-2xl border-2 border-critical bg-critical-bg p-5 sm:p-6"
                  >
                    <div className="flex flex-wrap items-start gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-critical text-white">
                        <ShieldBan className="h-6 w-6" />
                      </div>
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <SlhsStatusBadge
                            status={kitchen.slhsStatus}
                            expiresAt={kitchen.slhsExpiresAt}
                            nowMs={nowMs}
                          />
                        </div>
                        <h1 className="text-xl font-bold text-critical sm:text-2xl">
                          Penerbitan Batch QR Dihentikan Sementara
                        </h1>
                        <p className="text-sm text-foreground">
                          Sesuai <strong>Perbadan BGN No. 4/2026</strong> dan{' '}
                          <strong>SE Kemenkes HK.02.02/C.I/4202/2025</strong>, dapur dengan status
                          SLHS{' '}
                          <strong>
                            {effectiveStatus === 'SUSPENDED'
                              ? 'Ditangguhkan'
                              : effectiveStatus === 'EXPIRED'
                                ? 'Kedaluwarsa'
                                : 'Belum Terverifikasi'}
                          </strong>{' '}
                          tidak diizinkan menerbitkan Batch Passport baru hingga status SLHS kembali
                          terverifikasi <strong className="text-safe">Valid</strong>.
                        </p>
                        <div className="rounded-xl border border-critical-border bg-card p-3.5 text-xs">
                          <p className="font-semibold text-primary">Catatan Pengawas Terakhir:</p>
                          <p className="mt-1 text-foreground">
                            {kitchen.latestSlhsReason ??
                              'Status sertifikat SLHS tidak aktif atau telah melewati masa berlaku.'}
                          </p>
                          {kitchen.latestSlhsUpdatedAt && (
                            <p className="tabular-data mt-1 text-muted-foreground">
                              Diperbarui pada {formatWib(kitchen.latestSlhsUpdatedAt)} · Sertifikat{' '}
                              {kitchen.slhsNumber}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  </section>
                ) : (
                  <div className="print-hide flex items-center justify-between gap-3">
                    <div>
                      <SlhsStatusBadge
                        status={kitchen.slhsStatus}
                        expiresAt={kitchen.slhsExpiresAt}
                        nowMs={nowMs}
                      />
                      <h1 className="portal-title mt-2">{kitchen.name}</h1>
                      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                        Sertifikat <strong>{kitchen.slhsNumber}</strong> berlaku hingga{' '}
                        {formatWib(kitchen.slhsExpiresAt)}.
                      </p>
                    </div>
                    <img
                      src="/illustrations/step-lock-scene.svg"
                      alt=""
                      className="w-[28%] max-w-40 shrink-0 sm:mr-8"
                    />
                  </div>
                )}

                <div className="portal-tabs print-hide" role="group" aria-label="Portal dapur">
                  <button
                    type="button"
                    aria-pressed={view === 'create'}
                    onClick={() => setView('create')}
                  >
                    <CookingPot size={19} /> Buat paspor
                  </button>
                  <button
                    type="button"
                    aria-pressed={view === 'cards'}
                    onClick={() => setView('cards')}
                  >
                    <QrCode size={19} /> Kartu QR
                  </button>
                  <button
                    type="button"
                    aria-pressed={view === 'profile'}
                    onClick={() => setView('profile')}
                  >
                    <Building2 size={19} /> Profil dapur
                  </button>
                </div>

                <div hidden={view !== 'create'}>
                  <BatchPassportForm
                    sessionToken={sessionToken!}
                    kitchenId={kitchen._id}
                    assignedSchools={assignedSchools}
                    isBlocked={isGateBlocked}
                    onCreated={() => {
                      setView('cards')
                      window.scrollTo(0, 0)
                    }}
                  />
                </div>

                {view === 'cards' && (
                  <section className="portal-panel p-4 sm:p-6">
                    <div className="print-hide flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="flex items-center gap-2 text-base font-bold text-primary sm:text-lg">
                          <QrCode className="h-5 w-5" />
                          <span>Paspor pengiriman ({batches?.length ?? 0})</span>
                        </h2>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          Pantau batas waktu distribusi dan cetak kode QR setiap sekolah.
                        </p>
                      </div>
                      {batches && batches.length > 0 && (
                        <button
                          type="button"
                          onClick={() => window.print()}
                          className="btn-tactile-secondary px-4 text-sm"
                        >
                          <Printer className="h-4 w-4" />
                          <span>Cetak Kartu QR</span>
                        </button>
                      )}
                    </div>

                    {!batches ? (
                      <div className="mt-4">
                        <SkeletonCard lines={3} />
                      </div>
                    ) : batches.length === 0 ? (
                      <EmptyState
                        className="mt-4"
                        icon={<QrCode className="h-5 w-5" />}
                        title="Belum ada Batch Passport diterbitkan"
                        description="Buka tab Buat paspor untuk menerbitkan kartu QR sekolah."
                      />
                    ) : (
                      <div className="mt-4 space-y-6">
                        {batches.map((batch) => (
                          <article
                            key={batch._id}
                            className="rounded-2xl border border-border bg-background/60 p-4 sm:p-5"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="tabular-data rounded-md bg-primary px-2.5 py-0.5 font-mono text-xs font-bold text-primary-foreground">
                                    {batch.batchCode}
                                  </span>
                                  <span className="tabular-data rounded-md border border-border bg-card px-2 py-0.5 text-xs font-semibold text-primary">
                                    {batch.portionTier === 'SMALL_13K'
                                      ? 'Porsi Kecil Rp13.000'
                                      : 'Porsi Besar Rp15.000'}
                                  </span>
                                  <span className="tabular-data rounded-md border border-safe-border bg-safe-bg px-2 py-0.5 text-xs font-semibold text-safe">
                                    Suhu {batch.dispatchTempC.toFixed(1).replace('.', ',')} °C
                                  </span>
                                  {batch.sampleBankStored && (
                                    <span className="rounded-md border border-safe-border bg-safe-bg px-2 py-0.5 text-xs font-semibold text-safe">
                                      Bank Sampel 2×24j Tersimpan
                                    </span>
                                  )}
                                </div>
                                <h3 className="mt-2 text-base font-bold text-primary">
                                  {batch.menuName}
                                </h3>
                                <p className="tabular-data mt-1 text-xs text-muted-foreground">
                                  Pagu BGN {formatIdr(batch.budgetTotalIdr)} (Bahan baku{' '}
                                  {formatIdr(batch.rawFoodBudgetIdr)}) · {batch.recipientCount}{' '}
                                  sekolah penerima
                                </p>
                                {batch.allergens.length > 0 && (
                                  <p className="mt-1 text-xs font-medium text-caution">
                                    Alergen: {batch.allergens.join(', ')}
                                  </p>
                                )}
                                <div className="print-hide mt-2.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setClarifyText('')
                                      setClarifyTarget({
                                        batchId: batch._id,
                                        batchCode: batch.batchCode,
                                        menuName: batch.menuName,
                                      })
                                    }}
                                    className="btn-tactile-secondary px-4 text-sm"
                                  >
                                    <MessageSquareQuote className="h-3.5 w-3.5 text-safe" />
                                    <span>Kirim Hak Jawab Publik</span>
                                  </button>
                                </div>
                              </div>

                              <div className="w-full sm:w-80">
                                <HaccpCountdownGauge
                                  cookingFinishedAt={batch.cookingFinishedAt}
                                  expiresAt={batch.expiresAt}
                                  holdingMethod={batch.holdingMethod}
                                  batchStatus={batch.status}
                                />
                              </div>
                            </div>

                            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                              {batch.deliveries.map((delivery) => (
                                <BatchQrCard
                                  key={delivery._id}
                                  qrToken={delivery.qrToken}
                                  schoolName={delivery.schoolName}
                                  npsn={delivery.npsn}
                                  portionCount={delivery.portionCount}
                                  batchCode={batch.batchCode}
                                  menuName={batch.menuName}
                                  budgetTotalIdr={batch.budgetTotalIdr}
                                  cookingFinishedAt={batch.cookingFinishedAt}
                                  expiresAt={batch.expiresAt}
                                  dispatchTempC={batch.dispatchTempC}
                                  allergens={batch.allergens}
                                  deliveryStatus={delivery.deliveryStatus}
                                />
                              ))}
                            </div>
                          </article>
                        ))}
                      </div>
                    )}
                  </section>
                )}
                {view === 'profile' && (
                  <div className="print-hide space-y-5">
                    <section className="portal-panel p-5 sm:p-6">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <h2 className="text-base font-bold text-primary">
                          Inspeksi kesehatan lingkungan ({kitchen.iklScore}/5)
                        </h2>
                        <span className="tabular-data text-xs text-muted-foreground">
                          Kapasitas {kitchen.dailyCapacity} porsi/hari
                        </span>
                      </div>
                      <IklChecklistGrid checklist={kitchen.iklChecklist} />
                    </section>

                    <section className="portal-panel p-5 sm:p-6">
                      <h2 className="flex items-center gap-2 text-base font-bold text-primary">
                        <Building2 className="h-4 w-4" />
                        <span>Sekolah Penerima Terdaftar ({assignedSchools.length})</span>
                      </h2>
                      <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
                        {assignedSchools.map((school) => (
                          <div
                            key={school._id}
                            className="rounded-xl border border-border bg-background p-3.5 text-sm"
                          >
                            <p className="tabular-data text-xs font-semibold text-muted-foreground">
                              NPSN {school.npsn}
                            </p>
                            <p className="mt-1 font-semibold text-primary">{school.name}</p>
                            <p className="tabular-data mt-1.5 text-xs text-muted-foreground">
                              {school.educationTier === 'SMALL_13K'
                                ? 'Porsi Kecil Rp13.000'
                                : 'Porsi Besar Rp15.000'}{' '}
                              · {school.studentCount} siswa
                            </p>
                          </div>
                        ))}
                      </div>
                    </section>
                  </div>
                )}

                <ModalDrawer
                  open={clarifyTarget !== null}
                  onOpenChange={(open) => {
                    if (!open) setClarifyTarget(null)
                  }}
                  title="Kirim Hak Jawab Resmi SPPG"
                  description={
                    clarifyTarget
                      ? `Klarifikasi untuk ${clarifyTarget.batchCode} (${clarifyTarget.menuName}) akan tampil terbuka di Papan Transparansi Publik dan dicatat di audit SHA-256.`
                      : undefined
                  }
                >
                  <form
                    onSubmit={(e) => void handleSubmitClarification(e, kitchen._id)}
                    className="space-y-4"
                  >
                    <div>
                      <label
                        htmlFor="kitchen-clarify-text"
                        className="block text-xs font-bold text-primary"
                      >
                        Penjelasan / Klarifikasi Resmi (minimal 15 karakter) *
                      </label>
                      <textarea
                        id="kitchen-clarify-text"
                        required
                        minLength={15}
                        maxLength={1200}
                        rows={4}
                        value={clarifyText}
                        onChange={(e) => setClarifyText(e.target.value)}
                        placeholder="Tuliskan penjelasan objektif terkait porsi, bahan pengganti, atau tindak lanjut Bank Sampel..."
                        className="mt-1.5 w-full rounded-xl border border-border bg-background p-3 text-sm"
                      />
                    </div>
                    <div>
                      <span className="block text-xs font-bold text-primary">
                        Foto pendukung klarifikasi (opsional)
                      </span>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <label className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-dashed border-primary/40 bg-background px-3.5 text-xs font-semibold text-primary hover:bg-secondary">
                          <Camera className="h-4 w-4" />
                          <span>
                            {uploadingClarifyPhoto
                              ? 'Mengompresi WebP...'
                              : clarifyPhoto
                                ? 'Ganti Foto Pendukung'
                                : 'Unggah Foto Pendukung'}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            disabled={uploadingClarifyPhoto}
                            onChange={(e) => void handleClarifyPhotoChange(e)}
                            className="sr-only"
                          />
                        </label>
                        {clarifyPhoto && (
                          <div className="inline-flex items-center gap-2 rounded-xl border border-safe-border bg-safe-bg px-2.5 py-1 text-xs text-safe">
                            <img
                              src={clarifyPhoto.previewUrl}
                              alt="Pratinjau foto pendukung"
                              className="h-8 w-8 rounded object-cover"
                            />
                            <span className="tabular-data font-semibold">
                              {clarifyPhoto.sizeKb} KB · WebP
                            </span>
                            <button
                              type="button"
                              aria-label="Hapus foto pendukung"
                              onClick={() => {
                                URL.revokeObjectURL(clarifyPhoto.previewUrl)
                                setClarifyPhoto(null)
                              }}
                              className="rounded p-0.5 hover:bg-white/60"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap justify-end gap-2">
                      <TouchButton
                        type="button"
                        variant="secondary"
                        onClick={() => setClarifyTarget(null)}
                      >
                        Batal
                      </TouchButton>
                      <TouchButton
                        type="submit"
                        variant="safe"
                        disabled={
                          submittingClarify ||
                          uploadingClarifyPhoto ||
                          clarifyText.trim().length < 15
                        }
                      >
                        <Send className="h-4 w-4" />
                        <span>
                          {submittingClarify ? 'Memublikasikan...' : 'Publikasikan Hak Jawab'}
                        </span>
                      </TouchButton>
                    </div>
                  </form>
                </ModalDrawer>
              </>
            )
          })()
        )}
      </div>
    </main>
  )
}
