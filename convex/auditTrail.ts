import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js'
import { v } from 'convex/values'
import { query } from './_generated/server'
import {
  canonicalizePayload,
  GENESIS_PREV_HASH,
  verifyAuditChain,
} from '../src/lib/hashChain'
import { computePci } from '../src/lib/pci'
import { computeRequiredQuorum } from '../src/lib/quorum'
import { countIklScore, getEffectiveSlhsStatus } from '../src/lib/slhs'
import { requirePartitionMatch, requireRole } from './lib/guards'

const DOSSIER_AUDIT_TAIL_LIMIT = 500

const auditEntryBaseFields = {
  _id: v.id('auditLogs'),
  entityType: v.string(),
  entityId: v.string(),
  eventType: v.string(),
  actorRole: v.string(),
  payloadJson: v.string(),
  prevHash: v.string(),
  sha256Hash: v.string(),
  createdAt: v.number(),
}

const auditEntryValidator = v.object({
  ...auditEntryBaseFields,
  sequenceNumber: v.number(),
})

const relatedAuditEntryValidator = v.object({
  ...auditEntryBaseFields,
  sequenceNumber: v.union(v.number(), v.null()),
})

/**
 * F6 SHA-256 Hash-Chain Integrity Verifier API (`Zero-PII`, read-only).
 * Recomputes every SHA-256 link from GENESIS_PREV_HASH across the partition's
 * append-only `auditLogs` and returns both verification verdict and timeline entries.
 */
