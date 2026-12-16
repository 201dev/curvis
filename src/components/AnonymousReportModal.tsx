import { useMemo, useState, type FormEvent } from 'react'
import { useMutation } from 'convex/react'
import { Check, ChefHat, ChevronDown, Flag, School } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { getConvexErrorMessage } from '@/app/authContext'
import type { CivicMapKitchen } from '@/components/SemarangCivicMap'
import { ModalDrawer } from '@/components/ui'
import {
  PUBLIC_REPORT_CATEGORIES,
  type PublicReportCategory,
} from '@/lib/transparency'
import { cn } from '@/lib/utils'

const CATEGORY_VISUALS: Record<
  PublicReportCategory,
  { shortLabel: string; iconSrc: string }
> = {
  PORTION_MISMATCH: {
    shortLabel: 'Porsi makanan',
    iconSrc: '/illustrations/public-report-portion.svg',
  },
  SENSORY_CONCERN: {
    shortLabel: 'Kondisi makanan',
    iconSrc: '/illustrations/public-report-sensory.svg',
  },
  POST_MEAL_SYMPTOM_NOTE: {
    shortLabel: 'Keluhan setelah makan',
    iconSrc: '/illustrations/public-report-health.svg',
  },
}

export function AnonymousReportModal({
  open,
  onOpenChange,
  kitchens,
  initialKitchenId,
  initialSchoolId,
  initialDeliveryId,
  isSandbox,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  kitchens: CivicMapKitchen[]
  initialKitchenId: Id<'sppgKitchens'> | null
  initialSchoolId: Id<'schools'> | null
  initialDeliveryId: Id<'batchDeliveries'> | null
  isSandbox: boolean
}) {
  const submitPublicReport = useMutation(api.transparency.submitPublicReport)

  const [selectedKitchenId, setSelectedKitchenId] = useState<string>(
    initialKitchenId ?? kitchens[0]?._id ?? '',
  )
  const [selectedSchoolId, setSelectedSchoolId] = useState<string>(initialSchoolId ?? '')
  const [category, setCategory] = useState<PublicReportCategory>('PORTION_MISMATCH')
  const [noteCode, setNoteCode] = useState<string>(
    PUBLIC_REPORT_CATEGORIES[0]!.notes[0]!.code,
  )
  const [submitting, setSubmitting] = useState(false)

  const activeKitchen = useMemo(() => {
    return (
      kitchens.find((k) => k._id === selectedKitchenId) ??
      kitchens.find((k) => k._id === initialKitchenId) ??
      kitchens[0] ??
      null
    )
  }, [kitchens, selectedKitchenId, initialKitchenId])

  const effectiveSchoolId = useMemo(() => {
    const schools = activeKitchen?.assignedSchools ?? []
    if (schools.length === 0) return ''
    if (schools.some((s) => s._id === selectedSchoolId)) return selectedSchoolId
    if (initialSchoolId && schools.some((s) => s._id === initialSchoolId)) return initialSchoolId
    return schools[0]!._id
  }, [activeKitchen, selectedSchoolId, initialSchoolId])

  const activeCategorySpec = useMemo(
    () =>
      PUBLIC_REPORT_CATEGORIES.find((c) => c.category === category) ??
      PUBLIC_REPORT_CATEGORIES[0]!,
    [category],
  )

  const effectiveNoteCode = activeCategorySpec.notes.some((n) => n.code === noteCode)
    ? noteCode
    : activeCategorySpec.notes[0]!.code

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!activeKitchen || !effectiveSchoolId) return

    setSubmitting(true)
    try {
      await submitPublicReport({
        sppgId: activeKitchen._id,
        schoolId: effectiveSchoolId as Id<'schools'>,
        deliveryId:
          initialDeliveryId && effectiveSchoolId === initialSchoolId
            ? initialDeliveryId
            : undefined,
        category,
        noteCode: effectiveNoteCode,
        isSandbox,
      })
      toast.success('Laporan anonim tercatat', {
        description: 'Laporan diteruskan ke antrean verifikasi UKS dan pengawas.',
      })
      onOpenChange(false)
    } catch (err) {
      toast.error('Laporan belum terkirim', {
        description: getConvexErrorMessage(err, 'Periksa koneksi lalu coba lagi.'),
      })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <ModalDrawer
      open={open}
      onOpenChange={onOpenChange}
      title="Buat laporan anonim"
      description="UKS dan pengawas akan meninjau laporan Anda tanpa meminta data pribadi."
      headerArtSrc="/illustrations/modal-vico-shield.svg"
      className="sm:max-w-[41rem]"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
        {/* Target SPPG & School */}
        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <label htmlFor="report-sppg" className="block text-[0.8125rem] font-bold text-curvis-ink">
              Dapur SPPG
            </label>
            <div className="relative mt-1.5">
              <ChefHat
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-[#216fc5]"
              />
              <select
                id="report-sppg"
                value={activeKitchen?._id ?? ''}
                onChange={(e) => {
                  setSelectedKitchenId(e.target.value)
                  setSelectedSchoolId('')
                }}
                className="login-field-input h-12 w-full appearance-none pr-10 pl-10 text-sm font-semibold text-curvis-ink"
              >
                {kitchens.map((k) => (
                  <option key={k._id} value={k._id}>
                    {k.name}
                  </option>
                ))}
              </select>
              <ChevronDown
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-[#506984]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="report-school" className="block text-[0.8125rem] font-bold text-curvis-ink">
              Sekolah penerima
            </label>
            <div className="relative mt-1.5">
              <School
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-[#216fc5]"
              />
              <select
                id="report-school"
                value={effectiveSchoolId}
                onChange={(e) => setSelectedSchoolId(e.target.value)}
                className="login-field-input h-12 w-full appearance-none pr-10 pl-10 text-sm font-semibold text-curvis-ink"
              >
                {(activeKitchen?.assignedSchools ?? []).map((school) => (
                  <option key={school._id} value={school._id}>
                    {school.name}
                  </option>
                ))}
              </select>
              <ChevronDown
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-[#506984]"
              />
            </div>
          </div>
        </div>

        {/* 3 Visual Category Cards */}
        <div>
          <p className="text-[0.875rem] font-extrabold text-curvis-ink">Kategori laporan</p>
          <div className="mt-2.5 grid grid-cols-3 gap-2.5 sm:gap-3">
            {PUBLIC_REPORT_CATEGORIES.map((item) => {
              const selected = item.category === category
              const visual = CATEGORY_VISUALS[item.category]
              return (
                <button
                  key={item.category}
                  type="button"
                  onClick={() => {
                    setCategory(item.category)
                    setNoteCode(item.notes[0]!.code)
                  }}
                  aria-pressed={selected}
                  className={cn(
                    'relative flex min-h-[6.25rem] flex-col items-center justify-center gap-2 rounded-2xl px-2 py-3 text-center transition-all duration-150 sm:min-h-[7rem] sm:px-3',
                    selected
                      ? 'border-2 border-[#318be3] bg-[#edf7ff] text-[#216fc5] shadow-[0_3px_0_#9fd0fa]'
                      : 'border-[1.5px] border-[#d6e6f5] bg-white text-curvis-ink shadow-[0_2px_0_#e5eff9] hover:border-[#b5d5f0] hover:bg-[#f7fbff]',
                  )}
                >
                  {selected && (
                    <span
                      aria-hidden="true"
                      className="absolute top-2 right-2 grid size-5 place-items-center rounded-full bg-[#318be3] text-white"
                    >
                      <Check className="size-3" strokeWidth={3} />
                    </span>
                  )}
                  <img
                    src={visual.iconSrc}
                    width={44}
                    height={44}
                    alt=""
                    aria-hidden="true"
                    className="size-10 shrink-0 sm:size-11"
                  />
                  <span className="text-[0.75rem] leading-tight font-bold sm:text-[0.8125rem]">
                    {visual.shortLabel}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Structured Objective Radio Observations */}
        <div>
          <p className="text-[0.875rem] font-extrabold text-curvis-ink">Kondisi yang diamati</p>
          <div role="radiogroup" aria-label="Kondisi yang diamati" className="mt-2.5 space-y-2.5">
            {activeCategorySpec.notes.map((note) => {
              const selected = note.code === effectiveNoteCode
              return (
                <button
                  key={note.code}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setNoteCode(note.code)}
                  className={cn(
                    'flex min-h-12 w-full items-center gap-3 rounded-[14px] border px-3.5 py-3 text-left text-[0.84375rem] leading-snug transition-colors',
                    selected
                      ? 'border-[1.8px] border-[#318be3] bg-[#edf7ff] font-bold text-[#216fc5]'
                      : 'border-[#d6e6f5] bg-white font-medium text-[#354c66] hover:border-[#b5d5f0] hover:bg-[#f7fbff]',
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      'grid size-5 shrink-0 place-items-center rounded-full border-2 transition-colors',
                      selected ? 'border-[#318be3] bg-white' : 'border-[#b9cde0] bg-white',
                    )}
                  >
                    {selected && <span className="size-2.5 rounded-full bg-[#318be3]" />}
                  </span>
                  <span>{note.label}</span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2.5 border-t border-[#e2edf7] pt-4 sm:flex-row sm:justify-end sm:gap-3">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="btn-tactile-secondary h-12 w-full px-6 text-sm sm:w-auto"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting || !activeKitchen || !effectiveSchoolId}
            className="btn-tactile-primary btn-tactile-sheen h-12 w-full px-6 text-sm disabled:pointer-events-none disabled:opacity-55 sm:w-auto sm:min-w-[11.5rem]"
          >
            <Flag className="size-4" aria-hidden="true" />
            <span>{submitting ? 'Mengirim…' : 'Kirim laporan'}</span>
          </button>
        </div>
      </form>
    </ModalDrawer>
  )
}
