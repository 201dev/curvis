import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { useAction, useMutation } from 'convex/react'
import {
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  KeyRound,
  Lock,
  QrCode,
  School,
  ShieldAlert,
  Thermometer,
} from 'lucide-react'
import { toast } from 'sonner'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { getConvexErrorMessage } from '@/app/authContext'
import { BGN_BUDGET_TIERS, type HoldingMethod, type PortionTier } from '@/lib/haccp'
import { stripExifAndCompressPhoto, type SanitizedPhotoResult } from '@/lib/imagePrivacy'
import { cn, formatCountdown, formatIdr } from '@/lib/utils'

const COMMON_ALLERGENS = [
  'Telur',
  'Ikan',
  'Susu',
  'Gluten',
  'Udang/kerang',
  'Kacang tanah',
  'Kedelai',
] as const

const STORAGE_METHOD_OPTIONS: Array<{
  value: HoldingMethod
  title: string
  subtitle: string
}> = [
  {
    value: 'AMBIENT',
    title: 'Suhu ruang',
    subtitle: 'Maksimal 4 jam',
  },
  {
    value: 'AMBIENT_HOT_32C',
    title: 'Suhu lingkungan di atas 32 °C',
    subtitle: 'Maksimal 1 jam',
  },
  {
    value: 'THERMAL_HOT_HOLD',
    title: 'Wadah termal aktif minimal 60 °C',
    subtitle: 'Maksimal 6 jam',
  },
]

const PORTION_TIER_META: Record<
  PortionTier,
  {
    title: string
    caption: string
    illustration: string
  }
> = {
  SMALL_13K: {
    title: 'Porsi kecil',
    caption: 'PAUD, TK, dan SD kelas 1–3',
    illustration: '/illustrations/dapur-bowl-small.svg',
  },
  LARGE_15K: {
    title: 'Porsi besar',
    caption: 'SD kelas 4–6, SMP, SMA, dan ibu hamil',
    illustration: '/illustrations/dapur-bowl-large.svg',
  },
}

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

