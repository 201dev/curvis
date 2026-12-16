/// <reference types="vite/client" />
import { convexTest } from 'convex-test'
import rateLimiterTest from '@convex-dev/rate-limiter/test'
import { describe, expect, it } from 'vitest'
import { api, internal } from './_generated/api'
import schema from './schema'
import { DEFAULT_PCI_INPUT } from '../src/lib/pci'

const modules = import.meta.glob(['./**/*.ts', '!./**/*.test.ts'])

describe('S2-E4 Backend Health Monitoring & Realtime Hold Latency (<2s) (Issues #41-#42)', () => {
  it('reports health readiness accurately before and after production seeding', async () => {
    const t = convexTest(schema, modules)
    rateLimiterTest.register(t)

    const before = await t.query(api.health.status, {})
    expect(before.ok).toBe(false)
    expect(before.datasetSeeded).toBe(false)

    await t.mutation(internal.seed.seedProduction, {})

    const after = await t.query(api.health.status, {})
    expect(after.ok).toBe(true)
    expect(after.datasetSeeded).toBe(true)
    expect(after.kitchensCount).toBe(6)
    expect(after.schoolsCount).toBe(18)
    expect(after.auditChainValid).toBe(true)
  })

  it('propagates PRECAUTIONARY_HOLD to sibling school alerts and Blast-Radius feed well under 2000ms', async () => {
    const t = convexTest(schema, modules)
    rateLimiterTest.register(t)
    await t.mutation(internal.seed.seedProduction, {})

    const activeBatch = await t.run(async (ctx) => {
      return ctx.db
        .query('foodBatches')
        .withIndex('by_code', (q) => q.eq('batchCode', 'B-SMG-01-ACTIVE'))
        .unique()
    })
    expect(activeBatch).not.toBeNull()

    const deliveries = await t.run(async (ctx) => {
      return ctx.db
        .query('batchDeliveries')
        .withIndex('by_batch', (q) => q.eq('batchId', activeBatch!._id))
        .collect()
    })
    expect(deliveries).toHaveLength(3)

    const [d0, d1, d2] = deliveries
    const [pic0, pic1, pic2] = await Promise.all([
      t.action(api.auth.loginSchoolPic, { schoolId: d0!.schoolId, pin: '202601' }),
      t.action(api.auth.loginSchoolPic, { schoolId: d1!.schoolId, pin: '202602' }),
      t.action(api.auth.loginSchoolPic, { schoolId: d2!.schoolId, pin: '202603' }),
    ])

    const anomalySafety = {
      withinTimeWindow: true,
      containerIntactClean: true,
      colorNormal: true,
      odorFresh: false,
      textureCookedNormal: true,
      tasteCheckPassed: false,
    }

    await t.mutation(api.prechecks.submitPrecheck, {
      sessionToken: pic0.sessionToken,
      mode: 'PASSPORT',
      deliveryId: d0!._id,
      safetyChecks: anomalySafety,
      pciBreakdown: DEFAULT_PCI_INPUT,
      decision: 'ANOMALY',
      reportType: 'ORGANOLEPTIC',
      sampleSecured: true,
      legalAttested: true,
    })

    // Measure quorum trigger -> School 3 alert + Command Center Blast-Radius read latency
    const startedAt = performance.now()
    await t.mutation(api.prechecks.submitPrecheck, {
      sessionToken: pic1.sessionToken,
      mode: 'PASSPORT',
      deliveryId: d1!._id,
      safetyChecks: anomalySafety,
      pciBreakdown: DEFAULT_PCI_INPUT,
      decision: 'ANOMALY',
      reportType: 'ORGANOLEPTIC',
      sampleSecured: true,
      legalAttested: true,
    })

    const regulator = await t.action(api.auth.login, {
      email: 'auditor@curvis.sim',
      password: 'curvis-auditor-demo-2026',
      expectedRole: 'regulator_auditor',
    })

    const [school3Alerts, blastFeed, health] = await Promise.all([
      t.query(api.prechecks.getSchoolActiveAlerts, { sessionToken: pic2.sessionToken }),
      t.query(api.killswitch.listBlastRadiusFeed, { sessionToken: regulator.sessionToken }),
      t.query(api.health.status, { isSandbox: false }),
    ])
    const elapsedMs = performance.now() - startedAt

    expect(elapsedMs).toBeLessThan(2000)
    expect(school3Alerts.some((a) => a.batchId === activeBatch!._id && a.stage === 'PRECAUTIONARY_HOLD')).toBe(
      true,
    )
    const heldNode = blastFeed.find((b) => b.batchId === activeBatch!._id)
    expect(heldNode?.status).toBe('PRECAUTIONARY_HOLD')
    expect(health.ok).toBe(true)
    expect(health.auditChainValid).toBe(true)
  })
})
