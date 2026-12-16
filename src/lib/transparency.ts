export type PublicReportCategory =
  | 'PORTION_MISMATCH'
  | 'SENSORY_CONCERN'
  | 'POST_MEAL_SYMPTOM_NOTE'

export type PublicReportStatus = 'DILAPORKAN' | 'DIVERIFIKASI' | 'DITINDAKLANJUTI'

export type PublicBatchStatus =
  | 'SERVED_OR_ACTIVE'
  | 'HOLD_VERIFICATION'
  | 'HOLD_EXPIRED'
  | 'OFFICIAL_RECALL'
  | 'RESOLVED_CLEARED'

export interface PublicNoteOption {
  readonly code: string
  readonly label: string
}

export interface PublicReportCategorySpec {
  readonly category: PublicReportCategory
  readonly label: string
  readonly shortLabel: string
  readonly description: string
  readonly notes: readonly PublicNoteOption[]
}

/**
 * Structured 2-tap Zero-PII citizen corroboration options (KUHP Baru 433(3) & Pasal 1365 KUHPerdata).
 * Free-text defamation fields are intentionally omitted.
 */
export const PUBLIC_REPORT_CATEGORIES: readonly PublicReportCategorySpec[] = [
  {
    category: 'PORTION_MISMATCH',
    label: 'Porsi tidak sesuai foto acuan',
    shortLabel: 'Deviasi Porsi',
    description: 'Komponen lauk hewani, sayur, atau buah tampak berbeda dari menu acuan dapur.',
    notes: [
      {
        code: 'PORTION_BELOW_REFERENCE',
        label: 'Ukuran lauk/komponen tampak lebih kecil dari foto menu acuan',
      },
      {
        code: 'MISSING_PROTEIN_OR_FRUIT',
        label: 'Salah satu komponen wajib (lauk hewani/buah segar) tidak lengkap',
      },
      {
        code: 'UPF_SUBSTITUTION_NOTED',
        label: 'Komponen protein atau buah diganti pangan olahan kemasan (UPF)',
      },
    ],
  },
  {
    category: 'SENSORY_CONCERN',
    label: 'Aroma atau kondisi kurang segar',
    shortLabel: 'Kondisi Pangan',
    description: 'Indikasi aroma, warna, wadah, atau suhu yang perlu dicek ulang oleh UKS.',
    notes: [
      {
        code: 'AROMA_UNUSUAL_REPORTED',
        label: 'Aroma makanan terasa kurang segar / tidak wajar',
      },
      {
        code: 'CONTAINER_OR_HYGIENE_CONCERN',
        label: 'Kebersihan wadah ompreng atau kemasan perlu diperiksa',
      },
      {
        code: 'TEMPERATURE_OR_DELAY_CONCERN',
        label: 'Waktu terima atau kondisi hangat makanan perlu diverifikasi',
      },
    ],
  },
  {
    category: 'POST_MEAL_SYMPTOM_NOTE',
    label: 'Catatan keluhan pasca-makan',
    shortLabel: 'Keluhan Pasca-Makan',
    description: 'Catatan anonim untuk diteruskan ke verifikasi Guru UKS & Puskesmas (tanpa identitas anak).',
    notes: [
      {
        code: 'POST_MEAL_DISCOMFORT_NOTE',
        label: 'Ada keluhan pencernaan ringan pasca-konsumsi yang perlu ditinjau UKS',
      },
      {
        code: 'ALLERGEN_CHECK_REQUESTED',
        label: 'Perlu klarifikasi ulang bahan alergen pada menu hari ini',
      },
    ],
  },
] as const

export const ALLOWED_PUBLIC_NOTE_CODES: ReadonlySet<string> = new Set(
  PUBLIC_REPORT_CATEGORIES.flatMap((c) => c.notes.map((n) => n.code)),
)

export function getPublicNoteLabel(noteCode: string): string {
  for (const cat of PUBLIC_REPORT_CATEGORIES) {
    const found = cat.notes.find((n) => n.code === noteCode)
    if (found) return found.label
  }
  return 'Catatan observasi layanan'
}

export function getPublicCategoryLabel(category: PublicReportCategory): string {
  return (
    PUBLIC_REPORT_CATEGORIES.find((c) => c.category === category)?.label ?? 'Observasi Layanan'
  )
}

export const PUBLIC_REPORT_STATUS_META: Record<
  PublicReportStatus,
  { readonly label: string; readonly step: 1 | 2 | 3 }
