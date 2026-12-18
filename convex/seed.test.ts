/// <reference types="vite/client" />
import { convexTest } from 'convex-test'
import { describe, expect, it } from 'vitest'
import { internal } from './_generated/api'
import { requireValidSlhs } from './lib/guards'
import schema from './schema'
import { verifyAuditChain } from '../src/lib/hashChain'

const modules = import.meta.glob(['./**/*.ts', '!./**/*.test.ts'])

describe('Semarang Seed, Schema Isolation & Judge Sandbox Reset (Issues #4 & #5)', () => {
  it('seeds Kota & Kab. Semarang production data idempotently with unbroken SHA-256 audit chain', async () => {
    const t = convexTest(schema, modules)

    const first = await t.mutation(internal.seed.seedProduction, {})
    expect(first.seeded).toBe(true)
    expect(first.alreadySeeded).toBe(false)
    expect(first.counts).toMatchObject({
      kitchens: 6,
      schools: 18,
      batches: 4,
      deliveries: 12,
      prechecks: 7,
      recallEvents: 1,
      publicReports: 2,
      clarifications: 2,
    })

    // Re-running seed must be idempotent with zero duplicate records
    const second = await t.mutation(internal.seed.seedProduction, {})
    expect(second.seeded).toBe(false)
    expect(second.alreadySeeded).toBe(true)

    await t.run(async (ctx) => {
      const kitchens = await ctx.db
        .query('sppgKitchens')
        .withIndex('by_sandbox_status', (q) => q.eq('isSandbox', false))
        .collect()
      expect(kitchens).toHaveLength(6)

      const statuses = kitchens.map((k) => k.slhsStatus)
      expect(statuses.filter((s) => s === 'VALID')).toHaveLength(4)
      expect(statuses.filter((s) => s === 'SUSPENDED')).toHaveLength(1)
      expect(statuses.filter((s) => s === 'EXPIRED')).toHaveLength(1)

      const districtText = kitchens.map((k) => k.district).join(' | ')
      for (const expectedDistrict of [
        'Tembalang',
        'Banyumanik',
        'Pedurungan',
        'Semarang Tengah',
        'Gunungpati',
        'Ungaran',
      ]) {
        expect(districtText).toContain(expectedDistrict)
      }

      const schools = await ctx.db
        .query('schools')
        .withIndex('by_sandbox', (q) => q.eq('isSandbox', false))
        .collect()
      expect(schools).toHaveLength(18)
      for (const kitchen of kitchens) {
        const assigned = schools.filter((s) => s.assignedKitchenId === kitchen._id)
        expect(assigned).toHaveLength(3)
      }

      const batches = await ctx.db
        .query('foodBatches')
        .withIndex('by_sandbox_status', (q) => q.eq('isSandbox', false))
        .collect()
      const smallBatch = batches.find((b) => b.portionTier === 'SMALL_13K')
      const largeBatch = batches.find((b) => b.portionTier === 'LARGE_15K')
      expect(smallBatch?.budgetTotalIdr).toBe(13_000)
      expect(smallBatch?.rawFoodBudgetIdr).toBe(8_000)
      expect(largeBatch?.budgetTotalIdr).toBe(15_000)
      expect(largeBatch?.rawFoodBudgetIdr).toBe(10_000)

      // Verify Zero-PII on publicReports (UU PDP No. 27/2022)
      const reports = await ctx.db
        .query('publicReports')
        .withIndex('by_sandbox', (q) => q.eq('isSandbox', false))
        .collect()
      expect(reports).toHaveLength(2)
      for (const report of reports) {
        const keys = Object.keys(report)
        for (const forbidden of [
          'reporterName',
          'reporter_name',
          'email',
          'phone',
          'nik',
          'ipAddress',
          'ip_address',
        ]) {
          expect(keys).not.toContain(forbidden)
        }
      }

      // Verify unbroken SHA-256 hash-chain for production partition
      const logs = await ctx.db
        .query('auditLogs')
        .withIndex('by_sandbox_created', (q) => q.eq('isSandbox', false))
        .order('asc')
        .collect()
      expect(logs.length).toBeGreaterThanOrEqual(10)

      const chainCheck = verifyAuditChain(
        logs.map((row) => ({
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
      expect(chainCheck).toEqual({
        valid: true,
        checkedCount: logs.length,
        brokenIndex: null,
        reason: null,
      })

      // Verify Binary SLHS Gate allows VALID and blocks SUSPENDED & EXPIRED kitchens
      const validKitchen = kitchens.find((k) => k.slhsStatus === 'VALID')!
      const suspendedKitchen = kitchens.find((k) => k.slhsStatus === 'SUSPENDED')!
      const expiredKitchen = kitchens.find((k) => k.slhsStatus === 'EXPIRED')!

      await expect(requireValidSlhs(ctx, validKitchen._id)).resolves.toMatchObject({
        _id: validKitchen._id,
      })
      await expect(requireValidSlhs(ctx, suspendedKitchen._id)).rejects.toThrow()
      await expect(requireValidSlhs(ctx, expiredKitchen._id)).rejects.toThrow()
    })
  })

  it('resets Judge Sandbox in 1 transaction with 3-school active Kill-Switch batch without touching production rows', async () => {
    const t = convexTest(schema, modules)

    await t.mutation(internal.seed.seedAll, {})
    const reset1 = await t.mutation(internal.sandbox.resetSandbox, {})
    expect(reset1.deletedCount).toBeGreaterThan(0)
    expect(reset1.counts.kitchens).toBe(6)
    expect(reset1.counts.schools).toBe(18)

    // Repeat reset to prove repeatability without drift or duplication
    const reset2 = await t.mutation(internal.sandbox.resetSandbox, {})
    expect(reset2.counts).toEqual(reset1.counts)

    await t.run(async (ctx) => {
      // Production data remains untouched
      const prodKitchens = await ctx.db
        .query('sppgKitchens')
        .withIndex('by_sandbox_status', (q) => q.eq('isSandbox', false))
        .collect()
      expect(prodKitchens).toHaveLength(6)

      // Sandbox has exactly 1 active SEALED_SAFE batch linked to 3 IN_TRANSIT schools
      const activeBatches = await ctx.db
        .query('foodBatches')
        .withIndex('by_sandbox_status', (q) =>
          q.eq('isSandbox', true).eq('status', 'SEALED_SAFE'),
        )
        .collect()
      expect(activeBatches).toHaveLength(1)

      const deliveries = await ctx.db
        .query('batchDeliveries')
        .withIndex('by_batch', (q) => q.eq('batchId', activeBatches[0]._id))
        .collect()
      expect(deliveries).toHaveLength(3)
      expect(deliveries.every((d) => d.deliveryStatus === 'IN_TRANSIT')).toBe(true)
      expect(new Set(deliveries.map((d) => d.qrToken)).size).toBe(3)

      // Sandbox SHA-256 audit chain is independently valid
      const sandboxLogs = await ctx.db
        .query('auditLogs')
        .withIndex('by_sandbox_created', (q) => q.eq('isSandbox', true))
        .order('asc')
        .collect()
      const chainCheck = verifyAuditChain(
        sandboxLogs.map((row) => ({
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
      expect(chainCheck.valid).toBe(true)
    })
  })
})

describe('School alert scenario fixtures', () => {
  it('adds repeatable sandbox alert scenarios with a valid audit chain and leaves production unchanged', async () => {
    const t = convexTest(schema, modules)
    await t.mutation(internal.seed.seedAll, {})
    expect(await t.mutation(internal.sandbox.seedAlertScenarios, {})).toEqual({ created: 4, existing: 0 })
    expect(await t.mutation(internal.sandbox.seedAlertScenarios, {})).toEqual({ created: 0, existing: 4 })
    await t.run(async (ctx) => {
      const batches = await ctx.db.query('foodBatches').withIndex('by_sandbox_cooked', (q) => q.eq('isSandbox', true)).collect()
      for (const stage of ['LOCAL_HOLD', 'PRECAUTIONARY_HOLD', 'AUTO_HOLD_EXPIRED', 'OFFICIAL_RECALL_CLASS_I']) {
        const batch = batches.find((b) => b.status === stage)
        expect(batch).toBeDefined()
        const deliveries = await ctx.db.query('batchDeliveries').withIndex('by_batch', (q) => q.eq('batchId', batch!._id)).collect()
        expect(deliveries).toHaveLength(3)
      }
      const production = await ctx.db.query('foodBatches').withIndex('by_sandbox_cooked', (q) => q.eq('isSandbox', false)).collect()
      expect(production).toHaveLength(4)
      const logs = await ctx.db.query('auditLogs').withIndex('by_sandbox_created', (q) => q.eq('isSandbox', true)).order('asc').collect()
      expect(verifyAuditChain(logs.map((row) => ({
        prevHash: row.prevHash, eventType: row.eventType, entityType: row.entityType,
        entityId: row.entityId, actorRole: row.actorRole, payloadCanonical: row.payloadJson,
        createdAt: row.createdAt, sha256Hash: row.sha256Hash,
      }))).valid).toBe(true)
    })
  })
})

describe('Demo photo upgrade', () => {
  it('replaces only old demo placeholders and is idempotent', async () => {
    const t = convexTest(schema, modules)
    await t.mutation(internal.seed.seedAll, {})
    await t.run(async (ctx) => {
      const batch = await ctx.db.query('foodBatches').withIndex('by_code', (q) => q.eq('batchCode', 'B-SMG-03-PCIDEMO')).unique()
      expect(batch).not.toBeNull()
      await ctx.db.patch(batch!._id, { referencePhotoFallbackUrl: '/demo/menu-large-ref.svg', sampleBankPhotoFallbackUrl: '/demo/sample-bank-2x24h.svg' })
      const checks = await ctx.db.query('schoolPrechecks').withIndex('by_batch', (q) => q.eq('batchId', batch!._id)).collect()
      for (const check of checks) await ctx.db.patch(check._id, { actualPhotoFallbackUrl: check.decision === 'WARN' ? '/demo/menu-large-actual-deviation.svg' : '/demo/menu-large-actual-compliant.svg' })
    })
    expect(await t.mutation(internal.seed.upgradeDemoPhotos, {})).toEqual({ batches: 1, prechecks: 2 })
    expect(await t.mutation(internal.seed.upgradeDemoPhotos, {})).toEqual({ batches: 0, prechecks: 0 })
    await t.run(async (ctx) => {
      const batch = await ctx.db.query('foodBatches').withIndex('by_code', (q) => q.eq('batchCode', 'B-SMG-03-PCIDEMO')).unique()
      expect(batch?.referencePhotoFallbackUrl).toBe('/demo/foto-ikan.webp')
      expect(batch?.sampleBankPhotoFallbackUrl).toBe('/demo/bank-ikan.webp')
      const checks = await ctx.db.query('schoolPrechecks').withIndex('by_batch', (q) => q.eq('batchId', batch!._id)).collect()
      expect(checks.find((c) => c.decision === 'WARN')?.actualPhotoFallbackUrl).toBe('/demo/saji-ikan-deviasi.webp')
      const logs = await ctx.db.query('auditLogs').withIndex('by_sandbox_created', (q) => q.eq('isSandbox', false)).order('asc').collect()
      expect(verifyAuditChain(logs.map((row) => ({
        prevHash: row.prevHash, eventType: row.eventType, entityType: row.entityType,
        entityId: row.entityId, actorRole: row.actorRole, payloadCanonical: row.payloadJson,
        createdAt: row.createdAt, sha256Hash: row.sha256Hash,
      }))).valid).toBe(true)
    })
  })
})
