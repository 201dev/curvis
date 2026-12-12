import { useState, type ChangeEvent, type FormEvent } from 'react'
import { useMutation } from 'convex/react'
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Columns2,
  Flag,
  MessageSquareQuote,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Thermometer,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { getConvexErrorMessage } from '@/app/authContext'
import { SemanticBadge, TouchButton, type SemanticTone } from '@/components/ui'
import { BGN_BUDGET_TIERS } from '@/lib/haccp'
import { stripExifAndCompressPhoto } from '@/lib/imagePrivacy'
import type { PciInput } from '@/lib/pci'
import { cn, formatIdr, formatWib } from '@/lib/utils'

export interface PublicSchoolSample {
  precheckId: Id<'schoolPrechecks'>
  deliveryId: Id<'batchDeliveries'> | null
  schoolId: Id<'schools'>
  schoolName: string
  npsn: string
  portionCount: number | null
  pciScore: number
  pciBand: 'COMPLIANT' | 'NEEDS_REVIEW' | 'DEVIATION_FLAG'
  pciBreakdown: PciInput
  decision: 'PASS' | 'WARN' | 'ANOMALY'
  actualPhotoUrl: string | null
  checkedAt: number
  withinTimeWindow: boolean
}

export interface PublicClarificationItem {
  _id: Id<'sppgClarifications'>
  sppgCode: string
  sppgName: string
  responseText: string
  supportingPhotoUrl: string | null
  createdAt: number
}

export interface JanjiVsSajiBatchCard {
  batchId: Id<'foodBatches'>
  batchCode: string
  serviceDate: string
  kitchenId: Id<'sppgKitchens'>
  kitchenCode: string
  kitchenName: string
  kitchenDistrict: string
  kitchenSlhsStatus: string
  menuName: string
  portionTier: 'SMALL_13K' | 'LARGE_15K'
  budgetTotalIdr: number
  rawFoodBudgetIdr: number
  allergens: string[]
  plannedComponents: {
    stapleCarb: string
    animalProtein: string
    plantProtein: string
    vegetable: string
    freshFruit: string
  }
  cookingFinishedAt: number
  expiresAt: number
  dispatchTempC: number
  sampleBankStored: boolean
  publicStatus: string
  publicStatusLabel: string
  publicStatusTone: SemanticTone
  referencePhotoUrl: string | null
  sampleBankPhotoUrl: string | null
  avgPciScore: number | null
  precheckCount: number
  schoolSamples: PublicSchoolSample[]
  clarifications: PublicClarificationItem[]
  publicReportsCount: number
}

const COMPONENT_STATUS_LABEL: Record<string, { label: string; tone: 'safe' | 'caution' | 'critical' }> = {
  FULL: { label: 'Utuh', tone: 'safe' },
  MINIMAL: { label: 'Minim', tone: 'caution' },
  MISSING: { label: 'Kosong', tone: 'critical' },
  UPF_SUBSTITUTED: { label: 'Substitusi UPF (0)', tone: 'critical' },
}

