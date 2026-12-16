import { ConvexError, v } from 'convex/values'
import { internalMutation, mutation, query } from './_generated/server'
import { computeRequiredQuorum } from '../src/lib/quorum'
import { getEffectiveSlhsStatus } from '../src/lib/slhs'
import { recordAuditEvent } from './lib/audit'
import { requirePartitionMatch, requireRole } from './lib/guards'

const EXPIRABLE_BATCH_STATUSES = new Set(['SEALED_SAFE', 'WARNING_WINDOW', 'LOCAL_HOLD'])
const ESCALATABLE_STATUSES = new Set([
  'LOCAL_HOLD',
  'PRECAUTIONARY_HOLD',
  'AUTO_HOLD_EXPIRED',
])
const CLEARABLE_STATUSES = new Set([
  'LOCAL_HOLD',
  'PRECAUTIONARY_HOLD',
  'AUTO_HOLD_EXPIRED',
  'OFFICIAL_RECALL_CLASS_I',
])

const STATUS_PRIORITY: Record<string, number> = {
  OFFICIAL_RECALL_CLASS_I: 0,
  PRECAUTIONARY_HOLD: 1,
  AUTO_HOLD_EXPIRED: 2,
  LOCAL_HOLD: 3,
  WARNING_WINDOW: 4,
  SEALED_SAFE: 5,
  RESOLVED_CLEARED: 6,
  CLEARED_SERVED: 7,
}

function fail(code: string, message: string, status = 400): never {
  throw new ConvexError({ code, message, status })
}

/**
 * Scheduled HACCP Golden-Hour auto-hold (4h AMBIENT, 1h AMBIENT_HOT_32C, 6h THERMAL_HOT_HOLD).
 * Idempotent: skips batches already cleared, recalled, or in precautionary hold.
 */
export const autoExpireBatch = internalMutation({
  args: {
    batchId: v.id('foodBatches'),
  },
  returns: v.object({
    expired: v.boolean(),
    status: v.string(),
  }),
  handler: async (ctx, args) => {
    const batch = await ctx.db.get(args.batchId)
    if (!batch) {
      return { expired: false, status: 'NOT_FOUND' }
    }

    if (!EXPIRABLE_BATCH_STATUSES.has(batch.status)) {
      return { expired: false, status: batch.status }
    }

    const now = Date.now()
    if (now < batch.expiresAt) {
      return { expired: false, status: batch.status }
    }

    await ctx.db.patch(batch._id, {
      status: 'AUTO_HOLD_EXPIRED',
    })

    const deliveries = await ctx.db
      .query('batchDeliveries')
      .withIndex('by_batch', (q) => q.eq('batchId', batch._id))
      .take(100)

    for (const delivery of deliveries) {
      if (delivery.deliveryStatus === 'IN_TRANSIT') {
        await ctx.db.patch(delivery._id, {
          deliveryStatus: 'HOLD_LOCKED',
        })
      }
    }

    await ctx.db.insert('recallEvents', {
      batchId: batch._id,
      stage: 'PRECAUTIONARY_HOLD',
      triggerType: 'TIME_EXPIRED',
      triggerReason:
        'Batas waktu aman konsumsi HACCP (SE Kepala BGN No. 16/2026) telah terlampaui; distribusi dikunci otomatis.',
      affectedSchoolsCount: batch.recipientCount,
      triggeredAt: now,
      isSandbox: batch.isSandbox,
    })

    await recordAuditEvent(ctx, {
      entityType: 'foodBatches',
      entityId: batch._id,
      eventType: 'AUTO_HOLD_EXPIRED',
      actorRole: 'system_scheduler',
      payload: {
        batchCode: batch.batchCode,
        holdingMethod: batch.holdingMethod,
        maxSafeMinutes: batch.maxSafeMinutes,
        expiredAt: now,
      },
      isSandbox: batch.isSandbox,
      createdAt: now,
    })

    return { expired: true, status: 'AUTO_HOLD_EXPIRED' }
  },
})

/**
 * Stage 3 Escalation (PerBPOM No. 22/2025): `regulator_auditor` escalates an active
 * hold/expired batch to `OFFICIAL_RECALL_CLASS_I` and writes `OFFICIAL_RECALL_ISSUED`
 * to `auditLogs` in the same transaction.
 */
