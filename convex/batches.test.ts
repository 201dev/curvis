import { testPhoto, testPhotoHash, verifyTestPhoto } from './testPhotos.test'
/// <reference types="vite/client" />
import { convexTest } from 'convex-test'
import rateLimiterTest from '@convex-dev/rate-limiter/test'
import { ConvexError, type Value } from 'convex/values'
import { describe, expect, it, vi } from 'vitest'
import { api, internal } from './_generated/api'
import type { Id } from './_generated/dataModel'
import schema from './schema'
import { verifyAuditChain } from '../src/lib/hashChain'

const modules = import.meta.glob(['./**/*.ts', '!./**/*.test.ts'])

const VALID_SHA256 = testPhotoHash

async function expectConvexErrorCode(
  promise: Promise<unknown>,
  expectedCode: string,
  expectedStatus?: number,
) {
  try {
    await promise
    expect.unreachable(`Expected ConvexError(${expectedCode})`)
  } catch (err) {
    expect(err).toBeInstanceOf(ConvexError)
    const rawData = (err as ConvexError<Value>).data
    let parsed: { code?: string; status?: number; message?: string } = {}
    if (typeof rawData === 'string') {
      try {
        parsed = JSON.parse(rawData) as typeof parsed
      } catch {
        parsed = { code: rawData, message: rawData }
      }
    } else if (rawData && typeof rawData === 'object') {
      parsed = rawData as typeof parsed
    }
    expect(parsed.code).toBe(expectedCode)
    if (expectedStatus !== undefined) {
      expect(parsed.status).toBe(expectedStatus)
    }
  }
}

async function storeTestBlob(
  t: ReturnType<typeof convexTest>,
  bytes: number,
  contentType: string,
): Promise<Id<'_storage'>> {
  return await t.run(async (ctx) => {
    const blob = new Blob([(bytes > 1_048_576 ? new Uint8Array(bytes) : testPhoto)], { type: contentType })
    return await ctx.storage.store(blob)
  })
}

