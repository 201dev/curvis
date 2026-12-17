import { useState, type ReactNode, type FormEvent } from 'react'
import { useMutation } from 'convex/react'
import { ChefHat, ChevronDown, CircleCheck, Flag, School } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { useVerifiedPhotoUpload } from '@/lib/useVerifiedPhotoUpload'
import { getPublicNoteLabel } from '@/lib/transparency'
import { getConvexErrorMessage } from '@/app/authContext'
import type { CivicMapKitchen } from '@/components/SemarangCivicMap'
import { ModalDrawer, TouchButton } from '@/components/ui'
import {
  PUBLIC_REPORT_CATEGORIES,
  type PublicReportCategory,
} from '@/lib/transparency'
import './anonymous-report.css'

const categoryDesign = {
  PORTION_MISMATCH: { label: 'Porsi makanan', icon: 'portion', width: 41, height: 35 },
  SENSORY_CONCERN: { label: 'Kondisi makanan', icon: 'food', width: 43, height: 38 },
  POST_MEAL_SYMPTOM_NOTE: { label: 'Keluhan setelah makan', icon: 'symptom', width: 41, height: 38 },
} satisfies Record<PublicReportCategory, { label: string; icon: string; width: number; height: number }>

const conditionLabels: Record<string, string> = {
  PORTION_BELOW_REFERENCE: 'Porsi lebih kecil dari yang terlihat di foto acuan.',
  MISSING_PROTEIN_OR_FRUIT: 'Lauk hewani atau buah segar tidak ada dalam porsi yang diterima.',
  UPF_SUBSTITUTION_NOTED: 'Lauk atau buah diganti dengan makanan olahan kemasan.',
  AROMA_UNUSUAL_REPORTED: 'Aroma makanan tidak biasa atau kurang segar.',
  CONTAINER_OR_HYGIENE_CONCERN: 'Kebersihan wadah atau kemasan perlu diperiksa.',
  TEMPERATURE_OR_DELAY_CONCERN: 'Makanan datang terlambat atau sudah tidak hangat.',
  POST_MEAL_DISCOMFORT_NOTE: 'Ada keluhan pencernaan ringan setelah makan.',
  ALLERGEN_CHECK_REQUESTED: 'Perlu klarifikasi bahan yang bisa memicu alergi pada menu hari ini.',
}

