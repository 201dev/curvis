import { describe, expect, test } from 'bun:test'
import {
  computeBatchExpiryMs,
  evaluateHaccpWindow,
  isValidDispatchTemperature,
} from '../src/lib/haccp'
import {
  computeRequiredQuorum,
  evaluateHoldEscalation,
} from '../src/lib/quorum'
import { DEFAULT_PCI_INPUT, computePci } from '../src/lib/pci'
import {
  GENESIS_PREV_HASH,
  canonicalizePayload,
  computeAuditHash,
  verifyAuditChain,
  type AuditChainRecord,
} from '../src/lib/hashChain'
import { extractQrToken } from '../src/lib/qrToken'
import {
  ALLOWED_PUBLIC_NOTE_CODES,
  computePublicBoardReadBudget,
  mapBatchStatusForPublic,
  PUBLIC_BOARD_QUERY_LIMITS,
} from '../src/lib/transparency'
import { getAuditEventMeta, summarizeAuditPayload } from '../src/lib/auditFormat'
import { getPublicComparison } from '../src/lib/publicComparison'
import {
  countIklScore,
  dateInputToEndOfDayWibMs,
  epochMsToWibDateInput,
  getEffectiveSlhsStatus,
} from '../src/lib/slhs'
import {
  clearOfflinePrecheckQueue,
  enqueueOfflinePrecheck,
  flushOfflinePrecheckQueue,
  isPermanentSyncError,
  loadOfflinePrecheckQueue,
  MAX_OFFLINE_PRECHECK_QUEUE,
  OFFLINE_PRECHECK_OUTBOX_KEY,
  removeOfflinePrecheck,
  type QueuedPrecheckItem,
  type StorageLike,
} from '../src/lib/offlinePrecheckQueue'

describe('Public comparison selection', () => {
  const schoolOne = { schoolId: 'one', schoolName: 'Sekolah Satu' }
  const schoolTwo = { schoolId: 'two', schoolName: 'Sekolah Dua' }
  const batches = [
    { kitchenId: 'a', kitchenName: 'Dapur A', serviceDate: '2026-12-14', schoolSamples: [schoolOne] },
    { kitchenId: 'a', kitchenName: 'Dapur A', serviceDate: '2026-12-16', schoolSamples: [schoolTwo] },
    { kitchenId: 'a', kitchenName: 'Dapur A', serviceDate: '2026-12-16', schoolSamples: [schoolOne] },
    { kitchenId: 'b', kitchenName: 'Dapur B', serviceDate: '2026-12-15', schoolSamples: [] },
  ]

  test('selects the latest eligible date when a kitchen, school or date becomes unavailable', () => {
    const selection = getPublicComparison(batches, { kitchen: 'missing', school: 'missing', date: '2026-12-13' })
    expect(selection.kitchen).toBe('a')
    expect(selection.school).toBe('one')
    expect(selection.dates).toEqual(['2026-12-16', '2026-12-14'])
    expect(selection.batches).toEqual([batches[2]])
  })

  test('retains batches pending a school check and includes every batch for all schools on a date', () => {
    const pending = getPublicComparison(batches, { kitchen: 'b', school: 'one', date: '' })
    expect(pending.school).toBe('')
    expect(pending.batches).toEqual([batches[3]])

    const allSchools = getPublicComparison(batches, { kitchen: 'a', school: '', date: '2026-12-16' })
    expect(allSchools.batches).toEqual([batches[1], batches[2]])
    expect(getPublicComparison([], { kitchen: '', school: null, date: '' }).batches).toEqual([])
    expect(getPublicComparison([batches[3]!, ...batches], { kitchen: '', school: null, date: '' }).kitchen).toBe('a')
  })
})

