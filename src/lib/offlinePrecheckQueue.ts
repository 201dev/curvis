import type { PciInput } from '@/lib/pci'
import type { CosignerRole, ReportType } from '@/lib/quorum'

export const OFFLINE_PRECHECK_OUTBOX_KEY = 'curvis_precheck_outbox_v1'

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export interface QueuedPrecheckSafety {
  withinTimeWindow: boolean
  containerIntactClean: boolean
  colorNormal: boolean
  odorFresh: boolean
  textureCookedNormal: boolean
  tasteCheckPassed: boolean
}

export interface QueuedPrecheckItem {
  id: string
  queuedAt: number
  draftKey: string
  mode: 'PASSPORT' | 'UNILATERAL'
  deliveryId?: string
  kitchenId?: string
  safetyChecks: QueuedPrecheckSafety
  pciBreakdown: PciInput
  decision: 'PASS' | 'WARN' | 'ANOMALY'
  reportType: ReportType
  affectedCount?: number
  actualPhotoId?: string
  photoSha256?: string
  sampleSecured: boolean
  cosignedByRole?: CosignerRole
  legalAttested: boolean
}

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage
  } catch {
    return null
  }
}

export function loadOfflinePrecheckQueue(
  storage: StorageLike | null = getDefaultStorage(),
): QueuedPrecheckItem[] {
  if (!storage) return []
  try {
    const raw = storage.getItem(OFFLINE_PRECHECK_OUTBOX_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (item): item is QueuedPrecheckItem =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as QueuedPrecheckItem).id === 'string' &&
        typeof (item as QueuedPrecheckItem).mode === 'string',
    )
  } catch {
    return []
  }
}

export function saveOfflinePrecheckQueue(
  items: readonly QueuedPrecheckItem[],
  storage: StorageLike | null = getDefaultStorage(),
): void {
  if (!storage) return
  try {
    storage.setItem(OFFLINE_PRECHECK_OUTBOX_KEY, JSON.stringify(items))
  } catch {
    // Ignore storage quota failures in restricted browsing modes
  }
}

/**
 * Adds a validated precheck submission to the offline outbox queue.
 * Deduplicates PASSPORT submissions targeting the same `deliveryId` by replacing the older draft.
 */
export function enqueueOfflinePrecheck(
  item: QueuedPrecheckItem,
  storage: StorageLike | null = getDefaultStorage(),
): QueuedPrecheckItem[] {
  const existing = loadOfflinePrecheckQueue(storage)
  const filtered =
    item.mode === 'PASSPORT' && item.deliveryId
      ? existing.filter((entry) => entry.deliveryId !== item.deliveryId)
      : existing.filter((entry) => entry.id !== item.id)

  const next = [...filtered, item]
  saveOfflinePrecheckQueue(next, storage)
  return next
}

export function removeOfflinePrecheck(
  itemId: string,
  storage: StorageLike | null = getDefaultStorage(),
): QueuedPrecheckItem[] {
  const existing = loadOfflinePrecheckQueue(storage)
  const next = existing.filter((entry) => entry.id !== itemId)
  saveOfflinePrecheckQueue(next, storage)
  return next
}