function StepHeading({ step, title }: { step: number; title: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#e4f2fe] text-sm font-extrabold text-[#216fc5] tabular-data">
        {step}
      </span>
      <h2 className="text-lg font-extrabold tracking-tight text-curvis-ink">{title}</h2>
    </div>
  )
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
  const [storageMenuOpen, setStorageMenuOpen] = useState(false)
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

  const storageDropdownRef = useRef<HTMLDivElement | null>(null)
  const nonceInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (!issuedNonce) return
    const timer = window.setInterval(() => setNowMs(Date.now()), 1_000)
    return () => window.clearInterval(timer)
  }, [issuedNonce])

  useEffect(() => {
    if (!storageMenuOpen) return
    function handleOutsideClick(event: MouseEvent) {
      if (
        storageDropdownRef.current &&
        !storageDropdownRef.current.contains(event.target as Node)
      ) {
        setStorageMenuOpen(false)
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setStorageMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutsideClick)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [storageMenuOpen])

  const nonceRemainingMs = issuedNonce ? Math.max(0, issuedNonce.expiresAt - nowMs) : 0
  const nonceCountdownShort = formatCountdown(nonceRemainingMs).slice(3)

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
      const sizeKb = Math.round(uploaded.meta.sizeBytes / 1024)
      if (target === 'reference') {
        setRefPhoto((prev) => {
          if (prev) URL.revokeObjectURL(prev.previewUrl)
          return uploaded
        })
        toast.success('Foto menu siap', {
          description: `${sizeKb} KB · Metadata lokasi dihapus.`,
        })
      } else {
        setSamplePhoto((prev) => {
          if (prev) URL.revokeObjectURL(prev.previewUrl)
          return uploaded
        })
        toast.success('Foto bank sampel siap', {
          description: `${sizeKb} KB · Metadata lokasi dihapus.`,
        })
      }
    } catch (err) {
      const msg = getConvexErrorMessage(err, 'Gagal memproses foto yang diunggah.')
      setFormError(msg)
      toast.error('Gagal mengunggah foto', { description: msg })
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
      toast.success('Kode sesi siap digunakan', {
        description: `Kode ${res.nonce} berlaku selama 3 menit.`,
      })
    } catch (err) {
      const msg = getConvexErrorMessage(err, 'Gagal menerbitkan kode sesi dapur.')
      setFormError(msg)
      toast.error('Kode sesi gagal dibuat', { description: msg })
    } finally {
      setIssuingNonce(false)
    }
  }

  const selectedRecipients = assignedSchools
    .filter((school) => recipientMap[school._id]?.selected ?? true)
    .map((school) => ({
      schoolId: school._id,
      portionCount: Math.max(
        1,
        Math.floor(recipientMap[school._id]?.portionCount ?? school.studentCount),
      ),
    }))

  const totalSelectedPortions = selectedRecipients.reduce(
    (sum, item) => sum + item.portionCount,
    0,
  )

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)

    if (isBlocked) {
      setFormError('Dapur dengan status SLHS tidak valid tidak dapat menerbitkan paspor batch.')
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
      setFormError('Suhu keluar dapur wajib minimal 60 °C sesuai standar Permenkes No. 2/2023.')
      return
    }
    if (!refPhoto) {
      setFormError('Foto menu acuan dapur wajib diunggah sebelum menyegel batch.')
      return
    }
    if (!sampleBankStored || !samplePhoto) {
      setFormError(
        'Kewajiban bank sampel 2×24 jam (<5 °C) dan foto buktinya harus dilengkapi sebelum terbit.',
      )
      return
    }
    if (selectedRecipients.length === 0) {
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
        recipients: selectedRecipients,
      })

      toast.success('Batch berhasil disegel', {
        description: `${res.batchCode} · ${res.deliveries.length} kartu QR sekolah siap dicetak.`,
      })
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
      const msg = getConvexErrorMessage(err, 'Gagal menerbitkan paspor batch.')
      setFormError(msg)
      toast.error('Gagal menyegel batch', { description: msg })
    } finally {
      setSubmitting(false)
    }
  }

  const tierSpec = BGN_BUDGET_TIERS[portionTier]
  const activeStorageOption =
    STORAGE_METHOD_OPTIONS.find((opt) => opt.value === holdingMethod) ?? STORAGE_METHOD_OPTIONS[0]
  const nonceDigits = [0, 1, 2, 3].map((idx) => nonceInput[idx] ?? '')

  if (isBlocked) {
    return (
      <section className="print-hide portal-panel p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-extrabold text-curvis-ink">
              Penerbitan paspor batch &amp; kartu QR
            </h2>
            <p className="mt-1 text-sm text-[#566d85]">
              Akses penerbitan batch dikunci otomatis hingga verifikasi SLHS selesai.
            </p>
          </div>
          <button
            type="button"
            disabled
            aria-disabled="true"
            className="inline-flex min-h-12 cursor-not-allowed items-center gap-2 rounded-2xl bg-[#eef3f8] px-5 text-sm font-bold text-[#6f8398]"
          >
            <Lock className="h-4 w-4 text-critical" aria-hidden="true" />
            <span>Segel batch terkunci</span>
          </button>
        </div>
      </section>
    )
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="print-hide space-y-5">
      {formError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-[#f5c8c8] bg-[#fef2f2] px-4 py-3.5 text-sm font-medium text-[#b91c1c]"
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{formError}</span>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.38fr)_minmax(0,1fr)] lg:items-start">
        {/* Left Column: 1. Porsi dan menu + 3. Sekolah penerima */}
        <div className="space-y-5">
          <section className="portal-panel p-5 sm:p-7">
            <StepHeading step={1} title="Porsi dan menu" />

            {/* Tier Cards */}
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {(['SMALL_13K', 'LARGE_15K'] as const).map((tierKey) => {
                const spec = BGN_BUDGET_TIERS[tierKey]
                const meta = PORTION_TIER_META[tierKey]
                const active = portionTier === tierKey
                return (
                  <button
                    key={tierKey}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setPortionTier(tierKey)}
                    className={cn(
                      'relative flex flex-col justify-between rounded-2xl border p-4 text-left transition-all',
                      active
                        ? 'border-2 border-[#429be8] bg-[#f1f9ff] shadow-[0_3px_0_#d1e8fa]'
                        : 'border-[#d6e4f1] bg-white hover:border-[#b2d3ef] hover:bg-[#f8fcff]',
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        'absolute top-3.5 right-3.5 flex h-[18px] w-[18px] items-center justify-center rounded-full border-2 transition-colors',
                        active
                          ? 'border-[#216fc5] bg-[#216fc5]'
                          : 'border-[#c4d6e6] bg-white',
                      )}
                    >
                      {active && <span className="h-2 w-2 rounded-full bg-white" />}
                    </span>

                    <div className="flex items-center gap-3.5 pr-6">
                      <img
                        src={meta.illustration}
                        alt=""
                        width={52}
                        height={44}
                        className="h-11 w-13 shrink-0 object-contain"
                      />
                      <div className="min-w-0">
                        <p
                          className={cn(
                            'text-sm font-extrabold',
                            active ? 'text-[#216fc5]' : 'text-curvis-ink',
                          )}
                        >
                          {meta.title}
                        </p>
                        <p
                          className={cn(
                            'tabular-data text-base font-extrabold',
                            active ? 'text-[#216fc5]' : 'text-curvis-ink',
                          )}
                        >
                          {formatIdr(spec.budgetTotalIdr)}
                        </p>
                      </div>
                    </div>

                    <p className="mt-3 text-xs font-medium text-[#647a91]">{meta.caption}</p>
                  </button>
                )
              })}
            </div>

            <p className="tabular-data mt-3 text-xs font-medium text-[#647a91]">
              Bahan {formatIdr(tierSpec.rawFoodBudgetIdr)} · Operasional{' '}
              {formatIdr(tierSpec.operationalBudgetIdr)} · Fasilitas{' '}
              {formatIdr(tierSpec.facilityBudgetIdr)} per porsi
            </p>

            {/* Menu & 5 Components */}
            <div className="mt-5 grid gap-3.5 sm:grid-cols-2">
              <div>
                <label htmlFor="batch-menu-name" className="block text-xs font-bold text-curvis-ink">
                  Nama menu acuan
                </label>
                <input
                  id="batch-menu-name"
                  type="text"
                  required
                  value={menuName}
                  onChange={(e) => setMenuName(e.target.value)}
                  placeholder="Nasi ikan balado dan tumis brokoli"
                  className="mt-1.5 min-h-11 w-full px-3.5 text-sm"
                />
              </div>

              <div>
                <label htmlFor="comp-carb" className="block text-xs font-bold text-curvis-ink">
                  Makanan pokok
                </label>
                <input
                  id="comp-carb"
                  type="text"
                  required
                  value={stapleCarb}
                  onChange={(e) => setStapleCarb(e.target.value)}
                  placeholder="Nasi putih 150 g"
                  className="mt-1.5 min-h-11 w-full px-3.5 text-sm"
                />
              </div>

              <div>
                <label htmlFor="comp-animal" className="block text-xs font-bold text-curvis-ink">
                  Lauk hewani
                </label>
                <input
                  id="comp-animal"
                  type="text"
                  required
                  value={animalProtein}
                  onChange={(e) => setAnimalProtein(e.target.value)}
                  placeholder="Ikan balado 75 g"
                  className="mt-1.5 min-h-11 w-full px-3.5 text-sm"
                />
              </div>

              <div>
                <label htmlFor="comp-plant" className="block text-xs font-bold text-curvis-ink">
                  Lauk nabati
                </label>
                <input
                  id="comp-plant"
                  type="text"
                  required
                  value={plantProtein}
                  onChange={(e) => setPlantProtein(e.target.value)}
                  placeholder="Tahu goreng 45 g"
                  className="mt-1.5 min-h-11 w-full px-3.5 text-sm"
                />
              </div>

              <div>
                <label htmlFor="comp-veg" className="block text-xs font-bold text-curvis-ink">
                  Sayur
                </label>
                <input
                  id="comp-veg"
                  type="text"
                  required
                  value={vegetable}
                  onChange={(e) => setVegetable(e.target.value)}
                  placeholder="Brokoli 80 g"
                  className="mt-1.5 min-h-11 w-full px-3.5 text-sm"
                />
              </div>

              <div>
                <label htmlFor="comp-fruit" className="block text-xs font-bold text-curvis-ink">
                  Buah segar
                </label>
                <input
                  id="comp-fruit"
                  type="text"
                  required
                  value={freshFruit}
                  onChange={(e) => setFreshFruit(e.target.value)}
                  placeholder="Pepaya 100 g"
                  className="mt-1.5 min-h-11 w-full px-3.5 text-sm"
                />
              </div>
            </div>

            {/* Allergens */}
            <div className="mt-5">
              <div className="flex items-baseline gap-1.5">
                <span className="text-xs font-bold text-curvis-ink">Alergen</span>
                <span className="text-xs font-medium text-[#6e849b]">(opsional)</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {COMMON_ALLERGENS.map((item) => {
                  const selected = allergens.includes(item)
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => toggleAllergen(item)}
                      aria-pressed={selected}
                      className={cn(
                        'inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-all',
                        selected
                          ? 'border-[#429be8] bg-[#eaf5ff] text-[#216fc5]'
                          : 'border-[#d6e4f1] bg-white text-[#526981] hover:border-[#b5d4ef] hover:bg-[#f7fbff]',
                      )}
                    >
                      {selected && <Check className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />}
                      <span>{item}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          </section>

          {/* 3. Sekolah penerima */}
          <section className="portal-panel p-5 sm:p-7">
            <StepHeading step={3} title="Sekolah penerima" />

            <div className="mt-4 flex items-center justify-between text-xs font-semibold text-[#647a91]">
              <span>Nama sekolah</span>
              <span>Porsi</span>
            </div>

            <div className="mt-2 divide-y divide-[#e8f0f7]">
              {assignedSchools.map((school) => {
                const entry = recipientMap[school._id] ?? {
                  selected: true,
                  portionCount: school.studentCount,
                }
                return (
                  <div
                    key={school._id}
                    className="flex items-center justify-between gap-3 py-3.5"
                  >
                    <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                      <input
                        type="checkbox"
                        checked={entry.selected}
                        onChange={(e) =>
                          setRecipientMap((prev) => ({
                            ...prev,
                            [school._id]: { ...entry, selected: e.target.checked },
                          }))
                        }
                        className="h-5 w-5 shrink-0 rounded-md border-[#c5d7e8] accent-[#216fc5]"
                      />
                      <div className="min-w-0">
                        <p
                          className={cn(
                            'truncate text-sm font-bold',
                            entry.selected ? 'text-curvis-ink' : 'text-[#6e8398]',
                          )}
                        >
                          {school.name}
                        </p>
                        <p className="tabular-data text-xs font-medium text-[#6e8398]">
                          NPSN {school.npsn}
                        </p>
                      </div>
                    </label>

                    {entry.selected ? (
                      <input
                        type="number"
                        min={1}
                        max={5000}
                        aria-label={`Jumlah porsi untuk ${school.name}`}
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
                        className="tabular-data !min-h-10 w-24 rounded-xl border border-[#c7dced] bg-white px-3 text-center text-sm font-extrabold text-curvis-ink"
                      />
                    ) : (
                      <span className="w-24 text-center text-sm font-semibold text-[#9bb0c4]">
                        —
                      </span>
                    )}
                  </div>
                )
              })}
            </div>
          </section>
        </div>

        {/* Right Column: 2. Suhu dan sampel + 4. Segel paspor */}
        <div className="space-y-5">
          <section className="portal-panel p-5 sm:p-7">
            <StepHeading step={2} title="Suhu dan sampel" />

            {/* Custom Metode penyimpanan dropdown matching Figma 2036:37452 */}
            <div ref={storageDropdownRef} className="relative mt-5">
              <label
                htmlFor="holding-method-btn"
                className="block text-xs font-bold text-curvis-ink"
              >
                Metode penyimpanan dan distribusi
              </label>
              <button
                id="holding-method-btn"
                type="button"
                aria-haspopup="listbox"
                aria-expanded={storageMenuOpen}
                onClick={() => setStorageMenuOpen((open) => !open)}
                className={cn(
                  'mt-1.5 flex min-h-12 w-full items-center justify-between gap-2 rounded-[0.875rem] border-[1.5px] bg-white px-3.5 text-left text-sm font-medium text-curvis-ink transition-colors',
                  storageMenuOpen ? 'border-[#429be8] ring-4 ring-[#eaf5ff]' : 'border-[#c5d7e8]',
                )}
              >
                <span className="truncate">
                  {activeStorageOption.title} · {activeStorageOption.subtitle}
                </span>
                <ChevronDown
                  className={cn(
                    'h-4 w-4 shrink-0 text-[#5c748d] transition-transform',
                    storageMenuOpen && 'rotate-180',
                  )}
                  aria-hidden="true"
                />
              </button>

              {storageMenuOpen && (
                <div
                  role="listbox"
                  aria-label="Metode penyimpanan dan distribusi"
                  className="absolute right-0 left-0 z-30 mt-2 rounded-2xl border border-[#cde0f2] bg-white p-2 shadow-[0_12px_32px_rgba(21,41,66,0.12)]"
                >
                  {STORAGE_METHOD_OPTIONS.map((option, idx) => {
                    const selected = holdingMethod === option.value
                    return (
                      <div key={option.value}>
                        {idx > 0 && !selected && STORAGE_METHOD_OPTIONS[idx - 1]?.value !== holdingMethod && (
                          <div className="mx-3 border-t border-[#ebf2f8]" />
                        )}
                        <button
                          type="button"
                          role="option"
                          aria-selected={selected}
                          onClick={() => {
                            setHoldingMethod(option.value)
                            setStorageMenuOpen(false)
                          }}
                          className={cn(
                            'flex w-full items-center justify-between gap-3 rounded-xl px-3.5 py-3 text-left transition-colors',
                            selected
                              ? 'bg-[#eaf5ff] text-[#216fc5]'
                              : 'text-curvis-ink hover:bg-[#f5faff]',
                          )}
                        >
                          <div className="min-w-0">
                            <p
                              className={cn(
                                'text-sm font-extrabold',
                                selected ? 'text-[#216fc5]' : 'text-curvis-ink',
                              )}
                            >
                              {option.title}
                            </p>
                            <p className="mt-0.5 text-xs font-medium text-[#647a91]">
                              {option.subtitle}
                            </p>
                          </div>
                          {selected && (
                            <Check
                              className="h-4 w-4 shrink-0 stroke-[2.5] text-[#216fc5]"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Suhu keluar dapur */}
            <div className="mt-4">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="dispatch-temp" className="text-xs font-bold text-curvis-ink">
                  Suhu keluar dapur
                </label>
                <span className="text-xs font-medium text-[#647a91]">Minimal 60 °C</span>
              </div>
              <div className="relative mt-1.5">
                <Thermometer
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#429be8]"
                  aria-hidden="true"
                />
                <input
                  id="dispatch-temp"
                  type="number"
                  step="0.1"
                  min={0}
                  max={120}
                  required
                  value={dispatchTempC}
                  onChange={(e) => setDispatchTempC(e.target.value)}
                  className="tabular-data min-h-12 w-full pr-10 pl-10 text-sm font-bold text-curvis-ink"
                />
                <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-xs font-bold text-[#647a91]">
                  °C
                </span>
              </div>
              {Number(dispatchTempC) < 60 && (
                <p className="mt-1.5 text-xs font-semibold text-[#c93636]">
                  Suhu di bawah 60 °C melanggar batas aman Permenkes No. 2/2023.
                </p>
              )}
            </div>

            {/* Foto menu acuan */}
            <div className="mt-4 space-y-3">
              <label
                className={cn(
                  'flex cursor-pointer items-center gap-4 rounded-2xl border px-4 py-3.5 transition-colors',
                  refPhoto
                    ? 'border-[#b9e6cb] bg-[#f1fbf5]'
                    : 'border-dashed border-[#c2d8ec] bg-[#f7fbff] hover:border-[#429be8] hover:bg-[#eff7ff]',
                )}
              >
                {refPhoto ? (
                  <img
                    src={refPhoto.previewUrl}
                    alt="Pratinjau menu acuan"
                    className="h-14 w-[4.75rem] shrink-0 rounded-xl border border-[#d6efe0] bg-white object-cover"
                  />
                ) : (
                  <img
                    src="/illustrations/dapur-ompreng-tray.svg"
                    alt=""
                    width={80}
                    height={48}
                    className="h-12 w-20 shrink-0 object-contain"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-extrabold text-curvis-ink">Foto menu acuan</p>
                  {uploadingRef ? (
                    <p className="mt-1 text-xs font-semibold text-[#216fc5]">
                      Memproses &amp; mengunggah...
                    </p>
                  ) : refPhoto ? (
                    <>
                      <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-bold text-[#147a55]">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Foto siap</span>
                      </p>
                      <p className="mt-1 flex items-center gap-1.5 text-xs font-bold text-[#216fc5]">
                        <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Ganti foto</span>
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="mt-0.5 text-xs font-medium text-[#647a91]">
                        Ambil dari atas, tanpa wajah.
                      </p>
                      <p className="mt-1.5 flex items-center gap-1.5 text-xs font-bold text-[#216fc5]">
                        <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Pilih atau ambil foto</span>
                      </p>
                    </>
                  )}
                </div>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  disabled={uploadingRef}
                  onChange={(e) => void handlePhotoChange(e, 'reference')}
                  className="sr-only"
                />
              </label>

              {/* Foto bank sampel */}
              <label
                className={cn(
                  'flex cursor-pointer items-center gap-4 rounded-2xl border px-4 py-3.5 transition-colors',
                  samplePhoto
                    ? 'border-[#b9e6cb] bg-[#f1fbf5]'
                    : 'border-dashed border-[#c2d8ec] bg-[#f7fbff] hover:border-[#429be8] hover:bg-[#eff7ff]',
                )}
              >
                {samplePhoto ? (
                  <img
                    src={samplePhoto.previewUrl}
                    alt="Pratinjau bank sampel"
                    className="h-14 w-[4.75rem] shrink-0 rounded-xl border border-[#d6efe0] bg-white object-cover"
                  />
                ) : (
                  <img
                    src="/illustrations/dapur-chiller-box.svg"
                    alt=""
                    width={64}
                    height={52}
                    className="h-13 w-20 shrink-0 object-contain"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-extrabold text-curvis-ink">Foto bank sampel</p>
                  {uploadingSample ? (
                    <p className="mt-1 text-xs font-semibold text-[#216fc5]">
                      Memproses &amp; mengunggah...
                    </p>
                  ) : samplePhoto ? (
                    <>
                      <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-bold text-[#147a55]">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Foto siap</span>
                      </p>
                      <p className="mt-1 flex items-center gap-1.5 text-xs font-bold text-[#216fc5]">
                        <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Ganti foto</span>
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="mt-0.5 text-xs font-medium text-[#647a91]">
                        Satu porsi dengan label.
                      </p>
                      <p className="mt-1.5 flex items-center gap-1.5 text-xs font-bold text-[#216fc5]">
                        <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Pilih atau ambil foto</span>
                      </p>
                    </>
                  )}
                </div>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  disabled={uploadingSample}
                  onChange={(e) => void handlePhotoChange(e, 'sample')}
                  className="sr-only"
                />
              </label>
            </div>

            <label className="mt-4 flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed font-semibold text-curvis-ink">
              <input
                type="checkbox"
                checked={sampleBankStored}
                onChange={(e) => setSampleBankStored(e.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0 rounded-md border-[#c5d7e8] accent-[#216fc5]"
              />
              <span>
                Saya menyimpan satu porsi berlabel pada suhu di bawah 5 °C selama 2 × 24 jam.
              </span>
            </label>
          </section>

          {/* 4. Segel paspor */}
          <section className="portal-panel p-5 sm:p-7">
            <StepHeading step={4} title="Segel paspor" />

            <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-[#edf7ff] px-4 py-3.5">
              <div className="flex items-center gap-2 text-sm font-bold text-curvis-ink">
                <School className="h-4 w-4 text-[#216fc5]" aria-hidden="true" />
                <span className="tabular-data">{selectedRecipients.length} sekolah</span>
              </div>
              <span className="tabular-data text-base font-extrabold text-[#216fc5]">
                {totalSelectedPortions.toLocaleString('id-ID')} porsi
              </span>
            </div>

            <div className="mt-4">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-curvis-ink">Kode sesi dapur</span>
                {issuedNonce && nonceRemainingMs > 0 ? (
                  <span className="tabular-data font-bold text-[#147a55]">
                    Sisa {nonceCountdownShort}
                  </span>
                ) : (
                  <span className="font-medium text-[#647a91]">Berlaku 3 menit</span>
                )}
              </div>

              <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={issuingNonce}
                  onClick={() => void handleRequestNonce()}
                  className="btn-tactile-secondary min-h-12 flex-1 px-4 text-sm font-bold text-[#216fc5] disabled:opacity-50"
                >
                  <KeyRound className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    {issuingNonce ? 'Membuat...' : issuedNonce ? 'Minta lagi' : 'Minta kode'}
                  </span>
                </button>

                {/* 4-digit visual boxes backed by one accessible numeric input */}
                <div
                  className="relative flex items-center gap-1.5"
                  onClick={() => nonceInputRef.current?.focus()}
                >
                  <input
                    ref={nonceInputRef}
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    value={nonceInput}
                    onChange={(e) => setNonceInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    aria-label="Masukkan kode sesi 4 digit"
                    className="peer absolute inset-0 z-10 h-full w-full cursor-text opacity-0"
                  />
                  {nonceDigits.map((digit, index) => (
                    <span
                      key={index}
                      aria-hidden="true"
                      className={cn(
                        'tabular-data flex h-12 w-11 items-center justify-center rounded-xl border-[1.5px] bg-white font-mono text-base font-extrabold transition-all',
                        digit
                          ? 'border-[#b9d4ec] text-curvis-ink'
                          : 'border-[#d6e4f1] text-[#9bb0c4]',
                        'peer-focus-visible:border-[#429be8] peer-focus-visible:ring-2 peer-focus-visible:ring-[#eaf5ff]',
                      )}
                    >
                      {digit || '—'}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || uploadingRef || uploadingSample}
              className="btn-tactile-primary mt-5 min-h-12 w-full px-5 text-sm disabled:opacity-50"
            >
              <QrCode className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{submitting ? 'Menyegel batch...' : 'Segel batch & terbitkan QR'}</span>
            </button>

            <p className="mt-2.5 text-center text-xs font-medium text-[#647a91]">
              Waktu selesai masak tercatat saat batch disegel.
            </p>
          </section>
        </div>
      </div>
    </form>
  )
}