describe('HACCP Golden-Hour Rules (SE BGN 16/2026 & Permenkes 2/2023)', () => {
  const cookedAt = 1_764_630_000_000

  test('AMBIENT transitions SAFE -> WARNING (2h) -> EXPIRED (4h)', () => {
    expect(
      evaluateHaccpWindow({
        cookingFinishedAtMs: cookedAt,
        holdingMethod: 'AMBIENT',
        nowMs: cookedAt + 90 * 60_000,
      }).zone,
    ).toBe('SAFE')

    expect(
      evaluateHaccpWindow({
        cookingFinishedAtMs: cookedAt,
        holdingMethod: 'AMBIENT',
        nowMs: cookedAt + 120 * 60_000,
      }).zone,
    ).toBe('WARNING')

    const expired = evaluateHaccpWindow({
      cookingFinishedAtMs: cookedAt,
      holdingMethod: 'AMBIENT',
      nowMs: cookedAt + 240 * 60_000,
    })
    expect(expired.zone).toBe('EXPIRED')
    expect(expired.remainingMs).toBe(0)
    expect(computeBatchExpiryMs(cookedAt, 'AMBIENT')).toBe(
      cookedAt + 240 * 60_000,
    )
  })

  test('AMBIENT_HOT_32C expires strictly at 60 minutes', () => {
    expect(
      evaluateHaccpWindow({
        cookingFinishedAtMs: cookedAt,
        holdingMethod: 'AMBIENT_HOT_32C',
        nowMs: cookedAt + 45 * 60_000,
      }).zone,
    ).toBe('WARNING')

    expect(
      evaluateHaccpWindow({
        cookingFinishedAtMs: cookedAt,
        holdingMethod: 'AMBIENT_HOT_32C',
        nowMs: cookedAt + 60 * 60_000,
      }).zone,
    ).toBe('EXPIRED')
  })

  test('enforces >=60C dispatch temperature against overnight cooking fraud', () => {
    expect(isValidDispatchTemperature(64.5, 'AMBIENT')).toBe(true)
    expect(isValidDispatchTemperature(60, 'AMBIENT')).toBe(true)
    expect(isValidDispatchTemperature(38.2, 'AMBIENT')).toBe(false)
    expect(isValidDispatchTemperature(Number.NaN, 'AMBIENT')).toBe(false)
  })
})

describe('Graduated Hold Quorum & Clinical Override (PerBPOM 22/2025 & Permenkes 2/2013)', () => {
  test('computes Q(N) = min(N, max(2, ceil(0.25 * N))) accurately', () => {
    expect(computeRequiredQuorum(1)).toBe(1)
    expect(computeRequiredQuorum(2)).toBe(2)
    expect(computeRequiredQuorum(6)).toBe(2)
    expect(computeRequiredQuorum(8)).toBe(2)
    expect(computeRequiredQuorum(9)).toBe(3)
    expect(computeRequiredQuorum(12)).toBe(3)
  })

  test('1 school organoleptic report stays LOCAL_HOLD (zero premature mass panic)', () => {
    const res = evaluateHoldEscalation({
      recipientCount: 6,
      distinctAnomalySchools: 1,
      reportType: 'ORGANOLEPTIC',
    })
    expect(res.stage).toBe('LOCAL_HOLD')
    expect(res.triggerType).toBe('SINGLE_SCHOOL_LOCAL')
  })

  test('2 independent schools out of 6 trigger PRECAUTIONARY_HOLD', () => {
    const res = evaluateHoldEscalation({
      recipientCount: 6,
      distinctAnomalySchools: 2,
      reportType: 'ORGANOLEPTIC',
    })
    expect(res.stage).toBe('PRECAUTIONARY_HOLD')
    expect(res.triggerType).toBe('QUORUM_REACHED')
  })

  test('Clinical Override (>=2 symptomatic + dual sign-off) triggers PRECAUTIONARY_HOLD immediately', () => {
    const withoutCosign = evaluateHoldEscalation({
      recipientCount: 6,
      distinctAnomalySchools: 1,
      reportType: 'SYMPTOMATIC',
      affectedCount: 3,
    })
    expect(withoutCosign.stage).toBe('LOCAL_HOLD')

    const withCosign = evaluateHoldEscalation({
      recipientCount: 6,
      distinctAnomalySchools: 1,
      reportType: 'SYMPTOMATIC',
      affectedCount: 3,
      cosignedByRole: 'KEPALA_SEKOLAH',
    })
    expect(withCosign.stage).toBe('PRECAUTIONARY_HOLD')
    expect(withCosign.triggerType).toBe('CLINICAL_OVERRIDE')
  })

  test('single-recipient batch (N=1) requires dual sign-off to prevent solo sabotage', () => {
    expect(
      evaluateHoldEscalation({
        recipientCount: 1,
        distinctAnomalySchools: 1,
        reportType: 'ORGANOLEPTIC',
      }).stage,
    ).toBe('LOCAL_HOLD')

    expect(
      evaluateHoldEscalation({
        recipientCount: 1,
        distinctAnomalySchools: 1,
        reportType: 'ORGANOLEPTIC',
        cosignedByRole: 'PUSKESMAS',
      }).stage,
    ).toBe('PRECAUTIONARY_HOLD')
  })
})

