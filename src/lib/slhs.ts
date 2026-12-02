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
