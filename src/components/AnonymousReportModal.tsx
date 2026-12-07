import { useMemo, useState, type FormEvent } from 'react'
import { useMutation } from 'convex/react'
import { CheckCircle2, Flag, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { getConvexErrorMessage } from '@/app/authContext'
import type { CivicMapKitchen } from '@/components/SemarangCivicMap'
import { ModalDrawer, TouchButton } from '@/components/ui'
import {
  PUBLIC_REPORT_CATEGORIES,
  type PublicReportCategory,
} from '@/lib/transparency'
import { cn } from '@/lib/utils'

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
      toast.success(
        'Tiket observasi anonim tercatat dan diteruskan ke antrean verifikasi UKS & Pengawas.',
      )
      onOpenChange(false)
    } catch (err) {
      toast.error(getConvexErrorMessage(err, 'Gagal mengirim tiket observasi warga.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <ModalDrawer
      open={open}
      onOpenChange={onOpenChange}
      title="Kirim Observasi Warga Anonim"
      description="Pelaporan terstruktur 2-ketuk tanpa akun dan tanpa data pribadi (UU PDP) untuk membantu verifikasi UKS sekolah."
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {/* Privacy & Legal Framing Shield */}
        <div className="rounded-xl border border-safe-border bg-safe-bg p-3 text-xs text-safe">
          <p className="flex items-center gap-1.5 font-bold">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>Perlindungan Privasi &amp; Koroborasi Netral</span>
          </p>
          <p className="mt-1 text-foreground">
            Sistem tidak menyimpan nama, email, nomor HP, NIK, atau alamat IP Anda. Tiket masuk ke
            antrean verifikasi UKS &amp; Pengawas (tidak menghentikan distribusi secara sepihak).
          </p>
        </div>

        {/* Target SPPG & School */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="report-sppg" className="block text-xs font-bold text-primary">
              Dapur SPPG Tujuan
            </label>
            <select
              id="report-sppg"
              value={activeKitchen?._id ?? ''}
              onChange={(e) => {
                setSelectedKitchenId(e.target.value)
                setSelectedSchoolId('')
              }}
              className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm"
            >
              {kitchens.map((k) => (
                <option key={k._id} value={k._id}>
                  {k.kitchenCode} · {k.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="report-school" className="block text-xs font-bold text-primary">
              Sekolah Penerima
            </label>
            <select
              id="report-school"
              value={effectiveSchoolId}
              onChange={(e) => setSelectedSchoolId(e.target.value)}
              className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm"
            >
              {(activeKitchen?.assignedSchools ?? []).map((school) => (
                <option key={school._id} value={school._id}>
                  {school.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Step 1: 3 Objective Categories */}
        <div>
          <p className="text-xs font-bold text-primary">1. Pilih Kategori Observasi</p>
          <div className="mt-2 grid gap-2">
            {PUBLIC_REPORT_CATEGORIES.map((item) => {
              const selected = item.category === category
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
                    'flex min-h-12 flex-col items-start rounded-xl border p-3 text-left transition',
                    selected
                      ? 'border-primary bg-primary/5 ring-1 ring-primary'
                      : 'border-border bg-background hover:bg-secondary/60',
                  )}
                >
                  <span className="text-xs font-bold text-primary">{item.label}</span>
                  <span className="mt-0.5 text-[11px] text-muted-foreground">
                    {item.description}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Step 2: Structured Objective Note Tag (Zero Free-Text Defamation) */}
        <div>
          <p className="text-xs font-bold text-primary">2. Pilih Rincian Temuan Objektif</p>
          <div className="mt-2 space-y-1.5">
            {activeCategorySpec.notes.map((note) => {
              const selected = note.code === effectiveNoteCode
              return (
                <button
                  key={note.code}
                  type="button"
                  onClick={() => setNoteCode(note.code)}
                  aria-pressed={selected}
                  className={cn(
                    'flex min-h-11 w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-xs font-medium transition',
                    selected
                      ? 'border-safe bg-safe-bg text-primary'
                      : 'border-border bg-background text-muted-foreground hover:bg-secondary/60',
                  )}
                >
                  <CheckCircle2
                    className={cn(
                      'h-4 w-4 shrink-0',
                      selected ? 'text-safe' : 'text-border',
                    )}
                  />
                  <span>{note.label}</span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-3">
          <TouchButton type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            Batal
          </TouchButton>
          <TouchButton
            type="submit"
            variant="primary"
            disabled={submitting || !activeKitchen || !effectiveSchoolId}
          >
            <Flag className="h-4 w-4" />
            <span>{submitting ? 'Mengirim...' : 'Kirim Tiket Anonim'}</span>
          </TouchButton>
        </div>
      </form>
    </ModalDrawer>
  )
}