describe('Portion Compliance Index (PCI 0-100%)', () => {
  test('full compliant BGN Isi Piringku tray scores 100', () => {
    const res = computePci(DEFAULT_PCI_INPUT)
    expect(res.score).toBe(100)
    expect(res.band).toBe('COMPLIANT')
    expect(res.hasUpfSubstitution).toBe(false)
  })

  test('UPF substitution on protein + fruit triggers DEVIATION_FLAG', () => {
    const res = computePci({
      ...DEFAULT_PCI_INPUT,
      animalProtein: 'UPF_SUBSTITUTED',
      fruit: 'UPF_SUBSTITUTED',
      menuMatchesPlan: false,
    })
    expect(res.score).toBe(50)
    expect(res.band).toBe('DEVIATION_FLAG')
    expect(res.hasUpfSubstitution).toBe(true)
  })
})

describe('SHA-256 Tamper-Evident Audit Hash-Chain', () => {
  function makeRecord(
    prevHash: string,
    eventType: string,
    payload: Record<string, unknown>,
    createdAt: number,
  ): AuditChainRecord {
    const fields = {
      prevHash,
      eventType,
      entityType: 'foodBatches',
      entityId: 'batch-001',
      actorRole: 'sppg_operator',
      payloadCanonical: canonicalizePayload(payload),
      createdAt,
    }
    return {
      ...fields,
      sha256Hash: computeAuditHash(fields),
    }
  }

  test('verifies valid multi-entry chain and canonical key ordering', () => {
    expect(canonicalizePayload({ b: 2, a: 1 })).toBe(
      canonicalizePayload({ a: 1, b: 2 }),
    )

    const e1 = makeRecord(GENESIS_PREV_HASH, 'BATCH_SEALED', { temp: 65 }, 1000)
    const e2 = makeRecord(
      e1.sha256Hash,
      'PRECAUTIONARY_HOLD_TRIGGERED',
      { schools: 2 },
      2000,
    )

    const check = verifyAuditChain([e1, e2])
    expect(check.valid).toBe(true)
    expect(check.checkedCount).toBe(2)
    expect(check.brokenIndex).toBeNull()
  })

  test('detects backdated timestamp tampering immediately', () => {
    const e1 = makeRecord(GENESIS_PREV_HASH, 'BATCH_SEALED', { temp: 65 }, 1000)
    const e2 = makeRecord(e1.sha256Hash, 'PRECHECK_SUBMITTED', { pci: 90 }, 2000)

    const tampered: AuditChainRecord = { ...e1, createdAt: 999 }
    const check = verifyAuditChain([tampered, e2])
    expect(check.valid).toBe(false)
    expect(check.brokenIndex).toBe(0)
  })
})

describe('QR Delivery Token Extractor (F3 Scanner)', () => {
  test('extracts token from full /scan/:qrToken URLs and raw tokens', () => {
    expect(extractQrToken('https://curvis.id/scan/QR-90330101-ABC123?ref=card')).toBe(
      'QR-90330101-ABC123',
    )
    expect(extractQrToken('/scan/QR-90330101-XYZ789#top')).toBe('QR-90330101-XYZ789')
    expect(extractQrToken('  QR-90330101-RAW  ')).toBe('QR-90330101-RAW')
    expect(extractQrToken('   ')).toBe('')
  })
})

