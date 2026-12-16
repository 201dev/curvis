/// <reference types="vite/client" />
import { convexTest } from 'convex-test'
import rateLimiterTest from '@convex-dev/rate-limiter/test'
import { describe, expect, it } from 'vitest'
import { api, internal } from './_generated/api'
import schema from './schema'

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
    expect(dossier!.relatedAuditEntries.length).toBeGreaterThanOrEqual(4)

    // Zero-PII & Zero-Individual-Naming check
    const serialized = JSON.stringify(dossier)
    expect(serialized).not.toContain('passwordHash')
    expect(serialized).not.toContain('reporterIdentities')
    expect(serialized).not.toContain('reliabilityScore')
  })
})
