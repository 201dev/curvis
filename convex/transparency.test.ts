/// <reference types="vite/client" />
import { convexTest } from 'convex-test'
import rateLimiterTest from '@convex-dev/rate-limiter/test'
import { ConvexError, type Value } from 'convex/values'
import { describe, expect, it } from 'vitest'
import { api, internal } from './_generated/api'
import schema from './schema'
import { verifyAuditChain } from '../src/lib/hashChain'
import { DEFAULT_PCI_INPUT } from '../src/lib/pci'

const modules = import.meta.glob(['./**/*.ts', '!./**/*.test.ts'])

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
    let parsed: { code?: string; status?: number } = {}
    if (typeof rawData === 'string') {
      try {
        parsed = JSON.parse(rawData) as typeof parsed
      } catch {
        parsed = { code: rawData }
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

describe('S2-E1 F5 Public Transparency Board, Zero-PII Reports & Hak Jawab SPPG (Issues #27-#28)', () => {
  it('keeps each kitchen average when another kitchen has over 250 newer checks', async () => {
    const t = convexTest(schema, modules)
    rateLimiterTest.register(t)
    await t.mutation(internal.seed.seedProduction, {})
    const before = await t.query(api.transparency.getPublicBoard, { isSandbox: false })
    const kitchen = before.kitchens.find((k) => k.avgPciScore !== null)!
    const other = before.kitchens.find((k) => k._id !== kitchen._id)!
    await t.run(async (ctx) => {
      const example = (await ctx.db.query('schoolPrechecks').first())!
      const { _id, _creationTime, ...data } = example
      void _id
      void _creationTime
      for (let i = 0; i < 251; i++) {
        await ctx.db.insert('schoolPrechecks', { ...data, kitchenId: other._id })
      }
    })
    const after = await t.query(api.transparency.getPublicBoard, { isSandbox: false })
    expect(after.kitchens.find((k) => k._id === kitchen._id)?.avgPciScore).toBe(kitchen.avgPciScore)
  })

  it('serves Zero-Login Zero-PII board, hides internal LOCAL_HOLD from public, and filters by district/SLHS', async () => {
    const t = convexTest(schema, modules)
    rateLimiterTest.register(t)
    await t.mutation(internal.seed.seedProduction, {})

    // Trigger a single-school LOCAL_HOLD on B-SMG-01-ACTIVE
    const activeBatch = await t.run(async (ctx) => {
      return await ctx.db
        .query('foodBatches')
        .withIndex('by_code', (q) => q.eq('batchCode', 'B-SMG-01-ACTIVE'))
        .unique()
    })
    expect(activeBatch).not.toBeNull()

    const firstDelivery = await t.run(async (ctx) => {
      return await ctx.db
        .query('batchDeliveries')
        .withIndex('by_batch', (q) => q.eq('batchId', activeBatch!._id))
        .first()
    })
    expect(firstDelivery).not.toBeNull()

    const pic1 = await t.action(api.auth.loginSchoolPic, {
      schoolId: firstDelivery!.schoolId,
      pin: '202601',
    })
    await t.mutation(api.prechecks.submitPrecheck, {
      sessionToken: pic1.sessionToken,
      mode: 'PASSPORT',
      deliveryId: firstDelivery!._id,
      safetyChecks: {
        withinTimeWindow: true,
        containerIntactClean: true,
        colorNormal: true,
        odorFresh: false,
        textureCookedNormal: true,
        tasteCheckPassed: false,
      },
      pciBreakdown: { ...DEFAULT_PCI_INPUT },
      decision: 'ANOMALY',
      reportType: 'ORGANOLEPTIC',
      sampleSecured: true,
      legalAttested: true,
    })

    // Query public board with ZERO sessionToken
    const board = await t.query(api.transparency.getPublicBoard, { isSandbox: false })
    expect(board.summary.totalKitchens).toBe(6)
    expect(board.summary.totalSchools).toBe(18)
    expect(board.summary.avgPciScore).not.toBeNull()
    expect(board.summary.onTimeRatePct).not.toBeNull()
    expect(board.janjiVsSajiCards.length).toBeGreaterThanOrEqual(4)

    // CRITICAL (MK 115/2024): LOCAL_HOLD must NEVER surface as a public hold alarm or leak ANOMALY sample
    const activeCard = board.janjiVsSajiCards.find((c) => c.batchCode === 'B-SMG-01-ACTIVE')
    expect(activeCard).toBeDefined()
    expect(activeCard!.publicStatus).toBe('SERVED_OR_ACTIVE')
    expect(activeCard!.publicStatusLabel).not.toContain('LOCAL_HOLD')
    expect(activeCard!.schoolSamples.some((s) => s.decision === 'ANOMALY')).toBe(false)
    expect(
      activeCard!.schoolSamples.some((s) => s.schoolId === firstDelivery!.schoolId),
    ).toBe(false)

    // Once quorum escalates batch to PRECAUTIONARY_HOLD, samples become visible alongside neutral hold status
    const secondDelivery = await t.run(async (ctx) => {
      const deliveries = await ctx.db
        .query('batchDeliveries')
        .withIndex('by_batch', (q) => q.eq('batchId', activeBatch!._id))
        .collect()
      return deliveries.find((d) => d._id !== firstDelivery!._id) ?? null
    })
    expect(secondDelivery).not.toBeNull()
    const pic2 = await t.action(api.auth.loginSchoolPic, {
      schoolId: secondDelivery!.schoolId,
      pin: '202602',
    })
    await t.mutation(api.prechecks.submitPrecheck, {
      sessionToken: pic2.sessionToken,
      mode: 'PASSPORT',
      deliveryId: secondDelivery!._id,
      safetyChecks: {
        withinTimeWindow: true,
        containerIntactClean: true,
        colorNormal: true,
        odorFresh: false,
        textureCookedNormal: true,
        tasteCheckPassed: false,
      },
      pciBreakdown: { ...DEFAULT_PCI_INPUT },
      decision: 'ANOMALY',
      reportType: 'ORGANOLEPTIC',
      sampleSecured: true,
      legalAttested: true,
    })
    const boardAfterQuorum = await t.query(api.transparency.getPublicBoard, { isSandbox: false })
    const holdCard = boardAfterQuorum.janjiVsSajiCards.find(
      (c) => c.batchCode === 'B-SMG-01-ACTIVE',
    )
    expect(holdCard!.publicStatus).toBe('HOLD_VERIFICATION')
    expect(holdCard!.schoolSamples.filter((s) => s.decision === 'ANOMALY')).toHaveLength(2)

    // Zero-PII / Zero-Individual-Naming check on serialized payload
    const serialized = JSON.stringify(board)
    expect(serialized).not.toContain('passwordHash')
    expect(serialized).not.toContain('reporterIdentities')
    expect(serialized).not.toContain('reliabilityScore')

    // District filter works cleanly
    const tembalang = await t.query(api.transparency.getPublicBoard, {
      isSandbox: false,
      district: 'Tembalang',
    })
    expect(tembalang.kitchens).toHaveLength(1)
    expect(tembalang.kitchens[0]!.kitchenCode).toBe('SPPG-SMG-01')
  })

  it('accepts Zero-PII citizen reports without altering batch status, enforces Hak Jawab ownership, and keeps SHA-256 chain unbroken', async () => {
    const t = convexTest(schema, modules)
    rateLimiterTest.register(t)
    await t.mutation(internal.seed.seedProduction, {})

    const boardBefore = await t.query(api.transparency.getPublicBoard, { isSandbox: false })
    const sppg01 = boardBefore.kitchens.find((k) => k.kitchenCode === 'SPPG-SMG-01')!
    const sppg02 = boardBefore.kitchens.find((k) => k.kitchenCode === 'SPPG-SMG-02')!
    const school01 = sppg01.assignedSchools[0]!
    const school04 = sppg02.assignedSchools[0]!

    // 1. Reject invalid / free-text noteCode
    await expectConvexErrorCode(
      t.mutation(api.transparency.submitPublicReport, {
        sppgId: sppg01._id,
        schoolId: school01._id,
        category: 'PORTION_MISMATCH',
        noteCode: 'FREE_TEXT_ACCUSATION',
        isSandbox: false,
      }),
      'INVALID_NOTE_CODE',
      400,
    )

    // 2. Reject mismatched school-to-kitchen pair
    await expectConvexErrorCode(
      t.mutation(api.transparency.submitPublicReport, {
        sppgId: sppg01._id,
        schoolId: school04._id,
        category: 'PORTION_MISMATCH',
        noteCode: 'PORTION_BELOW_REFERENCE',
        isSandbox: false,
      }),
      'SCHOOL_KITCHEN_MISMATCH',
      400,
    )

    // 3. Submit valid Zero-PII citizen report -> status DILAPORKAN, batch status unchanged
    const reportRes = await t.mutation(api.transparency.submitPublicReport, {
      sppgId: sppg01._id,
      schoolId: school01._id,
      category: 'PORTION_MISMATCH',
      noteCode: 'PORTION_BELOW_REFERENCE',
      isSandbox: false,
    })
    expect(reportRes.status).toBe('DILAPORKAN')

    const activeBatchAfterReport = await t.run(async (ctx) => {
      return await ctx.db
        .query('foodBatches')
        .withIndex('by_code', (q) => q.eq('batchCode', 'B-SMG-01-ACTIVE'))
        .unique()
    })
    expect(activeBatchAfterReport!.status).toBe('SEALED_SAFE')

    // 4. Hak Jawab SPPG guards: non-owner / wrong role rejected, owning sppg_operator succeeds
    const op01 = await t.action(api.auth.login, {
      email: 'sppg01@curvis.sim',
      password: 'curvis-sppg01-demo',
      expectedRole: 'sppg_operator',
    })
    const op02 = await t.action(api.auth.login, {
      email: 'sppg02@curvis.sim',
      password: 'curvis-sppg02-demo',
      expectedRole: 'sppg_operator',
    })
    const auditor = await t.action(api.auth.login, {
      email: 'auditor@curvis.sim',
      password: 'curvis-auditor-demo-2026',
      expectedRole: 'regulator_auditor',
    })

    const reply = (sessionToken: string, responseText = 'Kami telah memeriksa kembali takaran porsi.') =>
      t.mutation(api.transparency.replyToPublicReport, {
        sessionToken, reportId: reportRes.reportId, responseText,
      })
    await expectConvexErrorCode(reply(op02.sessionToken), 'FORBIDDEN', 403)
    await expectConvexErrorCode(reply(auditor.sessionToken), 'FORBIDDEN', 403)
    await expectConvexErrorCode(reply(op01.sessionToken, '   pendek   '), 'INVALID_REPLY', 400)
    await expectConvexErrorCode(reply(op01.sessionToken, 'Hubungi 081234567890'), 'PRIVATE_DATA', 400)
    await reply(op01.sessionToken)
    await expectConvexErrorCode(reply(op01.sessionToken), 'ALREADY_REPLIED', 409)

    // Wrong role rejected
    await expectConvexErrorCode(
      t.mutation(api.transparency.submitSppgClarification, {
        sessionToken: auditor.sessionToken,
        sppgId: sppg01._id,
        targetBatchId: activeBatchAfterReport!._id,
        responseText: 'Klarifikasi resmi yang seharusnya hanya dikirim operator SPPG.',
      }),
      'FORBIDDEN',
      403,
    )

    // Other kitchen operator rejected
    await expectConvexErrorCode(
      t.mutation(api.transparency.submitSppgClarification, {
        sessionToken: op02.sessionToken,
        sppgId: sppg01._id,
        targetBatchId: activeBatchAfterReport!._id,
        responseText: 'Operator dapur lain tidak boleh mengisi Hak Jawab dapur ini.',
      }),
      'FORBIDDEN',
      403,
    )

    // Short text rejected
    await expectConvexErrorCode(
      t.mutation(api.transparency.submitSppgClarification, {
        sessionToken: op01.sessionToken,
        sppgId: sppg01._id,
        targetBatchId: activeBatchAfterReport!._id,
        responseText: 'Terlalu pendek',
      }),
      'CLARIFICATION_TOO_SHORT',
      400,
    )

    // Valid Hak Jawab succeeds & shows up side-by-side on public board
    const clarRes = await t.mutation(api.transparency.submitSppgClarification, {
      sessionToken: op01.sessionToken,
      sppgId: sppg01._id,
      targetBatchId: activeBatchAfterReport!._id,
      responseText:
        'SPPG Tembalang 01 mengonfirmasi seluruh porsi telah ditimbang sesuai standar bahan baku Rp10.000 dan bukti Bank Sampel tersimpan pada suhu 4°C.',
    })
    expect(clarRes.clarificationId).toBeDefined()
    expect(clarRes.auditLogId).toBeDefined()

    const boardAfter = await t.query(api.transparency.getPublicBoard, { isSandbox: false })
    const activeCard = boardAfter.janjiVsSajiCards.find((c) => c.batchCode === 'B-SMG-01-ACTIVE')
    expect(activeCard!.clarifications.length).toBeGreaterThanOrEqual(1)
    expect(activeCard!.clarifications[0]!.responseText).toContain('SPPG Tembalang 01')
    expect(boardAfter.recentPublicReports.find((r) => r._id === reportRes.reportId)).toMatchObject({
      status: 'DILAPORKAN',
      reply: { text: 'Kami telah memeriksa kembali takaran porsi.', photoUrl: null },
    })

    // SPPG operator cannot verify citizen reports, regulator can advance status (#11)
    await expectConvexErrorCode(
      t.mutation(api.transparency.updatePublicReportStatus, {
        sessionToken: op01.sessionToken,
        reportId: reportRes.reportId,
        status: 'DIVERIFIKASI',
      }),
      'FORBIDDEN',
      403,
    )
    const verified = await t.mutation(api.transparency.updatePublicReportStatus, {
      sessionToken: auditor.sessionToken,
      reportId: reportRes.reportId,
      status: 'DIVERIFIKASI',
    })
    expect(verified.status).toBe('DIVERIFIKASI')
    const resolved = await t.mutation(api.transparency.updatePublicReportStatus, {
      sessionToken: auditor.sessionToken,
      reportId: reportRes.reportId,
      status: 'DITINDAKLANJUTI',
    })
    expect(resolved.status).toBe('DITINDAKLANJUTI')

    // Verify unbroken SHA-256 audit chain across entire production partition
    const auditRows = await t.run(async (ctx) => {
      return await ctx.db
        .query('auditLogs')
        .withIndex('by_sandbox_created', (q) => q.eq('isSandbox', false))
        .order('asc')
        .collect()
    })
    const chainCheck = verifyAuditChain(
      auditRows.map((row) => ({
        entityType: row.entityType,
        entityId: row.entityId,
        eventType: row.eventType,
        actorRole: row.actorRole,
        payloadCanonical: row.payloadJson,
        prevHash: row.prevHash,
        sha256Hash: row.sha256Hash,
        createdAt: row.createdAt,
      })),
    )
    expect(chainCheck.valid).toBe(true)
    expect(auditRows.some((r) => r.eventType === 'PUBLIC_REPORT_SUBMITTED')).toBe(true)
    expect(auditRows.filter((r) => r.eventType === 'SPPG_CLARIFIED' && r.entityId === reportRes.reportId)).toHaveLength(1)
  })

  it('excludes expired VALID kitchens from validSlhsCount and VALID filter on getPublicBoard', async () => {
    const t = convexTest(schema, modules)
    rateLimiterTest.register(t)
    await t.mutation(internal.seed.seedProduction, {})

    const before = await t.query(api.transparency.getPublicBoard, { isSandbox: false })
    const sppg01 = before.kitchens.find((k) => k.kitchenCode === 'SPPG-SMG-01')!

    await t.run(async (ctx) => {
      await ctx.db.patch(sppg01._id, {
        slhsStatus: 'VALID',
        slhsExpiresAt: Date.now() - 60_000,
      })
    })

    const after = await t.query(api.transparency.getPublicBoard, { isSandbox: false })
    expect(after.summary.validSlhsCount).toBe(before.summary.validSlhsCount - 1)
    expect(after.kitchens.find((k) => k._id === sppg01._id)?.slhsStatus).toBe('EXPIRED')

    const validFiltered = await t.query(api.transparency.getPublicBoard, {
      isSandbox: false,
      slhsStatus: 'VALID',
    })
    expect(validFiltered.kitchens.some((k) => k._id === sppg01._id)).toBe(false)
  })

  it('scales getPublicBoard cleanly across 70+ active kitchens and skips card queries when includeCards is false', async () => {
    const t = convexTest(schema, modules)
    rateLimiterTest.register(t)
    await t.mutation(internal.seed.seedProduction, {})

    await t.run(async (ctx) => {
      const templateKitchen = (await ctx.db.query('sppgKitchens').first())!
      const templatePrecheck = (await ctx.db.query('schoolPrechecks').first())!
      const { _id: _kId, _creationTime: _kCt, ...kitchenBase } = templateKitchen
      const { _id: _pId, _creationTime: _pCt, ...precheckBase } = templatePrecheck
      void _kId
      void _kCt
      void _pId
      void _pCt

      for (let i = 0; i < 65; i += 1) {
        const kId = await ctx.db.insert('sppgKitchens', {
          ...kitchenBase,
          kitchenCode: `SPPG-SCALE-${String(i + 1).padStart(3, '0')}`,
          name: `SPPG Skala ${i + 1}`,
          isSandbox: false,
        })
        await ctx.db.insert('schoolPrechecks', {
          ...precheckBase,
          kitchenId: kId,
          isSandbox: false,
        })
      }
    })

    const mapOnly = await t.query(api.transparency.getPublicBoard, {
      isSandbox: false,
      includeCards: false,
    })
    expect(mapOnly.summary.totalKitchens).toBe(71)
    expect(mapOnly.kitchens).toHaveLength(71)
    expect(mapOnly.janjiVsSajiCards).toEqual([])

    const fullBoard = await t.query(api.transparency.getPublicBoard, {
      isSandbox: false,
      includeCards: true,
    })
    expect(fullBoard.kitchens).toHaveLength(71)
    expect(fullBoard.janjiVsSajiCards.length).toBeGreaterThanOrEqual(4)
  })
})