describe('Public Transparency Neutral Mapping & Zero-PII Codes (F5 / MK 115/2024)', () => {
  test('never exposes internal LOCAL_HOLD as a public alarm and keeps PRECAUTIONARY_HOLD neutral', () => {
    const localHold = mapBatchStatusForPublic('LOCAL_HOLD')
    expect(localHold.status).toBe('SERVED_OR_ACTIVE')
    expect(localHold.label).not.toContain('LOCAL_HOLD')

    const precHold = mapBatchStatusForPublic('PRECAUTIONARY_HOLD')
    expect(precHold.status).toBe('HOLD_VERIFICATION')
    expect(precHold.label).toContain('Penundaan Sementara')

    expect(ALLOWED_PUBLIC_NOTE_CODES.has('PORTION_BELOW_REFERENCE')).toBe(true)
    expect(ALLOWED_PUBLIC_NOTE_CODES.has('FREE_TEXT_ACCUSATION')).toBe(false)
  })

  test('bounds getPublicBoard read budget strictly below Convex 16,384-doc limit up to 500 kitchens', () => {
    for (const kitchenCount of [0, 1, 6, 30, 65, 100, 101, 250, 500]) {
      const budget = computePublicBoardReadBudget(kitchenCount)
      expect(budget.perKitchenPrechecks).toBeGreaterThanOrEqual(10)
      expect(budget.perKitchenPrechecks).toBeLessThanOrEqual(
        PUBLIC_BOARD_QUERY_LIMITS.maxPrechecksPerKitchen,
      )
      expect(budget.maxEstimatedDocs).toBeLessThan(PUBLIC_BOARD_QUERY_LIMITS.convexDocReadCeiling)
    }
    expect(computePublicBoardReadBudget(6).perKitchenPrechecks).toBe(250)
    expect(computePublicBoardReadBudget(65).perKitchenPrechecks).toBe(123)
    expect(computePublicBoardReadBudget(500).perKitchenPrechecks).toBe(16)
  })
})

describe('Audit Trail Display Formatter (F6)', () => {
  test('maps known event types and summarizes canonical JSON payloads safely', () => {
    expect(getAuditEventMeta('PRECAUTIONARY_HOLD_TRIGGERED').tone).toBe('critical')
    expect(
      summarizeAuditPayload(
        JSON.stringify({ batchCode: 'B-SMG-01-ACTIVE', kitchenCode: 'SPPG-SMG-01', pciScore: 88 }),
      ),
    ).toContain('Batch B-SMG-01-ACTIVE')
    expect(summarizeAuditPayload('not-json')).toContain('Transisi status')
  })
})