const privacyIllustration = [
  ['island', 'bottom-0 left-0 w-full'],
  ['character', 'top-[-3.2%] left-[11%] w-[59.4%]'],
  ['shield', 'top-[49.4%] left-[52.3%] w-[24.9%] rotate-9'],
  ['paw', 'top-[59.2%] left-[71.9%] w-[6%] rotate-15'],
  ['spark-left', 'top-[27.5%] left-[9.3%] w-[6.6%]'],
  ['spark-top', 'top-[10.1%] left-[18.7%] w-[4.4%]'],
  ['spark-right', 'top-[33.2%] left-[73.1%] w-[5.5%]'],
  ['spark-bottom', 'top-[51.8%] left-[80.1%] w-[3.3%]'],
] as const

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

  const activeKitchen = kitchens.find((kitchen) => kitchen._id === selectedKitchenId) ?? kitchens[0]
  const schools = activeKitchen?.assignedSchools ?? []
  const activeSchool = schools.find((school) => school._id === selectedSchoolId) ?? schools[0]
  const activeCategory = PUBLIC_REPORT_CATEGORIES.find((item) => item.category === category)!
  const effectiveNoteCode = activeCategory.notes.some((note) => note.code === noteCode)
    ? noteCode
    : activeCategory.notes[0]!.code

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting || !activeKitchen || !activeSchool) return

    setSubmitting(true)
    try {
      await submitPublicReport({
        sppgId: activeKitchen._id,
        schoolId: activeSchool._id,
        deliveryId:
          initialDeliveryId && activeKitchen._id === initialKitchenId && activeSchool._id === initialSchoolId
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
    <ReportDrawer
      open={open}
      submitting={submitting}
      onOpenChange={onOpenChange}
      title="Buat laporan anonim"
      description="UKS dan pengawas akan meninjau laporan Anda tanpa meminta data pribadi."
    >
      <form onSubmit={(event) => void handleSubmit(event)} aria-busy={submitting} className="px-5 pt-4 pb-5 sm:px-8 sm:pt-6 sm:pb-8">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid min-w-0 gap-1.5 text-sm font-bold" htmlFor="report-sppg">
            Dapur SPPG
            <span className="anonymous-report-select">
              <ChefHat aria-hidden="true" />
              <select
                id="report-sppg"
                value={activeKitchen?._id ?? ''}
                onChange={(event) => {
                  setSelectedKitchenId(event.target.value)
                  setSelectedSchoolId('')
                }}
              >
                {kitchens.map((kitchen) => <option key={kitchen._id} value={kitchen._id}>{kitchen.name}</option>)}
              </select>
              <ChevronDown aria-hidden="true" />
            </span>
          </label>

          <label className="grid min-w-0 gap-1.5 text-sm font-bold" htmlFor="report-school">
            Sekolah penerima
            <span className="anonymous-report-select">
              <School aria-hidden="true" />
              <select
                id="report-school"
                value={activeSchool?._id ?? ''}
                disabled={!activeSchool}
                onChange={(event) => setSelectedSchoolId(event.target.value)}
              >
                {!activeSchool && <option value="">Belum ada sekolah penerima</option>}
                {schools.map((school) => <option key={school._id} value={school._id}>{school.name}</option>)}
              </select>
              <ChevronDown aria-hidden="true" />
            </span>
          </label>
        </div>

        <fieldset className="mt-5 min-w-0 sm:mt-6">
          <legend className="text-base font-bold">Kategori laporan</legend>
          <div className="mt-2.5 grid grid-cols-3 gap-2.5 sm:gap-3.5">
            {PUBLIC_REPORT_CATEGORIES.map((item) => {
              const { label, icon, width, height } = categoryDesign[item.category]
              return (
                <label key={item.category} className="relative min-w-0">
                  <input
                    type="radio"
                    name="report-category"
                    className="peer sr-only"
                    checked={item.category === category}
                    onChange={() => {
                      setCategory(item.category)
                      setNoteCode(item.notes[0]!.code)
                    }}
                  />
                  <span className="anonymous-report-choice flex min-h-[90px] cursor-pointer flex-col items-center justify-center gap-1.5 px-1 py-2 text-center text-xs font-bold sm:min-h-[99px] sm:gap-2.5 sm:px-2 sm:text-sm">
                    <img src={`/illustrations/report-category-${icon}.svg`} alt="" width={width} height={height} className="h-7 w-auto sm:h-9" />
                    <span className="max-w-[5.75rem] sm:max-w-none">{label}</span>
                  </span>
                  <CircleCheck aria-hidden="true" className="pointer-events-none absolute top-1.5 right-1.5 hidden size-[18px] fill-[#216fc5] text-white peer-checked:block sm:top-2 sm:right-2" />
                </label>
              )
            })}
          </div>
        </fieldset>

        <fieldset className="mt-5 min-w-0 sm:mt-6">
          <legend className="text-base font-bold">Kondisi yang diamati</legend>
          <div className="mt-2.5 grid gap-2">
            {activeCategory.notes.map((note) => (
              <label key={note.code}>
                <input
                  type="radio" name="report-condition" className="peer sr-only"
                  checked={note.code === effectiveNoteCode}
                  onChange={() => setNoteCode(note.code)}
                />
                <span className="anonymous-report-choice anonymous-report-condition flex min-h-[50px] cursor-pointer items-center gap-3 px-3 py-2 text-sm leading-snug">
                  <span aria-hidden="true" className="anonymous-report-radio" />
                  {conditionLabels[note.code] ?? note.label}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="mt-4 grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-3 border-t border-[#c9e0f3] pt-4 sm:mt-6 sm:flex sm:justify-end">
          <TouchButton type="button" variant="secondary" disabled={submitting} onClick={() => onOpenChange(false)} className="sm:min-w-27">
            Batal
          </TouchButton>
          <TouchButton type="submit" disabled={submitting || !activeSchool} className="sm:min-w-52">
            <Flag aria-hidden="true" className="size-4" />
            {submitting ? 'Mengirim…' : 'Kirim laporan'}
          </TouchButton>
        </div>
      </form>
    </ReportDrawer>
  )
}

function ReportDrawer({ open, submitting, onOpenChange, title, description, children }: {
  open: boolean
  submitting: boolean
  onOpenChange: (next: boolean) => void
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <ModalDrawer
      open={open}
      onOpenChange={(next) => { if (!submitting) onOpenChange(next) }}
      title={title}
      description={description}
      className="anonymous-report max-h-[calc(100dvh-2.875rem)] rounded-t-[1.5rem] border-0 p-0 sm:w-[calc(100%-2rem)] sm:max-w-[41rem] sm:rounded-[1.625rem] sm:p-0"
      overlayClassName="bg-[#173856]/65 backdrop-blur-none"
      headerDecoration={
        <span className="anonymous-report-vico aspect-[182/125]" aria-hidden="true">
          {privacyIllustration.map(([part, position]) => (
            <img key={part} data-part={part.split('-')[0]} src={`/illustrations/report-vico-${part}.svg`} alt="" className={`absolute h-auto ${position}`} />
          ))}
        </span>
      }
    >
      {children}
    </ModalDrawer>
  )
}

export function ReportReplyModal({ report, sessionToken, onClose }: {
  report: { _id: Id<'publicReports'>; kitchenName: string; schoolName: string; noteCode: string }
  sessionToken: string
  onClose: () => void
}) {
  const reply = useMutation(api.transparency.replyToPublicReport)
  const { uploadFile } = useVerifiedPhotoUpload()
  const [text, setText] = useState('')
  const [file, setFile] = useState<File>()
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting || text.trim().length < 15) return
    setSubmitting(true)
    setError('')
    try {
      const photo = file ? await uploadFile(file, sessionToken) : null
      if (photo) URL.revokeObjectURL(photo.previewUrl)
      await reply({ sessionToken, reportId: report._id, responseText: text, photoId: photo?.storageId })
      toast.success('Balasan diterbitkan', { description: 'Tanggapan dapur tampil di bawah laporan warga.' })
      onClose()
    } catch (err) {
      setError(getConvexErrorMessage(err, 'Balasan belum terkirim. Silakan coba lagi.'))
      setSubmitting(false)
    }
  }

  return (
    <ReportDrawer open submitting={submitting} onOpenChange={(next) => { if (!next) onClose() }}
      title="Balas laporan warga" description="Balasan akan tampil di Papan Transparansi atas nama dapur Anda.">
      <form onSubmit={submit} aria-busy={submitting} className="space-y-5 px-5 pt-4 pb-5 text-sm sm:px-8 sm:pt-6 sm:pb-8">
        <div className="space-y-2 rounded-xl border border-[#c4dbef] bg-[#eaf5ff] p-4">
          <p className="font-bold text-[#1763ac]">{report.kitchenName} · {report.schoolName}</p>
          <p>{getPublicNoteLabel(report.noteCode)}</p>
        </div>
        <label className="block font-bold" htmlFor="report-reply">
          Tanggapan dapur
          <textarea id="report-reply" required minLength={15} maxLength={1200} rows={4}
            disabled={submitting} value={text} onChange={e => setText(e.target.value)}
            placeholder="Jelaskan hasil pemeriksaan dan tindak lanjut dapur."
            className="mt-2 block w-full resize-y rounded-xl border border-[#bcdcff] p-3 font-normal" />
          <span className="mt-1 flex justify-between text-xs font-medium text-[#49627e]">
            <span>Minimal 15 karakter</span><span>{text.length}/1.200</span>
          </span>
        </label>
        <div>
          <label htmlFor="reply-photo" className="font-bold">Foto pendukung (opsional)</label>
          <input id="reply-photo" type="file" accept="image/jpeg,image/png,image/webp" disabled={submitting}
            onChange={e => setFile(e.target.files?.[0])}
            className="mt-2 block min-h-11 w-full rounded-xl border border-[#bcdcff] p-3 file:mr-3 file:font-bold file:text-[#1763ac]" />
          {file && <button type="button" disabled={submitting} className="min-h-11 font-bold text-[#ac292f]"
            onClick={e => {
              const input = e.currentTarget.form?.querySelector<HTMLInputElement>('#reply-photo')
              if (input) input.value = ''
              setFile(undefined)
            }}>Hapus foto</button>}
        </div>
        <label className="flex min-h-11 items-start gap-3 text-[#49627e]">
          <input type="checkbox" required disabled={submitting} className="size-5 shrink-0 accent-[#1763ac]" />
          Balasan dan foto ini tidak memuat nama, wajah, atau data pribadi siapa pun.
        </label>
        {error && <p role="alert" className="text-[#ac292f]">{error}</p>}
        <div className="grid grid-cols-[1fr_2fr] gap-3 border-t border-[#c9e0f3] pt-4 sm:flex sm:justify-end">
          <TouchButton type="button" variant="secondary" disabled={submitting} onClick={onClose} className="sm:min-w-27">Batal</TouchButton>
          <TouchButton type="submit" disabled={submitting || text.trim().length < 15} className="sm:min-w-52">
            {submitting ? 'Mengirim…' : 'Kirim balasan'}
          </TouchButton>
        </div>
      </form>
    </ReportDrawer>
  )
}