export const escalateOfficialRecall = mutation({
  args: {
    sessionToken: v.string(),
    batchId: v.id('foodBatches'),
    reason: v.string(),
  },
  returns: v.object({
    batchId: v.id('foodBatches'),
    status: v.literal('OFFICIAL_RECALL_CLASS_I'),
    recallEventId: v.id('recallEvents'),
  }),
  handler: async (ctx, args) => {
    const user = await requireRole(ctx, args.sessionToken, ['regulator_auditor'])
    const batch = await ctx.db.get(args.batchId)
    if (!batch) {
      fail('NOT_FOUND', 'Batch pangan tidak ditemukan.', 404)
    }
    requirePartitionMatch(user, batch.isSandbox)

    const reason = args.reason.trim()
    if (reason.length < 10) {
      fail(
        'REASON_REQUIRED',
        'Alasan penetapan penarikan resmi wajib diisi minimal 10 karakter.',
        400,
      )
    }

    if (!ESCALATABLE_STATUSES.has(batch.status)) {
      fail(
        'INVALID_STATE_TRANSITION',
        'Eskalasi penarikan resmi hanya dapat dilakukan dari status tahan atau kedaluwarsa.',
        409,
      )
    }

    const now = Date.now()
    await ctx.db.patch(batch._id, { status: 'OFFICIAL_RECALL_CLASS_I' })

    const deliveries = await ctx.db
      .query('batchDeliveries')
      .withIndex('by_batch', (q) => q.eq('batchId', batch._id))
      .take(100)

    for (const delivery of deliveries) {
      if (delivery.deliveryStatus === 'IN_TRANSIT') {
        await ctx.db.patch(delivery._id, { deliveryStatus: 'HOLD_LOCKED' })
      }
    }

    const recallEventId = await ctx.db.insert('recallEvents', {
      batchId: batch._id,
      stage: 'OFFICIAL_RECALL_CLASS_I',
      triggerType: 'REGULATOR_RECALL_PERBPOM_22_2025',
      triggerReason: reason,
      affectedSchoolsCount: batch.recipientCount,
      triggeredAt: now,
      isSandbox: batch.isSandbox,
    })

    await recordAuditEvent(ctx, {
      entityType: 'foodBatches',
      entityId: batch._id,
      eventType: 'OFFICIAL_RECALL_ISSUED',
      actorRole: 'regulator_auditor',
      payload: {
        batchCode: batch.batchCode,
        previousStatus: batch.status,
        nextStatus: 'OFFICIAL_RECALL_CLASS_I',
        reason,
        affectedSchoolsCount: batch.recipientCount,
      },
      isSandbox: batch.isSandbox,
      createdAt: now,
    })

    return {
      batchId: batch._id,
      status: 'OFFICIAL_RECALL_CLASS_I' as const,
      recallEventId,
    }
  },
})

/**
 * Stage 3 Resolution: `regulator_auditor` clears a held/recalled/expired batch
 * after sample verification (`RESOLVED_CLEARED`) with an official clearance note.
 */
