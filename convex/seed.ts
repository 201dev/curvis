import { v } from 'convex/values'
import { internalMutation } from './_generated/server'
import {
  populateSemarangPartition,
  seedCountsValidator,
} from './lib/seedData'

const seedResultValidator = v.object({
  seeded: v.boolean(),
  alreadySeeded: v.boolean(),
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
      return {
        seeded: false,
        alreadySeeded: true,
        datasetLabel: 'Data Simulasi Demonstrasi (Kota & Kab. Semarang)',
        counts: null,
      }
    }

    const counts = await populateSemarangPartition(ctx, false)
    return {
      seeded: true,
      alreadySeeded: false,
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
          datasetLabel: 'Data Simulasi Demonstrasi (Kota & Kab. Semarang)',
          counts: null,
        }
      : {
          seeded: true,
          alreadySeeded: false,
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
          datasetLabel: 'Mode Simulasi Sandbox (Kota & Kab. Semarang)',
          counts: null,
        }
      : {
          seeded: true,
          alreadySeeded: false,
          datasetLabel: 'Mode Simulasi Sandbox (Kota & Kab. Semarang)',
          counts: await populateSemarangPartition(ctx, true),
        }

    return { production, sandbox }
  },
})
