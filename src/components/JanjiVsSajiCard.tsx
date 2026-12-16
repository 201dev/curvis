import { useState, type ChangeEvent, type FormEvent } from 'react'
import { useAction, useMutation } from 'convex/react'
import {
  AlertTriangle,
  ChevronDown,
  Camera,
  CheckCircle2,
  Columns2,
  Flag,
  MessageSquareQuote,
  Send,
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
  MINIMAL: { label: 'Porsi kurang', tone: 'caution' },
  MISSING: { label: 'Kosong', tone: 'critical' },
  UPF_SUBSTITUTED: { label: 'Diganti pangan olahan', tone: 'critical' },
}

function portionPhoto(url: string | null | undefined) {
  const isIllustration = url?.startsWith('/demo/menu-') ?? false
  // Frame the tray in the existing illustration without changing the source asset.
  return { src: isIllustration ? `${url}#svgView(viewBox(25,72,590,308))` : url, isIllustration }
}

export function JanjiVsSajiCard({
  card,
  schoolId,
  canSubmitClarification,
  sessionToken,
  onOpenReport,
}: {
  card: JanjiVsSajiBatchCard
  schoolId: string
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
  const verifyUploadedPhoto = useAction(api.media.verifyUploadedPhoto)

  const [selectedSampleIdx, setSelectedSampleIdx] = useState(0)
  const [compareMode, setCompareMode] = useState<'slider' | 'side'>('side')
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

  const activeSample = (schoolId
    ? card.schoolSamples.find((sample) => sample.schoolId === schoolId)
    : card.schoolSamples[selectedSampleIdx]) ?? card.schoolSamples[0] ?? null
  const tierSpec = BGN_BUDGET_TIERS[card.portionTier]
  const reference = portionPhoto(card.referencePhotoUrl)
  const actual = portionPhoto(activeSample?.actualPhotoUrl)
  const referenceAlt = reference.isIllustration ? 'Ilustrasi menu acuan' : `Menu acuan dapur ${card.menuName}`
  const actualAlt = actual.isIllustration ? 'Ilustrasi porsi sekolah' : `Porsi yang diterima ${activeSample?.schoolName ?? 'sekolah'}`
  const pci = activeSample?.pciScore ?? card.avgPciScore
  const portionRows = [
    { label: 'Lauk hewani', planned: card.plannedComponents.animalProtein, status: activeSample?.pciBreakdown.animalProtein },
    { label: 'Lauk nabati', planned: card.plannedComponents.plantProtein, status: activeSample?.pciBreakdown.plantProtein },
    { label: 'Sayur', planned: card.plannedComponents.vegetable, status: activeSample?.pciBreakdown.vegetable },
    { label: 'Makanan pokok', planned: card.plannedComponents.stapleCarb, status: activeSample?.pciBreakdown.staple },
    { label: 'Buah segar', planned: card.plannedComponents.freshFruit, status: activeSample?.pciBreakdown.fruit },
  ]
  const budget = [
    { label: 'Anggaran per porsi', value: card.budgetTotalIdr },
    { label: 'Bahan baku', value: card.rawFoodBudgetIdr },
    { label: 'Operasional (maks.)', value: tierSpec.operationalBudgetIdr },
    { label: 'Fasilitas', value: tierSpec.facilityBudgetIdr },
  ]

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
      toast.success('Foto pendukung siap', { description: 'Metadata foto telah dihapus.' })
    } catch (err) {
      toast.error('Foto gagal diunggah', { description: getConvexErrorMessage(err, 'Pilih ulang foto dan coba lagi.') })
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
      toast.success('Hak jawab dipublikasikan', { description: 'Tanggapan tampil di Papan Transparansi.' })
      setClarifyText('')
      if (clarifyPhoto) URL.revokeObjectURL(clarifyPhoto.previewUrl)
      setClarifyPhoto(null)
      setShowClarifyForm(false)
    } catch (err) {
      toast.error('Hak jawab belum terkirim', { description: getConvexErrorMessage(err, 'Periksa koneksi lalu coba lagi.') })
    } finally {
      setSubmittingClarify(false)
    }
  }

  return (
    <article aria-label={`Perbandingan ${card.batchCode}`} className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.64fr)_minmax(0,1fr)] lg:gap-5">
        <div className="portal-panel p-4 sm:p-6">
          {reference.src && actual.src && compareMode === 'slider' ? (
            <div className="space-y-2">
              <div className="relative aspect-[16/9] overflow-hidden rounded-2xl bg-secondary">
                <img src={reference.src} alt={referenceAlt} className={cn('absolute inset-0 size-full', reference.isIllustration ? 'object-contain' : 'object-cover')} />
                <img src={actual.src} alt={actualAlt} style={{ clipPath: `inset(0 0 0 ${sliderPct}%)` }} className={cn('absolute inset-0 size-full', actual.isIllustration ? 'object-contain' : 'object-cover')} />
                <div aria-hidden="true" style={{ left: `${sliderPct}%` }} className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow" />
                <span className="absolute top-2 left-2 rounded-md bg-white px-2 py-1 text-xs font-bold text-[#1763ac]">Janji · Dapur</span>
                <span className="absolute top-2 right-2 rounded-md bg-white px-2 py-1 text-xs font-bold text-safe">Saji · Sekolah</span>
              </div>
              <input
                type="range" min={5} max={95} value={sliderPct}
                aria-label="Geser pembanding foto Janji dan Saji"
                onChange={(event) => setSliderPct(Number(event.target.value))}
                className="h-11 w-full cursor-ew-resize accent-curvis-blue-deep"
              />
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
              <figure className="rounded-2xl bg-[#e9f4fe] p-2 sm:p-4">
                <figcaption className="mb-2 text-center text-xs font-extrabold text-[#1763ac] sm:text-base">Janji · Dapur</figcaption>
                {reference.src ? (
                  <img src={reference.src} alt={referenceAlt} className={cn('aspect-[4/3] w-full rounded-xl', reference.isIllustration ? 'object-contain' : 'border border-[#a7c7df] object-cover')} />
                ) : (
                  <div className="grid aspect-[4/3] place-content-center rounded-xl border border-[#a7c7df] p-1.5 text-center text-xs text-muted-foreground">
                    Foto acuan belum tersedia
                  </div>
                )}
              </figure>
              <figure className="rounded-2xl bg-[#e8f8f5] p-2 sm:p-4">
                <figcaption className="mb-2 text-center text-xs font-extrabold text-safe sm:text-base">Saji · Sekolah</figcaption>
                {actual.src ? (
                  <img src={actual.src} alt={actualAlt} className={cn('aspect-[4/3] w-full rounded-xl', actual.isIllustration ? 'object-contain' : 'border border-[#a7c7df] object-cover')} />
                ) : (
                  <div className="grid aspect-[4/3] place-content-center rounded-xl border border-[#a7c7df] p-1.5 text-center text-xs text-muted-foreground">
                    Foto porsi belum tersedia
                  </div>
                )}
              </figure>
            </div>
          )}

          <dl className="mt-4 grid grid-cols-3 gap-y-3 text-xs text-muted-foreground sm:grid-cols-[1.23fr_1fr_1fr_0.8fr] sm:items-center sm:gap-3">
            {budget.map(({ label, value }, idx) => (
              <div key={label} className={cn('min-w-0', idx === 0 && 'col-span-3 border-b border-border pb-2 max-sm:flex max-sm:items-center max-sm:justify-between sm:col-span-1 sm:border-r sm:border-b-0 sm:pr-2 sm:pb-0')}>
                <dt className={idx === 0 ? 'max-sm:font-bold max-sm:text-primary' : undefined}>{label}</dt>
                <dd className={cn('font-extrabold tabular-nums', idx === 0 ? 'text-xl text-[#1763ac] sm:mt-1 sm:text-2xl' : 'mt-1 text-sm text-primary sm:text-base')}>
                  {formatIdr(value)}
                </dd>
              </div>
            ))}
          </dl>

          {(reference.isIllustration || actual.isIllustration) && (
            <p className="mt-2 text-xs text-muted-foreground">
              {reference.isIllustration && actual.isIllustration ? 'Ilustrasi menu acuan dan porsi sekolah' : reference.isIllustration ? referenceAlt : actualAlt}
            </p>
          )}

          {reference.src && actual.src && (
            <button
              type="button"
              aria-pressed={compareMode === 'slider'}
              onClick={() => setCompareMode((mode) => mode === 'side' ? 'slider' : 'side')}
              className="mt-1 inline-flex min-h-11 items-center gap-2 rounded-md text-xs font-bold text-[#1763ac] hover:underline"
            >
              {compareMode === 'side' ? <SlidersHorizontal className="size-4" aria-hidden="true" /> : <Columns2 className="size-4" aria-hidden="true" />}
              {compareMode === 'side' ? 'Geser pembanding foto' : 'Tampilkan foto berdampingan'}
            </button>
          )}

          {!schoolId && card.schoolSamples.length > 1 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {card.schoolSamples.map((sample, index) => (
                <button
                  key={sample.precheckId}
                  type="button"
                  aria-pressed={sample.precheckId === activeSample?.precheckId}
                  onClick={() => setSelectedSampleIdx(index)}
                  className={cn('min-h-11 rounded-xl border px-2.5 text-xs font-bold',
                    sample.precheckId === activeSample?.precheckId ? 'portal-choice-active' : 'bg-background hover:bg-secondary')}
                >
                  {sample.schoolName}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="portal-panel p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-extrabold tracking-tight sm:text-xl">Kesesuaian porsi</h2>
            <SemanticBadge tone={pci === null ? 'neutral' : pci >= 85 ? 'safe' : pci >= 70 ? 'caution' : 'critical'}>
              <span className="tabular-nums">{pci === null ? 'PCI menunggu' : `PCI ${pci}/100`}</span>
            </SemanticBadge>
          </div>
          <ul className="mt-3 divide-y divide-border text-sm">
            {portionRows.map(({ label, planned, status }) => {
              const statusMeta = status ? COMPONENT_STATUS_LABEL[status] : null
              return (
                <li key={label} className="flex min-h-13 items-center justify-between gap-3 py-2">
                  <div className="min-w-0">
                    <p className="font-bold text-primary">{planned}</p>
                    <p className="text-xs text-muted-foreground">{label}</p>
                  </div>
                  {statusMeta && (
                    <span className={cn('flex shrink-0 items-center gap-1.5 text-xs font-bold',
                      statusMeta.tone === 'safe' ? 'text-safe' : statusMeta.tone === 'caution' ? 'text-caution' : 'text-critical')}>
                      {statusMeta.tone === 'safe'
                        ? <CheckCircle2 className="size-3.5" aria-hidden="true" />
                        : <AlertTriangle className="size-3.5" aria-hidden="true" />}
                      {statusMeta.label}
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      </div>

      {(card.clarifications.length > 0 || showClarifyForm) && (
        <div className="portal-panel p-4 sm:p-6">
          <h3 className="flex items-center gap-2 text-sm font-extrabold">
            <MessageSquareQuote className="size-5 text-[#216fc5]" aria-hidden="true" />
            Hak jawab SPPG
          </h3>

          {card.clarifications.length > 0 && (
            <ul className="mt-3 space-y-2.5">
              {card.clarifications.map((item) => (
                <li
                  key={item._id}
                  className="text-sm"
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
                <label className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg border border-dashed border-primary/40 bg-card px-3 text-xs font-semibold text-primary hover:bg-secondary">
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
                      {clarifyPhoto.sizeKb} KB · Metadata dihapus
                    </span>
                    <button
                      type="button"
                      aria-label="Hapus foto pendukung"
                      onClick={() => {
                        URL.revokeObjectURL(clarifyPhoto.previewUrl)
                        setClarifyPhoto(null)
                      }}
                      className="grid size-11 place-items-center rounded-xl hover:bg-white/60"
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
      <details className="portal-panel group px-4 sm:px-6">
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 text-sm font-bold [&::-webkit-details-marker]:hidden">
          Detail batch · {card.menuName}
          <ChevronDown className="size-4 shrink-0 group-open:rotate-180" aria-hidden="true" />
        </summary>
        <div className="space-y-3 border-t border-border py-3 text-sm text-muted-foreground">
          <p className="font-semibold text-primary">{card.batchCode} · {card.kitchenName}</p>
          {activeSample && <p>{activeSample.schoolName} · Diperiksa {formatWib(activeSample.checkedAt)}</p>}
          <p>Masak selesai {formatWib(card.cookingFinishedAt)} · {tierSpec.label}</p>
          <div className="flex flex-wrap gap-2">
            <SemanticBadge tone={card.publicStatusTone}>{card.publicStatusLabel}</SemanticBadge>
            <SemanticBadge tone="neutral"><Thermometer className="size-4" aria-hidden="true" /> Keluar {card.dispatchTempC.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} °C</SemanticBadge>
            {card.sampleBankStored && <SemanticBadge tone="safe"><CheckCircle2 className="size-4" aria-hidden="true" /> Bank sampel 2×24 jam</SemanticBadge>}
          </div>
          <p><strong className="text-primary">Alergen</strong> · {card.allergens.join(', ') || 'Tidak ada alergen umum tercatat'}</p>
        </div>
      </details>

      <div className="flex flex-wrap gap-3">
        <TouchButton variant="secondary" onClick={() => onOpenReport(card.kitchenId, activeSample?.schoolId, activeSample?.deliveryId ?? undefined)}>
          <Flag className="size-4" aria-hidden="true" /> Observasi anonim ({card.publicReportsCount})
        </TouchButton>
        {canSubmitClarification && (
          <TouchButton onClick={() => setShowClarifyForm((open) => !open)} aria-expanded={showClarifyForm}>
            <MessageSquareQuote className="size-4" aria-hidden="true" /> {showClarifyForm ? 'Tutup form hak jawab' : 'Tulis hak jawab'}
          </TouchButton>
        )}
      </div>
    </article>
  )
}
