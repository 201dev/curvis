import { testPhoto, testPhotoHash, verifyTestPhoto } from './testPhotos.test'
/// <reference types="vite/client" />
import { convexTest } from 'convex-test'
import rateLimiterTest from '@convex-dev/rate-limiter/test'
import { ConvexError, type Value } from 'convex/values'
import { describe, expect, it } from 'vitest'
import { api, internal } from './_generated/api'
import type { Id } from './_generated/dataModel'
import schema from './schema'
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

async function expectErrorCode(promise: Promise<unknown>, expectedCode: string) {
  try {
    await promise
    expect.unreachable(`Expected ConvexError(${expectedCode})`)
  } catch (err) {
    expect(err).toBeInstanceOf(ConvexError)
    const raw = (err as ConvexError<Value>).data
    const parsed = typeof raw === 'string' ? (JSON.parse(raw) as { code?: string }) : (raw as { code?: string })
    expect(parsed.code).toBe(expectedCode)
  }
}

async function storeWebp(t: ReturnType<typeof convexTest>): Promise<Id<'_storage'>> {
  return t.run(async (ctx) => ctx.storage.store(new Blob([testPhoto], { type: 'image/webp' })))
}

describe('S2-E3 Pre-Demo Dataset Refresh & Natural F1-F6 E2E Rehearsal (Issues #36 & #38)', () => {
  it('refreshes main Semarang dataset without touching sandbox rows and runs F1-F6 cleanly with unbroken SHA-256 chain', async () => {
    const t = convexTest(schema, modules)
    rateLimiterTest.register(t)
    await t.mutation(internal.seed.seedAll, {})

    const sandboxBefore = await t.query(api.kitchens.listKitchens, { isSandbox: true })
    expect(sandboxBefore).toHaveLength(6)

    // Pre-demo CLI refresh wipes & re-seeds isSandbox: false only
    const refreshed = await t.mutation(internal.seed.refreshDemoDataset, {
      confirmReset: 'REFRESH_SEMARANG_DEMO',
    })
    expect(refreshed.deletedCount).toBeGreaterThan(0)
    expect(refreshed.counts.kitchens).toBe(6)
    expect(refreshed.counts.schools).toBe(18)

    const sandboxAfter = await t.query(api.kitchens.listKitchens, { isSandbox: true })
    expect(sandboxAfter).toHaveLength(6)

    // F1: Suspended SPPG-SMG-05 is blocked server-side with SLHS_NOT_VALID
    const sppg05 = await t.action(api.auth.login, {
      email: 'sppg05@curvis.sim',
      password: 'curvis-sppg05-demo',
      expectedRole: 'sppg_operator',
    })
    const gate05 = await t.query(api.kitchens.getMyKitchenGateStatus, {
      sessionToken: sppg05.sessionToken,
    })
    await expectErrorCode(
      t.mutation(api.batches.issueBatchNonce, {
        sessionToken: sppg05.sessionToken,
        kitchenId: gate05.kitchen._id,
      }),
      'SLHS_NOT_VALID',
    )

    // F2: Valid SPPG-SMG-01 seals a fresh batch with 4-digit nonce, >=60C, and Bank Sampel 2x24h
    const sppg01 = await t.action(api.auth.login, {
      email: 'sppg01@curvis.sim',
      password: 'curvis-sppg01-demo',
      expectedRole: 'sppg_operator',
    })
    const gate01 = await t.query(api.kitchens.getMyKitchenGateStatus, {
      sessionToken: sppg01.sessionToken,
    })
    const [refPhotoId, samplePhotoId] = await Promise.all([storeWebp(t), storeWebp(t)])
    await verifyTestPhoto(t, sppg01.sessionToken, refPhotoId)
    await verifyTestPhoto(t, sppg01.sessionToken, samplePhotoId)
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
        animalProtein: 'Ayam Bakar 80g',
        plantProtein: 'Tempe Bacem 45g',
        vegetable: 'Tumis Buncis 80g',
        freshFruit: 'Pisang 1 buah',
      },
      holdingMethod: 'AMBIENT',
      dispatchTempC: 66.2,
      sampleBankStored: true,
      referencePhotoId: refPhotoId,
      referencePhotoSha256: VALID_SHA256,
      sampleBankPhotoId: samplePhotoId,
      recipients: gate01.assignedSchools.map((s) => ({
        schoolId: s._id,
        portionCount: s.studentCount,
      })),
    })
    expect(batch.deliveries).toHaveLength(3)

    // F3: Non-recipient school blocked by SPS-3 Dispatch Lock
    const [d0, d1, d2] = batch.deliveries
    const allSchools = await t.query(api.auth.listLoginSchools, { isSandbox: false })
    const outsiderSchool = allSchools.find(
      (s) => !batch.deliveries.some((d) => d.schoolId === s._id),
    )!
    const outsiderPic = await t.action(api.auth.loginSchoolPic, {
      schoolId: outsiderSchool._id,
      pin: '202604',
    })
    await expectErrorCode(
      t.mutation(api.prechecks.submitPrecheck, {
        sessionToken: outsiderPic.sessionToken,
        mode: 'PASSPORT',
        deliveryId: d0!.deliveryId,
        safetyChecks: ALL_PASS_SAFETY,
        pciBreakdown: DEFAULT_PCI_INPUT,
        decision: 'PASS',
        reportType: 'ORGANOLEPTIC',
        sampleSecured: false,
        legalAttested: true,
      }),
      'FORBIDDEN_NOT_BATCH_RECIPIENT',
    )

    // F4: School 1 anomaly -> LOCAL_HOLD (hidden from public), School 2 -> PRECAUTIONARY_HOLD on School 3
    const pic0 = await t.action(api.auth.loginSchoolPic, { schoolId: d0!.schoolId, pin: '202601' })
    const pic1 = await t.action(api.auth.loginSchoolPic, { schoolId: d1!.schoolId, pin: '202602' })
    const pic2 = await t.action(api.auth.loginSchoolPic, { schoolId: d2!.schoolId, pin: '202603' })

    const r1 = await t.mutation(api.prechecks.submitPrecheck, {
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
    expect(r1.holdStage).toBe('LOCAL_HOLD')

    const publicDuringLocal = await t.query(api.transparency.getPublicBoard, { isSandbox: false })
    const localCard = publicDuringLocal.janjiVsSajiCards.find((c) => c.batchId === batch.batchId)
    expect(localCard!.publicStatus).toBe('SERVED_OR_ACTIVE')

    const r2 = await t.mutation(api.prechecks.submitPrecheck, {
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
    expect(r2.holdStage).toBe('PRECAUTIONARY_HOLD')

    const school3Alerts = await t.query(api.prechecks.getSchoolActiveAlerts, {
      sessionToken: pic2.sessionToken,
    })
    expect(school3Alerts.some((a) => a.batchId === batch.batchId && a.stage === 'PRECAUTIONARY_HOLD')).toBe(
      true,
    )

    const ack = await t.mutation(api.prechecks.confirmOmprengSecured, {
      sessionToken: pic2.sessionToken,
      deliveryId: d2!.deliveryId,
    })
    expect(ack.deliveryStatus).toBe('SECURED_ACK')

    // F5: Anonymous Zero-PII citizen report + SPPG Hak Jawab + Regulator clearance
    const report = await t.mutation(api.transparency.submitPublicReport, {
      sppgId: gate01.kitchen._id,
      schoolId: d0!.schoolId,
      deliveryId: d0!.deliveryId,
      category: 'SENSORY_CONCERN',
      noteCode: 'AROMA_UNUSUAL_REPORTED',
      isSandbox: false,
    })
    expect(report.status).toBe('DILAPORKAN')

    await t.mutation(api.transparency.submitSppgClarification, {
      sessionToken: sppg01.sessionToken,
      sppgId: gate01.kitchen._id,
      targetBatchId: batch.batchId,
      responseText:
        'SPPG Tembalang 01 menyerahkan Bank Sampel 2x24 jam ke Dinkes untuk verifikasi organoleptik.',
    })

    const auditor = await t.action(api.auth.login, {
      email: 'auditor@curvis.sim',
      password: 'curvis-auditor-demo-2026',
      expectedRole: 'regulator_auditor',
    })
    await t.mutation(api.killswitch.clearBatchWithNote, {
      sessionToken: auditor.sessionToken,
      batchId: batch.batchId,
      clearanceNote:
        'Hasil verifikasi Bank Sampel 4C oleh petugas Dinkes menyatakan sampel aman dan terklarifikasi.',
    })

    // F6: SHA-256 chain stays 100% intact & Incident Dossier Formulir 1 aggregates everything
    const chain = await t.query(api.auditTrail.verifyChain, {
      sessionToken: auditor.sessionToken,
    })
    expect(chain.valid).toBe(true)
    expect(chain.brokenIndex).toBeNull()

    const dossier = await t.query(api.auditTrail.getIncidentDossier, {
      sessionToken: auditor.sessionToken,
      batchId: batch.batchId,
    })
    expect(dossier).not.toBeNull()
    expect(dossier!.chainVerification.valid).toBe(true)
    expect(dossier!.clarifications.length).toBe(1)
    expect(dossier!.formulir1Summary.securedAckSchoolsCount).toBe(1)
    expect(dossier!.dossierChecksumSha256).toMatch(/^[0-9a-f]{64}$/)
  })
})