export const verifyChain = query({
  args: {
    sessionToken: v.string(),
    limit: v.optional(v.number()),
  },
  returns: v.object({
    valid: v.boolean(),
    checkedCount: v.number(),
    brokenIndex: v.union(v.number(), v.null()),
    reason: v.union(v.string(), v.null()),
    genesisHash: v.string(),
    headHash: v.union(v.string(), v.null()),
    lastEventAt: v.union(v.number(), v.null()),
    eventCounts: v.object({
      slhsUpdates: v.number(),
      batchesSealed: v.number(),
      prechecksSubmitted: v.number(),
      holdsTriggered: v.number(),
      recallsOrClearances: v.number(),
      clarifications: v.number(),
      publicReports: v.number(),
      photosVerified: v.number(),
    }),
    entries: v.array(auditEntryValidator),
    /** Full ordered chain slice (ascending) for independent client-side SHA-256 re-verification. */
    chainRecords: v.array(auditEntryValidator),
  }),
  handler: async (ctx, args) => {
    const actor = await requireRole(ctx, args.sessionToken, ['regulator_auditor'])

    // shortcut: streams full partition audit chain in-query (up to Convex 16k doc read budget); add periodic Merkle/hash checkpoints when >4,000 entries
    const rows = []
    for await (const row of ctx.db
      .query('auditLogs')
      .withIndex('by_sandbox_created', (q) => q.eq('isSandbox', actor.isSandbox))
      .order('asc')) {
      rows.push(row)
    }

    const verdict = verifyAuditChain(
      rows.map((row) => ({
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

    const eventCounts = {
      slhsUpdates: 0,
      batchesSealed: 0,
      prechecksSubmitted: 0,
      holdsTriggered: 0,
      recallsOrClearances: 0,
      clarifications: 0,
      publicReports: 0,
      photosVerified: 0,
    }

    const mapped = rows.map((row, idx) => {
      switch (row.eventType) {
        case 'SLHS_UPDATED':
          eventCounts.slhsUpdates += 1
          break
        case 'BATCH_SEALED':
          eventCounts.batchesSealed += 1
          break
        case 'PRECHECK_SUBMITTED':
          eventCounts.prechecksSubmitted += 1
          break
        case 'LOCAL_HOLD_TRIGGERED':
        case 'PRECAUTIONARY_HOLD_TRIGGERED':
        case 'AUTO_HOLD_EXPIRED':
        case 'OMPRENG_SECURED_ACK':
          eventCounts.holdsTriggered += 1
          break
        case 'OFFICIAL_RECALL_ISSUED':
        case 'BATCH_CLEARED':
          eventCounts.recallsOrClearances += 1
          break
        case 'SPPG_CLARIFIED':
          eventCounts.clarifications += 1
          break
        case 'PUBLIC_REPORT_SUBMITTED':
        case 'PUBLIC_REPORT_UPDATED':
          eventCounts.publicReports += 1
          break
        case 'PHOTO_VERIFIED':
          eventCounts.photosVerified += 1
          break
      }

      return {
        _id: row._id,
        sequenceNumber: idx + 1,
        entityType: row.entityType,
        entityId: row.entityId,
        eventType: row.eventType,
        actorRole: row.actorRole,
        payloadJson: row.payloadJson,
        prevHash: row.prevHash,
        sha256Hash: row.sha256Hash,
        createdAt: row.createdAt,
      }
    })

    const requestedLimit = Math.max(1, Math.min(100, Math.floor(args.limit ?? 50)))
    const entriesDesc = [...mapped].reverse().slice(0, requestedLimit)
    const latestRow = mapped.length > 0 ? mapped[mapped.length - 1]! : null

    return {
      valid: verdict.valid,
      checkedCount: verdict.checkedCount,
      brokenIndex: verdict.brokenIndex,
      reason: verdict.reason,
      genesisHash: GENESIS_PREV_HASH,
      headHash: latestRow?.sha256Hash ?? null,
      lastEventAt: latestRow?.createdAt ?? null,
      eventCounts,
      entries: entriesDesc,
      chainRecords: mapped.slice(0, 4000),
    }
  },
})

/**
 * F6 Incident & Audit Dossier Aggregation (Formulir 1 Permenkes No. 2/2013).
 * Zero-Child-PII & Zero-Individual-Naming: aggregates affected counts, school PCI
 * logs, Bank Sampel 2x24h compliance, Hak Jawab SPPG, and SHA-256 chain proof.
 */
export const getIncidentDossier = query({
  args: {
    sessionToken: v.string(),
    batchId: v.id('foodBatches'),
  },
  returns: v.union(
    v.object({
      dossierChecksumSha256: v.string(),
      batch: v.object({
        _id: v.id('foodBatches'),
        batchCode: v.string(),
        serviceDate: v.string(),
        menuName: v.string(),
        portionTier: v.union(v.literal('SMALL_13K'), v.literal('LARGE_15K')),
        budgetTotalIdr: v.number(),
        rawFoodBudgetIdr: v.number(),
        allergens: v.array(v.string()),
        plannedComponents: v.object({
          stapleCarb: v.string(),
          animalProtein: v.string(),
          plantProtein: v.string(),
          vegetable: v.string(),
          freshFruit: v.string(),
        }),
        holdingMethod: v.union(
          v.literal('AMBIENT'),
          v.literal('AMBIENT_HOT_32C'),
          v.literal('THERMAL_HOT_HOLD'),
        ),
        maxSafeMinutes: v.number(),
        cookingFinishedAt: v.number(),
        expiresAt: v.number(),
        dispatchTempC: v.number(),
        sampleBankStored: v.boolean(),
        status: v.string(),
        initialSha256: v.string(),
        referencePhotoSha256: v.string(),
        referencePhotoUrl: v.union(v.string(), v.null()),
        sampleBankPhotoUrl: v.union(v.string(), v.null()),
      }),
      kitchen: v.object({
        _id: v.id('sppgKitchens'),
        kitchenCode: v.string(),
        name: v.string(),
        district: v.string(),
        slhsStatus: v.string(),
        slhsNumber: v.string(),
        slhsExpiresAt: v.number(),
        dailyCapacity: v.number(),
        iklScore: v.number(),
      }),
      formulir1Summary: v.object({
        totalRecipientSchools: v.number(),
        totalPortionsDispatched: v.number(),
        totalPrechecksSubmitted: v.number(),
        anomalySchoolCount: v.number(),
        requiredQuorum: v.number(),
        totalSymptomaticCount: v.number(),
        cosignedRoles: v.array(v.string()),
        samplesSecuredAtSchoolsCount: v.number(),
        securedAckSchoolsCount: v.number(),
        avgPciScore: v.union(v.number(), v.null()),
        onTimeRatePct: v.union(v.number(), v.null()),
        firstAnomalyAt: v.union(v.number(), v.null()),
        holdTriggeredAt: v.union(v.number(), v.null()),
        resolvedAt: v.union(v.number(), v.null()),
      }),
      deliveries: v.array(
        v.object({
          deliveryId: v.id('batchDeliveries'),
          schoolId: v.id('schools'),
          npsn: v.string(),
          schoolName: v.string(),
          district: v.string(),
          portionCount: v.number(),
          deliveryStatus: v.string(),
          dispatchedAt: v.number(),
          securedAckAt: v.union(v.number(), v.null()),
          precheck: v.union(
            v.object({
              precheckId: v.id('schoolPrechecks'),
              decision: v.string(),
              reportType: v.string(),
              affectedCount: v.number(),
              pciScore: v.number(),
              pciBand: v.string(),
              withinTimeWindow: v.boolean(),
              sampleSecured: v.boolean(),
              cosignedByRole: v.union(v.string(), v.null()),
              checkedAt: v.number(),
              photoSha256: v.union(v.string(), v.null()),
            }),
            v.null(),
          ),
        }),
      ),
      recallEvents: v.array(
        v.object({
          _id: v.id('recallEvents'),
          stage: v.string(),
          triggerType: v.string(),
          triggerReason: v.string(),
          affectedSchoolsCount: v.number(),
          clearanceNote: v.union(v.string(), v.null()),
          triggeredAt: v.number(),
          resolvedAt: v.union(v.number(), v.null()),
        }),
      ),
      clarifications: v.array(
        v.object({
          _id: v.id('sppgClarifications'),
          responseText: v.string(),
          createdAt: v.number(),
        }),
      ),
      chainVerification: v.object({
        valid: v.boolean(),
        checkedCount: v.number(),
        verifiedFromGenesis: v.boolean(),
        brokenIndex: v.union(v.number(), v.null()),
        reason: v.union(v.string(), v.null()),
        headHash: v.union(v.string(), v.null()),
      }),
      relatedAuditEntries: v.array(relatedAuditEntryValidator),
    }),
    v.null(),
  ),
  handler: async (ctx, args) => {
    const actor = await requireRole(ctx, args.sessionToken, ['regulator_auditor'])
    const now = Date.now()
    const batch = await ctx.db.get(args.batchId)
    if (!batch) return null
    requirePartitionMatch(actor, batch.isSandbox)

    const kitchen = await ctx.db.get(batch.kitchenId)
    if (!kitchen) return null

    const [
      deliveries,
      prechecks,
      recalls,
      clarifications,
      refUrl,
      sampleUrl,
    ] = await Promise.all([
      ctx.db
        .query('batchDeliveries')
        .withIndex('by_batch', (q) => q.eq('batchId', batch._id))
        .take(50),
      ctx.db
        .query('schoolPrechecks')
        .withIndex('by_batch', (q) => q.eq('batchId', batch._id))
        .take(50),
      ctx.db
        .query('recallEvents')
        .withIndex('by_batch', (q) => q.eq('batchId', batch._id))
        .order('asc')
        .take(30),
      ctx.db
        .query('sppgClarifications')
        .withIndex('by_target_batch', (q) => q.eq('targetBatchId', batch._id))
        .order('asc')
        .take(20),
      batch.referencePhotoId
        ? ctx.storage.getUrl(batch.referencePhotoId)
        : Promise.resolve(batch.referencePhotoFallbackUrl ?? null),
      batch.sampleBankPhotoId
        ? ctx.storage.getUrl(batch.sampleBankPhotoId)
        : Promise.resolve(batch.sampleBankPhotoFallbackUrl ?? null),
    ])

    // Bounded tail verification + indexed entity lookups avoid unbounded full-table scans on auditLogs.
    const entityAuditQueries: Array<{ entityType: string; entityId: string }> = [
      { entityType: 'foodBatches', entityId: batch._id },
      ...deliveries.map((d) => ({ entityType: 'batchDeliveries', entityId: d._id })),
      ...prechecks.map((p) => ({ entityType: 'schoolPrechecks', entityId: p._id })),
      ...recalls.map((r) => ({ entityType: 'recallEvents', entityId: r._id })),
      ...clarifications.map((c) => ({ entityType: 'sppgClarifications', entityId: c._id })),
    ]

    const [auditTailDesc, entityAuditGroups, deliverySchools] = await Promise.all([
      ctx.db
        .query('auditLogs')
        .withIndex('by_sandbox_created', (q) => q.eq('isSandbox', batch.isSandbox))
        .order('desc')
        .take(DOSSIER_AUDIT_TAIL_LIMIT + 1),
      Promise.all(
        entityAuditQueries.map(({ entityType, entityId }) =>
          ctx.db
            .query('auditLogs')
            .withIndex('by_entity', (q) => q.eq('entityType', entityType).eq('entityId', entityId))
            .take(50),
        ),
      ),
      Promise.all(deliveries.map((d) => ctx.db.get(d.schoolId))),
    ])

    const precheckByDelivery = new Map(
      prechecks
        .filter((p) => p.deliveryId !== undefined)
        .map((p) => [p.deliveryId as string, p]),
    )

    const enrichedDeliveries = []
    let totalPortionsDispatched = 0
    let securedAckSchoolsCount = 0

    for (let i = 0; i < deliveries.length; i += 1) {
      const delivery = deliveries[i]!
      const school = deliverySchools[i] ?? null
      totalPortionsDispatched += delivery.portionCount
      if (delivery.deliveryStatus === 'SECURED_ACK') {
        securedAckSchoolsCount += 1
      }

      const p = precheckByDelivery.get(delivery._id)
      const pci = p ? computePci(p.pciBreakdown) : null

      enrichedDeliveries.push({
        deliveryId: delivery._id,
        schoolId: delivery.schoolId,
        npsn: school?.npsn ?? '-',
        schoolName: school?.name ?? 'Sekolah Penerima',
        district: school?.district ?? '-',
        portionCount: delivery.portionCount,
        deliveryStatus: delivery.deliveryStatus,
        dispatchedAt: delivery.dispatchedAt,
        securedAckAt: delivery.securedAckAt ?? null,
        precheck: p
          ? {
              precheckId: p._id,
              decision: p.decision,
              reportType: p.reportType,
              affectedCount: p.affectedCount ?? 0,
              pciScore: p.pciScore,
              pciBand: pci?.band ?? 'COMPLIANT',
              withinTimeWindow: p.safetyChecks.withinTimeWindow,
              sampleSecured: p.sampleSecured,
              cosignedByRole: p.cosignedByRole ?? null,
              checkedAt: p.checkedAt,
              photoSha256: p.photoSha256 ?? null,
            }
          : null,
      })
    }

    const totalSymptomaticCount = prechecks.reduce((sum, p) => sum + (p.affectedCount ?? 0), 0)
    const cosignedRoles = Array.from(
      new Set(prechecks.map((p) => p.cosignedByRole).filter((r): r is NonNullable<typeof r> => Boolean(r))),
    )
    const samplesSecuredAtSchoolsCount = prechecks.filter((p) => p.sampleSecured).length
    const avgPciScore =
      prechecks.length > 0
        ? Math.round(prechecks.reduce((sum, p) => sum + p.pciScore, 0) / prechecks.length)
        : null
    const onTimeRatePct =
      prechecks.length > 0
        ? Math.round(
            (prechecks.filter((p) => p.safetyChecks.withinTimeWindow).length / prechecks.length) *
              100,
          )
        : null

    const anomalyPrechecks = prechecks
      .filter((p) => p.decision === 'ANOMALY')
      .sort((a, b) => a.checkedAt - b.checkedAt)
    const firstAnomalyAt = anomalyPrechecks[0]?.checkedAt ?? null

    const holdEvent = recalls.find(
      (r) =>
        r.stage === 'PRECAUTIONARY_HOLD' || r.stage === 'OFFICIAL_RECALL_CLASS_I',
    )
    const resolvedEvent = recalls.find((r) => r.resolvedAt !== undefined)

    const hasAnchor = auditTailDesc.length > DOSSIER_AUDIT_TAIL_LIMIT
    const verifiedFromGenesis = !hasAnchor
    const expectedStartPrevHash = hasAnchor
      ? auditTailDesc[DOSSIER_AUDIT_TAIL_LIMIT]!.sha256Hash
      : GENESIS_PREV_HASH
    const auditTailAsc = (
      hasAnchor ? auditTailDesc.slice(0, DOSSIER_AUDIT_TAIL_LIMIT) : auditTailDesc
    ).reverse()

    const chainCheck = verifyAuditChain(
      auditTailAsc.map((row) => ({
        prevHash: row.prevHash,
        eventType: row.eventType,
        entityType: row.entityType,
        entityId: row.entityId,
        actorRole: row.actorRole,
        payloadCanonical: row.payloadJson,
        createdAt: row.createdAt,
        sha256Hash: row.sha256Hash,
      })),
      expectedStartPrevHash,
    )

    const relatedById = new Map<string, (typeof auditTailAsc)[number]>()
    for (const group of entityAuditGroups) {
      for (const row of group) {
        if (row.isSandbox === batch.isSandbox) {
          relatedById.set(row._id, row)
        }
      }
    }
    for (const row of auditTailAsc) {
      if (row.payloadJson.includes(batch.batchCode)) {
        relatedById.set(row._id, row)
      }
    }

    const ledgerSequenceById = verifiedFromGenesis
      ? new Map(auditTailAsc.map((row, idx) => [row._id, idx + 1]))
      : null

    const relatedAuditEntries = Array.from(relatedById.values())
      .sort((a, b) => a.createdAt - b.createdAt || a._creationTime - b._creationTime)
      .map((row) => ({
        _id: row._id,
        sequenceNumber: ledgerSequenceById?.get(row._id) ?? null,
        entityType: row.entityType,
        entityId: row.entityId,
        eventType: row.eventType,
        actorRole: row.actorRole,
        payloadJson: row.payloadJson,
        prevHash: row.prevHash,
        sha256Hash: row.sha256Hash,
        createdAt: row.createdAt,
      }))

    const headHash =
      auditTailAsc.length > 0 ? auditTailAsc[auditTailAsc.length - 1]!.sha256Hash : null

    const dossierChecksumSha256 = bytesToHex(
      sha256(
        utf8ToBytes(
          canonicalizePayload({
            batchCode: batch.batchCode,
            batchStatus: batch.status,
            kitchenCode: kitchen.kitchenCode,
            initialSha256: batch.initialSha256,
            headHash,
            relatedAuditHashes: relatedAuditEntries.map((e) => e.sha256Hash),
            totalSymptomaticCount,
            avgPciScore,
          }),
        ),
      ),
    )

    return {
      dossierChecksumSha256,
      batch: {
        _id: batch._id,
        batchCode: batch.batchCode,
        serviceDate: batch.serviceDate,
        menuName: batch.menuName,
        portionTier: batch.portionTier,
        budgetTotalIdr: batch.budgetTotalIdr,
        rawFoodBudgetIdr: batch.rawFoodBudgetIdr,
        allergens: batch.allergens,
        plannedComponents: batch.plannedComponents,
        holdingMethod: batch.holdingMethod,
        maxSafeMinutes: batch.maxSafeMinutes,
        cookingFinishedAt: batch.cookingFinishedAt,
        expiresAt: batch.expiresAt,
        dispatchTempC: batch.dispatchTempC,
        sampleBankStored: batch.sampleBankStored,
        status: batch.status,
        initialSha256: batch.initialSha256,
        referencePhotoSha256: batch.referencePhotoSha256,
        referencePhotoUrl: refUrl,
        sampleBankPhotoUrl: sampleUrl,
      },
      kitchen: {
        _id: kitchen._id,
        kitchenCode: kitchen.kitchenCode,
        name: kitchen.name,
        district: kitchen.district,
        slhsStatus: getEffectiveSlhsStatus(kitchen.slhsStatus, kitchen.slhsExpiresAt, now),
        slhsNumber: kitchen.slhsNumber,
        slhsExpiresAt: kitchen.slhsExpiresAt,
        dailyCapacity: kitchen.dailyCapacity,
        iklScore: countIklScore(kitchen.iklChecklist),
      },
      formulir1Summary: {
        totalRecipientSchools: deliveries.length,
        totalPortionsDispatched,
        totalPrechecksSubmitted: prechecks.length,
        anomalySchoolCount: batch.anomalySchoolCount,
        requiredQuorum: computeRequiredQuorum(Math.max(1, batch.recipientCount)),
        totalSymptomaticCount,
        cosignedRoles,
        samplesSecuredAtSchoolsCount,
        securedAckSchoolsCount,
        avgPciScore,
        onTimeRatePct,
        firstAnomalyAt,
        holdTriggeredAt: holdEvent?.triggeredAt ?? null,
        resolvedAt: resolvedEvent?.resolvedAt ?? null,
      },
      deliveries: enrichedDeliveries,
      recallEvents: recalls.map((r) => ({
        _id: r._id,
        stage: r.stage,
        triggerType: r.triggerType,
        triggerReason: r.triggerReason,
        affectedSchoolsCount: r.affectedSchoolsCount,
        clearanceNote: r.clearanceNote ?? null,
        triggeredAt: r.triggeredAt,
        resolvedAt: r.resolvedAt ?? null,
      })),
      clarifications: clarifications.map((c) => ({
        _id: c._id,
        responseText: c.responseText,
        createdAt: c.createdAt,
      })),
      chainVerification: {
        valid: chainCheck.valid,
        checkedCount: chainCheck.checkedCount,
        verifiedFromGenesis,
        brokenIndex: chainCheck.brokenIndex,
        reason: chainCheck.reason,
        headHash,
      },
      relatedAuditEntries,
    }
  },
})