export function JanjiVsSajiCard({
  card,
  canSubmitClarification,
  sessionToken,
  onOpenReport,
}: {
  card: JanjiVsSajiBatchCard
  canSubmitClarification: boolean
  sessionToken: string | null
  onOpenReport: (
    kitchenId: Id<'sppgKitchens'>,
    schoolId?: Id<'schools'>,
    deliveryId?: Id<'batchDeliveries'>,
  ) => void
}) {
  const submitClarification = useMutation(api.transparency.submitSppgClarification)
  const generateUploadUrl = useMutation(api.media.generateUploadUrl)
  const verifyUploadedPhoto = useMutation(api.media.verifyUploadedPhoto)

  const [selectedSampleIdx, setSelectedSampleIdx] = useState(0)
  const [compareMode, setCompareMode] = useState<'slider' | 'side'>('slider')
  const [sliderPct, setSliderPct] = useState(50)
  const [showClarifyForm, setShowClarifyForm] = useState(false)
  const [clarifyText, setClarifyText] = useState('')
  const [clarifyPhoto, setClarifyPhoto] = useState<{
    storageId: Id<'_storage'>
    previewUrl: string
    sizeKb: number
  } | null>(null)
  const [uploadingClarifyPhoto, setUploadingClarifyPhoto] = useState(false)
  const [submittingClarify, setSubmittingClarify] = useState(false)

  const activeSample = card.schoolSamples[selectedSampleIdx] ?? card.schoolSamples[0] ?? null
  const tierSpec = BGN_BUDGET_TIERS[card.portionTier]
  const hasBothPhotos = Boolean(card.referencePhotoUrl && activeSample?.actualPhotoUrl)

  async function handleClarifyPhotoUpload(event: ChangeEvent<HTMLInputElement>) {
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
      toast.success('Foto pendukung Hak Jawab siap diunggah (bebas EXIF).')
    } catch (err) {
      toast.error(getConvexErrorMessage(err, 'Gagal memproses foto pendukung.'))
    } finally {
      setUploadingClarifyPhoto(false)
      event.target.value = ''
    }
  }

  async function handleSubmitClarification(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!sessionToken) return
    setSubmittingClarify(true)
    try {
      await submitClarification({
        sessionToken,
        sppgId: card.kitchenId,
        targetBatchId: card.batchId,
        responseText: clarifyText,
        supportingPhotoId: clarifyPhoto?.storageId,
      })
      toast.success('Hak Jawab resmi SPPG telah dipublikasikan dan dicatat di log audit SHA-256.')
      setClarifyText('')
      if (clarifyPhoto) URL.revokeObjectURL(clarifyPhoto.previewUrl)
      setClarifyPhoto(null)
      setShowClarifyForm(false)
    } catch (err) {
      toast.error(getConvexErrorMessage(err, 'Gagal mengirim Hak Jawab SPPG.'))
    } finally {
      setSubmittingClarify(false)
    }
  }

  return (
    <article className="rounded-2xl border border-border bg-card p-5 sm:p-6">
      {/* Header: Entity, Status, Budget & HACCP Proof */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="tabular-data rounded-md bg-primary px-2.5 py-0.5 font-mono text-xs font-bold text-primary-foreground">
              {card.kitchenCode}
            </span>
            <span className="tabular-data rounded-md border border-border bg-secondary px-2 py-0.5 font-mono text-[11px] font-semibold text-primary">
              {card.batchCode}
            </span>
            <SemanticBadge tone={card.publicStatusTone}>
              <span>{card.publicStatusLabel}</span>
            </SemanticBadge>
          </div>
          <h3 className="text-lg font-bold text-primary">{card.menuName}</h3>
          <p className="text-xs text-muted-foreground">
            {card.kitchenName} · {card.kitchenDistrict} · Masak selesai{' '}
            <span className="tabular-data font-medium text-foreground">
              {formatWib(card.cookingFinishedAt)}
            </span>
          </p>
        </div>

        {/* Official BGN Budget + PCI Pill */}
        <div className="flex flex-wrap items-stretch gap-2">
          <div className="rounded-xl border border-border bg-background px-3.5 py-2 text-right">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              {tierSpec.label}
            </p>
            <p className="tabular-data text-base font-bold text-primary">
              {formatIdr(card.budgetTotalIdr)}
            </p>
            <p className="tabular-data text-[11px] text-safe">
              Bahan baku {formatIdr(card.rawFoodBudgetIdr)} + Ops maks{' '}
              {formatIdr(tierSpec.operationalBudgetIdr)} + Fasilitas{' '}
              {formatIdr(tierSpec.facilityBudgetIdr)}
            </p>
          </div>

          <div
            className={cn(
              'rounded-xl border px-3.5 py-2 text-right',
              card.avgPciScore === null
                ? 'border-border bg-background text-muted-foreground'
                : card.avgPciScore >= 85
                  ? 'border-safe-border bg-safe-bg text-safe'
                  : card.avgPciScore >= 70
                    ? 'border-caution-border bg-caution-bg text-caution'
                    : 'border-critical-border bg-critical-bg text-critical',
            )}
          >
            <p className="text-[10px] font-semibold uppercase tracking-wider">Skor PCI</p>
            <p className="tabular-data text-base font-bold">
              {activeSample
                ? `${activeSample.pciScore}/100`
                : card.avgPciScore !== null
                  ? `${card.avgPciScore}/100`
                  : 'Menunggu'}
            </p>
            <p className="text-[11px]">
              {card.precheckCount > 0 ? `${card.precheckCount} sekolah` : 'Dalam pengiriman'}
            </p>
          </div>
        </div>
      </div>

      {/* Main Split: Visual Comparator + 5 Components & Allergens */}
      <div className="mt-4 grid gap-5 lg:grid-cols-12">
        {/* Visual Photo Comparator (Janji vs Saji) */}
        <div className="space-y-3 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold uppercase tracking-wider text-primary">
              Komparator Visual: Janji Dapur vs. Saji Sekolah
            </p>
            {hasBothPhotos && (
              <div className="inline-flex rounded-lg border border-border bg-secondary p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setCompareMode('slider')}
                  className={cn(
                    'inline-flex min-h-8 items-center gap-1 rounded-md px-2.5 transition',
                    compareMode === 'slider'
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <SlidersHorizontal className="h-3 w-3" />
                  <span>Slider</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCompareMode('side')}
                  className={cn(
                    'inline-flex min-h-8 items-center gap-1 rounded-md px-2.5 transition',
                    compareMode === 'side'
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <Columns2 className="h-3 w-3" />
                  <span>Berdampingan</span>
                </button>
              </div>
            )}
          </div>

          {hasBothPhotos && compareMode === 'slider' ? (
            <div className="space-y-2">
              <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-border bg-secondary">
                {/* Base Layer: Foto Menu Acuan Dapur (Janji) */}
                <img
                  src={card.referencePhotoUrl!}
                  alt={`Menu acuan dapur ${card.menuName}`}
                  className="absolute inset-0 h-full w-full object-cover"
                />
                {/* Overlay Clipped Layer: Foto Porsi Riil Sekolah (Saji) */}
                <img
                  src={activeSample!.actualPhotoUrl!}
                  alt={`Porsi riil diterima di ${activeSample!.schoolName}`}
                  style={{ clipPath: `inset(0 0 0 ${sliderPct}%)` }}
                  className="absolute inset-0 h-full w-full object-cover"
                />
                {/* Vertical divider line */}
                <div
                  aria-hidden="true"
                  style={{ left: `${sliderPct}%` }}
                  className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_0_1px_rgba(15,41,66,0.65)]"
                />
                <span className="absolute left-2.5 top-2.5 rounded-md bg-primary/90 px-2 py-1 text-[11px] font-bold text-white">
                  Janji · Menu Acuan ({formatIdr(card.rawFoodBudgetIdr)})
                </span>
                <span className="absolute right-2.5 top-2.5 rounded-md bg-safe/90 px-2 py-1 text-[11px] font-bold text-white">
                  Saji · {activeSample!.schoolName}
                </span>
              </div>

              <div className="flex items-center gap-3 px-1">
                <span className="text-[11px] font-semibold text-primary">Janji</span>
                <input
                  type="range"
                  min={5}
                  max={95}
                  value={sliderPct}
                  aria-label="Geser pembanding foto Menu Acuan Dapur dan Porsi Riil Sekolah"
                  onChange={(e) => setSliderPct(Number(e.target.value))}
                  className="h-2 flex-1 cursor-ew-resize accent-primary"
                />
                <span className="text-[11px] font-semibold text-safe">Saji</span>
              </div>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <figure className="overflow-hidden rounded-xl border border-border bg-background">
                {card.referencePhotoUrl ? (
                  <img
                    src={card.referencePhotoUrl}
                    alt={`Menu acuan dapur ${card.menuName}`}
                    className="aspect-[4/3] w-full object-cover"
                  />
                ) : (
                  <div className="flex aspect-[4/3] items-center justify-center text-xs text-muted-foreground">
                    Foto acuan tidak tersedia
                  </div>
                )}
                <figcaption className="border-t border-border px-3 py-2 text-xs">
                  <strong className="text-primary">Janji Dapur SPPG</strong>
                  <span className="tabular-data block text-[11px] text-muted-foreground">
                    Pagu bahan baku {formatIdr(card.rawFoodBudgetIdr)} · Suhu{' '}
                    {card.dispatchTempC.toFixed(1)} °C
                  </span>
                </figcaption>
              </figure>

              <figure className="overflow-hidden rounded-xl border border-border bg-background">
                {activeSample?.actualPhotoUrl ? (
                  <img
                    src={activeSample.actualPhotoUrl}
                    alt={`Porsi riil diterima di ${activeSample.schoolName}`}
                    className="aspect-[4/3] w-full object-cover"
                  />
                ) : (
                  <div className="flex aspect-[4/3] flex-col items-center justify-center p-4 text-center text-xs text-muted-foreground">
                    <ShieldCheck className="mb-1.5 h-5 w-5 text-safe" />
                    <span>Menunggu unggahan foto porsi SajiCheck dari sekolah penerima.</span>
                  </div>
                )}
                <figcaption className="border-t border-border px-3 py-2 text-xs">
                  <strong className="text-primary">
                    {activeSample ? `Saji · ${activeSample.schoolName}` : 'Porsi Riil Sekolah'}
                  </strong>
                  <span className="tabular-data block text-[11px] text-muted-foreground">
                    {activeSample
                      ? `PCI ${activeSample.pciScore}/100 · Diperiksa ${formatWib(activeSample.checkedAt)}`
                      : 'Belum ada pemeriksaan diterima'}
                  </span>
                </figcaption>
              </figure>
            </div>
          )}

          {/* School Sample Switcher Pills */}
          {card.schoolSamples.length > 1 && (
            <div className="flex flex-wrap gap-1.5">
              {card.schoolSamples.map((sample, idx) => (
                <button
                  key={sample.precheckId}
                  type="button"
                  onClick={() => setSelectedSampleIdx(idx)}
                  className={cn(
                    'min-h-9 rounded-lg border px-2.5 text-xs font-semibold transition',
                    idx === selectedSampleIdx
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-background text-primary hover:bg-secondary',
                  )}
                >
                  <span>{sample.schoolName}</span>
                  <span className="tabular-data ml-1.5 opacity-90">({sample.pciScore})</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: 5 Isi Piringku Components, HACCP Proof & Allergens */}
        <div className="flex flex-col justify-between space-y-4 lg:col-span-5">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="tabular-data inline-flex items-center gap-1 rounded-md border border-safe-border bg-safe-bg px-2 py-0.5 font-semibold text-safe">
                <Thermometer className="h-3.5 w-3.5" />
                <span>Keluar {card.dispatchTempC.toFixed(1)} °C</span>
              </span>
              {card.sampleBankStored && (
                <span className="inline-flex items-center gap-1 rounded-md border border-safe-border bg-safe-bg px-2 py-0.5 font-semibold text-safe">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Bank Sampel 2×24j</span>
                </span>
              )}
            </div>

            <div className="rounded-xl border border-border bg-background p-3.5">
              <p className="text-xs font-bold text-primary">
                Rincian 5 Komponen Wajib BGN (Isi Piringku)
              </p>
              <ul className="mt-2.5 space-y-2 text-xs">
                {(
                  [
                    {
                      label: 'Lauk Hewani (25)',
                      planned: card.plannedComponents.animalProtein,
                      status: activeSample?.pciBreakdown.animalProtein,
                    },
                    {
                      label: 'Makanan Pokok (15)',
                      planned: card.plannedComponents.stapleCarb,
                      status: activeSample?.pciBreakdown.staple,
                    },
                    {
                      label: 'Sayur (15)',
                      planned: card.plannedComponents.vegetable,
                      status: activeSample?.pciBreakdown.vegetable,
                    },
                    {
                      label: 'Lauk Nabati (10)',
                      planned: card.plannedComponents.plantProtein,
                      status: activeSample?.pciBreakdown.plantProtein,
                    },
                    {
                      label: 'Buah Segar (10)',
                      planned: card.plannedComponents.freshFruit,
                      status: activeSample?.pciBreakdown.fruit,
                    },
                  ] as const
                ).map((item) => {
                  const statusMeta = item.status ? COMPONENT_STATUS_LABEL[item.status] : null
                  return (
                    <li
                      key={item.label}
                      className="flex items-start justify-between gap-2 border-b border-border/70 pb-1.5 last:border-b-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <span className="font-semibold text-primary">{item.label}:</span>{' '}
                        <span className="text-muted-foreground">{item.planned}</span>
                      </div>
                      {statusMeta && (
                        <span
                          className={cn(
                            'shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold',
                            statusMeta.tone === 'safe' && 'bg-safe-bg text-safe',
                            statusMeta.tone === 'caution' && 'bg-caution-bg text-caution',
                            statusMeta.tone === 'critical' && 'bg-critical-bg text-critical',
                          )}
                        >
                          {statusMeta.label}
                        </span>
                      )}
                    </li>
                  )
                })}
              </ul>
            </div>

            {/* Allergens */}
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="font-semibold text-primary">Alergen:</span>
              {card.allergens.length > 0 ? (
                card.allergens.map((allergen) => (
                  <span
                    key={allergen}
                    className="inline-flex items-center gap-1 rounded-md border border-caution-border bg-caution-bg px-2 py-0.5 text-[11px] font-semibold text-caution"
                  >
                    <AlertTriangle className="h-3 w-3" />
                    <span>{allergen}</span>
                  </span>
                ))
              ) : (
                <span className="text-muted-foreground">Tidak ada alergen umum tercatat</span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <TouchButton
              type="button"
              variant="secondary"
              className="flex-1 text-xs"
              onClick={() =>
                onOpenReport(
                  card.kitchenId,
                  activeSample?.schoolId,
                  activeSample?.deliveryId ?? undefined,
                )
              }
            >
              <Flag className="h-3.5 w-3.5" />
              <span>Observasi Anonim ({card.publicReportsCount})</span>
            </TouchButton>

            {canSubmitClarification && (
              <TouchButton
                type="button"
                variant="primary"
                className="flex-1 text-xs"
                onClick={() => setShowClarifyForm((prev) => !prev)}
              >
                <MessageSquareQuote className="h-3.5 w-3.5" />
                <span>{showClarifyForm ? 'Tutup Form' : 'Tulis Hak Jawab'}</span>
              </TouchButton>
            )}
          </div>
        </div>
      </div>

      {/* Side-by-side Right-of-Reply (Hak Jawab Terbuka SPPG) */}
      {(card.clarifications.length > 0 || showClarifyForm) && (
        <div className="mt-5 border-t border-border pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary">
              <MessageSquareQuote className="h-4 w-4 text-safe" />
              <span>Hak Jawab Resmi SPPG ({card.clarifications.length})</span>
            </h4>
            <span className="text-[11px] text-muted-foreground">
              Klarifikasi terbuka bertanda-waktu sejajar temuan layanan
            </span>
          </div>

          {card.clarifications.length > 0 && (
            <ul className="mt-3 space-y-2.5">
              {card.clarifications.map((item) => (
                <li
                  key={item._id}
                  className="rounded-xl border border-safe-border bg-safe-bg/60 p-3.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-primary">
                      {item.sppgCode} · {item.sppgName}
                    </span>
                    <span className="tabular-data text-[11px] text-muted-foreground">
                      {formatWib(item.createdAt)}
                    </span>
                  </div>
                  <p className="mt-1.5 leading-relaxed text-foreground">{item.responseText}</p>
                  {item.supportingPhotoUrl && (
                    <a
                      href={item.supportingPhotoUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-2.5 inline-block overflow-hidden rounded-lg border border-safe-border bg-card"
                    >
                      <img
                        src={item.supportingPhotoUrl}
                        alt={`Foto pendukung klarifikasi ${item.sppgCode}`}
                        className="h-28 w-44 object-cover transition hover:opacity-95"
                        loading="lazy"
                      />
                    </a>
                  )}
                </li>
              ))}
            </ul>
          )}

          {showClarifyForm && canSubmitClarification && (
            <form
              onSubmit={(e) => void handleSubmitClarification(e)}
              className="mt-3 space-y-2.5 rounded-xl border border-border bg-background p-3.5"
            >
              <label
                htmlFor={`clarify-${card.batchId}`}
                className="block text-xs font-bold text-primary"
              >
                Kirim Klarifikasi / Hak Jawab Resmi ({card.kitchenCode})
              </label>
              <textarea
                id={`clarify-${card.batchId}`}
                required
                minLength={15}
                maxLength={1200}
                rows={3}
                value={clarifyText}
                onChange={(e) => setClarifyText(e.target.value)}
                placeholder="Tuliskan penjelasan objektif terkait porsi, bahan pengganti, atau tindak lanjut Bank Sampel (minimal 15 karakter)..."
                className="w-full rounded-xl border border-border bg-card p-3 text-sm"
              />
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-dashed border-primary/40 bg-card px-3 text-xs font-semibold text-primary hover:bg-secondary">
                  <Camera className="h-3.5 w-3.5" />
                  <span>
                    {uploadingClarifyPhoto
                      ? 'Mengompresi WebP...'
                      : clarifyPhoto
                        ? 'Ganti Foto Pendukung'
                        : 'Lampirkan Foto Pendukung (Opsional)'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploadingClarifyPhoto}
                    onChange={(e) => void handleClarifyPhotoUpload(e)}
                    className="sr-only"
                  />
                </label>

                {clarifyPhoto && (
                  <div className="inline-flex items-center gap-2 rounded-lg border border-safe-border bg-safe-bg px-2.5 py-1 text-[11px] text-safe">
                    <img
                      src={clarifyPhoto.previewUrl}
                      alt="Pratinjau foto pendukung"
                      className="h-7 w-7 rounded object-cover"
                    />
                    <span className="tabular-data font-semibold">
                      {clarifyPhoto.sizeKb} KB · Bebas EXIF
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

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-muted-foreground">
                  Tercatat permanen pada jejak audit SHA-256 dan tampil terbuka untuk publik.
                </span>
                <TouchButton
                  type="submit"
                  variant="safe"
                  disabled={
                    submittingClarify || uploadingClarifyPhoto || clarifyText.trim().length < 15
                  }
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{submittingClarify ? 'Memublikasikan...' : 'Publikasikan Hak Jawab'}</span>
                </TouchButton>
              </div>
            </form>
          )}
        </div>
      )}
    </article>
  )
}