export const clearBatchWithNote = mutation({
  args: {
    sessionToken: v.string(),
    batchId: v.id('foodBatches'),
    clearanceNote: v.string(),
  },
  returns: v.object({
    batchId: v.id('foodBatches'),
    status: v.literal('RESOLVED_CLEARED'),
    recallEventId: v.id('recallEvents'),
  }),
  handler: async (ctx, args) => {
    const user = await requireRole(ctx, args.sessionToken, ['regulator_auditor'])
    const batch = await ctx.db.get(args.batchId)
    if (!batch) {
      fail('NOT_FOUND', 'Batch pangan tidak ditemukan.', 404)
    }
    requirePartitionMatch(user, batch.isSandbox)

    const clearanceNote = args.clearanceNote.trim()
    if (clearanceNote.length < 10) {
      fail(
        'CLEARANCE_NOTE_REQUIRED',
        'Berita acara klarifikasi hasil pemeriksaan wajib diisi minimal 10 karakter.',
        400,
      )
    }

    if (!CLEARABLE_STATUSES.has(batch.status)) {
      fail(
        'INVALID_STATE_TRANSITION',
        'Batch ini tidak sedang berada dalam status penundaan atau penarikan.',
        409,
      )
    }

    const now = Date.now()
    await ctx.db.patch(batch._id, { status: 'RESOLVED_CLEARED' })

    const deliveries = await ctx.db
      .query('batchDeliveries')
      .withIndex('by_batch', (q) => q.eq('batchId', batch._id))
      .take(100)

    for (const delivery of deliveries) {
      if (delivery.deliveryStatus === 'HOLD_LOCKED') {
        await ctx.db.patch(delivery._id, { deliveryStatus: 'IN_TRANSIT' })
      }
    }

    const recallEventId = await ctx.db.insert('recallEvents', {
      batchId: batch._id,
      stage: 'RESOLVED_CLEARED',
      triggerType: 'REGULATOR_CLEARANCE',
      triggerReason: 'Hasil verifikasi sampel dan tindak lanjut dinyatakan selesai oleh pengawas.',
      affectedSchoolsCount: batch.recipientCount,
      clearanceNote,
      triggeredAt: now,
      resolvedAt: now,
      isSandbox: batch.isSandbox,
    })

    await recordAuditEvent(ctx, {
      entityType: 'foodBatches',
      entityId: batch._id,
      eventType: 'BATCH_CLEARED',
      actorRole: 'regulator_auditor',
      payload: {
        batchCode: batch.batchCode,
        previousStatus: batch.status,
        nextStatus: 'RESOLVED_CLEARED',
        clearanceNote,
      },
      isSandbox: batch.isSandbox,
      createdAt: now,
    })

    return {
      batchId: batch._id,
      status: 'RESOLVED_CLEARED' as const,
      recallEventId,
    }
  },
})

/**
 * Reactive Blast-Radius Graph feed (`1 Dapur SPPG -> N Sekolah`) for the Command Center.
 * Zero-PII: institutional kitchen/school codes and aggregate node statuses only.
 */
