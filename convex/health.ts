import { v } from 'convex/values'
import { query } from './_generated/server'
import { verifyAuditChain } from '../src/lib/hashChain'

// Read-only Zero-PII readiness check for production monitoring and pre-demo verification.
export const status = query({
  args: {
    isSandbox: v.optional(v.boolean()),
  },
  returns: v.object({
    ok: v.boolean(),
    datasetSeeded: v.boolean(),
    kitchensCount: v.number(),
    schoolsCount: v.number(),
    batchesCount: v.number(),
    auditEntriesChecked: v.number(),
    auditChainValid: v.boolean(),
  }),
  handler: async (ctx, args) => {
    const isSandbox = args.isSandbox ?? false

    const [kitchens, schools, batches] = await Promise.all([
      ctx.db
        .query('sppgKitchens')
        .withIndex('by_sandbox_status', (q) => q.eq('isSandbox', isSandbox))
        .take(100),
      ctx.db
        .query('schools')
        .withIndex('by_sandbox', (q) => q.eq('isSandbox', isSandbox))
        .take(200),
      ctx.db
        .query('foodBatches')
        .withIndex('by_sandbox_status', (q) => q.eq('isSandbox', isSandbox))
        .take(100),
    ])

    const auditRows = []
    for await (const row of ctx.db
      .query('auditLogs')
      .withIndex('by_sandbox_created', (q) => q.eq('isSandbox', isSandbox))
      .order('asc')) {
      auditRows.push(row)
    }

    const chain = verifyAuditChain(
      auditRows.map((row) => ({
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

    const datasetSeeded = kitchens.length > 0 && schools.length > 0

    return {
      ok: datasetSeeded && chain.valid,
      datasetSeeded,
      kitchensCount: kitchens.length,
      schoolsCount: schools.length,
      batchesCount: batches.length,
      auditEntriesChecked: chain.checkedCount,
      auditChainValid: chain.valid,
    }
  },
})
