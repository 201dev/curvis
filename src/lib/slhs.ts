export type SlhsStatus = 'VALID' | 'EXPIRED' | 'SUSPENDED' | 'UNVERIFIED'

export type IklChecklist = {
  kitchenHygiene: boolean
  rawCookedSeparation: boolean
  tempControlReady: boolean
  cleanWaterVerified: boolean
  handlerCertified: boolean
}

export const IKL_ITEMS: ReadonlyArray<{
  key: keyof IklChecklist
  label: string
  detail: string
}> = [
  {
    key: 'kitchenHygiene',
    label: 'Kebersihan Dapur & Sanitasi',
    detail: 'Area masak, permukaan kerja, & pembuangan limbah higienis',
  },
  {
    key: 'rawCookedSeparation',
    label: 'Pemisahan Bahan Mentah-Matang',
    detail: 'Zona & peralatan bebas kontaminasi silang bahan mentah',
  },
  {
    key: 'tempControlReady',
    label: 'Kontrol Suhu Matang ≥60°C',
    detail: 'Termometer & wadah termal sesuai Permenkes 2/2023',
  },
  {
    key: 'cleanWaterVerified',
    label: 'Verifikasi Air Bersih',
    detail: 'Sumber air masak & cuci peralatan memenuhi baku mutu',
  },
  {
    key: 'handlerCertified',
    label: 'Sertifikasi Penjamah Pangan',
    detail: 'Pelatihan higiene penjamah & APD lengkap di dapur',
  },
]

export function getEffectiveSlhsStatus(
  status: SlhsStatus,
  expiresAt: number,
  nowMs?: number,
): SlhsStatus {
  if (status === 'VALID' && nowMs !== undefined && expiresAt <= nowMs) {
    return 'EXPIRED'
  }
  return status
}

export function countIklScore(checklist: IklChecklist): number {
  return (
    (checklist.kitchenHygiene ? 1 : 0) +
    (checklist.rawCookedSeparation ? 1 : 0) +
    (checklist.tempControlReady ? 1 : 0) +
    (checklist.cleanWaterVerified ? 1 : 0) +
    (checklist.handlerCertified ? 1 : 0)
  )
}

const WIB_DATE_INPUT_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

export function epochMsToWibDateInput(epochMs: number): string {
  return WIB_DATE_INPUT_FORMATTER.format(new Date(epochMs))
}

export function dateInputToEndOfDayWibMs(dateStr: string): number {
  const parsed = Date.parse(`${dateStr}T23:59:59.000+07:00`)
  return Number.isFinite(parsed) ? parsed : Date.now()
}
