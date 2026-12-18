import { v } from 'convex/values'
import { recordAuditEvent } from './lib/audit'
import { internalMutation } from './_generated/server'
import {
  populateSemarangPartition,
  seedCountsValidator,
  wipeSandboxPartition,
} from './lib/seedData'

/**
 * F7 Isolated Judge Sandbox 1-click transactional reset (CLI/internal only).
 * Wipes ONLY rows strictly filtered by `isSandbox === true` and re-seeds the
 * curated Kota & Kabupaten Semarang sandbox dataset within a single Convex transaction.
 */
export const resetSandbox = internalMutation({
  args: {},
  returns: v.object({
    deletedCount: v.number(),
    datasetLabel: v.string(),
    counts: seedCountsValidator,
  }),
  handler: async (ctx) => {
    const deletedCount = await wipeSandboxPartition(ctx)
    const counts = await populateSemarangPartition(ctx, true)

    return {
      deletedCount,
      datasetLabel: 'Mode Simulasi Sandbox (Kota & Kab. Semarang)',
      counts,
    }
  },
})

/**
 * Adds isolated, repeatable school alert examples to the sandbox partition.
 * Run after seedAll or resetSandbox. It never changes the main dataset.
 */
export const seedAlertScenarios = internalMutation({
  args: {},
  returns: v.object({ created: v.number(), existing: v.number() }),
  handler: async (ctx) => {
    const source = await ctx.db
      .query('foodBatches')
      .withIndex('by_code', (q) => q.eq('batchCode', 'B-SBX-01-ACTIVE'))
      .unique()
    if (!source) throw new Error('Jalankan seedAll atau resetSandbox terlebih dahulu.')

    const deliveries = await ctx.db
      .query('batchDeliveries')
      .withIndex('by_batch', (q) => q.eq('batchId', source._id))
      .collect()
    if (deliveries.length !== 3) throw new Error('Pengiriman contoh belum lengkap.')

    const scenarios = [
      { suffix: 'LOCAL', stage: 'LOCAL_HOLD', event: 'LOCAL_HOLD_TRIGGERED', reason: 'Satu sekolah melaporkan indikasi anomali aroma.', anomalies: 1 },
      { suffix: 'HOLD', stage: 'PRECAUTIONARY_HOLD', event: 'PRECAUTIONARY_HOLD_TRIGGERED', reason: 'Dua sekolah melaporkan indikasi anomali aroma.', anomalies: 2 },
      { suffix: 'EXPIRED', stage: 'AUTO_HOLD_EXPIRED', event: 'AUTO_HOLD_EXPIRED', reason: 'Batas waktu aman konsumsi telah terlampaui.', anomalies: 0 },
      { suffix: 'RECALL', stage: 'OFFICIAL_RECALL_CLASS_I', event: 'OFFICIAL_RECALL_ISSUED', reason: 'Penarikan resmi ditetapkan setelah verifikasi.', anomalies: 2 },
    ] as const
    let created = 0
    let existing = 0
    const now = Date.now()
    for (const scenario of scenarios) {
      const code = `B-SBX-01-${scenario.suffix}`
      const found = await ctx.db.query('foodBatches').withIndex('by_code', (q) => q.eq('batchCode', code)).unique()
      if (found) {
        existing += 1
        continue
      }
      const { _id, _creationTime, scheduledExpiryJobId, ...batch } = source
      void _id
      void _creationTime
      void scheduledExpiryJobId
      const cookedAt = scenario.stage === 'AUTO_HOLD_EXPIRED' ? now - 5 * 60 * 60_000 : now - 60 * 60_000
      const batchId = await ctx.db.insert('foodBatches', {
        ...batch,
        batchCode: code,
        cookingFinishedAt: cookedAt,
        expiresAt: cookedAt + batch.maxSafeMinutes * 60_000,
        status: scenario.stage,
        anomalySchoolCount: scenario.anomalies,
      })
      await recordAuditEvent(ctx, {
        entityType: 'foodBatches', entityId: batchId, eventType: 'BATCH_SEALED',
        actorRole: 'sppg_operator', payload: { batchCode: code, recipients: deliveries.length }, isSandbox: true,
      })
      for (let i = 0; i < deliveries.length; i += 1) {
        const delivery = deliveries[i]!
        const deliveryId = await ctx.db.insert('batchDeliveries', {
          batchId, schoolId: delivery.schoolId, serviceDate: delivery.serviceDate,
          qrToken: `QR-SBX-01-${scenario.suffix}-${i + 1}`,
          portionCount: delivery.portionCount,
          deliveryStatus: scenario.stage === 'LOCAL_HOLD' && i > 0 ? 'IN_TRANSIT' : 'HOLD_LOCKED',
          dispatchedAt: cookedAt + 10 * 60_000, isSandbox: true,
        })
        if (i < scenario.anomalies) {
          const precheckId = await ctx.db.insert('schoolPrechecks', {
            deliveryId, batchId, kitchenId: batch.kitchenId, schoolId: delivery.schoolId,
            mode: 'PASSPORT',
            safetyChecks: { withinTimeWindow: true, containerIntactClean: true, colorNormal: true, odorFresh: false, textureCookedNormal: true, tasteCheckPassed: false },
            pciBreakdown: { animalProtein: 'FULL', staple: 'FULL', vegetable: 'FULL', plantProtein: 'FULL', fruit: 'FULL', menuMatchesPlan: true, quotaAndLabelComplete: true },
            pciScore: 100, decision: 'ANOMALY', reportType: 'ORGANOLEPTIC',
            sampleSecured: true, legalAttestedAt: now, checkedAt: now, isSandbox: true,
          })
          await recordAuditEvent(ctx, {
            entityType: 'schoolPrechecks', entityId: precheckId, eventType: 'PRECHECK_SUBMITTED',
            actorRole: 'school_pic', payload: { batchCode: code, decision: 'ANOMALY' }, isSandbox: true,
          })
        }
      }
      if (scenario.stage !== 'AUTO_HOLD_EXPIRED') {
        const recallId = await ctx.db.insert('recallEvents', {
          batchId, stage: scenario.stage, triggerType: scenario.stage === 'LOCAL_HOLD' ? 'SINGLE_SCHOOL' : 'QUORUM_REACHED',
          triggerReason: scenario.reason, affectedSchoolsCount: 3, triggeredAt: now, isSandbox: true,
        })
        await recordAuditEvent(ctx, {
          entityType: 'recallEvents', entityId: recallId, eventType: scenario.event,
          actorRole: scenario.stage === 'OFFICIAL_RECALL_CLASS_I' ? 'regulator_auditor' : 'school_pic',
          payload: { batchCode: code, reason: scenario.reason }, isSandbox: true,
        })
      } else {
        await recordAuditEvent(ctx, {
          entityType: 'foodBatches', entityId: batchId, eventType: scenario.event,
          actorRole: 'system', payload: { batchCode: code }, isSandbox: true,
        })
      }
      created += 1
    }
    return { created, existing }
  },
})