describe('S1-E4 F2 Batch Passport Generator, BGN Budget, Sample Bank & HACCP Scheduler (Issues #15-#17)', () => {
  it('enforces SLHS gate, >=60C temp, 2x24h sample bank, EXIF verification, media limits, and 4-digit nonce', async () => {
    const t = convexTest(schema, modules)
    rateLimiterTest.register(t)
    await t.mutation(internal.seed.seedAll, {})

    // Suspended kitchen cannot issue nonce or create batch
    const suspendedSession = await t.action(api.auth.login, {
      email: 'sppg05@curvis.sim',
      password: 'curvis-sppg05-demo',
      expectedRole: 'sppg_operator',
    })
    await expectConvexErrorCode(
      t.mutation(api.batches.issueBatchNonce, {
        sessionToken: suspendedSession.sessionToken,
        kitchenId: suspendedSession.user.kitchenId!,
      }),
      'SLHS_NOT_VALID',
      403,
    )

    // Valid kitchen session
    const sppg01 = await t.action(api.auth.login, {
      email: 'sppg01@curvis.sim',
      password: 'curvis-sppg01-demo',
      expectedRole: 'sppg_operator',
    })
    const gate01 = await t.query(api.kitchens.getMyKitchenGateStatus, {
      sessionToken: sppg01.sessionToken,
    })
    const schoolIds = gate01.assignedSchools.map((s) => s._id)

    const validRefId = await storeTestBlob(t, 2048, 'image/webp')
    const validSampleId = await storeTestBlob(t, 2048, 'image/webp')
    await verifyTestPhoto(t, sppg01.sessionToken, validSampleId)
    const oversizedId = await storeTestBlob(t, 1_100_000, 'image/webp')

    // Verify media metadata & EXIF-strip guard (rejected blob is deleted from storage)
    const unstrippedId = await storeTestBlob(t, 2048, 'image/webp')
    await expectConvexErrorCode(
      t.action(api.media.verifyUploadedPhoto, {
        sessionToken: sppg01.sessionToken,
        storageId: unstrippedId,
        clientSha256: VALID_SHA256,
        exifStripped: false,
        width: 1280,
        height: 960,
      }),
      'EXIF_NOT_STRIPPED',
      400,
    )

    const verifiedRef = await t.action(api.media.verifyUploadedPhoto, {
      sessionToken: sppg01.sessionToken,
      storageId: validRefId,
      clientSha256: VALID_SHA256,
      exifStripped: true,
      width: 1280,
      height: 960,
    })
    expect(verifiedRef.exifStripped).toBe(true)

    const nonceRes = await t.mutation(api.batches.issueBatchNonce, {
      sessionToken: sppg01.sessionToken,
      kitchenId: gate01.kitchen._id,
    })
    expect(nonceRes.nonce).toMatch(/^\d{4}$/)

    const baseArgs = {
      sessionToken: sppg01.sessionToken,
      kitchenId: gate01.kitchen._id,
      nonce: nonceRes.nonce,
      portionTier: 'SMALL_13K' as const,
      menuName: 'Nasi Putih, Telur Semur, Sayur Bayam, Tahu Kukus, Jeruk',
      allergens: ['Telur', 'Kedelai'],
      plannedComponents: {
        stapleCarb: 'Nasi Putih 110g',
        animalProtein: 'Telur Semur 1 butir',
        plantProtein: 'Tahu Kukus 40g',
        vegetable: 'Sayur Bayam 75g',
        freshFruit: 'Jeruk 1 buah',
      },
      holdingMethod: 'AMBIENT' as const,
      dispatchTempC: 65.5,
      sampleBankStored: true,
      referencePhotoId: validRefId,
      referencePhotoSha256: VALID_SHA256,
      sampleBankPhotoId: validSampleId,
      recipients: schoolIds.map((schoolId) => ({ schoolId, portionCount: 150 })),
    }

    // Rejects <60C dispatch temperature
    await expectConvexErrorCode(
      t.mutation(api.batches.createBatch, { ...baseArgs, dispatchTempC: 54.0 }),
      'INVALID_DISPATCH_TEMP',
      400,
    )

    // Rejects missing sample bank confirmation
    await expectConvexErrorCode(
      t.mutation(api.batches.createBatch, { ...baseArgs, sampleBankStored: false }),
      'SAMPLE_BANK_REQUIRED',
      400,
    )

    // Rejects oversized files (>1 MiB server ceiling)
    await expectConvexErrorCode(
      t.mutation(api.batches.createBatch, { ...baseArgs, sampleBankPhotoId: oversizedId }),
      'MEDIA_TOO_LARGE',
      400,
    )

    // Rejects wrong nonce
    await expectConvexErrorCode(
      t.mutation(api.batches.createBatch, { ...baseArgs, nonce: '0000' }),
      'INVALID_NONCE',
      400,
    )
  })

  it('creates batch with server-locked timestamps, unique per-school QR tokens, SHA-256 audit log, and auto-expires via scheduler', async () => {
    const t = convexTest(schema, modules)
    rateLimiterTest.register(t)
    await t.mutation(internal.seed.seedAll, {})

    const sppg01 = await t.action(api.auth.login, {
      email: 'sppg01@curvis.sim',
      password: 'curvis-sppg01-demo',
      expectedRole: 'sppg_operator',
    })
    const gate01 = await t.query(api.kitchens.getMyKitchenGateStatus, {
      sessionToken: sppg01.sessionToken,
    })

    const refId = await storeTestBlob(t, 4096, 'image/webp')
    const sampleId = await storeTestBlob(t, 4096, 'image/webp')
    await verifyTestPhoto(t, sppg01.sessionToken, refId)
    await verifyTestPhoto(t, sppg01.sessionToken, sampleId)
    const nonceRes = await t.mutation(api.batches.issueBatchNonce, {
      sessionToken: sppg01.sessionToken,
      kitchenId: gate01.kitchen._id,
    })

    const result = await t.mutation(api.batches.createBatch, {
      sessionToken: sppg01.sessionToken,
      kitchenId: gate01.kitchen._id,
      nonce: nonceRes.nonce,
      portionTier: 'LARGE_15K',
      menuName: 'Nasi Putih, Ayam Bakar, Tempe Bacem, Tumis Buncis, Pisang',
      allergens: ['Kedelai'],
      plannedComponents: {
        stapleCarb: 'Nasi Putih 150g',
        animalProtein: 'Ayam Bakar 75g',
        plantProtein: 'Tempe Bacem 45g',
        vegetable: 'Tumis Buncis 80g',
        freshFruit: 'Pisang 1 buah',
      },
      holdingMethod: 'AMBIENT',
      dispatchTempC: 66.2,
      sampleBankStored: true,
      referencePhotoId: refId,
      referencePhotoSha256: VALID_SHA256,
      sampleBankPhotoId: sampleId,
      recipients: gate01.assignedSchools.map((s) => ({
        schoolId: s._id,
        portionCount: s.studentCount,
      })),
    })

    expect(result.budgetTotalIdr).toBe(15_000)
    expect(result.rawFoodBudgetIdr).toBe(10_000)
    expect(result.maxSafeMinutes).toBe(240)
    expect(result.expiresAt - result.cookingFinishedAt).toBe(240 * 60_000)
    expect(result.deliveries).toHaveLength(gate01.assignedSchools.length)

    const qrTokens = new Set(result.deliveries.map((d) => d.qrToken))
    expect(qrTokens.size).toBe(gate01.assignedSchools.length)
    for (const delivery of result.deliveries) {
      const expectedTail = delivery.npsn.slice(-4).padStart(4, '0')
      expect(delivery.qrToken).toMatch(new RegExp(`^CURVIS-${expectedTail}-[0-9A-F]{16,}$`))
    }

    // Consumed nonce cannot be replayed
    await expectConvexErrorCode(
      t.mutation(api.batches.createBatch, {
        sessionToken: sppg01.sessionToken,
        kitchenId: gate01.kitchen._id,
        nonce: nonceRes.nonce,
        portionTier: 'LARGE_15K',
        menuName: 'Replay',
        allergens: [],
        plannedComponents: {
          stapleCarb: 'A',
          animalProtein: 'B',
          plantProtein: 'C',
          vegetable: 'D',
          freshFruit: 'E',
        },
        holdingMethod: 'AMBIENT',
        dispatchTempC: 65,
        sampleBankStored: true,
        referencePhotoId: refId,
        referencePhotoSha256: VALID_SHA256,
        sampleBankPhotoId: sampleId,
        recipients: [{ schoolId: gate01.assignedSchools[0]._id, portionCount: 100 }],
      }),
      'INVALID_NONCE',
      400,
    )

    // Operator query returns the created batch and resolved photo URLs
    const batches = await t.query(api.batches.listMyKitchenBatches, {
      sessionToken: sppg01.sessionToken,
      kitchenId: gate01.kitchen._id,
    })
    const created = batches.find((b) => b._id === result.batchId)
    expect(created).toBeDefined()
    expect(created?.deliveries).toHaveLength(gate01.assignedSchools.length)
    expect(created?.referencePhotoUrl).toBeTruthy()
    expect(created?.sampleBankPhotoUrl).toBeTruthy()

    // Simulate reaching expiresAt and trigger scheduled auto-expire
    await t.run(async (ctx) => {
      await ctx.db.patch(result.batchId, { expiresAt: Date.now() - 1_000 })
    })
    await t.mutation(internal.killswitch.autoExpireBatch, { batchId: result.batchId })

    const afterExpire = await t.query(api.batches.listMyKitchenBatches, {
      sessionToken: sppg01.sessionToken,
      kitchenId: gate01.kitchen._id,
    })
    const expiredBatch = afterExpire.find((b) => b._id === result.batchId)
    expect(expiredBatch?.status).toBe('AUTO_HOLD_EXPIRED')
    expect(expiredBatch?.deliveries.every((d) => d.deliveryStatus === 'HOLD_LOCKED')).toBe(true)

    // Audit chain remains unbroken
    const auditRows = await t.run(async (ctx) => {
      return await ctx.db
        .query('auditLogs')
        .withIndex('by_sandbox_created', (q) => q.eq('isSandbox', false))
        .order('asc')
        .collect()
    })
    const verification = verifyAuditChain(
      auditRows.map((row) => ({
        prevHash: row.prevHash,
        sha256Hash: row.sha256Hash,
        eventType: row.eventType,
        entityType: row.entityType,
        entityId: row.entityId,
        actorRole: row.actorRole,
        payloadCanonical: row.payloadJson,
        createdAt: row.createdAt,
      })),
    )
    expect(verification.valid).toBe(true)
  })

  it('masks LOCAL_HOLD deliveryStatus and ANOMALY precheck for public QR scans, uses >=64-bit QR tokens, and purges expired nonces', async () => {
    const t = convexTest(schema, modules)
    rateLimiterTest.register(t)
    await t.mutation(internal.seed.seedProduction, {})

    const sppg01 = await t.action(api.auth.login, {
      email: 'sppg01@curvis.sim',
      password: 'curvis-sppg01-demo',
      expectedRole: 'sppg_operator',
    })
    const regulator = await t.action(api.auth.login, {
      email: 'auditor@curvis.sim',
      password: 'curvis-auditor-demo-2026',
      expectedRole: 'regulator_auditor',
    })

    // Seed active batch and mark 1 delivery as ANOMALY_REPORTED + LOCAL_HOLD
    const activeBatch = await t.run(async (ctx) =>
      ctx.db
        .query('foodBatches')
        .withIndex('by_code', (q) => q.eq('batchCode', 'B-SMG-01-ACTIVE'))
        .unique(),
    )
    expect(activeBatch).not.toBeNull()

    const firstDelivery = await t.run(async (ctx) =>
      ctx.db
        .query('batchDeliveries')
        .withIndex('by_batch', (q) => q.eq('batchId', activeBatch!._id))
        .first(),
    )
    expect(firstDelivery).not.toBeNull()

    await t.run(async (ctx) => {
      await ctx.db.patch(activeBatch!._id, { status: 'LOCAL_HOLD', anomalySchoolCount: 1 })
      await ctx.db.patch(firstDelivery!._id, { deliveryStatus: 'ANOMALY_REPORTED' })
      await ctx.db.insert('schoolPrechecks', {
        deliveryId: firstDelivery!._id,
        batchId: activeBatch!._id,
        kitchenId: activeBatch!.kitchenId,
        schoolId: firstDelivery!.schoolId,
        mode: 'PASSPORT',
        safetyChecks: {
          withinTimeWindow: true,
          containerIntactClean: true,
          colorNormal: false,
          odorFresh: false,
          textureCookedNormal: true,
          tasteCheckPassed: false,
        },
        pciBreakdown: {
          animalProtein: 'FULL',
          staple: 'FULL',
          vegetable: 'FULL',
          plantProtein: 'FULL',
          fruit: 'FULL',
          menuMatchesPlan: true,
          quotaAndLabelComplete: true,
        },
        pciScore: 100,
        decision: 'ANOMALY',
        reportType: 'ORGANOLEPTIC',
        sampleSecured: true,
        legalAttestedAt: Date.now(),
        checkedAt: Date.now(),
        isSandbox: false,
      })
    })

    // Public caller without sessionToken must NOT see ANOMALY_REPORTED or ANOMALY precheck
    const publicScan = await t.query(api.batches.getBatchByQrToken, {
      qrToken: firstDelivery!.qrToken,
    })
    expect(publicScan).not.toBeNull()
    expect(publicScan!.batch.status).toBe('SEALED_SAFE')
    expect(publicScan!.batch.anomalySchoolCount).toBe(0)
    expect(publicScan!.delivery.deliveryStatus).toBe('IN_TRANSIT')
    expect(publicScan!.existingPrecheck).toBeNull()

    // Regulator still sees real internal status
    const regulatorScan = await t.query(api.batches.getBatchByQrToken, {
      qrToken: firstDelivery!.qrToken,
      sessionToken: regulator.sessionToken,
    })
    expect(regulatorScan!.batch.status).toBe('LOCAL_HOLD')
    expect(regulatorScan!.delivery.deliveryStatus).toBe('ANOMALY_REPORTED')
    expect(regulatorScan!.existingPrecheck?.decision).toBe('ANOMALY')

    // createBatch generates >=64-bit (>=16 hex chars) QR tokens unique within and across batches
    const gate01 = await t.query(api.kitchens.getMyKitchenGateStatus, {
      sessionToken: sppg01.sessionToken,
    })
    const refId = await storeTestBlob(t, 2048, 'image/webp')
    const sampleId = await storeTestBlob(t, 2048, 'image/webp')
    await verifyTestPhoto(t, sppg01.sessionToken, refId)
    await verifyTestPhoto(t, sppg01.sessionToken, sampleId)

    const createForGate = async () => {
      const nonceRes = await t.mutation(api.batches.issueBatchNonce, {
        sessionToken: sppg01.sessionToken,
        kitchenId: gate01.kitchen._id,
      })
      return await t.mutation(api.batches.createBatch, {
        sessionToken: sppg01.sessionToken,
        kitchenId: gate01.kitchen._id,
        nonce: nonceRes.nonce,
        portionTier: 'SMALL_13K',
        menuName: 'Nasi Putih, Ayam Ungkep, Tempe Goreng, Sayur Asem, Pisang',
        allergens: ['Kedelai'],
        plannedComponents: {
          stapleCarb: 'Nasi Putih 110g',
          animalProtein: 'Ayam Ungkep 60g',
          plantProtein: 'Tempe Goreng 40g',
          vegetable: 'Sayur Asem 75g',
          freshFruit: 'Pisang 1 buah',
        },
        holdingMethod: 'AMBIENT',
        dispatchTempC: 66.0,
        sampleBankStored: true,
        referencePhotoId: refId,
        referencePhotoSha256: VALID_SHA256,
        sampleBankPhotoId: sampleId,
        recipients: gate01.assignedSchools.map((s) => ({
          schoolId: s._id,
          portionCount: s.studentCount,
        })),
      })
    }

    const batchOne = await createForGate()
    const batchTwo = await createForGate()
    const allDeliveries = [...batchOne.deliveries, ...batchTwo.deliveries]
    expect(allDeliveries).toHaveLength(gate01.assignedSchools.length * 2)
    for (const delivery of allDeliveries) {
      const expectedTail = delivery.npsn.slice(-4).padStart(4, '0')
      expect(delivery.qrToken).toMatch(new RegExp(`^CURVIS-${expectedTail}-[0-9A-F]{16,}$`))
    }
    expect(new Set(allDeliveries.map((d) => d.qrToken)).size).toBe(allDeliveries.length)

    // Nonce purge deletes only expired nonces and keeps active ones
    const activeNonce = await t.mutation(api.batches.issueBatchNonce, {
      sessionToken: sppg01.sessionToken,
      kitchenId: activeBatch!.kitchenId,
    })
    await t.run(async (ctx) => {
      await ctx.db.insert('batchNonces', {
        kitchenId: activeBatch!.kitchenId,
        nonce: '9999',
        expiresAt: Date.now() - 10_000,
        isSandbox: false,
      })
    })
    const purged = await t.mutation(internal.batches.purgeExpiredNonces, {})
    expect(purged).toBe(1)
    const remainingActive = await t.run(async (ctx) =>
      ctx.db
        .query('batchNonces')
        .withIndex('by_kitchen_nonce', (q) =>
          q.eq('kitchenId', activeBatch!.kitchenId).eq('nonce', activeNonce.nonce),
        )
        .first(),
    )
    expect(remainingActive).not.toBeNull()
  })

  it('returns EXPIRED effective SLHS in getBatchByQrToken when stored slhsStatus is VALID with past slhsExpiresAt', async () => {
    const t = convexTest(schema, modules)
    rateLimiterTest.register(t)
    await t.mutation(internal.seed.seedProduction, {})

    const activeBatch = await t.run(async (ctx) =>
      ctx.db
        .query('foodBatches')
        .withIndex('by_code', (q) => q.eq('batchCode', 'B-SMG-01-ACTIVE'))
        .unique(),
    )
    expect(activeBatch).not.toBeNull()

    const firstDelivery = await t.run(async (ctx) =>
      ctx.db
        .query('batchDeliveries')
        .withIndex('by_batch', (q) => q.eq('batchId', activeBatch!._id))
        .first(),
    )
    expect(firstDelivery).not.toBeNull()

    const before = await t.query(api.batches.getBatchByQrToken, {
      qrToken: firstDelivery!.qrToken,
    })
    expect(before?.kitchen.slhsStatus).toBe('VALID')

    // Keep raw slhsStatus as VALID while moving slhsExpiresAt into the past
    await t.run(async (ctx) => {
      await ctx.db.patch(activeBatch!.kitchenId, {
        slhsStatus: 'VALID',
        slhsExpiresAt: Date.now() - 60_000,
      })
    })

    const after = await t.query(api.batches.getBatchByQrToken, {
      qrToken: firstDelivery!.qrToken,
    })
    expect(after?.kitchen.slhsStatus).toBe('EXPIRED')
  })

  it('drains >200 expired nonces via self-rescheduling while preserving active nonces', async () => {
    vi.useFakeTimers()
    try {
      const t = convexTest(schema, modules)
      rateLimiterTest.register(t)
      await t.mutation(internal.seed.seedProduction, {})

      const kitchen = await t.run(async (ctx) => ctx.db.query('sppgKitchens').first())
      expect(kitchen).not.toBeNull()

      const now = Date.now()
      await t.run(async (ctx) => {
        for (let i = 0; i < 210; i += 1) {
          await ctx.db.insert('batchNonces', {
            kitchenId: kitchen!._id,
            nonce: String(1000 + i),
            expiresAt: now - 10_000 - i,
            isSandbox: false,
          })
        }
        await ctx.db.insert('batchNonces', {
          kitchenId: kitchen!._id,
          nonce: '8888',
          expiresAt: now + 60 * 60_000,
          isSandbox: false,
        })
      })

      const firstBatchDeleted = await t.mutation(internal.batches.purgeExpiredNonces, {})
      expect(firstBatchDeleted).toBe(200)

      await t.finishAllScheduledFunctions(vi.runAllTimers)

      const remaining = await t.run(async (ctx) => ctx.db.query('batchNonces').collect())
      expect(remaining).toHaveLength(1)
      expect(remaining[0]?.nonce).toBe('8888')
      expect(remaining[0]?.expiresAt).toBeGreaterThan(Date.now())
    } finally {
      vi.useRealTimers()
    }
  })
})
