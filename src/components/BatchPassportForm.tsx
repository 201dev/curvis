import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { useAction, useMutation } from 'convex/react'
import {
  Camera,
  CheckCircle2,
  KeyRound,
  Lock,
  QrCode,
  ShieldAlert,
  Thermometer,
  Upload,
} from 'lucide-react'
import { toast } from 'sonner'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { getConvexErrorMessage } from '@/app/authContext'
import { TouchButton } from '@/components/ui/TouchButton'
import { BGN_BUDGET_TIERS, HOLDING_WINDOWS, type HoldingMethod, type PortionTier } from '@/lib/haccp'
import { stripExifAndCompressPhoto, type SanitizedPhotoResult } from '@/lib/imagePrivacy'
import { cn, formatCountdown, formatIdr } from '@/lib/utils'

const COMMON_ALLERGENS = [
  'Telur',
  'Ikan',
  'Udang/Kerang',
  'Kacang Tanah',
  'Kedelai',
  'Susu',
  'Gluten',
] as const

interface AssignedSchoolOption {
  _id: Id<'schools'>
  npsn: string
  name: string
  educationTier: PortionTier
  studentCount: number
}

interface UploadedPhotoState {
  storageId: Id<'_storage'>
  previewUrl: string
  meta: SanitizedPhotoResult
}

