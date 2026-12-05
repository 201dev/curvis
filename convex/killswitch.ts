import { v } from 'convex/values'
import { internalMutation } from './_generated/server'
import { recordAuditEvent } from './lib/audit'

const EXPIRABLE_BATCH_STATUSES = new Set(['SEALED_SAFE', 'WARNING_WINDOW', 'LOCAL_HOLD'])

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
