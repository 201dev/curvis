import { v } from 'convex/values'
import { mutation } from './_generated/server'
import {
  populateSemarangPartition,
  seedCountsValidator,
  wipeSandboxPartition,
} from './lib/seedData'

/**
 * F7 Isolated Judge Sandbox 1-click transactional reset (Issue #5).
 * Wipes ONLY rows strictly filtered by `isSandbox === true` and re-seeds the
 * curated Kota & Kabupaten Semarang sandbox dataset (including 1 active batch
 * linked to 3 schools for Kill-Switch simulation) within a single Convex transaction.
 */
export const resetSandbox = mutation({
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