export const listBlastRadiusFeed = query({
  args: {
    sessionToken: v.string(),
  },
  returns: v.array(
    v.object({
      batchId: v.id('foodBatches'),
      batchCode: v.string(),
      menuName: v.string(),
      serviceDate: v.string(),
      portionTier: v.union(v.literal('SMALL_13K'), v.literal('LARGE_15K')),
      holdingMethod: v.union(
        v.literal('AMBIENT'),
        v.literal('AMBIENT_HOT_32C'),
        v.literal('THERMAL_HOT_HOLD'),
      ),
      cookingFinishedAt: v.number(),
      expiresAt: v.number(),
      dispatchTempC: v.number(),
      status: v.string(),
      recipientCount: v.number(),
      anomalySchoolCount: v.number(),
      requiredQuorum: v.number(),
      securedAckCount: v.number(),
      kitchen: v.object({
        _id: v.id('sppgKitchens'),
        kitchenCode: v.string(),
        name: v.string(),
        district: v.string(),
        slhsStatus: v.string(),
      }),
      latestRecall: v.union(
        v.object({
          stage: v.string(),
          triggerType: v.string(),
          triggerReason: v.string(),
          clearanceNote: v.union(v.string(), v.null()),
          triggeredAt: v.number(),
          resolvedAt: v.union(v.number(), v.null()),
        }),
        v.null(),
      ),
      nodes: v.array(
        v.object({
          deliveryId: v.id('batchDeliveries'),
          schoolId: v.id('schools'),
          schoolName: v.string(),
          npsn: v.string(),
          portionCount: v.number(),
          deliveryStatus: v.string(),
          dispatchedAt: v.number(),
          securedAckAt: v.union(v.number(), v.null()),
        }),
      ),
    }),
  ),
  handler: async (ctx, args) => {
    const actor = await requireRole(ctx, args.sessionToken, ['regulator_auditor'])
    const isSandbox = actor.isSandbox

    // Always fetch active emergency/hold batches first so >20 normal batches never hide an incident.
    const [recalls, precHolds, autoExpired, localHolds, recentBatches] = await Promise.all([
      ctx.db
        .query('foodBatches')
        .withIndex('by_sandbox_status', (q) =>
          q.eq('isSandbox', isSandbox).eq('status', 'OFFICIAL_RECALL_CLASS_I'),
        )
        .take(20),
      ctx.db
        .query('foodBatches')
        .withIndex('by_sandbox_status', (q) =>
          q.eq('isSandbox', isSandbox).eq('status', 'PRECAUTIONARY_HOLD'),
        )
        .take(20),
      ctx.db
        .query('foodBatches')
        .withIndex('by_sandbox_status', (q) =>
          q.eq('isSandbox', isSandbox).eq('status', 'AUTO_HOLD_EXPIRED'),
        )
        .take(20),
      ctx.db
        .query('foodBatches')
        .withIndex('by_sandbox_status', (q) =>
          q.eq('isSandbox', isSandbox).eq('status', 'LOCAL_HOLD'),
        )
        .take(20),
      ctx.db
        .query('foodBatches')
        .withIndex('by_sandbox_cooked', (q) => q.eq('isSandbox', isSandbox))
        .order('desc')
        .take(20),
    ])

    const seen = new Set<string>()
    const batches = []
    for (const batch of [...recalls, ...precHolds, ...autoExpired, ...localHolds, ...recentBatches]) {
      if (seen.has(batch._id)) continue
      seen.add(batch._id)
      batches.push(batch)
    }

    const sorted = batches
      .sort((a, b) => {
        const pa = STATUS_PRIORITY[a.status] ?? 99
        const pb = STATUS_PRIORITY[b.status] ?? 99
        if (pa !== pb) return pa - pb
        return b.cookingFinishedAt - a.cookingFinishedAt
      })
      .slice(0, 20)

    const batchBundles = await Promise.all(
      sorted.map(async (batch) => {
        const [kitchen, deliveries, latestRecall] = await Promise.all([
          ctx.db.get(batch.kitchenId),
          ctx.db
            .query('batchDeliveries')
            .withIndex('by_batch', (q) => q.eq('batchId', batch._id))
            .take(50),
          ctx.db
            .query('recallEvents')
            .withIndex('by_batch', (q) => q.eq('batchId', batch._id))
            .order('desc')
            .first(),
        ])
        return { batch, kitchen, deliveries, latestRecall }
      }),
    )

    const uniqueSchoolIds = Array.from(
      new Set(
        batchBundles.flatMap((bundle) =>
          bundle.kitchen ? bundle.deliveries.map((d) => d.schoolId) : [],
        ),
      ),
    )
    const schoolDocs = await Promise.all(uniqueSchoolIds.map((id) => ctx.db.get(id)))
    const schoolMap = new Map(uniqueSchoolIds.map((id, idx) => [id, schoolDocs[idx] ?? null]))

    const now = Date.now()
    const results = []
    for (const { batch, kitchen, deliveries, latestRecall } of batchBundles) {
      if (!kitchen) continue

      let securedAckCount = 0
      const nodes = deliveries.map((delivery) => {
        const school = schoolMap.get(delivery.schoolId)
        if (delivery.deliveryStatus === 'SECURED_ACK') {
          securedAckCount += 1
        }
        return {
          deliveryId: delivery._id,
          schoolId: delivery.schoolId,
          schoolName: school?.name ?? 'Sekolah Penerima',
          npsn: school?.npsn ?? '-',
          portionCount: delivery.portionCount,
          deliveryStatus: delivery.deliveryStatus,
          dispatchedAt: delivery.dispatchedAt,
          securedAckAt: delivery.securedAckAt ?? null,
        }
      })

      results.push({
        batchId: batch._id,
        batchCode: batch.batchCode,
        menuName: batch.menuName,
        serviceDate: batch.serviceDate,
        portionTier: batch.portionTier,
        holdingMethod: batch.holdingMethod,
        cookingFinishedAt: batch.cookingFinishedAt,
        expiresAt: batch.expiresAt,
        dispatchTempC: batch.dispatchTempC,
        status: batch.status,
        recipientCount: batch.recipientCount,
        anomalySchoolCount: batch.anomalySchoolCount,
        requiredQuorum: computeRequiredQuorum(batch.recipientCount),
        securedAckCount,
        kitchen: {
          _id: kitchen._id,
          kitchenCode: kitchen.kitchenCode,
          name: kitchen.name,
          district: kitchen.district,
          slhsStatus: getEffectiveSlhsStatus(kitchen.slhsStatus, kitchen.slhsExpiresAt, now),
        },
        latestRecall: latestRecall
          ? {
              stage: latestRecall.stage,
              triggerType: latestRecall.triggerType,
              triggerReason: latestRecall.triggerReason,
              clearanceNote: latestRecall.clearanceNote ?? null,
              triggeredAt: latestRecall.triggeredAt,
              resolvedAt: latestRecall.resolvedAt ?? null,
            }
          : null,
        nodes,
      })
    }

    return results
  },
})