> = {
  DILAPORKAN: { label: 'Dilaporkan ke Antrean UKS', step: 1 },
  DIVERIFIKASI: { label: 'Diverifikasi Sekolah / Pengawas', step: 2 },
  DITINDAKLANJUTI: { label: 'Ditindaklanjuti & Selesai', step: 3 },
}

/**
 * Neutral public status mapper (Putusan MK 115/2024 & PerBPOM 22/2025).
 * CRITICAL: `LOCAL_HOLD` is strictly internal-only and NEVER surfaced as a public alarm.
 */
export function mapBatchStatusForPublic(rawStatus: string): {
  readonly status: PublicBatchStatus
  readonly label: string
  readonly tone: 'safe' | 'caution' | 'critical' | 'neutral'
} {
  switch (rawStatus) {
    case 'PRECAUTIONARY_HOLD':
      return {
        status: 'HOLD_VERIFICATION',
        label: 'Penundaan Sementara — Menunggu Verifikasi Sampel',
        tone: 'caution',
      }
    case 'AUTO_HOLD_EXPIRED':
      return {
        status: 'HOLD_EXPIRED',
        label: 'Penundaan Otomatis — Melewati Batas Waktu Aman',
        tone: 'caution',
      }
    case 'OFFICIAL_RECALL_CLASS_I':
      return {
        status: 'OFFICIAL_RECALL',
        label: 'Penarikan Resmi Kelas I (Otoritas Pengawas)',
        tone: 'critical',
      }
    case 'RESOLVED_CLEARED':
      return {
        status: 'RESOLVED_CLEARED',
        label: 'Terklarifikasi & Verifikasi Sampel Selesai',
        tone: 'safe',
      }
    case 'CLEARED_SERVED':
      return {
        status: 'SERVED_OR_ACTIVE',
        label: 'Lolos SajiCheck & Tersaji',
        tone: 'safe',
      }
    // SEALED_SAFE, WARNING_WINDOW, and internal-only LOCAL_HOLD stay neutral publicly
    default:
      return {
        status: 'SERVED_OR_ACTIVE',
        label: 'Dalam Layanan & Pemantauan',
        tone: 'neutral',
      }
  }
}

export const PUBLIC_BOARD_QUERY_LIMITS = {
  maxKitchens: 500,
  maxSchools: 1000,
  maxPublicReports: 500,
  maxClarifications: 500,
  maxCards: 15,
  maxPrechecksPerCard: 25,
  maxDeliveriesPerCard: 50,
  maxPrechecksPerKitchen: 250,
  totalPrecheckBudget: 8000,
  convexDocReadCeiling: 16384,
} as const

/**
 * Allocates per-kitchen query limits for `getPublicBoard` so total document reads
 * stay strictly below Convex's 16,384-document ceiling even at 500 active kitchens.
 */
export function computePublicBoardReadBudget(kitchenCount: number): {
  readonly perKitchenPrechecks: number
  readonly perKitchenBatches: number
  readonly maxEstimatedDocs: number
} {
  const safeCount = Math.max(
    0,
    Math.min(PUBLIC_BOARD_QUERY_LIMITS.maxKitchens, Math.floor(kitchenCount)),
  )
  const perKitchenPrechecks =
    safeCount === 0
      ? PUBLIC_BOARD_QUERY_LIMITS.maxPrechecksPerKitchen
      : Math.max(
          10,
          Math.min(
            PUBLIC_BOARD_QUERY_LIMITS.maxPrechecksPerKitchen,
            Math.floor(PUBLIC_BOARD_QUERY_LIMITS.totalPrecheckBudget / safeCount),
          ),
        )
  const perKitchenBatches = safeCount > 100 ? 3 : 10
  const baseDocs =
    PUBLIC_BOARD_QUERY_LIMITS.maxKitchens +
    PUBLIC_BOARD_QUERY_LIMITS.maxSchools +
    PUBLIC_BOARD_QUERY_LIMITS.maxPublicReports +
    PUBLIC_BOARD_QUERY_LIMITS.maxClarifications
  const kitchenDocs = safeCount * (perKitchenPrechecks + perKitchenBatches + 1)
  const cardDocs =
    PUBLIC_BOARD_QUERY_LIMITS.maxCards *
    (PUBLIC_BOARD_QUERY_LIMITS.maxPrechecksPerCard + PUBLIC_BOARD_QUERY_LIMITS.maxDeliveriesPerCard)

  return {
    perKitchenPrechecks,
    perKitchenBatches,
    maxEstimatedDocs: baseDocs + kitchenDocs + cardDocs,
  }
}
