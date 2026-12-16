import { testPhoto, testPhotoHash, verifyTestPhoto } from './testPhotos.test'
/// <reference types="vite/client" />
import { convexTest } from 'convex-test'
import rateLimiterTest from '@convex-dev/rate-limiter/test'
import { ConvexError, type Value } from 'convex/values'
import { describe, expect, it } from 'vitest'
import { api, internal } from './_generated/api'
import type { Id } from './_generated/dataModel'
import schema from './schema'
import { getConvexErrorMessage } from '../src/app/authContext'
import { verifyAuditChain } from '../src/lib/hashChain'
import { DEFAULT_PCI_INPUT } from '../src/lib/pci'

const modules = import.meta.glob(['./**/*.ts', '!./**/*.test.ts'])

const VALID_REF_SHA256 = testPhotoHash
const VALID_ACTUAL_SHA256 = testPhotoHash

const ALL_PASS_SAFETY = {
  withinTimeWindow: true,
  containerIntactClean: true,
  colorNormal: true,
  odorFresh: true,
  textureCookedNormal: true,
  tasteCheckPassed: true,
}

async function expectConvexErrorAndCleanUiMessage(
  promise: Promise<unknown>,
  expectedCode: string,
  expectedStatus: number,
): Promise<string> {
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
    expect(parsed.status).toBe(expectedStatus)

    const uiMessage = getConvexErrorMessage(err)
    expect(uiMessage.trim().length).toBeGreaterThan(5)
    expect(uiMessage).not.toMatch(/\[[A-Z0-9_]+\]/)
    expect(uiMessage).not.toContain(expectedCode)
    return uiMessage
  }
}

async function storeTestWebpBlob(
  t: ReturnType<typeof convexTest>,
  bytes = 2048,
): Promise<Id<'_storage'>> {
  return await t.run(async (ctx) => {
    const blob = new Blob([(bytes > 1_048_576 ? new Uint8Array(bytes) : testPhoto)], { type: 'image/webp' })
    return await ctx.storage.store(blob)
  })
}

function assertZeroPii(payload: unknown): void {
  const serialized = JSON.stringify(payload)
  expect(serialized).not.toContain('passwordHash')
  expect(serialized).not.toContain('reporterIdentities')
  expect(serialized).not.toContain('reliabilityScore')
  expect(serialized).not.toContain('curvis.sim')
}

function assertPublicPayloadSafe(payload: unknown): void {
  assertZeroPii(payload)
  expect(JSON.stringify(payload)).not.toContain('LOCAL_HOLD')
}

