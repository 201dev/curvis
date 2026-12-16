import { testPhoto, testPhotoHash, verifyTestPhoto } from './testPhotos.test'
/// <reference types="vite/client" />
import { convexTest } from 'convex-test'
import rateLimiterTest from '@convex-dev/rate-limiter/test'
import { ConvexError, type Value } from 'convex/values'
import { describe, expect, it } from 'vitest'
import { api, internal } from './_generated/api'
import type { Id } from './_generated/dataModel'
import schema from './schema'
import { verifyAuditChain } from '../src/lib/hashChain'
import { DEFAULT_PCI_INPUT } from '../src/lib/pci'

const modules = import.meta.glob(['./**/*.ts', '!./**/*.test.ts'])
const VALID_SHA256 = testPhotoHash

const ALL_PASS_SAFETY = {
  withinTimeWindow: true,
  containerIntactClean: true,
  colorNormal: true,
  odorFresh: true,
  textureCookedNormal: true,
  tasteCheckPassed: true,
}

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
): Promise<Id<'_storage'>> {
  return await t.run(async (ctx) => {
    const blob = new Blob([(bytes > 1_048_576 ? new Uint8Array(bytes) : testPhoto)], { type: 'image/webp' })
    return await ctx.storage.store(blob)
  })
}

describe('S1-E6 F4 Cross-School Preventive Hold Engine & Blast-Radius Graph (Issues #22-#25)', () => {
  it('broadcasts alerts, records OMPRENG_SECURED_ACK, updates Blast-Radius feed, and enforces Stage-3 regulator recall/clearance with unbroken SHA-256 audit chain', async () => {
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
    const gate01 = await t.query(api.kitchens.getMyKitchenGateStatus, {
      sessionToken: sppg01.sessionToken,
    })

    const refId = await storeTestBlob(t, 2048)
    const sampleId = await storeTestBlob(t, 2048)
    await verifyTestPhoto(t, sppg01.sessionToken, refId)
    await verifyTestPhoto(t, sppg01.sessionToken, sampleId)
    const nonceRes = await t.mutation(api.batches.issueBatchNonce, {
      sessionToken: sppg01.sessionToken,
      kitchenId: gate01.kitchen._id,
    })
    const batch = await t.mutation(api.batches.createBatch, {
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
      dispatchTempC: 65.5,
      sampleBankStored: true,
      referencePhotoId: refId,
      referencePhotoSha256: VALID_SHA256,
      sampleBankPhotoId: sampleId,
      recipients: gate01.assignedSchools.map((s) => ({
        schoolId: s._id,
        portionCount: s.studentCount,
      })),
    })

    const [d0, d1, d2] = batch.deliveries
    const pic0 = await t.action(api.auth.loginSchoolPic, { schoolId: d0!.schoolId, pin: '202601' })
    const pic1 = await t.action(api.auth.loginSchoolPic, { schoolId: d1!.schoolId, pin: '202602' })
    const pic2 = await t.action(api.auth.loginSchoolPic, { schoolId: d2!.schoolId, pin: '202603' })

    // 1. First school anomaly -> LOCAL_HOLD; sibling school 3 sees silent LOCAL_HOLD alert
    await t.mutation(api.prechecks.submitPrecheck, {
      sessionToken: pic0.sessionToken,
      mode: 'PASSPORT',
      deliveryId: d0!.deliveryId,
      safetyChecks: { ...ALL_PASS_SAFETY, odorFresh: false, tasteCheckPassed: false },
      pciBreakdown: DEFAULT_PCI_INPUT,
      decision: 'ANOMALY',
      reportType: 'ORGANOLEPTIC',
      sampleSecured: true,
      legalAttested: true,
    })

    const localAlerts = await t.query(api.prechecks.getSchoolActiveAlerts, {
      sessionToken: pic2.sessionToken,
    })
    const localForBatch = localAlerts.find((a) => a.batchId === batch.batchId)
    expect(localForBatch?.stage).toBe('LOCAL_HOLD')
    expect(localForBatch?.deliveryStatus).toBe('IN_TRANSIT')

    // 2. Second school anomaly -> PRECAUTIONARY_HOLD; sibling school 3 sees HOLD_LOCKED blocking alert
    await t.mutation(api.prechecks.submitPrecheck, {
      sessionToken: pic1.sessionToken,
      mode: 'PASSPORT',
      deliveryId: d1!.deliveryId,
      safetyChecks: { ...ALL_PASS_SAFETY, odorFresh: false, tasteCheckPassed: false },
      pciBreakdown: DEFAULT_PCI_INPUT,
      decision: 'ANOMALY',
      reportType: 'ORGANOLEPTIC',
      sampleSecured: true,
      legalAttested: true,
    })

    const holdAlerts = await t.query(api.prechecks.getSchoolActiveAlerts, {
      sessionToken: pic2.sessionToken,
    })
    const holdForBatch = holdAlerts.find((a) => a.batchId === batch.batchId)
    expect(holdForBatch?.stage).toBe('PRECAUTIONARY_HOLD')
    expect(holdForBatch?.deliveryStatus).toBe('HOLD_LOCKED')

    // Wrong school cannot confirm another school's ompreng secured
    await expectConvexErrorCode(
      t.mutation(api.prechecks.confirmOmprengSecured, {
        sessionToken: pic0.sessionToken,
        deliveryId: d2!.deliveryId,
      }),
      'FORBIDDEN_NOT_BATCH_RECIPIENT',
      403,
    )

    // School 3 confirms ompreng secured -> SECURED_ACK (idempotent)
    const ack1 = await t.mutation(api.prechecks.confirmOmprengSecured, {
      sessionToken: pic2.sessionToken,
      deliveryId: d2!.deliveryId,
    })
    expect(ack1.deliveryStatus).toBe('SECURED_ACK')
    const ack2 = await t.mutation(api.prechecks.confirmOmprengSecured, {
      sessionToken: pic2.sessionToken,
      deliveryId: d2!.deliveryId,
    })
    expect(ack2.securedAckAt).toBe(ack1.securedAckAt)

    // Non-regulator cannot read Blast-Radius Feed
    await expectConvexErrorCode(
      t.query(api.killswitch.listBlastRadiusFeed, { sessionToken: sppg01.sessionToken }),
      'FORBIDDEN',
      403,
    )

    // 3. Blast-Radius Feed shows topology 1 SPPG -> 3 schools & updated securedAckCount
    const feed = await t.query(api.killswitch.listBlastRadiusFeed, {
      sessionToken: regulator.sessionToken,
    })
    const item = feed.find((f) => f.batchId === batch.batchId)
    expect(item).toBeDefined()
    expect(item?.status).toBe('PRECAUTIONARY_HOLD')
    expect(item?.nodes).toHaveLength(3)
    expect(item?.securedAckCount).toBe(1)

    // 4. Non-regulator cannot escalate official recall or clear batch
    await expectConvexErrorCode(
      t.mutation(api.killswitch.escalateOfficialRecall, {
        sessionToken: sppg01.sessionToken,
        batchId: batch.batchId,
        reason: 'Operator tidak berwenang menetapkan penarikan resmi.',
      }),
      'FORBIDDEN',
      403,
    )

    // Regulator escalates to OFFICIAL_RECALL_CLASS_I (PerBPOM 22/2025)
    const recallRes = await t.mutation(api.killswitch.escalateOfficialRecall, {
      sessionToken: regulator.sessionToken,
      batchId: batch.batchId,
      reason: 'Verifikasi lapangan Dinkes mengonfirmasi anomali organoleptik pada 2 sekolah penerima.',
    })
    expect(recallRes.status).toBe('OFFICIAL_RECALL_CLASS_I')

    // Regulator later resolves & clears with official clearance note
    const clearRes = await t.mutation(api.killswitch.clearBatchWithNote, {
      sessionToken: regulator.sessionToken,
      batchId: batch.batchId,
      clearanceNote: 'Tindak lanjut korektif dapur selesai diverifikasi Dinkes dan seluruh ompreng telah ditarik.',
    })
    expect(clearRes.status).toBe('RESOLVED_CLEARED')

    const feedAfterClear = await t.query(api.killswitch.listBlastRadiusFeed, {
      sessionToken: regulator.sessionToken,
    })
    const clearedItem = feedAfterClear.find((f) => f.batchId === batch.batchId)
    expect(clearedItem?.status).toBe('RESOLVED_CLEARED')
    expect(clearedItem?.latestRecall?.clearanceNote).toContain('Tindak lanjut korektif')
    expect(clearedItem?.nodes.some((n) => n.deliveryStatus === 'HOLD_LOCKED')).toBe(false)

    // 5. Full SHA-256 audit chain remains unbroken across all transitions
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

  it('returns EXPIRED effective SLHS in listBlastRadiusFeed when stored slhsStatus is VALID with past slhsExpiresAt', async () => {
    const t = convexTest(schema, modules)
    rateLimiterTest.register(t)
    await t.mutation(internal.seed.seedProduction, {})

    const regulator = await t.action(api.auth.login, {
      email: 'auditor@curvis.sim',
      password: 'curvis-auditor-demo-2026',
      expectedRole: 'regulator_auditor',
    })

    const feedBefore = await t.query(api.killswitch.listBlastRadiusFeed, {
      sessionToken: regulator.sessionToken,
    })
    const targetBefore = feedBefore.find((item) => item.kitchen.slhsStatus === 'VALID')
    expect(targetBefore).toBeDefined()

    // Keep raw slhsStatus as VALID while moving slhsExpiresAt into the past
    await t.run(async (ctx) => {
      await ctx.db.patch(targetBefore!.kitchen._id, {
        slhsStatus: 'VALID',
        slhsExpiresAt: Date.now() - 60_000,
      })
    })

    const feedAfter = await t.query(api.killswitch.listBlastRadiusFeed, {
      sessionToken: regulator.sessionToken,
    })
    const targetAfter = feedAfter.find((item) => item.batchId === targetBefore!.batchId)
    expect(targetAfter).toBeDefined()
    expect(targetAfter?.kitchen.slhsStatus).toBe('EXPIRED')
  })
})