describe('Offline Pre-Check Outbox Queue (Issue #21)', () => {
  test('enqueues, deduplicates by deliveryId, and removes synced items cleanly', () => {
    const store = new Map<string, string>()
    const memoryStorage: StorageLike = {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, val) => {
        store.set(key, val)
      },
    }

    const baseSafety = {
      withinTimeWindow: true,
      containerIntactClean: true,
      colorNormal: true,
      odorFresh: true,
      textureCookedNormal: true,
      tasteCheckPassed: true,
    }

    enqueueOfflinePrecheck(
      {
        id: 'q1',
        queuedAt: 1000,
        draftKey: 'draft:1',
        mode: 'PASSPORT',
        deliveryId: 'del-01',
        safetyChecks: baseSafety,
        pciBreakdown: DEFAULT_PCI_INPUT,
        decision: 'PASS',
        reportType: 'ORGANOLEPTIC',
        sampleSecured: false,
        legalAttested: true,
      },
      memoryStorage,
    )

    // Submitting again for same deliveryId replaces previous offline item
    const deduped = enqueueOfflinePrecheck(
      {
        id: 'q2',
        queuedAt: 2000,
        draftKey: 'draft:1',
        mode: 'PASSPORT',
        deliveryId: 'del-01',
        safetyChecks: { ...baseSafety, odorFresh: false, tasteCheckPassed: false },
        pciBreakdown: DEFAULT_PCI_INPUT,
        decision: 'ANOMALY',
        reportType: 'ORGANOLEPTIC',
        sampleSecured: true,
        legalAttested: true,
      },
      memoryStorage,
    )

    expect(deduped).toHaveLength(1)
    expect(deduped[0]!.id).toBe('q2')
    expect(deduped[0]!.decision).toBe('ANOMALY')

    const remaining = removeOfflinePrecheck('q2', memoryStorage)
    expect(remaining).toHaveLength(0)
    expect(loadOfflinePrecheckQueue(memoryStorage)).toHaveLength(0)
  })

  test('handles corrupted JSON, queue cap, permanent error skip, and transient error pause', async () => {
    const store = new Map<string, string>()
    const memoryStorage: StorageLike = {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => {
        store.set(key, value)
      },
    }

    // Corrupted JSON gracefully returns empty queue
    store.set(OFFLINE_PRECHECK_OUTBOX_KEY, '{invalid-json')
    expect(loadOfflinePrecheckQueue(memoryStorage)).toEqual([])

    const makeItem = (id: string, deliveryId?: string): QueuedPrecheckItem => ({
      id,
      queuedAt: 1000,
      draftKey: `draft:${id}`,
      mode: deliveryId ? 'PASSPORT' : 'UNILATERAL',
      deliveryId,
      safetyChecks: {
        withinTimeWindow: true,
        containerIntactClean: true,
        colorNormal: true,
        odorFresh: true,
        textureCookedNormal: true,
        tasteCheckPassed: true,
      },
      pciBreakdown: DEFAULT_PCI_INPUT,
      decision: 'PASS',
      reportType: 'ORGANOLEPTIC',
      sampleSecured: false,
      legalAttested: true,
    })

    // Queue cap keeps newest MAX_OFFLINE_PRECHECK_QUEUE items
    for (let i = 0; i < MAX_OFFLINE_PRECHECK_QUEUE + 5; i += 1) {
      enqueueOfflinePrecheck(makeItem(`cap-${i}`), memoryStorage)
    }
    const capped = loadOfflinePrecheckQueue(memoryStorage)
    expect(capped).toHaveLength(MAX_OFFLINE_PRECHECK_QUEUE)
    expect(capped[0]!.id).toBe('cap-5')

    clearOfflinePrecheckQueue(memoryStorage)
    expect(loadOfflinePrecheckQueue(memoryStorage)).toHaveLength(0)

    // Permanent 4xx error on first item drops it and continues to sync second item
    enqueueOfflinePrecheck(makeItem('stuck-dup', 'del-1'), memoryStorage)
    enqueueOfflinePrecheck(makeItem('valid-next', 'del-2'), memoryStorage)
    enqueueOfflinePrecheck(makeItem('after-transient', 'del-3'), memoryStorage)

    const result = await flushOfflinePrecheckQueue(
      async (item) => {
        if (item.id === 'stuck-dup') {
          throw { code: 'DUPLICATE_PRECHECK', status: 409, message: 'Sudah dikirim guru lain.' }
        }
        if (item.id === 'after-transient') {
          throw { code: 'CLIENT_ERROR', message: 'Koneksi terputus.' }
        }
        return { ok: true }
      },
      {
        storage: memoryStorage,
        classifyError: (err) => err as { code?: string; status?: number; message: string },
      },
    )

    expect(result.droppedItems).toHaveLength(1)
    expect(result.droppedItems[0]!.item.id).toBe('stuck-dup')
    expect(result.syncedCount).toBe(1)
    expect(result.stoppedByTransientError).toBe('Koneksi terputus.')
    expect(result.remaining.map((i) => i.id)).toEqual(['after-transient'])

    // 401 session expiry must pause flushing and preserve queued drafts instead of dropping them
    expect(isPermanentSyncError({ code: 'SESSION_EXPIRED', status: 401 })).toBe(false)
    expect(isPermanentSyncError({ code: 'AUTH_REQUIRED', status: 401 })).toBe(false)
    expect(isPermanentSyncError({ status: 401 })).toBe(false)
    expect(isPermanentSyncError({ code: 'FORBIDDEN_NOT_BATCH_RECIPIENT', status: 403 })).toBe(true)

    const authPaused = await flushOfflinePrecheckQueue(
      async () => {
        throw {
          code: 'SESSION_EXPIRED',
          status: 401,
          message: 'Sesi telah berakhir. Silakan masuk kembali.',
        }
      },
      {
        storage: memoryStorage,
        classifyError: (err) => err as { code?: string; status?: number; message: string },
      },
    )
    expect(authPaused.droppedItems).toHaveLength(0)
    expect(authPaused.syncedCount).toBe(0)
    expect(authPaused.stoppedByTransientError).toBe('Sesi telah berakhir. Silakan masuk kembali.')
    expect(authPaused.remaining.map((i) => i.id)).toEqual(['after-transient'])
    expect(loadOfflinePrecheckQueue(memoryStorage).map((i) => i.id)).toEqual(['after-transient'])
  })
})

