import { v } from 'convex/values'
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
