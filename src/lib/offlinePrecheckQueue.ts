import type { PciInput } from '@/lib/pci'
import type { CosignerRole, ReportType } from '@/lib/quorum'

export const OFFLINE_PRECHECK_OUTBOX_KEY = 'curvis_precheck_outbox_v1'
export const MAX_OFFLINE_PRECHECK_QUEUE = 50

const PERMANENT_SYNC_ERROR_CODES = new Set([
  'DUPLICATE_PRECHECK',
  'BATCH_LOCKED',
  'FORBIDDEN',
  'FORBIDDEN_NOT_BATCH_RECIPIENT',
  'FORBIDDEN_SCHOOL_ASSIGNMENT',
  'NOT_FOUND',
  'INVALID_ARGUMENT',
  'MEDIA_NOT_VERIFIED',
  'MEDIA_NOT_FOUND',
  'INVALID_MEDIA_HASH',
  'INVALID_PHOTO_HASH',
  'INVALID_AFFECTED_COUNT',
  'COSIGN_REQUIRED',
  'LEGAL_ATTESTATION_REQUIRED',
  'SAMPLE_REQUIRED',
])

const RETRYABLE_AUTH_ERROR_CODES = new Set(['AUTH_REQUIRED', 'SESSION_EXPIRED', 'UNAUTHENTICATED'])

export function isPermanentSyncError(parsed: { code?: string; status?: number }): boolean {
  if (parsed.code && RETRYABLE_AUTH_ERROR_CODES.has(parsed.code)) return false
  if (parsed.code && PERMANENT_SYNC_ERROR_CODES.has(parsed.code)) return true
  if (
    typeof parsed.status === 'number' &&
    parsed.status >= 400 &&
    parsed.status < 500 &&
    parsed.status !== 401 &&
    parsed.status !== 408 &&
    parsed.status !== 429
  ) {
    return true
  }
  return false
}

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

  const next = [...filtered, item].slice(-MAX_OFFLINE_PRECHECK_QUEUE)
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

export function clearOfflinePrecheckQueue(
  storage: StorageLike | null = getDefaultStorage(),
): QueuedPrecheckItem[] {
  saveOfflinePrecheckQueue([], storage)
  return []
}

export interface OfflineFlushResult {
  syncedCount: number
  droppedItems: Array<{ item: QueuedPrecheckItem; reason: string }>
  stoppedByTransientError: string | null
  remaining: QueuedPrecheckItem[]
}

/**
 * Flushes queued offline prechecks in FIFO order.
 * Permanent 4xx/server rejections drop the stuck draft and continue processing
 * subsequent items; transient network/5xx errors pause flushing for retry.
 */
export async function flushOfflinePrecheckQueue<TRes>(
  sendItem: (item: QueuedPrecheckItem) => Promise<TRes>,
  options: {
    storage?: StorageLike | null
    classifyError: (err: unknown) => { code?: string; status?: number; message: string }
    onItemSynced?: (item: QueuedPrecheckItem, res: TRes) => void
    onQueueChange?: (remaining: QueuedPrecheckItem[]) => void
  },
): Promise<OfflineFlushResult> {
  const storage = options.storage === undefined ? getDefaultStorage() : options.storage
  const pending = loadOfflinePrecheckQueue(storage)
  let remaining = pending
  let syncedCount = 0
  const droppedItems: Array<{ item: QueuedPrecheckItem; reason: string }> = []
  let stoppedByTransientError: string | null = null

  for (const item of pending) {
    try {
      const res = await sendItem(item)
      remaining = removeOfflinePrecheck(item.id, storage)
      options.onQueueChange?.(remaining)
      options.onItemSynced?.(item, res)
      syncedCount += 1
    } catch (err) {
      const parsed = options.classifyError(err)
      if (isPermanentSyncError(parsed)) {
        remaining = removeOfflinePrecheck(item.id, storage)
        options.onQueueChange?.(remaining)
        droppedItems.push({ item, reason: parsed.message })
        continue
      }
      stoppedByTransientError = parsed.message
      break
    }
  }

  return { syncedCount, droppedItems, stoppedByTransientError, remaining }
}