describe('E2E Natural Demo Rehearsal F1-F6 on seedProduction (#38)', () => {
  it('rehearses the complete closed-loop F1-F6 preventive governance flow with zero PII and intact SHA-256 chain', async () => {
    const t = convexTest(schema, modules)
    rateLimiterTest.register(t)
    const seedResult = await t.mutation(internal.seed.seedProduction, {})
    expect(seedResult.seeded).toBe(true)

    // ── Step 1: Zero-login Public Board & Kitchen Registry ────────────────────────────
    const initialBoard = await t.query(api.transparency.getPublicBoard, { isSandbox: false })
    const initialKitchens = await t.query(api.kitchens.listKitchens, { isSandbox: false })

    expect(initialKitchens).toHaveLength(6)
    expect(
      initialKitchens.reduce((total, kitchen) => total + kitchen.assignedSchoolCount, 0),
    ).toBe(18)

    expect(initialBoard.summary.totalKitchens).toBe(6)
    expect(initialBoard.summary.validSlhsCount).toBe(4)
    expect(initialBoard.summary.totalSchools).toBe(18)
    expect(initialBoard.kitchens).toHaveLength(6)
    assertPublicPayloadSafe(initialBoard)
    assertPublicPayloadSafe(initialKitchens)

    const loginSchools = await t.query(api.auth.listLoginSchools, { isSandbox: false })
    expect(loginSchools).toHaveLength(18)
    const school1 = loginSchools.find((s) => s.npsn === '90330101')!
    const school2 = loginSchools.find((s) => s.npsn === '90330102')!
    const school3 = loginSchools.find((s) => s.npsn === '90330103')!
    const outsiderSchool = loginSchools.find((s) => s.npsn === '90330201')!
    expect(school1).toBeDefined()
    expect(school2).toBeDefined()
    expect(school3).toBeDefined()
    expect(outsiderSchool).toBeDefined()

    // ── Step 2: Error Message Hygiene, Auth, F1 SLHS Gate & F2 Batch Passport ─────────
    const wrongPassMsg = await expectConvexErrorAndCleanUiMessage(
      t.action(api.auth.login, {
        email: 'sppg01@curvis.sim',
        password: 'wrong-password-2026',
        expectedRole: 'sppg_operator',
      }),
      'INVALID_CREDENTIALS',
      401,
    )
    expect(wrongPassMsg).toBe('Email atau kata sandi tidak valid.')

    const wrongPinMsg = await expectConvexErrorAndCleanUiMessage(
      t.action(api.auth.loginSchoolPic, {
        schoolId: school1._id,
        pin: '000000',
      }),
      'INVALID_CREDENTIALS',
      401,
    )
    expect(wrongPinMsg).toBe('PIN PIC Sekolah tidak cocok untuk sekolah yang dipilih.')

    const regulator = await t.action(api.auth.login, {
      email: 'auditor@curvis.sim',
      password: 'curvis-auditor-demo-2026',
      expectedRole: 'regulator_auditor',
    })
    expect(regulator.user.role).toBe('regulator_auditor')
    expect(regulator.user.isSandbox).toBe(false)

    // Verify F1 Binary SLHS Gate blocks SUSPENDED (SPPG-SMG-05) & EXPIRED (SPPG-KSMG-06)
    const sppg05 = await t.action(api.auth.login, {
      email: 'sppg05@curvis.sim',
      password: 'curvis-sppg05-demo',
      expectedRole: 'sppg_operator',
    })
    expect(sppg05.user.entityCode).toBe('SPPG-SMG-05')
    await expectConvexErrorAndCleanUiMessage(
      t.mutation(api.kitchens.checkBatchCreationGate, {
        sessionToken: sppg05.sessionToken,
        kitchenId: sppg05.user.kitchenId!,
      }),
      'SLHS_NOT_VALID',
      403,
    )

    const sppg06 = await t.action(api.auth.login, {
      email: 'sppg06@curvis.sim',
      password: 'curvis-sppg06-demo',
      expectedRole: 'sppg_operator',
    })
    expect(sppg06.user.entityCode).toBe('SPPG-KSMG-06')
    await expectConvexErrorAndCleanUiMessage(
      t.mutation(api.kitchens.checkBatchCreationGate, {
        sessionToken: sppg06.sessionToken,
        kitchenId: sppg06.user.kitchenId!,
      }),
      'SLHS_NOT_VALID',
      403,
    )

    // Valid SPPG-01 logs in, passes SLHS gate, issues 4-digit nonce, seals Batch Passport
    const sppg01 = await t.action(api.auth.login, {
      email: 'sppg01@curvis.sim',
      password: 'curvis-sppg01-demo',
      expectedRole: 'sppg_operator',
    })
    const gate01 = await t.query(api.kitchens.getMyKitchenGateStatus, {
      sessionToken: sppg01.sessionToken,
    })
    expect(gate01.kitchen.kitchenCode).toBe('SPPG-SMG-01')
    expect(gate01.kitchen.slhsStatus).toBe('VALID')

    const gateCheck = await t.mutation(api.kitchens.checkBatchCreationGate, {
      sessionToken: sppg01.sessionToken,
      kitchenId: gate01.kitchen._id,
    })
    expect(gateCheck.allowed).toBe(true)

    const nonceRes = await t.mutation(api.batches.issueBatchNonce, {
      sessionToken: sppg01.sessionToken,
      kitchenId: gate01.kitchen._id,
    })
    expect(nonceRes.nonce).toMatch(/^\d{4}$/)

    const refPhotoId = await storeTestWebpBlob(t, 4096)
    const sampleBankPhotoId = await storeTestWebpBlob(t, 4096)
    await verifyTestPhoto(t, sppg01.sessionToken, sampleBankPhotoId)
    await t.action(api.media.verifyUploadedPhoto, {
      sessionToken: sppg01.sessionToken,
      storageId: refPhotoId,
      clientSha256: VALID_REF_SHA256,
      exifStripped: true,
      width: 1280,
      height: 960,
    })

    const sortedSchools = [...gate01.assignedSchools].sort((a, b) => a.npsn.localeCompare(b.npsn))
    const batch = await t.mutation(api.batches.createBatch, {
      sessionToken: sppg01.sessionToken,
      kitchenId: gate01.kitchen._id,
      nonce: nonceRes.nonce,
      portionTier: 'LARGE_15K',
      expectedBudgetTotalIdr: 15_000,
      menuName: 'Nasi Putih, Ayam Bakar Madu, Tumis Brokoli Wortel, Tempe Goreng, Pisang',
      allergens: ['Kedelai'],
      plannedComponents: {
        stapleCarb: 'Nasi Putih 150g',
        animalProtein: 'Ayam Bakar Madu 80g',
        plantProtein: 'Tempe Goreng 45g',
        vegetable: 'Tumis Brokoli Wortel 90g',
        freshFruit: 'Pisang Cavendish 1 buah',
      },
      referencePhotoId: refPhotoId,
      referencePhotoSha256: VALID_REF_SHA256,
      holdingMethod: 'AMBIENT',
      dispatchTempC: 65.8,
      sampleBankStored: true,
      sampleBankPhotoId,
      recipients: sortedSchools.map((s) => ({
        schoolId: s._id,
        portionCount: s.studentCount,
      })),
    })

    expect(batch.deliveries).toHaveLength(3)
    expect(new Set(batch.deliveries.map((d) => d.qrToken)).size).toBe(3)
    expect(batch.budgetTotalIdr).toBe(15_000)
    expect(batch.rawFoodBudgetIdr).toBe(10_000)
    expect(batch.maxSafeMinutes).toBe(240)

    const d1 = batch.deliveries.find((d) => d.npsn === '90330101')!
    const d2 = batch.deliveries.find((d) => d.npsn === '90330102')!
    const d3 = batch.deliveries.find((d) => d.npsn === '90330103')!

    // ── Step 3: F3 School PIC QR Check, SPS-3 Lock & F4 Graduated Hold ────────────────
    const pic1 = await t.action(api.auth.loginSchoolPic, {
      schoolId: school1._id,
      pin: '202601',
    })
    const pic2 = await t.action(api.auth.loginSchoolPic, {
      schoolId: school2._id,
      pin: '202602',
    })
    const pic3 = await t.action(api.auth.loginSchoolPic, {
      schoolId: school3._id,
      pin: '202603',
    })
    const outsiderPic = await t.action(api.auth.loginSchoolPic, {
      schoolId: outsiderSchool._id,
      pin: '202604',
    })

    const lookup1 = await t.query(api.batches.getBatchByQrToken, {
      qrToken: d1.qrToken,
      sessionToken: pic1.sessionToken,
    })
    const lookup2 = await t.query(api.batches.getBatchByQrToken, {
      qrToken: d2.qrToken,
      sessionToken: pic2.sessionToken,
    })
    const lookup3 = await t.query(api.batches.getBatchByQrToken, {
      qrToken: d3.qrToken,
      sessionToken: pic3.sessionToken,
    })
    expect(lookup1?.isAuthorizedRecipient).toBe(true)
    expect(lookup2?.isAuthorizedRecipient).toBe(true)
    expect(lookup3?.isAuthorizedRecipient).toBe(true)

    const outsiderLookup = await t.query(api.batches.getBatchByQrToken, {
      qrToken: d1.qrToken,
      sessionToken: outsiderPic.sessionToken,
    })
    expect(outsiderLookup?.isAuthorizedRecipient).toBe(false)

    await expectConvexErrorAndCleanUiMessage(
      t.mutation(api.prechecks.submitPrecheck, {
        sessionToken: outsiderPic.sessionToken,
        mode: 'PASSPORT',
        deliveryId: d1.deliveryId,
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

    // School 1 submits ANOMALY -> LOCAL_HOLD (never leaked on public board)
    const school1PhotoId = await storeTestWebpBlob(t, 2048)
    await verifyTestPhoto(t, pic1.sessionToken, school1PhotoId)
    const anomaly1 = await t.mutation(api.prechecks.submitPrecheck, {
      sessionToken: pic1.sessionToken,
      mode: 'PASSPORT',
      deliveryId: d1.deliveryId,
      safetyChecks: { ...ALL_PASS_SAFETY, odorFresh: false, tasteCheckPassed: false },
      pciBreakdown: DEFAULT_PCI_INPUT,
      decision: 'ANOMALY',
      reportType: 'ORGANOLEPTIC',
      actualPhotoId: school1PhotoId,
      photoSha256: VALID_ACTUAL_SHA256,
      sampleSecured: true,
      legalAttested: true,
    })
    expect(anomaly1.holdStage).toBe('LOCAL_HOLD')
    expect(anomaly1.batchStatus).toBe('LOCAL_HOLD')
    expect(anomaly1.requiredQuorum).toBe(2)

    const boardDuringLocalHold = await t.query(api.transparency.getPublicBoard, {
      isSandbox: false,
    })
    const cardDuringLocalHold = boardDuringLocalHold.janjiVsSajiCards.find(
      (c) => c.batchId === batch.batchId,
    )
    expect(cardDuringLocalHold).toBeDefined()
    expect(cardDuringLocalHold?.publicStatus).toBe('SERVED_OR_ACTIVE')
    assertPublicPayloadSafe(boardDuringLocalHold)

    // School 2 submits ANOMALY -> quorum Q(3)=2 reached -> PRECAUTIONARY_HOLD locks School 3
    const school2PhotoId = await storeTestWebpBlob(t, 2048)
    await verifyTestPhoto(t, pic2.sessionToken, school2PhotoId)
    const anomaly2 = await t.mutation(api.prechecks.submitPrecheck, {
      sessionToken: pic2.sessionToken,
      mode: 'PASSPORT',
      deliveryId: d2.deliveryId,
      safetyChecks: { ...ALL_PASS_SAFETY, odorFresh: false, textureCookedNormal: false },
      pciBreakdown: DEFAULT_PCI_INPUT,
      decision: 'ANOMALY',
      reportType: 'ORGANOLEPTIC',
      actualPhotoId: school2PhotoId,
      photoSha256: VALID_ACTUAL_SHA256,
      sampleSecured: true,
      legalAttested: true,
    })
    expect(anomaly2.holdStage).toBe('PRECAUTIONARY_HOLD')
    expect(anomaly2.batchStatus).toBe('PRECAUTIONARY_HOLD')
    expect(anomaly2.anomalySchoolCount).toBe(2)

    const lookup3Locked = await t.query(api.batches.getBatchByQrToken, {
      qrToken: d3.qrToken,
      sessionToken: pic3.sessionToken,
    })
    expect(lookup3Locked?.batch.status).toBe('PRECAUTIONARY_HOLD')
    expect(lookup3Locked?.delivery.deliveryStatus).toBe('HOLD_LOCKED')

    const school3Alerts = await t.query(api.prechecks.getSchoolActiveAlerts, {
      sessionToken: pic3.sessionToken,
    })
    const activeHoldForSchool3 = school3Alerts.find((a) => a.batchId === batch.batchId)
    expect(activeHoldForSchool3).toBeDefined()
    expect(activeHoldForSchool3?.stage).toBe('PRECAUTIONARY_HOLD')
    expect(activeHoldForSchool3?.deliveryStatus).toBe('HOLD_LOCKED')
    expect(activeHoldForSchool3?.securedAckAt).toBeNull()

    const securedAck = await t.mutation(api.prechecks.confirmOmprengSecured, {
      sessionToken: pic3.sessionToken,
      deliveryId: d3.deliveryId,
    })
    expect(securedAck.deliveryStatus).toBe('SECURED_ACK')
    expect(securedAck.securedAckAt).toBeGreaterThan(0)

    // ── Step 4: Regulator Blast-Radius Inspection, Class I Recall & Clearance ──────────
    const feedBeforeRecall = await t.query(api.killswitch.listBlastRadiusFeed, {
      sessionToken: regulator.sessionToken,
    })
    const blastItem = feedBeforeRecall.find((item) => item.batchId === batch.batchId)
    expect(blastItem).toBeDefined()
    expect(blastItem?.status).toBe('PRECAUTIONARY_HOLD')
    expect(blastItem?.nodes).toHaveLength(3)
    expect(blastItem?.securedAckCount).toBe(1)
    expect(
      blastItem?.nodes.find((node) => node.npsn === '90330103')?.deliveryStatus,
    ).toBe('SECURED_ACK')

    const recallRes = await t.mutation(api.killswitch.escalateOfficialRecall, {
      sessionToken: regulator.sessionToken,
      batchId: batch.batchId,
      reason:
        'Verifikasi pengawas mengonfirmasi anomali organoleptik pada 2 sekolah penerima di Tembalang.',
    })
    expect(recallRes.status).toBe('OFFICIAL_RECALL_CLASS_I')

    const clearRes = await t.mutation(api.killswitch.clearBatchWithNote, {
      sessionToken: regulator.sessionToken,
      batchId: batch.batchId,
      clearanceNote:
        'Bank Sampel 2×24 jam telah diperiksa Dinkes dan seluruh ompreng sekolah selesai ditarik serta disanitasi.',
    })
    expect(clearRes.status).toBe('RESOLVED_CLEARED')

    // ── Step 5: F5 Citizen Report, Hak Jawab & F6 Audit Chain + Formulir 1 Dossier ────
    const publicReport = await t.mutation(api.transparency.submitPublicReport, {
      sppgId: gate01.kitchen._id,
      schoolId: school1._id,
      deliveryId: d1.deliveryId,
      category: 'SENSORY_CONCERN',
      noteCode: 'AROMA_UNUSUAL_REPORTED',
      isSandbox: false,
    })
    expect(publicReport.status).toBe('DILAPORKAN')

    const clarification = await t.mutation(api.transparency.submitSppgClarification, {
      sessionToken: sppg01.sessionToken,
      sppgId: gate01.kitchen._id,
      targetBatchId: batch.batchId,
      responseText:
        'SPPG Tembalang 01 telah menyerahkan Bank Sampel 2×24 jam ke Dinkes dan melakukan sterilisasi wadah distribusi sebelum pengiriman berikutnya.',
    })
    expect(clarification.clarificationId).toBeDefined()
    expect(clarification.auditLogId).toBeDefined()

    const finalBoard = await t.query(api.transparency.getPublicBoard, { isSandbox: false })
    const finalCard = finalBoard.janjiVsSajiCards.find((c) => c.batchId === batch.batchId)
    expect(finalCard?.publicStatus).toBe('RESOLVED_CLEARED')
    expect(finalCard?.clarifications).toHaveLength(1)
    expect(finalBoard.recentPublicReports.some((r) => r._id === publicReport.reportId)).toBe(true)
    assertPublicPayloadSafe(finalBoard)

    const chainVerification = await t.query(api.auditTrail.verifyChain, {
      sessionToken: regulator.sessionToken,
      limit: 100,
    })
    expect(chainVerification.valid).toBe(true)
    expect(chainVerification.brokenIndex).toBeNull()
    expect(chainVerification.reason).toBeNull()
    expect(chainVerification.headHash).toMatch(/^[0-9a-f]{64}$/)

    const eventTypes = new Set(chainVerification.chainRecords.map((r) => r.eventType))
    for (const expectedEvent of [
      'BATCH_SEALED',
      'PRECHECK_SUBMITTED',
      'LOCAL_HOLD_TRIGGERED',
      'PRECAUTIONARY_HOLD_TRIGGERED',
      'OMPRENG_SECURED_ACK',
      'OFFICIAL_RECALL_ISSUED',
      'BATCH_CLEARED',
      'PUBLIC_REPORT_SUBMITTED',
      'SPPG_CLARIFIED',
    ]) {
      expect(eventTypes.has(expectedEvent)).toBe(true)
    }

    const independentCheck = verifyAuditChain(
      chainVerification.chainRecords.map((row) => ({
        prevHash: row.prevHash,
        eventType: row.eventType,
        entityType: row.entityType,
        entityId: row.entityId,
        actorRole: row.actorRole,
        payloadCanonical: row.payloadJson,
        createdAt: row.createdAt,
        sha256Hash: row.sha256Hash,
      })),
    )
    expect(independentCheck.valid).toBe(true)

    const dossier = await t.query(api.auditTrail.getIncidentDossier, {
      sessionToken: regulator.sessionToken,
      batchId: batch.batchId,
    })
    expect(dossier).not.toBeNull()
    expect(dossier!.dossierChecksumSha256).toMatch(/^[0-9a-f]{64}$/)
    expect(dossier!.batch.batchCode).toBe(batch.batchCode)
    expect(dossier!.batch.status).toBe('RESOLVED_CLEARED')
    expect(dossier!.batch.sampleBankStored).toBe(true)
    expect(dossier!.kitchen.kitchenCode).toBe('SPPG-SMG-01')
    expect(dossier!.formulir1Summary.totalRecipientSchools).toBe(3)
    expect(dossier!.formulir1Summary.totalPortionsDispatched).toBe(
      sortedSchools.reduce((sum, s) => sum + s.studentCount, 0),
    )
    expect(dossier!.formulir1Summary.totalPrechecksSubmitted).toBe(2)
    expect(dossier!.formulir1Summary.anomalySchoolCount).toBe(2)
    expect(dossier!.formulir1Summary.requiredQuorum).toBe(2)
    expect(dossier!.formulir1Summary.samplesSecuredAtSchoolsCount).toBe(2)
    expect(dossier!.formulir1Summary.securedAckSchoolsCount).toBe(1)
    expect(dossier!.formulir1Summary.firstAnomalyAt).not.toBeNull()
    expect(dossier!.formulir1Summary.holdTriggeredAt).not.toBeNull()
    expect(dossier!.formulir1Summary.resolvedAt).not.toBeNull()
    expect(dossier!.deliveries).toHaveLength(3)
    expect(dossier!.recallEvents.map((r) => r.stage)).toEqual([
      'LOCAL_HOLD',
      'PRECAUTIONARY_HOLD',
      'OFFICIAL_RECALL_CLASS_I',
      'RESOLVED_CLEARED',
    ])
    expect(dossier!.clarifications).toHaveLength(1)
    expect(dossier!.chainVerification.valid).toBe(true)
    expect(dossier!.relatedAuditEntries.length).toBeGreaterThanOrEqual(8)
    assertZeroPii(dossier)
  })
})
