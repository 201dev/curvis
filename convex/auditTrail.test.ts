/// <reference types="vite/client" />
import { convexTest } from 'convex-test'
import rateLimiterTest from '@convex-dev/rate-limiter/test'
import { describe, expect, it } from 'vitest'
import { api, internal } from './_generated/api'
import type { Id } from './_generated/dataModel'
import schema from './schema'
import { canonicalizePayload, computeAuditHash, GENESIS_PREV_HASH } from '../src/lib/hashChain'

const modules = import.meta.glob(['./**/*.ts', '!./**/*.test.ts'])

describe('S2-E2 F6 SHA-256 Audit Chain Verifier & Incident Dossier API (Issues #32-#33)', () => {
  it('verifies an unbroken SHA-256 chain across production events and detects any tampered audit row immediately', async () => {
    const t = convexTest(schema, modules)
    rateLimiterTest.register(t)
    await t.mutation(internal.seed.seedProduction, {})

    const regulator = await t.action(api.auth.login, {
      email: 'auditor@curvis.sim',
      password: 'curvis-auditor-demo-2026',
      expectedRole: 'regulator_auditor',
    })
    const sppg = await t.action(api.auth.login, {
      email: 'sppg01@curvis.sim',
      password: 'curvis-sppg01-demo',
      expectedRole: 'sppg_operator',
    })

    // Non-regulator cannot inspect audit chain
    await expect(
      t.query(api.auditTrail.verifyChain, { sessionToken: sppg.sessionToken }),
    ).rejects.toThrow()

    // 1. Clean seeded chain passes verification
    const initial = await t.query(api.auditTrail.verifyChain, {
      sessionToken: regulator.sessionToken,
      limit: 30,
    })
    expect(initial.valid).toBe(true)
    expect(initial.checkedCount).toBeGreaterThan(5)
    expect(initial.brokenIndex).toBeNull()
    expect(initial.headHash).toMatch(/^[0-9a-f]{64}$/)
    expect(initial.entries.length).toBeGreaterThan(0)
    expect(initial.chainRecords.length).toBe(initial.checkedCount)

    // 2. Simulate unauthorized out-of-band DB tampering on an audit row
    const secondEntryId = initial.chainRecords[1]!._id
    await t.run(async (ctx) => {
      await ctx.db.patch(secondEntryId, {
        payloadJson: '{"tampered":true}',
      })
    })

    const tampered = await t.query(api.auditTrail.verifyChain, {
      sessionToken: regulator.sessionToken,
    })
    expect(tampered.valid).toBe(false)
    expect(tampered.brokenIndex).toBe(1)
    expect(tampered.reason).toContain('Checksum SHA-256 tidak cocok')
  })

  it('aggregates a complete Zero-Child-PII Formulir 1 Permenkes 2/2013 Incident Dossier with PCI, Bank Sampel, Hak Jawab & SHA-256 checksum', async () => {
    const t = convexTest(schema, modules)
    rateLimiterTest.register(t)
    await t.mutation(internal.seed.seedProduction, {})

    const regulator = await t.action(api.auth.login, {
      email: 'auditor@curvis.sim',
      password: 'curvis-auditor-demo-2026',
      expectedRole: 'regulator_auditor',
    })
    const sppg = await t.action(api.auth.login, {
      email: 'sppg01@curvis.sim',
      password: 'curvis-sppg01-demo',
      expectedRole: 'sppg_operator',
    })

    const resolvedBatch = await t.run(async (ctx) => {
      return await ctx.db
        .query('foodBatches')
        .withIndex('by_code', (q) => q.eq('batchCode', 'B-SMG-04-RESOLVED'))
        .unique()
    })
    expect(resolvedBatch).not.toBeNull()

    await expect(
      t.query(api.auditTrail.getIncidentDossier, {
        sessionToken: sppg.sessionToken,
        batchId: resolvedBatch!._id,
      }),
    ).rejects.toThrow()

    const dossier = await t.query(api.auditTrail.getIncidentDossier, {
      sessionToken: regulator.sessionToken,
      batchId: resolvedBatch!._id,
    })
    expect(dossier).not.toBeNull()
    expect(dossier!.dossierChecksumSha256).toMatch(/^[0-9a-f]{64}$/)
    expect(dossier!.kitchen.kitchenCode).toBe('SPPG-SMG-04')
    expect(dossier!.batch.sampleBankStored).toBe(true)
    expect(dossier!.formulir1Summary.totalRecipientSchools).toBe(3)
    expect(dossier!.formulir1Summary.avgPciScore).toBe(100)
    expect(dossier!.recallEvents.length).toBeGreaterThanOrEqual(1)
    expect(dossier!.clarifications.length).toBeGreaterThanOrEqual(1)
    expect(dossier!.chainVerification.valid).toBe(true)
    expect(dossier!.chainVerification.verifiedFromGenesis).toBe(true)
    expect(dossier!.relatedAuditEntries.length).toBeGreaterThanOrEqual(4)

    // Zero-PII & Zero-Individual-Naming check
    const serialized = JSON.stringify(dossier)
    expect(serialized).not.toContain('passwordHash')
    expect(serialized).not.toContain('reporterIdentities')
    expect(serialized).not.toContain('reliabilityScore')
  })

  it('returns effective EXPIRED SLHS status in getIncidentDossier when a VALID kitchen has a past slhsExpiresAt', async () => {
    const t = convexTest(schema, modules)
    rateLimiterTest.register(t)
    await t.mutation(internal.seed.seedProduction, {})

    const regulator = await t.action(api.auth.login, {
      email: 'auditor@curvis.sim',
      password: 'curvis-auditor-demo-2026',
      expectedRole: 'regulator_auditor',
    })

    const resolvedBatch = await t.run(async (ctx) => {
      return await ctx.db
        .query('foodBatches')
        .withIndex('by_code', (q) => q.eq('batchCode', 'B-SMG-04-RESOLVED'))
        .unique()
    })
    expect(resolvedBatch).not.toBeNull()

    const before = await t.query(api.auditTrail.getIncidentDossier, {
      sessionToken: regulator.sessionToken,
      batchId: resolvedBatch!._id,
    })
    expect(before!.kitchen.slhsStatus).toBe('VALID')

    // Keep stored slhsStatus as VALID but move slhsExpiresAt into the past
    await t.run(async (ctx) => {
      await ctx.db.patch(resolvedBatch!.kitchenId, {
        slhsStatus: 'VALID',
        slhsExpiresAt: Date.now() - 60_000,
      })
    })

    const after = await t.query(api.auditTrail.getIncidentDossier, {
      sessionToken: regulator.sessionToken,
      batchId: resolvedBatch!._id,
    })
    expect(after!.kitchen.slhsStatus).toBe('EXPIRED')
  })

  it('preserves global ledger sequenceNumber in relatedAuditEntries and verifiedFromGenesis=true when within tail limits', async () => {
    const t = convexTest(schema, modules)
    rateLimiterTest.register(t)
    await t.mutation(internal.seed.seedProduction, {})

    const regulator = await t.action(api.auth.login, {
      email: 'auditor@curvis.sim',
      password: 'curvis-auditor-demo-2026',
      expectedRole: 'regulator_auditor',
    })

    const resolvedBatch = await t.run(async (ctx) => {
      return await ctx.db
        .query('foodBatches')
        .withIndex('by_code', (q) => q.eq('batchCode', 'B-SMG-04-RESOLVED'))
        .unique()
    })
    expect(resolvedBatch).not.toBeNull()

    const [chain, dossier, health] = await Promise.all([
      t.query(api.auditTrail.verifyChain, { sessionToken: regulator.sessionToken }),
      t.query(api.auditTrail.getIncidentDossier, {
        sessionToken: regulator.sessionToken,
        batchId: resolvedBatch!._id,
      }),
      t.query(api.health.status, { isSandbox: false }),
    ])

    expect(health.ok).toBe(true)
    expect(health.auditChainValid).toBe(true)
    expect(health.verifiedFromGenesis).toBe(true)
    expect(health.auditEntriesChecked).toBe(chain.checkedCount)

    expect(dossier!.chainVerification.valid).toBe(true)
    expect(dossier!.chainVerification.verifiedFromGenesis).toBe(true)
    expect(dossier!.chainVerification.checkedCount).toBe(chain.checkedCount)

    const globalSeqById = new Map(chain.chainRecords.map((r) => [r._id, r.sequenceNumber]))
    const related = dossier!.relatedAuditEntries
    expect(related.length).toBeGreaterThanOrEqual(4)

    for (const entry of related) {
      expect(entry.sequenceNumber).toBe(globalSeqById.get(entry._id))
    }
    // B-SMG-04-RESOLVED entries occur after initial SLHS & earlier batch logs, so must not re-index from #1
    expect(related[0]!.sequenceNumber).toBeGreaterThan(1)
  })

  it('verifies bounded audit tail when >500 rows exist (verifiedFromGenesis=false) and detects tail tampering', async () => {
    const t = convexTest(schema, modules)
    rateLimiterTest.register(t)
    await t.mutation(internal.seed.seedProduction, {})

    const regulator = await t.action(api.auth.login, {
      email: 'auditor@curvis.sim',
      password: 'curvis-auditor-demo-2026',
      expectedRole: 'regulator_auditor',
    })

    const resolvedBatch = await t.run(async (ctx) => {
      return await ctx.db
        .query('foodBatches')
        .withIndex('by_code', (q) => q.eq('batchCode', 'B-SMG-04-RESOLVED'))
        .unique()
    })
    expect(resolvedBatch).not.toBeNull()

    // Append 510 valid hash-chained rows so total auditLogs > 500 (bounded tail in both dossier & health)
    const appendedIds = await t.run(async (ctx) => {
      const latest = await ctx.db
        .query('auditLogs')
        .withIndex('by_sandbox_created', (q) => q.eq('isSandbox', false))
        .order('desc')
        .first()

      let prevHash = latest?.sha256Hash ?? GENESIS_PREV_HASH
      let createdAt = latest?.createdAt ?? Date.now()
      const ids: Array<{ id: Id<'auditLogs'>; payloadJson: string }> = []

      for (let i = 0; i < 510; i += 1) {
        createdAt += 1
        const payloadJson = canonicalizePayload({ batchRef: 'SYNTHETIC-LOAD', step: i + 1 })
        const sha256Hash = computeAuditHash({
          prevHash,
          eventType: 'PHOTO_VERIFIED',
          entityType: 'verifiedPhotos',
          entityId: `synthetic-photo-${i + 1}`,
          actorRole: 'regulator_auditor',
          payloadCanonical: payloadJson,
          createdAt,
        })
        const id = await ctx.db.insert('auditLogs', {
          entityType: 'verifiedPhotos',
          entityId: `synthetic-photo-${i + 1}`,
          eventType: 'PHOTO_VERIFIED',
          actorRole: 'regulator_auditor',
          payloadJson,
          prevHash,
          sha256Hash,
          createdAt,
          isSandbox: false,
        })
        ids.push({ id, payloadJson })
        prevHash = sha256Hash
      }

      return ids
    })

    // 1. Clean >500-row bounded tail passes verification and flags verifiedFromGenesis=false
    const [dossierClean, healthClean] = await Promise.all([
      t.query(api.auditTrail.getIncidentDossier, {
        sessionToken: regulator.sessionToken,
        batchId: resolvedBatch!._id,
      }),
      t.query(api.health.status, { isSandbox: false }),
    ])

    expect(dossierClean!.chainVerification.valid).toBe(true)
    expect(dossierClean!.chainVerification.checkedCount).toBe(500)
    expect(dossierClean!.chainVerification.verifiedFromGenesis).toBe(false)
    expect(dossierClean!.chainVerification.brokenIndex).toBeNull()
    expect(dossierClean!.chainVerification.reason).toBeNull()
    expect(dossierClean!.relatedAuditEntries.length).toBeGreaterThanOrEqual(4)
    for (const entry of dossierClean!.relatedAuditEntries) {
      expect(entry.sequenceNumber).toBeNull()
    }

    expect(healthClean.ok).toBe(true)
    expect(healthClean.auditChainValid).toBe(true)
    expect(healthClean.auditEntriesChecked).toBe(200)
    expect(healthClean.verifiedFromGenesis).toBe(false)

    // 2. Tamper an entry inside the 500-row dossier tail (outside the 200-row health tail)
    // appendedIds has 510 entries; index 260 is 250th from end -> index 250 in the 500-row tail.
    const dossierOnlyTarget = appendedIds[260]!
    await t.run(async (ctx) => {
      await ctx.db.patch(dossierOnlyTarget.id, { payloadJson: '{"tampered":"dossierTail"}' })
    })

    const [dossierMidTampered, healthMidTampered] = await Promise.all([
      t.query(api.auditTrail.getIncidentDossier, {
        sessionToken: regulator.sessionToken,
        batchId: resolvedBatch!._id,
      }),
      t.query(api.health.status, { isSandbox: false }),
    ])
    expect(dossierMidTampered!.chainVerification.valid).toBe(false)
    expect(dossierMidTampered!.chainVerification.verifiedFromGenesis).toBe(false)
    expect(dossierMidTampered!.chainVerification.brokenIndex).toBe(250)
    expect(dossierMidTampered!.chainVerification.reason).toContain('Checksum SHA-256 tidak cocok')
    expect(healthMidTampered.auditChainValid).toBe(true)
    expect(healthMidTampered.verifiedFromGenesis).toBe(false)

    // Restore mid-tail entry, then tamper an entry within the newest 200 rows (index 495 of 500-row tail)
    const tipTarget = appendedIds[505]!
    await t.run(async (ctx) => {
      await ctx.db.patch(dossierOnlyTarget.id, { payloadJson: dossierOnlyTarget.payloadJson })
      await ctx.db.patch(tipTarget.id, { payloadJson: '{"tampered":"tailTip"}' })
    })

    const [dossierTipTampered, healthTipTampered] = await Promise.all([
      t.query(api.auditTrail.getIncidentDossier, {
        sessionToken: regulator.sessionToken,
        batchId: resolvedBatch!._id,
      }),
      t.query(api.health.status, { isSandbox: false }),
    ])
    expect(dossierTipTampered!.chainVerification.valid).toBe(false)
    expect(dossierTipTampered!.chainVerification.verifiedFromGenesis).toBe(false)
    expect(dossierTipTampered!.chainVerification.brokenIndex).toBe(495)
    expect(dossierTipTampered!.chainVerification.reason).toContain('Checksum SHA-256 tidak cocok')
    expect(healthTipTampered.ok).toBe(false)
    expect(healthTipTampered.auditChainValid).toBe(false)
    expect(healthTipTampered.verifiedFromGenesis).toBe(false)
  })
})
