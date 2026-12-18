import { v } from 'convex/values'
import { recordAuditEvent } from './lib/audit'
import { demoPhotoFixtures } from './lib/demoPhotos'
import { internalMutation } from './_generated/server'
import {
  populateSemarangPartition,
  seedCountsValidator,
  upgradeLegacyDemoPasswords,
  wipePartition,
} from './lib/seedData'

const seedResultValidator = v.object({
  seeded: v.boolean(),
  alreadySeeded: v.boolean(),
  upgradedDemoHashes: v.number(),
  datasetLabel: v.string(),
  counts: v.union(seedCountsValidator, v.null()),
})

/**
 * Idempotent seed for main showcase data (`isSandbox: false`) covering
 * 6 SPPG kitchens & 18 schools across Kota & Kabupaten Semarang.
 * Safe to invoke repeatedly via `bunx convex run seed:seedProduction`.
 */
export const seedProduction = internalMutation({
  args: {},
  returns: seedResultValidator,
  handler: async (ctx) => {
    const existing = await ctx.db
      .query('sppgKitchens')
      .withIndex('by_sandbox_status', (q) => q.eq('isSandbox', false))
      .first()

    if (existing) {
      const upgradedDemoHashes = await upgradeLegacyDemoPasswords(ctx, false)
      return {
        seeded: false,
        alreadySeeded: true,
        upgradedDemoHashes,
        datasetLabel: 'Data Simulasi Demonstrasi (Kota & Kab. Semarang)',
        counts: null,
      }
    }

    const counts = await populateSemarangPartition(ctx, false)
    return {
      seeded: true,
      alreadySeeded: false,
      upgradedDemoHashes: 0,
      datasetLabel: 'Data Simulasi Demonstrasi (Kota & Kab. Semarang)',
      counts,
    }
  },
})

/**
 * Idempotent bootstrap that ensures both production showcase (`isSandbox: false`)
 * and Judge Sandbox (`isSandbox: true`) partitions are populated without duplicating rows.
 */
export const seedAll = internalMutation({
  args: {},
  returns: v.object({
    production: seedResultValidator,
    sandbox: seedResultValidator,
  }),
  handler: async (ctx) => {
    const existingProd = await ctx.db
      .query('sppgKitchens')
      .withIndex('by_sandbox_status', (q) => q.eq('isSandbox', false))
      .first()

    const production = existingProd
      ? {
          seeded: false,
          alreadySeeded: true,
          upgradedDemoHashes: await upgradeLegacyDemoPasswords(ctx, false),
          datasetLabel: 'Data Simulasi Demonstrasi (Kota & Kab. Semarang)',
          counts: null,
        }
      : {
          seeded: true,
          alreadySeeded: false,
          upgradedDemoHashes: 0,
          datasetLabel: 'Data Simulasi Demonstrasi (Kota & Kab. Semarang)',
          counts: await populateSemarangPartition(ctx, false),
        }

    const existingSandbox = await ctx.db
      .query('sppgKitchens')
      .withIndex('by_sandbox_status', (q) => q.eq('isSandbox', true))
      .first()

    const sandbox = existingSandbox
      ? {
          seeded: false,
          alreadySeeded: true,
          upgradedDemoHashes: await upgradeLegacyDemoPasswords(ctx, true),
          datasetLabel: 'Mode Simulasi Sandbox (Kota & Kab. Semarang)',
          counts: null,
        }
      : {
          seeded: true,
          alreadySeeded: false,
          upgradedDemoHashes: 0,
          datasetLabel: 'Mode Simulasi Sandbox (Kota & Kab. Semarang)',
          counts: await populateSemarangPartition(ctx, true),
        }

    return { production, sandbox }
  },
})

// CLI-only pre-demo reset for the main Semarang dataset (isSandbox: false).
export const refreshDemoDataset = internalMutation({
  args: {
    confirmReset: v.literal('REFRESH_SEMARANG_DEMO'),
  },
  returns: v.object({
    deletedCount: v.number(),
    refreshedAt: v.number(),
    counts: seedCountsValidator,
  }),
  handler: async (ctx) => {
    const deletedCount = await wipePartition(ctx, false)
    const counts = await populateSemarangPartition(ctx, false)

    return {
      deletedCount,
      refreshedAt: Date.now(),
      counts,
    }
  },
})

/** Update only the original seed photo placeholders, preserving uploaded photos. */
export const upgradeDemoPhotos = internalMutation({
  args: {},
  returns: v.object({ batches: v.number(), prechecks: v.number() }),
  handler: async (ctx) => {
    let batches = 0
    let prechecks = 0
    for (const sandbox of [false, true]) {
      for (const fixture of demoPhotoFixtures) {
        const batchCode = `B-${sandbox ? 'SBX' : 'SMG'}-${fixture.suffix}`
        const batch = await ctx.db.query('foodBatches').withIndex('by_code', (q) => q.eq('batchCode', batchCode)).unique()
        if (!batch || batch.isSandbox !== sandbox) continue
        const referenceOld = !batch.referencePhotoId && (batch.referencePhotoFallbackUrl === '/demo/menu-large-ref.svg' || batch.referencePhotoFallbackUrl === '/demo/menu-small-ref.svg')
        const sampleOld = !batch.sampleBankPhotoId && batch.sampleBankPhotoFallbackUrl === '/demo/sample-bank-2x24h.svg'
        if (referenceOld || sampleOld) {
          await ctx.db.patch(batch._id, {
            ...(referenceOld ? { referencePhotoFallbackUrl: fixture.reference.url, referencePhotoSha256: fixture.reference.sha } : {}),
            ...(sampleOld ? { sampleBankPhotoFallbackUrl: fixture.bank } : {}),
          })
          await recordAuditEvent(ctx, {
            entityType: 'foodBatches', entityId: batch._id, eventType: 'DEMO_PHOTO_UPDATED',
            actorRole: 'system', payload: { batchCode, referenceUpdated: referenceOld, sampleUpdated: sampleOld }, isSandbox: sandbox,
          })
          batches += 1
        }
        if (!fixture.actual) continue
        const checks = await ctx.db.query('schoolPrechecks').withIndex('by_batch', (q) => q.eq('batchId', batch._id)).collect()
        for (const check of checks) {
          const old = check.actualPhotoFallbackUrl
          if (check.isSandbox !== sandbox || check.actualPhotoId || !old || !['/demo/menu-large-actual-compliant.svg', '/demo/menu-small-actual-compliant.svg', '/demo/menu-large-actual-deviation.svg'].includes(old)) continue
          const photo = old === '/demo/menu-large-actual-deviation.svg' ? fixture.deviation : fixture.actual
          if (!photo) continue
          await ctx.db.patch(check._id, { actualPhotoFallbackUrl: photo.url, photoSha256: photo.sha })
          await recordAuditEvent(ctx, {
            entityType: 'schoolPrechecks', entityId: check._id, eventType: 'DEMO_PHOTO_UPDATED',
            actorRole: 'system', payload: { batchCode }, isSandbox: sandbox,
          })
          prechecks += 1
        }
      }
    }
    return { batches, prechecks }
  },
})