describe('SLHS WIB date round-trip & IKL helpers', () => {
  test('round-trips WIB date inputs across 00:00–06:59 and 17:00–23:59 WIB without 1-day drift', () => {
    const targetDate = '2026-12-20'
    const endOfDayWib = dateInputToEndOfDayWibMs(targetDate)
    expect(epochMsToWibDateInput(endOfDayWib)).toBe(targetDate)

    // Early morning WIB (00:30 WIB = 17:30 UTC previous day) must still format to 2026-12-20
    const earlyMorningWib = Date.parse('2026-12-20T00:30:00.000+07:00')
    expect(epochMsToWibDateInput(earlyMorningWib)).toBe(targetDate)

    // Late evening WIB (23:45 WIB = 16:45 UTC same day) must format to 2026-12-20
    const lateEveningWib = Date.parse('2026-12-20T23:45:00.000+07:00')
    expect(epochMsToWibDateInput(lateEveningWib)).toBe(targetDate)

    expect(getEffectiveSlhsStatus('VALID', Date.now() - 1000, Date.now())).toBe('EXPIRED')
    expect(
      countIklScore({
        kitchenHygiene: true,
        rawCookedSeparation: true,
        tempControlReady: false,
        cleanWaterVerified: true,
        handlerCertified: false,
      }),
    ).toBe(3)
  })
})

describe('QR token & audit event formatting edge cases', () => {
  test('extracts tokens from full URLs, query strings, encoded paths, raw tokens, and empty input', () => {
    expect(extractQrToken('https://curvis.id/scan/CURVIS-0011-AABBCCDD11223344?ref=qr#top')).toBe(
      'CURVIS-0011-AABBCCDD11223344',
    )
    expect(extractQrToken('/scan/CURVIS%2D0011%2DAABB')).toBe('CURVIS-0011-AABB')
    expect(extractQrToken('  CURVIS-0011-AABB  ')).toBe('CURVIS-0011-AABB')
    expect(extractQrToken('   ')).toBe('')
  })

  test('maps PHOTO_VERIFIED and PUBLIC_REPORT_UPDATED to Indonesian audit labels', () => {
    expect(getAuditEventMeta('PHOTO_VERIFIED').label).not.toBe('PHOTO_VERIFIED')
    expect(getAuditEventMeta('PUBLIC_REPORT_UPDATED').label).not.toBe('PUBLIC_REPORT_UPDATED')
  })

  test('verifies bounded audit chain tail using expectedStartPrevHash anchor', () => {
    const mk = (prevHash: string, idx: number): AuditChainRecord => {
      const fields = {
        prevHash,
        eventType: 'BATCH_SEALED',
        entityType: 'foodBatches',
        entityId: `b-${idx}`,
        actorRole: 'sppg_operator',
        payloadCanonical: canonicalizePayload({ idx }),
        createdAt: 1000 + idx,
      }
      return { ...fields, sha256Hash: computeAuditHash(fields) }
    }
    const e1 = mk(GENESIS_PREV_HASH, 1)
    const e2 = mk(e1.sha256Hash, 2)
    const e3 = mk(e2.sha256Hash, 3)

    expect(verifyAuditChain([e2, e3], e1.sha256Hash)).toEqual({
      valid: true,
      checkedCount: 2,
      brokenIndex: null,
      reason: null,
    })
    expect(verifyAuditChain([e2, e3], GENESIS_PREV_HASH).valid).toBe(false)
  })
})
