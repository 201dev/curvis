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
import { hashPassword } from './lib/tokens'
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

async function createFreshBatchForSppg01(t: ReturnType<typeof convexTest>) {
  const sppg01 = await t.action(api.auth.login, {
    email: 'sppg01@curvis.sim',
    password: 'curvis-sppg01-demo',
    expectedRole: 'sppg_operator',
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

  return { sppg01, gate01, batch }
}

describe('S1-E5 F3 QR Delivery Lookup & School Pre-Check Submission (Issue #19)', () => {
  it('looks up batch by QR token, enforces SPS-3 recipient lock, prevents duplicates, and handles PASS + UNILATERAL mode', async () => {
    const t = convexTest(schema, modules)
    rateLimiterTest.register(t)
    await t.mutation(internal.seed.seedProduction, {})

    const { sppg01, gate01, batch } = await createFreshBatchForSppg01(t)
    const delivery0 = batch.deliveries[0]!
    const delivery1 = batch.deliveries[1]!
    const delivery2 = batch.deliveries[2]!

    // Unknown QR token returns null
    const unknown = await t.query(api.batches.getBatchByQrToken, { qrToken: 'QR-NOT-FOUND' })
    expect(unknown).toBeNull()

    // Public QR lookup returns passport without login
    const publicLookup = await t.query(api.batches.getBatchByQrToken, {
      qrToken: delivery0.qrToken,
    })
    expect(publicLookup).not.toBeNull()
    expect(publicLookup?.batch.batchCode).toBe(batch.batchCode)
    expect(publicLookup?.school.npsn).toBe(delivery0.npsn)
    expect(publicLookup?.isAuthorizedRecipient).toBe(false)

    // Login as school_pic for school 0, school 1, school 2, and an unrelated school from SPPG-02
    const allSchools = await t.query(api.auth.listLoginSchools, { isSandbox: false })
    const pic0 = await t.action(api.auth.loginSchoolPic, {
      schoolId: delivery0.schoolId,
      pin: '202601',
    })
    const pic1 = await t.action(api.auth.loginSchoolPic, {
      schoolId: delivery1.schoolId,
      pin: '202602',
    })
    const pic2 = await t.action(api.auth.loginSchoolPic, {
      schoolId: delivery2.schoolId,
      pin: '202603',
    })
    const outsiderSchool = allSchools.find((s) => s.npsn === '90330201')!
    const outsiderPic = await t.action(api.auth.loginSchoolPic, {
      schoolId: outsiderSchool._id,
      pin: '202604',
    })

    // Authenticated QR lookup identifies authorized recipient
    const authedLookup = await t.query(api.batches.getBatchByQrToken, {
      qrToken: delivery0.qrToken,
      sessionToken: pic0.sessionToken,
    })
    expect(authedLookup?.isAuthorizedRecipient).toBe(true)

    const wrongSchoolLookup = await t.query(api.batches.getBatchByQrToken, {
      qrToken: delivery0.qrToken,
      sessionToken: outsiderPic.sessionToken,
    })
    expect(wrongSchoolLookup?.isAuthorizedRecipient).toBe(false)

    // Non-school_pic role rejected with 403 FORBIDDEN
    await expectConvexErrorCode(
      t.mutation(api.prechecks.submitPrecheck, {
        sessionToken: sppg01.sessionToken,
        mode: 'PASSPORT',
        deliveryId: delivery0.deliveryId,
        safetyChecks: ALL_PASS_SAFETY,
        pciBreakdown: DEFAULT_PCI_INPUT,
        decision: 'PASS',
        reportType: 'ORGANOLEPTIC',
        sampleSecured: false,
        legalAttested: true,
      }),
      'FORBIDDEN',
      403,
    )

    // SPS-3 Dispatch Lock: outsider school cannot submit against SPPG-01's batch
    await expectConvexErrorCode(
      t.mutation(api.prechecks.submitPrecheck, {
        sessionToken: outsiderPic.sessionToken,
        mode: 'PASSPORT',
        deliveryId: delivery0.deliveryId,
        safetyChecks: ALL_PASS_SAFETY,
        pciBreakdown: DEFAULT_PCI_INPUT,
        decision: 'PASS',
        reportType: 'ORGANOLEPTIC',
        sampleSecured: false,
        legalAttested: true,
      }),
      'FORBIDDEN_NOT_BATCH_RECIPIENT',
      403,
    )

    // SPS-3 Dispatch Lock: sibling school 1 cannot submit using school 0's deliveryId
    await expectConvexErrorCode(
      t.mutation(api.prechecks.submitPrecheck, {
        sessionToken: pic1.sessionToken,
        mode: 'PASSPORT',
        deliveryId: delivery0.deliveryId,
        safetyChecks: ALL_PASS_SAFETY,
        pciBreakdown: DEFAULT_PCI_INPUT,
        decision: 'PASS',
        reportType: 'ORGANOLEPTIC',
        sampleSecured: false,
        legalAttested: true,
      }),
      'FORBIDDEN_NOT_BATCH_RECIPIENT',
      403,
    )

    // Rejects missing legal attestation and failed safety check on PASS
    await expectConvexErrorCode(
      t.mutation(api.prechecks.submitPrecheck, {
        sessionToken: pic0.sessionToken,
        mode: 'PASSPORT',
        deliveryId: delivery0.deliveryId,
        safetyChecks: ALL_PASS_SAFETY,
        pciBreakdown: DEFAULT_PCI_INPUT,
        decision: 'PASS',
        reportType: 'ORGANOLEPTIC',
        sampleSecured: false,
        legalAttested: false,
      }),
      'LEGAL_ATTESTATION_REQUIRED',
      400,
    )
    await expectConvexErrorCode(
      t.mutation(api.prechecks.submitPrecheck, {
        sessionToken: pic0.sessionToken,
        mode: 'PASSPORT',
        deliveryId: delivery0.deliveryId,
        safetyChecks: { ...ALL_PASS_SAFETY, odorFresh: false },
        pciBreakdown: DEFAULT_PCI_INPUT,
        decision: 'PASS',
        reportType: 'ORGANOLEPTIC',
        sampleSecured: false,
        legalAttested: true,
      }),
      'SAFETY_CHECK_FAILED',
      400,
    )

    // School 0 submits PASS with actual photo
    const photoId = await storeTestBlob(t, 2048)
    await verifyTestPhoto(t, pic0.sessionToken, photoId)
    const pass0 = await t.mutation(api.prechecks.submitPrecheck, {
      sessionToken: pic0.sessionToken,
      mode: 'PASSPORT',
      deliveryId: delivery0.deliveryId,
      safetyChecks: ALL_PASS_SAFETY,
      pciBreakdown: DEFAULT_PCI_INPUT,
      decision: 'PASS',
      reportType: 'ORGANOLEPTIC',
      actualPhotoId: photoId,
      photoSha256: VALID_SHA256,
      sampleSecured: false,
      legalAttested: true,
    })
    expect(pass0.pciScore).toBe(100)
    expect(pass0.pciBand).toBe('COMPLIANT')
    expect(pass0.deliveryStatus).toBe('CLEARED_SERVED')
    expect(pass0.batchStatus).toBe('SEALED_SAFE')

    // Duplicate precheck for same delivery rejected with 409
    await expectConvexErrorCode(
      t.mutation(api.prechecks.submitPrecheck, {
        sessionToken: pic0.sessionToken,
        mode: 'PASSPORT',
        deliveryId: delivery0.deliveryId,
        safetyChecks: ALL_PASS_SAFETY,
        pciBreakdown: DEFAULT_PCI_INPUT,
        decision: 'PASS',
        reportType: 'ORGANOLEPTIC',
        sampleSecured: false,
        legalAttested: true,
      }),
      'DUPLICATE_PRECHECK',
      409,
    )

    // Remaining schools 1 & 2 pass -> whole batch becomes CLEARED_SERVED
    await t.mutation(api.prechecks.submitPrecheck, {
      sessionToken: pic1.sessionToken,
      mode: 'PASSPORT',
      deliveryId: delivery1.deliveryId,
      safetyChecks: ALL_PASS_SAFETY,
      pciBreakdown: { ...DEFAULT_PCI_INPUT, animalProtein: 'UPF_SUBSTITUTED', fruit: 'UPF_SUBSTITUTED' },
      decision: 'WARN',
      reportType: 'ORGANOLEPTIC',
      sampleSecured: false,
      legalAttested: true,
    })
    const pass2 = await t.mutation(api.prechecks.submitPrecheck, {
      sessionToken: pic2.sessionToken,
      mode: 'PASSPORT',
      deliveryId: delivery2.deliveryId,
      safetyChecks: ALL_PASS_SAFETY,
      pciBreakdown: DEFAULT_PCI_INPUT,
      decision: 'PASS',
      reportType: 'ORGANOLEPTIC',
      sampleSecured: false,
      legalAttested: true,
    })
    expect(pass2.batchStatus).toBe('CLEARED_SERVED')

    // listMySchoolDeliveries shows the completed precheck for pic0
    const myDeliveries = await t.query(api.prechecks.listMySchoolDeliveries, {
      sessionToken: pic0.sessionToken,
    })
    const match = myDeliveries.find((d) => d.deliveryId === delivery0.deliveryId)
    expect(match?.existingPrecheck?.decision).toBe('PASS')
    expect(match?.existingPrecheck?.pciScore).toBe(100)

    const recipientResult = await t.query(api.batches.getBatchByQrToken, {
      qrToken: delivery0.qrToken, sessionToken: pic0.sessionToken,
    })
    expect(recipientResult?.existingPrecheck?.inspection?.safetyChecks).toEqual(ALL_PASS_SAFETY)
    const publicResult = await t.query(api.batches.getBatchByQrToken, { qrToken: delivery0.qrToken })
    expect(publicResult?.existingPrecheck?.inspection).toBeUndefined()

    // Mode Cek Mandiri (UNILATERAL) rejects cross-kitchen submission (#3)
    await expectConvexErrorCode(
      t.mutation(api.prechecks.submitPrecheck, {
        sessionToken: outsiderPic.sessionToken,
        mode: 'UNILATERAL',
        kitchenId: gate01.kitchen._id,
        safetyChecks: ALL_PASS_SAFETY,
        pciBreakdown: { ...DEFAULT_PCI_INPUT, animalProtein: 'UPF_SUBSTITUTED', fruit: 'UPF_SUBSTITUTED' },
        decision: 'WARN',
        reportType: 'ORGANOLEPTIC',
        sampleSecured: true,
        legalAttested: true,
      }),
      'FORBIDDEN_SCHOOL_ASSIGNMENT',
      403,
    )

    // Mode Cek Mandiri (UNILATERAL) works for the school's own assigned kitchen
    const unilateral = await t.mutation(api.prechecks.submitPrecheck, {
      sessionToken: outsiderPic.sessionToken,
      mode: 'UNILATERAL',
      safetyChecks: ALL_PASS_SAFETY,
      pciBreakdown: { ...DEFAULT_PCI_INPUT, animalProtein: 'UPF_SUBSTITUTED', fruit: 'UPF_SUBSTITUTED' },
      decision: 'WARN',
      reportType: 'ORGANOLEPTIC',
      sampleSecured: true,
      legalAttested: true,
    })
    expect(unilateral.mode).toBe('UNILATERAL')
    expect(unilateral.pciScore).toBe(65)
    expect(unilateral.pciBand).toBe('DEVIATION_FLAG')
    expect(unilateral.batchStatus).toBeNull()
  })

  it('escalates 1 school anomaly -> LOCAL_HOLD, 2nd school quorum -> PRECAUTIONARY_HOLD (locks 3rd school), and enforces BATCH_HOLD_LOCKED + unbroken SHA-256 chain', async () => {
    const t = convexTest(schema, modules)
    rateLimiterTest.register(t)
    await t.mutation(internal.seed.seedProduction, {})

    const { batch } = await createFreshBatchForSppg01(t)
    const [d0, d1, d2] = batch.deliveries

    const pic0 = await t.action(api.auth.loginSchoolPic, { schoolId: d0!.schoolId, pin: '202601' })
    const pic1 = await t.action(api.auth.loginSchoolPic, { schoolId: d1!.schoolId, pin: '202602' })
    const pic2 = await t.action(api.auth.loginSchoolPic, { schoolId: d2!.schoolId, pin: '202603' })

    // 1st school anomaly -> LOCAL_HOLD only (zero mass panic)
    const anomaly1 = await t.mutation(api.prechecks.submitPrecheck, {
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
    expect(anomaly1.holdStage).toBe('LOCAL_HOLD')

    // Unauthenticated QR lookup masks internal LOCAL_HOLD and exposes kitchen.slhsExpiresAt (#8)
    const publicQrLookup = await t.query(api.batches.getBatchByQrToken, { qrToken: d2!.qrToken })
    expect(publicQrLookup?.batch.status).toBe('SEALED_SAFE')
    expect(publicQrLookup?.batch.anomalySchoolCount).toBe(0)
    expect(publicQrLookup?.kitchen.slhsExpiresAt).toBeGreaterThan(Date.now())

    // WARN with failed safety checks is rejected (#2)
    await expectConvexErrorCode(
      t.mutation(api.prechecks.submitPrecheck, {
        sessionToken: pic1.sessionToken,
        mode: 'PASSPORT',
        deliveryId: d1!.deliveryId,
        safetyChecks: { ...ALL_PASS_SAFETY, odorFresh: false, tasteCheckPassed: false },
        pciBreakdown: DEFAULT_PCI_INPUT,
        decision: 'WARN',
        reportType: 'ORGANOLEPTIC',
        sampleSecured: false,
        legalAttested: true,
      }),
      'SAFETY_CHECK_FAILED',
      400,
    )
    expect(anomaly1.batchStatus).toBe('LOCAL_HOLD')
    expect(anomaly1.anomalySchoolCount).toBe(1)

    // 2nd school anomaly -> reaches quorum Q(3)=2 -> PRECAUTIONARY_HOLD & locks 3rd school delivery
    const anomaly2 = await t.mutation(api.prechecks.submitPrecheck, {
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
    expect(anomaly2.holdStage).toBe('PRECAUTIONARY_HOLD')
    expect(anomaly2.batchStatus).toBe('PRECAUTIONARY_HOLD')
    expect(anomaly2.requiredQuorum).toBe(2)

    const d2Lookup = await t.query(api.batches.getBatchByQrToken, {
      qrToken: d2!.qrToken,
      sessionToken: pic2.sessionToken,
    })
    expect(d2Lookup?.delivery.deliveryStatus).toBe('HOLD_LOCKED')
    expect(d2Lookup?.batch.status).toBe('PRECAUTIONARY_HOLD')

    // 3rd school cannot PASS a PRECAUTIONARY_HOLD batch (409 BATCH_HOLD_LOCKED)
    await expectConvexErrorCode(
      t.mutation(api.prechecks.submitPrecheck, {
        sessionToken: pic2.sessionToken,
        mode: 'PASSPORT',
        deliveryId: d2!.deliveryId,
        safetyChecks: ALL_PASS_SAFETY,
        pciBreakdown: DEFAULT_PCI_INPUT,
        decision: 'PASS',
        reportType: 'ORGANOLEPTIC',
        sampleSecured: false,
        legalAttested: true,
      }),
      'BATCH_HOLD_LOCKED',
      409,
    )

    // Clinical Override on a fresh batch jumps straight to PRECAUTIONARY_HOLD from 1 school
    const { batch: batch2 } = await createFreshBatchForSppg01(t)
    const principalSchoolId = batch2.deliveries[0]!.schoolId
    await t.run(async (ctx) => {
      const school = (await ctx.db.get(principalSchoolId))!
      const principal = await ctx.db.insert('users', {
        email: 'principal@example.test', passwordHash: await hashPassword('654321'),
        role: 'school_pic', entityCode: school.npsn, schoolId: school._id,
        status: 'active', isSandbox: school.isSandbox, createdAt: Date.now(),
      })
      await ctx.db.insert('reporterIdentities', {
        userId: principal, schoolId: school._id, npsn: school.npsn,
        roleLabel: 'KEPALA_SEKOLAH', reliabilityScore: 1, requiresCosign: false,
        isSandbox: school.isSandbox,
      })
    })
    const principal = await t.action(api.auth.loginSchoolPic, { schoolId: principalSchoolId, pin: '654321' })
    await expectConvexErrorCode(t.mutation(api.prechecks.submitPrecheck, {
      sessionToken: pic0.sessionToken, mode: 'PASSPORT', deliveryId: batch2.deliveries[0]!.deliveryId,
      safetyChecks: { ...ALL_PASS_SAFETY, tasteCheckPassed: false }, pciBreakdown: DEFAULT_PCI_INPUT,
      decision: 'ANOMALY', reportType: 'SYMPTOMATIC', affectedCount: 3,
      cosignedByRole: 'KEPALA_SEKOLAH', cosignerSessionToken: pic0.sessionToken,
      sampleSecured: true, legalAttested: true,
    }), 'FORBIDDEN', 403)
    await expectConvexErrorCode(t.mutation(api.prechecks.submitPrecheck, {
      sessionToken: pic0.sessionToken, mode: 'PASSPORT', deliveryId: batch2.deliveries[0]!.deliveryId,
      safetyChecks: { ...ALL_PASS_SAFETY, tasteCheckPassed: false }, pciBreakdown: DEFAULT_PCI_INPUT,
      decision: 'ANOMALY', reportType: 'SYMPTOMATIC', affectedCount: 3,
      cosignedByRole: 'PUSKESMAS', cosignerSessionToken: principal.sessionToken,
      sampleSecured: true, legalAttested: true,
    }), 'FORBIDDEN', 403)
    const clinicalRes = await t.mutation(api.prechecks.submitPrecheck, {
      sessionToken: pic0.sessionToken,
      mode: 'PASSPORT',
      deliveryId: batch2.deliveries[0]!.deliveryId,
      safetyChecks: { ...ALL_PASS_SAFETY, tasteCheckPassed: false },
      pciBreakdown: DEFAULT_PCI_INPUT,
      decision: 'ANOMALY',
      reportType: 'SYMPTOMATIC',
      affectedCount: 3,
      cosignedByRole: 'KEPALA_SEKOLAH',
      cosignerSessionToken: principal.sessionToken,
      sampleSecured: true,
      legalAttested: true,
    })
    expect(clinicalRes.holdStage).toBe('PRECAUTIONARY_HOLD')
    expect(clinicalRes.batchStatus).toBe('PRECAUTIONARY_HOLD')

    // Verify full SHA-256 audit chain integrity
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
})