export function BatchPassportForm({
  sessionToken,
  kitchenId,
  assignedSchools,
  isBlocked,
  onCreated,
}: {
  sessionToken: string
  kitchenId: Id<'sppgKitchens'>
  assignedSchools: AssignedSchoolOption[]
  isBlocked: boolean
  onCreated: () => void
}) {
  const generateUploadUrl = useMutation(api.media.generateUploadUrl)
  const verifyUploadedPhoto = useAction(api.media.verifyUploadedPhoto)
  const issueNonce = useMutation(api.batches.issueBatchNonce)
  const createBatch = useMutation(api.batches.createBatch)

  const [portionTier, setPortionTier] = useState<PortionTier>('LARGE_15K')
  const [menuName, setMenuName] = useState('')
  const [stapleCarb, setStapleCarb] = useState('')
  const [animalProtein, setAnimalProtein] = useState('')
  const [plantProtein, setPlantProtein] = useState('')
  const [vegetable, setVegetable] = useState('')
  const [freshFruit, setFreshFruit] = useState('')
  const [allergens, setAllergens] = useState<string[]>([])
  const [holdingMethod, setHoldingMethod] = useState<HoldingMethod>('AMBIENT')
  const [dispatchTempC, setDispatchTempC] = useState('65.0')
  const [sampleBankStored, setSampleBankStored] = useState(false)

  const [refPhoto, setRefPhoto] = useState<UploadedPhotoState | null>(null)
  const [samplePhoto, setSamplePhoto] = useState<UploadedPhotoState | null>(null)
  const [uploadingRef, setUploadingRef] = useState(false)
  const [uploadingSample, setUploadingSample] = useState(false)

  const [recipientMap, setRecipientMap] = useState<
    Record<string, { selected: boolean; portionCount: number }>
  >({})

  const [issuedNonce, setIssuedNonce] = useState<{ nonce: string; expiresAt: number } | null>(null)
  const [nonceInput, setNonceInput] = useState('')
  const [issuingNonce, setIssuingNonce] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    if (!issuedNonce) return
    const timer = window.setInterval(() => setNowMs(Date.now()), 1_000)
    return () => window.clearInterval(timer)
  }, [issuedNonce])

  const nonceRemainingMs = issuedNonce ? Math.max(0, issuedNonce.expiresAt - nowMs) : 0

  function toggleAllergen(item: string) {
    setAllergens((prev) =>
      prev.includes(item) ? prev.filter((a) => a !== item) : [...prev, item],
    )
  }

  async function uploadSanitizedPhoto(file: File): Promise<UploadedPhotoState> {
    const meta = await stripExifAndCompressPhoto(file)
    const uploadUrl = await generateUploadUrl({ sessionToken })
    const res = await fetch(uploadUrl, {
      method: 'POST',
      headers: { 'Content-Type': meta.contentType },
      body: meta.blob,
    })
    if (!res.ok) {
      throw new Error('Gagal mengunggah foto ke penyimpanan server.')
    }
    const data = (await res.json()) as { storageId?: Id<'_storage'> }
    if (!data.storageId) {
      throw new Error('Server tidak mengembalikan ID berkas foto.')
    }
    await verifyUploadedPhoto({
      sessionToken,
      storageId: data.storageId,
      clientSha256: meta.sha256Hex,
      exifStripped: meta.exifStripped,
      width: meta.width,
      height: meta.height,
    })
    return {
      storageId: data.storageId,
      previewUrl: URL.createObjectURL(meta.blob),
      meta,
    }
  }

  async function handlePhotoChange(
    event: ChangeEvent<HTMLInputElement>,
    target: 'reference' | 'sample',
  ) {
    const file = event.target.files?.[0]
    if (!file) return
    setFormError(null)
    if (target === 'reference') setUploadingRef(true)
    else setUploadingSample(true)

    try {
      const uploaded = await uploadSanitizedPhoto(file)
      if (target === 'reference') {
        setRefPhoto((prev) => {
          if (prev) URL.revokeObjectURL(prev.previewUrl)
          return uploaded
        })
        toast.success(
          `Foto menu acuan siap (${Math.round(uploaded.meta.sizeBytes / 1024)} KB · metadata dihapus).`,
        )
      } else {
        setSamplePhoto((prev) => {
          if (prev) URL.revokeObjectURL(prev.previewUrl)
          return uploaded
        })
        toast.success(
          `Foto Bank Sampel siap (${Math.round(uploaded.meta.sizeBytes / 1024)} KB · metadata dihapus).`,
        )
      }
    } catch (err) {
      const msg = getConvexErrorMessage(err, 'Gagal memproses foto yang diunggah.')
      setFormError(msg)
      toast.error(msg)
    } finally {
      if (target === 'reference') setUploadingRef(false)
      else setUploadingSample(false)
      event.target.value = ''
    }
  }

  async function handleRequestNonce() {
    setFormError(null)
    setIssuingNonce(true)
    try {
      const res = await issueNonce({ sessionToken, kitchenId })
      setIssuedNonce({ nonce: res.nonce, expiresAt: res.expiresAt })
      setNonceInput(res.nonce)
      setNowMs(Date.now())
      toast.success(`Kode sesi 4 digit diterbitkan: ${res.nonce} (berlaku 3 menit).`)
    } catch (err) {
      const msg = getConvexErrorMessage(err, 'Gagal menerbitkan kode nonce sesi.')
      setFormError(msg)
      toast.error(msg)
    } finally {
      setIssuingNonce(false)
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)

    if (isBlocked) {
      setFormError('Dapur dengan status SLHS tidak valid tidak dapat menerbitkan Batch Passport.')
      return
    }
    if (!menuName.trim()) {
      setFormError('Nama menu acuan wajib diisi.')
      return
    }
    if (
      !stapleCarb.trim() ||
      !animalProtein.trim() ||
      !plantProtein.trim() ||
      !vegetable.trim() ||
      !freshFruit.trim()
    ) {
      setFormError('Seluruh 5 komponen menu wajib BGN harus dilengkapi.')
      return
    }

    const parsedTemp = Number(dispatchTempC)
    if (!Number.isFinite(parsedTemp) || parsedTemp < 60) {
      setFormError('Suhu keluar dapur wajib minimal 60°C sesuai standar Permenkes No. 2/2023.')
      return
    }
    if (!refPhoto) {
      setFormError('Foto menu acuan dapur wajib diunggah sebelum menerbitkan Batch Passport.')
      return
    }
    if (!sampleBankStored || !samplePhoto) {
      setFormError(
        'Kewajiban Bank Sampel 2×24 jam (<5°C) dan foto buktinya harus dilengkapi sebelum terbit.',
      )
      return
    }

    const recipients = assignedSchools
      .filter((school) => recipientMap[school._id]?.selected ?? true)
      .map((school) => ({
        schoolId: school._id,
        portionCount: Math.max(1, Math.floor(recipientMap[school._id]?.portionCount ?? school.studentCount)),
      }))

    if (recipients.length === 0) {
      setFormError('Pilih minimal 1 sekolah penerima batch.')
      return
    }

    if (!/^\d{4}$/.test(nonceInput.trim())) {
      setFormError('Masukkan kode sesi 4 digit yang aktif (berlaku 3 menit).')
      return
    }

    setSubmitting(true)
    try {
      const res = await createBatch({
        sessionToken,
        kitchenId,
        nonce: nonceInput.trim(),
        portionTier,
        menuName: menuName.trim(),
        allergens,
        plannedComponents: {
          stapleCarb: stapleCarb.trim(),
          animalProtein: animalProtein.trim(),
          plantProtein: plantProtein.trim(),
          vegetable: vegetable.trim(),
          freshFruit: freshFruit.trim(),
        },
        holdingMethod,
        dispatchTempC: parsedTemp,
        sampleBankStored,
        referencePhotoId: refPhoto.storageId,
        referencePhotoSha256: refPhoto.meta.sha256Hex,
        sampleBankPhotoId: samplePhoto.storageId,
        recipients,
      })

      toast.success(
        `Batch ${res.batchCode} disegel. ${res.deliveries.length} kartu QR sekolah siap dicetak.`,
      )
      setMenuName('')
      setStapleCarb('')
      setAnimalProtein('')
      setPlantProtein('')
      setVegetable('')
      setFreshFruit('')
      setAllergens([])
      setSampleBankStored(false)
      setRefPhoto(null)
      setSamplePhoto(null)
      setIssuedNonce(null)
      setNonceInput('')
      onCreated()
    } catch (err) {
      const msg = getConvexErrorMessage(err, 'Gagal menerbitkan Batch Passport.')
      setFormError(msg)
      toast.error(msg)
    } finally {
      setSubmitting(false)
    }
  }

  const tierSpec = BGN_BUDGET_TIERS[portionTier]

  if (isBlocked) {
    return (
      <section className="print-hide portal-panel p-4 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-primary">
              Penerbitan Batch Passport &amp; QR Pengiriman
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Akses penerbitan batch dikunci otomatis hingga verifikasi SLHS selesai.
            </p>
          </div>
          <button
            type="button"
            disabled
            aria-disabled="true"
            className="inline-flex min-h-12 cursor-not-allowed items-center gap-2 rounded-xl bg-muted px-5 text-sm font-semibold text-muted-foreground"
          >
            <Lock className="h-4 w-4 text-critical" />
            <span>Terbitkan Batch QR (Terkunci)</span>
          </button>
        </div>
      </section>
    )
  }

  return (
    <section className="print-hide portal-panel p-4 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div>
          <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">
            Paspor pangan baru
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Waktu selesai masak tercatat otomatis saat Anda menyegel batch.
          </p>
        </div>
        <div className="flex items-center gap-3 rounded-2xl bg-curvis-sky-end px-4 py-3 text-sm font-semibold">
          Pagu per porsi
          <strong className="tabular-data text-lg">{formatIdr(tierSpec.budgetTotalIdr)}</strong>
        </div>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-6">
        {/* 1. Pagu BGN & Menu */}
        <div className="space-y-4">
          <div>
            <span className="block text-base font-extrabold tracking-tight text-primary">
              1. Porsi dan menu
            </span>
            <div className="mt-2 grid gap-2.5 sm:grid-cols-2">
              {(['SMALL_13K', 'LARGE_15K'] as const).map((tierKey) => {
                const spec = BGN_BUDGET_TIERS[tierKey]
                const active = portionTier === tierKey
                return (
                  <button
                    key={tierKey}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setPortionTier(tierKey)}
                    className={cn(
                      'flex min-h-14 flex-col items-start rounded-xl border p-3.5 text-left transition',
                      active
                        ? 'border-curvis-blue-deep bg-curvis-sky-mid ring-1 ring-curvis-blue-deep'
                        : 'border-border bg-card hover:bg-secondary/60',
                    )}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="text-sm font-bold text-primary">{spec.label}</span>
                      <span className="tabular-data font-mono text-sm font-bold text-safe">
                        {formatIdr(spec.budgetTotalIdr)}
                      </span>
                    </div>
                    <span className="tabular-data mt-1 text-xs text-muted-foreground">
                      Bahan baku {formatIdr(spec.rawFoodBudgetIdr)} · Ops {formatIdr(spec.operationalBudgetIdr)} · Fasilitas {formatIdr(spec.facilityBudgetIdr)}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          <div>
            <label htmlFor="batch-menu-name" className="block text-sm font-semibold text-primary">
              Nama Menu Acuan *
            </label>
            <input
              id="batch-menu-name"
              type="text"
              required
              value={menuName}
              onChange={(e) => setMenuName(e.target.value)}
              placeholder="Contoh: Nasi ayam bakar dan tumis buncis"
              className="mt-1.5 min-h-11 w-full rounded-xl border border-border bg-background px-3.5 text-sm text-foreground"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label htmlFor="comp-carb" className="block text-sm font-semibold text-primary">
                Makanan Pokok *
              </label>
              <input
                id="comp-carb"
                type="text"
                required
                value={stapleCarb}
                onChange={(e) => setStapleCarb(e.target.value)}
                placeholder="Nasi Putih 150g"
                className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-xs"
              />
            </div>
            <div>
              <label htmlFor="comp-animal" className="block text-sm font-semibold text-primary">
                Lauk Hewani *
              </label>
              <input
                id="comp-animal"
                type="text"
                required
                value={animalProtein}
                onChange={(e) => setAnimalProtein(e.target.value)}
                placeholder="Ayam Bakar 75g"
                className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-xs"
              />
            </div>
            <div>
              <label htmlFor="comp-plant" className="block text-sm font-semibold text-primary">
                Lauk Nabati *
              </label>
              <input
                id="comp-plant"
                type="text"
                required
                value={plantProtein}
                onChange={(e) => setPlantProtein(e.target.value)}
                placeholder="Tempe Bacem 45g"
                className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-xs"
              />
            </div>
            <div>
              <label htmlFor="comp-veg" className="block text-sm font-semibold text-primary">
                Sayur *
              </label>
              <input
                id="comp-veg"
                type="text"
                required
                value={vegetable}
                onChange={(e) => setVegetable(e.target.value)}
                placeholder="Tumis Buncis 80g"
                className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-xs"
              />
            </div>
            <div>
              <label htmlFor="comp-fruit" className="block text-sm font-semibold text-primary">
                Buah Segar *
              </label>
              <input
                id="comp-fruit"
                type="text"
                required
                value={freshFruit}
                onChange={(e) => setFreshFruit(e.target.value)}
                placeholder="Pisang Raja 1 buah"
                className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-xs"
              />
            </div>
          </div>

          <div>
            <span className="block text-sm font-semibold text-primary">
              Deklarasi Alergen (Opsional)
            </span>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {COMMON_ALLERGENS.map((item) => {
                const selected = allergens.includes(item)
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => toggleAllergen(item)}
                    aria-pressed={selected}
                    className={cn(
                      'min-h-9 rounded-lg border px-3 text-xs font-semibold transition',
                      selected
                        ? 'border-caution bg-caution-bg text-caution'
                        : 'border-border bg-background text-muted-foreground hover:bg-secondary',
                    )}
                  >
                    {item}
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        {/* 2. Suhu, Penyimpanan, Foto Menu & Bank Sampel */}
        <div className="space-y-4 border-t border-border pt-5">
          <span className="block text-base font-extrabold tracking-tight text-primary">
            2. Suhu, penyimpanan, dan bank sampel
          </span>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="holding-method" className="block text-sm font-semibold text-primary">
                Metode Penyimpanan &amp; Distribusi *
              </label>
              <select
                id="holding-method"
                value={holdingMethod}
                onChange={(e) => setHoldingMethod(e.target.value as HoldingMethod)}
                className="mt-1.5 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm"
              >
                {(['AMBIENT', 'AMBIENT_HOT_32C', 'THERMAL_HOT_HOLD'] as const).map((method) => (
                  <option key={method} value={method}>
                    {HOLDING_WINDOWS[method].label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="dispatch-temp" className="block text-sm font-semibold text-primary">
                Suhu Keluar Dapur (°C, wajib ≥ 60°C) *
              </label>
              <div className="relative mt-1.5">
                <Thermometer className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" />
                <input
                  id="dispatch-temp"
                  type="number"
                  step="0.1"
                  min={0}
                  max={120}
                  required
                  value={dispatchTempC}
                  onChange={(e) => setDispatchTempC(e.target.value)}
                  className="tabular-data min-h-11 w-full rounded-xl border border-border bg-background pl-9 pr-3 text-sm"
                />
              </div>
              {Number(dispatchTempC) < 60 && (
                <p className="mt-1 text-xs font-semibold text-critical">
                  Suhu di bawah 60°C melanggar batas aman Permenkes No. 2/2023.
                </p>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-border bg-background p-4">
              <p className="text-xs font-bold text-primary">Foto Menu Acuan Dapur *</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Ambil foto menu lengkap dari atas, tanpa wajah atau identitas pribadi.
              </p>
              <label className="mt-3 flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-primary/50 bg-card px-3 text-xs font-semibold text-primary hover:bg-secondary">
                {uploadingRef ? (
                  <span>Memproses &amp; mengunggah...</span>
                ) : (
                  <>
                    <Camera className="h-4 w-4" />
                    <span>{refPhoto ? 'Ganti Foto Menu Acuan' : 'Pilih / Ambil Foto Menu'}</span>
                  </>
                )}
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  disabled={uploadingRef}
                  onChange={(e) => void handlePhotoChange(e, 'reference')}
                  className="sr-only"
                />
              </label>
              {refPhoto && (
                <div className="mt-3 flex items-center gap-3 rounded-lg border border-safe-border bg-safe-bg p-2">
                  <img
                    src={refPhoto.previewUrl}
                    alt="Pratinjau menu acuan"
                    className="h-14 w-14 rounded-md object-cover"
                  />
                  <div className="min-w-0 flex-1 text-[11px] text-safe">
                    <p className="font-bold">Foto siap · Metadata dihapus</p>
                    <p className="tabular-data">
                      {Math.round(refPhoto.meta.sizeBytes / 1024)} KB · {refPhoto.meta.width}×
                      {refPhoto.meta.height}px
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-border bg-background p-4">
              <p className="text-xs font-bold text-primary">Foto Bank Sampel 2×24 Jam (&lt;5°C) *</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Wajib menyimpan 1 porsi sampel berlabel dalam chiller &lt;5°C selama 2×24 jam.
              </p>
              <label className="mt-3 flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-primary/50 bg-card px-3 text-xs font-semibold text-primary hover:bg-secondary">
                {uploadingSample ? (
                  <span>Memproses &amp; mengunggah...</span>
                ) : (
                  <>
                    <Upload className="h-4 w-4" />
                    <span>
                      {samplePhoto ? 'Ganti Foto Bank Sampel' : 'Unggah Foto Bank Sampel'}
                    </span>
                  </>
                )}
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  disabled={uploadingSample}
                  onChange={(e) => void handlePhotoChange(e, 'sample')}
                  className="sr-only"
                />
              </label>
              {samplePhoto && (
                <div className="mt-3 flex items-center gap-3 rounded-lg border border-safe-border bg-safe-bg p-2">
                  <img
                    src={samplePhoto.previewUrl}
                    alt="Pratinjau Bank Sampel"
                    className="h-14 w-14 rounded-md object-cover"
                  />
                  <div className="min-w-0 flex-1 text-[11px] text-safe">
                    <p className="font-bold">Bukti Bank Sampel Siap</p>
                    <p className="tabular-data">
                      {Math.round(samplePhoto.meta.sizeBytes / 1024)} KB · WebP
                    </p>
                  </div>
                </div>
              )}
              <label className="mt-3 flex cursor-pointer items-start gap-2.5 text-xs font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={sampleBankStored}
                  onChange={(e) => setSampleBankStored(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-border accent-primary"
                />
                <span>
                  Saya menyatakan 1 porsi Bank Sampel 2×24 jam telah disimpan pada suhu &lt;5°C.
                </span>
              </label>
            </div>
          </div>
        </div>

        {/* 3. Sekolah Penerima & Nonce 4 Digit */}
        <div className="space-y-4 border-t border-border pt-5">
          <span className="block text-base font-extrabold tracking-tight text-primary">
            3. Sekolah penerima dan kode sesi
          </span>

          <div className="grid gap-2.5 sm:grid-cols-3">
            {assignedSchools.map((school) => {
              const entry = recipientMap[school._id] ?? {
                selected: true,
                portionCount: school.studentCount,
              }
              return (
                <div
                  key={school._id}
                  className={cn(
                    'rounded-xl border p-3 text-xs transition',
                    entry.selected
                      ? 'border-primary/60 bg-background'
                      : 'border-border bg-muted/50 opacity-75',
                  )}
                >
                  <label className="flex cursor-pointer items-start gap-2">
                    <input
                      type="checkbox"
                      checked={entry.selected}
                      onChange={(e) =>
                        setRecipientMap((prev) => ({
                          ...prev,
                          [school._id]: { ...entry, selected: e.target.checked },
                        }))
                      }
                      className="mt-0.5 h-4 w-4 rounded accent-primary"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-primary">{school.name}</p>
                      <p className="tabular-data text-[11px] text-muted-foreground">
                        NPSN {school.npsn}
                      </p>
                    </div>
                  </label>
                  {entry.selected && (
                    <div className="mt-2 flex items-center justify-between gap-2 border-t border-border pt-2">
                      <span className="text-[11px] text-muted-foreground">Jumlah porsi:</span>
                      <input
                        type="number"
                        min={1}
                        max={5000}
                        value={entry.portionCount}
                        onChange={(e) =>
                          setRecipientMap((prev) => ({
                            ...prev,
                            [school._id]: {
                              ...entry,
                              portionCount: Number(e.target.value) || 1,
                            },
                          }))
                        }
                        className="tabular-data min-h-9 w-20 rounded-lg border border-border bg-card px-2 text-right font-mono text-xs font-bold"
                      />
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background p-4">
            <div className="space-y-1">
              <p className="text-xs font-bold text-primary">
                Kode sesi dapur
              </p>
              <p className="text-[11px] text-muted-foreground">
                Minta kode saat siap menyegel batch. Kode berlaku selama 3 menit.
              </p>
              {issuedNonce && (
                <p className="tabular-data text-xs font-semibold text-safe">
                  Kode aktif: <span className="font-mono text-sm">{issuedNonce.nonce}</span> · Sisa{' '}
                  {formatCountdown(nonceRemainingMs)}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={issuingNonce}
                onClick={() => void handleRequestNonce()}
                className="btn-tactile-secondary px-4 text-sm disabled:opacity-50"
              >
                <KeyRound className="h-4 w-4" />
                <span>{issuingNonce ? 'Membuat...' : 'Minta kode'}</span>
              </button>
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={nonceInput}
                onChange={(e) => setNonceInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="4 digit"
                aria-label="Masukkan kode sesi 4 digit"
                className="tabular-data min-h-11 w-24 rounded-xl border border-border bg-card px-3 text-center font-mono text-sm font-bold tracking-widest"
              />
            </div>
          </div>
        </div>

        {formError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-critical-border bg-critical-bg p-3.5 text-sm text-critical"
          >
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <CheckCircle2 className="h-4 w-4 text-safe" />
            <span>Periksa kembali jumlah porsi dan sekolah tujuan sebelum menyegel.</span>
          </div>
          <TouchButton type="submit" disabled={submitting || uploadingRef || uploadingSample} className="w-full sm:w-auto">
            <QrCode className="h-4 w-4" />
            <span>{submitting ? 'Menyegel Batch...' : 'Segel Batch & Terbitkan QR'}</span>
          </TouchButton>
        </div>
      </form>
    </section>
  )
}
