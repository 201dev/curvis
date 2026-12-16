import { ConvexError, v } from 'convex/values'
import type { Id } from './_generated/dataModel'
import { mutation, query } from './_generated/server'
import { evaluateHaccpWindow } from '../src/lib/haccp'
import { computePci } from '../src/lib/pci'
import { evaluateHoldEscalation } from '../src/lib/quorum'
import { recordAuditEvent } from './lib/audit'
import {
  requireBatchRecipient,
  requireAuth,
  requirePartitionMatch,
  requireRole,
  requireSchoolOwnership,
} from './lib/guards'
import { assertValidSha256Hex, validateStoredPhoto } from './media'

const safetyChecksValidator = v.object({
  withinTimeWindow: v.boolean(),
  containerIntactClean: v.boolean(),
  colorNormal: v.boolean(),
  odorFresh: v.boolean(),
  textureCookedNormal: v.boolean(),
  tasteCheckPassed: v.boolean(),
})

const pciBreakdownValidator = v.object({
  animalProtein: v.union(
    v.literal('FULL'),
    v.literal('MINIMAL'),
    v.literal('MISSING'),
    v.literal('UPF_SUBSTITUTED'),
  ),
  staple: v.union(v.literal('FULL'), v.literal('MINIMAL'), v.literal('MISSING')),
  vegetable: v.union(v.literal('FULL'), v.literal('MINIMAL'), v.literal('MISSING')),
  plantProtein: v.union(v.literal('FULL'), v.literal('MINIMAL'), v.literal('MISSING')),
  fruit: v.union(v.literal('FULL'), v.literal('MISSING'), v.literal('UPF_SUBSTITUTED')),
  menuMatchesPlan: v.boolean(),
  quotaAndLabelComplete: v.boolean(),
})

const decisionValidator = v.union(v.literal('PASS'), v.literal('WARN'), v.literal('ANOMALY'))
const reportTypeValidator = v.union(v.literal('ORGANOLEPTIC'), v.literal('SYMPTOMATIC'))
const cosignerValidator = v.union(v.literal('KEPALA_SEKOLAH'), v.literal('PUSKESMAS'))

function fail(code: string, message: string, status = 400): never {
  throw new ConvexError({ code, message, status })
}

/**
 * Lists recent deliveries assigned to the authenticated PIC's school
 * for manual batch selection fallback when QR camera is unavailable.
 */
export const listMySchoolDeliveries = query({
  args: {
    sessionToken: v.string(),
  },
  returns: v.array(
    v.object({
      deliveryId: v.id('batchDeliveries'),
      batchId: v.id('foodBatches'),
      qrToken: v.string(),
      serviceDate: v.string(),
      portionCount: v.number(),
      deliveryStatus: v.string(),
      dispatchedAt: v.number(),
      batchCode: v.string(),
      menuName: v.string(),
      portionTier: v.union(v.literal('SMALL_13K'), v.literal('LARGE_15K')),
      budgetTotalIdr: v.number(),
      rawFoodBudgetIdr: v.number(),
      holdingMethod: v.union(
        v.literal('AMBIENT'),
        v.literal('AMBIENT_HOT_32C'),
        v.literal('THERMAL_HOT_HOLD'),
      ),
      cookingFinishedAt: v.number(),
      expiresAt: v.number(),
      batchStatus: v.string(),
      allergens: v.array(v.string()),
      kitchenCode: v.string(),
      kitchenName: v.string(),
      referencePhotoUrl: v.union(v.string(), v.null()),
      existingPrecheck: v.union(
        v.object({
          _id: v.id('schoolPrechecks'),
          decision: v.string(),
          pciScore: v.number(),
          checkedAt: v.number(),
        }),
        v.null(),
      ),
    }),
  ),
  handler: async (ctx, args) => {
    const user = await requireRole(ctx, args.sessionToken, ['school_pic'])
    if (!user.schoolId) {
      fail('FORBIDDEN', 'Akun PIC sekolah belum terhubung ke satuan pendidikan.', 403)
    }
    const schoolId = user.schoolId
    requireSchoolOwnership(user, schoolId)

    const deliveries = await ctx.db
      .query('batchDeliveries')
      .withIndex('by_school_sandbox', (q) =>
        q.eq('schoolId', schoolId).eq('isSandbox', user.isSandbox),
      )
      .order('desc')
      .take(25)

    const results = []
    for (const delivery of deliveries) {
      const batch = await ctx.db.get(delivery.batchId)
      if (!batch) continue
      const [kitchen, precheck, refUrl] = await Promise.all([
        ctx.db.get(batch.kitchenId),
        ctx.db
          .query('schoolPrechecks')
          .withIndex('by_delivery', (q) => q.eq('deliveryId', delivery._id))
          .first(),
        batch.referencePhotoId
          ? ctx.storage.getUrl(batch.referencePhotoId)
          : Promise.resolve(batch.referencePhotoFallbackUrl ?? null),
      ])

      results.push({
        deliveryId: delivery._id,
        batchId: batch._id,
        qrToken: delivery.qrToken,
        serviceDate: delivery.serviceDate,
        portionCount: delivery.portionCount,
        deliveryStatus: delivery.deliveryStatus,
        dispatchedAt: delivery.dispatchedAt,
        batchCode: batch.batchCode,
        menuName: batch.menuName,
        portionTier: batch.portionTier,
        budgetTotalIdr: batch.budgetTotalIdr,
        rawFoodBudgetIdr: batch.rawFoodBudgetIdr,
        holdingMethod: batch.holdingMethod,
        cookingFinishedAt: batch.cookingFinishedAt,
        expiresAt: batch.expiresAt,
        batchStatus: batch.status,
        allergens: batch.allergens,
        kitchenCode: kitchen?.kitchenCode ?? '-',
        kitchenName: kitchen?.name ?? 'Dapur SPPG',
        referencePhotoUrl: refUrl,
        existingPrecheck: precheck
          ? {
              _id: precheck._id,
              decision: precheck.decision,
              pciScore: precheck.pciScore,
              checkedAt: precheck.checkedAt,
            }
          : null,
      })
    }

    return results
  },
})

/**
 * Submits a 15-second School Pre-Check (SajiCheck + PCI 0-100%) in either:
 * - `PASSPORT` mode (SPS-3 Dispatch Lock verified against `batchDeliveries`)
 * - `UNILATERAL` mode (Mode Cek Mandiri for kitchens outside Curvis)
 *
 * Enforces Zero-Child-PII, HACCP/Hold lock, duplicate prevention, graduated hold
 * escalation via `evaluateHoldEscalation`, and SHA-256 `auditLogs` in one transaction.
 */
export const submitPrecheck = mutation({
  args: {
    sessionToken: v.string(),
    mode: v.union(v.literal('PASSPORT'), v.literal('UNILATERAL')),
    deliveryId: v.optional(v.id('batchDeliveries')),
    kitchenId: v.optional(v.id('sppgKitchens')),
    safetyChecks: safetyChecksValidator,
    pciBreakdown: pciBreakdownValidator,
    decision: decisionValidator,
    reportType: reportTypeValidator,
    affectedCount: v.optional(v.number()),
    actualPhotoId: v.optional(v.id('_storage')),
    photoSha256: v.optional(v.string()),
    sampleSecured: v.boolean(),
    cosignedByRole: v.optional(cosignerValidator),
    cosignerSessionToken: v.optional(v.string()),
    legalAttested: v.boolean(),
  },
  returns: v.object({
    precheckId: v.id('schoolPrechecks'),
    mode: v.union(v.literal('PASSPORT'), v.literal('UNILATERAL')),
    pciScore: v.number(),
    pciBand: v.union(
      v.literal('COMPLIANT'),
      v.literal('NEEDS_REVIEW'),
      v.literal('DEVIATION_FLAG'),
    ),
    decision: decisionValidator,
    batchStatus: v.union(v.string(), v.null()),
    deliveryStatus: v.union(v.string(), v.null()),
    holdStage: v.union(
      v.literal('NONE'),
      v.literal('LOCAL_HOLD'),
      v.literal('PRECAUTIONARY_HOLD'),
    ),
    requiredQuorum: v.union(v.number(), v.null()),
    anomalySchoolCount: v.union(v.number(), v.null()),
  }),
  handler: async (ctx, args) => {
    const user = await requireRole(ctx, args.sessionToken, ['school_pic'])
    if (!user.schoolId) {
      fail('FORBIDDEN', 'Akun PIC sekolah belum terhubung ke satuan pendidikan.', 403)
    }
    const schoolId = user.schoolId
    requireSchoolOwnership(user, schoolId)

    if (args.cosignedByRole || args.cosignerSessionToken) {
      const cosigner = await requireAuth(ctx, args.cosignerSessionToken)
      const identity = await ctx.db.query('reporterIdentities')
        .withIndex('by_user', (q) => q.eq('userId', cosigner._id)).unique()
      if (cosigner._id === user._id || cosigner.schoolId !== schoolId ||
          cosigner.isSandbox !== user.isSandbox || identity?.schoolId !== schoolId ||
          identity.roleLabel !== args.cosignedByRole ||
          (identity.roleLabel !== 'KEPALA_SEKOLAH' && identity.roleLabel !== 'PUSKESMAS')) {
        fail('FORBIDDEN', 'Persetujuan harus diberikan oleh akun pendamping yang berbeda dan berwenang.', 403)
      }
    }

    const school = await ctx.db.get(schoolId)
    if (!school) {
      fail('NOT_FOUND', 'Profil satuan pendidikan tidak ditemukan.', 404)
    }
    requirePartitionMatch(user, school.isSandbox)

    if (!args.legalAttested) {
      fail(
        'LEGAL_ATTESTATION_REQUIRED',
        'Pernyataan pemeriksaan beritikad baik wajib dicentang sebelum mengirim laporan.',
        400,
      )
    }

    if (args.affectedCount !== undefined) {
      if (
        !Number.isInteger(args.affectedCount) ||
        args.affectedCount < 0 ||
        args.affectedCount > 5_000
      ) {
        fail('INVALID_AFFECTED_COUNT', 'Jumlah siswa bergejala harus berupa bilangan bulat valid.', 400)
      }
    }

    if (args.reportType === 'SYMPTOMATIC' && (args.affectedCount ?? 0) < 1) {
      fail(
        'INVALID_AFFECTED_COUNT',
        'Laporan gejala klinis wajib mencantumkan jumlah agregat siswa terdampak (minimal 1).',
        400,
      )
    }

    let normalizedPhotoSha256: string | undefined
    if (args.actualPhotoId !== undefined) {
      if (!args.photoSha256) {
        fail('INVALID_PHOTO_HASH', 'Checksum SHA-256 foto porsi sekolah wajib disertakan.', 400)
      }
      normalizedPhotoSha256 = assertValidSha256Hex(args.photoSha256, 'Foto porsi sekolah')
      await validateStoredPhoto(ctx, args.actualPhotoId, user._id, normalizedPhotoSha256)
    } else if (args.photoSha256 !== undefined) {
      normalizedPhotoSha256 = assertValidSha256Hex(args.photoSha256, 'Foto porsi sekolah')
    }

    const pci = computePci(args.pciBreakdown)
    const now = Date.now()

    if (args.mode === 'UNILATERAL') {
      if (args.kitchenId !== undefined && args.kitchenId !== school.assignedKitchenId) {
        fail(
          'FORBIDDEN_SCHOOL_ASSIGNMENT',
          'Sekolah hanya dapat mengirim pemeriksaan mandiri untuk dapur SPPG yang melayani sekolah ini.',
          403,
        )
      }
      const targetKitchenId = school.assignedKitchenId
      const kitchen = await ctx.db.get(targetKitchenId)
      if (!kitchen) {
        fail('NOT_FOUND', 'Profil dapur SPPG tujuan tidak ditemukan.', 404)
      }
      requirePartitionMatch(user, kitchen.isSandbox)

      const recentSchoolChecks = await ctx.db
        .query('schoolPrechecks')
        .withIndex('by_school', (q) => q.eq('schoolId', school._id))
        .order('desc')
        .take(15)
      const dayAgo = now - 24 * 60 * 60_000
      const recentUnilateralCount = recentSchoolChecks.filter(
        (row) => row.mode === 'UNILATERAL' && row.checkedAt > dayAgo,
      ).length
      if (recentUnilateralCount >= 5) {
        fail(
          'RATE_LIMITED',
          'Batas harian pemeriksaan mandiri untuk sekolah ini telah tercapai (maksimal 5 per 24 jam).',
          429,
        )
      }

      const precheckId = await ctx.db.insert('schoolPrechecks', {
        kitchenId: kitchen._id,
        schoolId: school._id,
        mode: 'UNILATERAL',
        safetyChecks: args.safetyChecks,
        pciBreakdown: args.pciBreakdown,
        pciScore: pci.score,
        decision: args.decision,
        reportType: args.reportType,
        affectedCount: args.affectedCount,
        actualPhotoId: args.actualPhotoId,
        photoSha256: normalizedPhotoSha256,
        sampleSecured: args.sampleSecured,
        cosignedByRole: args.cosignedByRole,
        legalAttestedAt: now,
        checkedAt: now,
        isSandbox: school.isSandbox,
      })

      await recordAuditEvent(ctx, {
        entityType: 'schoolPrechecks',
        entityId: precheckId,
        eventType: 'PRECHECK_SUBMITTED',
        actorRole: 'school_pic',
        payload: {
          mode: 'UNILATERAL',
          kitchenCode: kitchen.kitchenCode,
          schoolNpsn: school.npsn,
          decision: args.decision,
          reportType: args.reportType,
          pciScore: pci.score,
          pciBand: pci.band,
          sampleSecured: args.sampleSecured,
        },
        isSandbox: school.isSandbox,
        createdAt: now,
      })

      return {
        precheckId,
        mode: 'UNILATERAL' as const,
        pciScore: pci.score,
        pciBand: pci.band,
        decision: args.decision,
        batchStatus: null,
        deliveryStatus: null,
        holdStage: 'NONE' as const,
        requiredQuorum: null,
        anomalySchoolCount: null,
      }
    }

    // PASSPORT mode
    if (!args.deliveryId) {
      fail('DELIVERY_REQUIRED', 'ID pengiriman QR wajib disertakan untuk mode paspor.', 400)
    }

    const delivery = await ctx.db.get(args.deliveryId)
    if (!delivery) {
      fail('NOT_FOUND', 'Data pengiriman QR tidak ditemukan.', 404)
    }
    requirePartitionMatch(user, delivery.isSandbox)

    const batch = await ctx.db.get(delivery.batchId)
    if (!batch) {
      fail('NOT_FOUND', 'Data batch pangan tidak ditemukan.', 404)
    }

    // SPS-3 Dispatch Lock: verify caller's school is an authorized recipient of this batch and delivery
    const verifiedDelivery = await requireBatchRecipient(ctx, batch._id, school._id)
    if (verifiedDelivery._id !== delivery._id) {
      fail(
        'FORBIDDEN_NOT_BATCH_RECIPIENT',
        'Token QR ini diterbitkan untuk sekolah penerima lain.',
        403,
      )
    }

    const duplicate = await ctx.db
      .query('schoolPrechecks')
      .withIndex('by_delivery', (q) => q.eq('deliveryId', delivery._id))
      .first()
    if (duplicate) {
      fail(
        'DUPLICATE_PRECHECK',
        'Sekolah sudah mengirimkan hasil pemeriksaan untuk pengiriman ini.',
        409,
      )
    }

    const haccp = evaluateHaccpWindow({
      cookingFinishedAtMs: batch.cookingFinishedAt,
      holdingMethod: batch.holdingMethod,
      nowMs: now,
    })

    const effectiveWithinTimeWindow =
      args.safetyChecks.withinTimeWindow &&
      haccp.zone !== 'EXPIRED' &&
      batch.status !== 'AUTO_HOLD_EXPIRED'

    const isBatchLocked =
      batch.status === 'AUTO_HOLD_EXPIRED' ||
      batch.status === 'PRECAUTIONARY_HOLD' ||
      batch.status === 'OFFICIAL_RECALL_CLASS_I' ||
      haccp.zone === 'EXPIRED'

    if ((args.decision === 'PASS' || args.decision === 'WARN') && isBatchLocked) {
      fail(
        'BATCH_HOLD_LOCKED',
        'Batch berada dalam status tahan distribusi atau telah melewati batas waktu aman HACCP sehingga tidak dapat disajikan.',
        409,
      )
    }

    const allSafetyPassed =
      effectiveWithinTimeWindow &&
      args.safetyChecks.containerIntactClean &&
      args.safetyChecks.colorNormal &&
      args.safetyChecks.odorFresh &&
      args.safetyChecks.textureCookedNormal &&
      args.safetyChecks.tasteCheckPassed

    if ((args.decision === 'PASS' || args.decision === 'WARN') && !allSafetyPassed) {
      fail(
        'SAFETY_CHECK_FAILED',
        'Status lolos atau peringatan tidak dapat dipilih jika terdapat indikator keamanan SajiCheck yang gagal.',
        400,
      )
    }

    const precheckId = await ctx.db.insert('schoolPrechecks', {
      deliveryId: delivery._id,
      batchId: batch._id,
      kitchenId: batch.kitchenId,
      schoolId: school._id,
      mode: 'PASSPORT',
      safetyChecks: {
        ...args.safetyChecks,
        withinTimeWindow: effectiveWithinTimeWindow,
      },
      pciBreakdown: args.pciBreakdown,
      pciScore: pci.score,
      decision: args.decision,
      reportType: args.reportType,
      affectedCount: args.affectedCount,
      actualPhotoId: args.actualPhotoId,
      photoSha256: normalizedPhotoSha256,
      sampleSecured: args.sampleSecured,
      cosignedByRole: args.cosignedByRole,
      legalAttestedAt: now,
      checkedAt: now,
      isSandbox: batch.isSandbox,
    })

    await recordAuditEvent(ctx, {
      entityType: 'schoolPrechecks',
      entityId: precheckId,
      eventType: 'PRECHECK_SUBMITTED',
      actorRole: 'school_pic',
      payload: {
        mode: 'PASSPORT',
        batchCode: batch.batchCode,
        schoolNpsn: school.npsn,
        decision: args.decision,
        reportType: args.reportType,
        pciScore: pci.score,
        pciBand: pci.band,
        sampleSecured: args.sampleSecured,
        affectedCount: args.affectedCount ?? 0,
        cosignedByRole: args.cosignedByRole ?? null,
      },
      isSandbox: batch.isSandbox,
      createdAt: now,
    })

    let nextBatchStatus = batch.status
    let nextDeliveryStatus = delivery.deliveryStatus
    let holdStage: 'NONE' | 'LOCAL_HOLD' | 'PRECAUTIONARY_HOLD' = 'NONE'
    let requiredQuorum: number | null = null
    let anomalySchoolCount = batch.anomalySchoolCount

    if (args.decision === 'PASS' || args.decision === 'WARN') {
      nextDeliveryStatus = 'CLEARED_SERVED'
      await ctx.db.patch(delivery._id, { deliveryStatus: 'CLEARED_SERVED' })

      if (batch.status === 'SEALED_SAFE' || batch.status === 'WARNING_WINDOW') {
        const allDeliveries = await ctx.db
          .query('batchDeliveries')
          .withIndex('by_batch', (q) => q.eq('batchId', batch._id))
          .take(100)

        const allCleared = allDeliveries.every((d) =>
          d._id === delivery._id ? true : d.deliveryStatus === 'CLEARED_SERVED',
        )

        if (allCleared) {
          nextBatchStatus = 'CLEARED_SERVED'
          await ctx.db.patch(batch._id, { status: 'CLEARED_SERVED' })
        } else if (batch.status === 'SEALED_SAFE' && haccp.zone === 'WARNING') {
          nextBatchStatus = 'WARNING_WINDOW'
          await ctx.db.patch(batch._id, { status: 'WARNING_WINDOW' })
        }
      }
    } else {
      // ANOMALY path -> graduated hold escalation
      nextDeliveryStatus = 'ANOMALY_REPORTED'
      await ctx.db.patch(delivery._id, { deliveryStatus: 'ANOMALY_REPORTED' })

      const batchPrechecks = await ctx.db
        .query('schoolPrechecks')
        .withIndex('by_batch', (q) => q.eq('batchId', batch._id))
        .take(100)

      const anomalySchools = new Set<Id<'schools'>>()
      for (const row of batchPrechecks) {
        if (row.decision === 'ANOMALY') {
          anomalySchools.add(row.schoolId)
        }
      }
      anomalySchools.add(school._id)
      anomalySchoolCount = anomalySchools.size

      const escalation = evaluateHoldEscalation({
        recipientCount: batch.recipientCount,
        distinctAnomalySchools: anomalySchoolCount,
        reportType: args.reportType,
        affectedCount: args.affectedCount,
        cosignedByRole: args.cosignedByRole,
      })
      requiredQuorum = escalation.requiredQuorum
      holdStage = escalation.stage

      if (
        escalation.stage === 'PRECAUTIONARY_HOLD' &&
        batch.status !== 'PRECAUTIONARY_HOLD' &&
        batch.status !== 'OFFICIAL_RECALL_CLASS_I'
      ) {
        nextBatchStatus = 'PRECAUTIONARY_HOLD'
        await ctx.db.patch(batch._id, {
          status: 'PRECAUTIONARY_HOLD',
          anomalySchoolCount,
        })

        const siblingDeliveries = await ctx.db
          .query('batchDeliveries')
          .withIndex('by_batch', (q) => q.eq('batchId', batch._id))
          .take(100)

        for (const sibling of siblingDeliveries) {
          if (sibling._id !== delivery._id && sibling.deliveryStatus === 'IN_TRANSIT') {
            await ctx.db.patch(sibling._id, { deliveryStatus: 'HOLD_LOCKED' })
          }
        }

        const recallId = await ctx.db.insert('recallEvents', {
          batchId: batch._id,
          stage: 'PRECAUTIONARY_HOLD',
          triggerType: escalation.triggerType,
          triggerReason: escalation.reason,
          affectedSchoolsCount: batch.recipientCount,
          triggeredAt: now,
          isSandbox: batch.isSandbox,
        })

        await recordAuditEvent(ctx, {
          entityType: 'recallEvents',
          entityId: recallId,
          eventType: 'PRECAUTIONARY_HOLD_TRIGGERED',
          actorRole: 'school_pic',
          payload: {
            batchCode: batch.batchCode,
            triggerType: escalation.triggerType,
            distinctAnomalySchools: anomalySchoolCount,
            requiredQuorum: escalation.requiredQuorum,
            affectedSchoolsCount: batch.recipientCount,
          },
          isSandbox: batch.isSandbox,
          createdAt: now,
        })
      } else if (
        escalation.stage === 'LOCAL_HOLD' &&
        (batch.status === 'SEALED_SAFE' || batch.status === 'WARNING_WINDOW')
      ) {
        nextBatchStatus = 'LOCAL_HOLD'
        await ctx.db.patch(batch._id, {
          status: 'LOCAL_HOLD',
          anomalySchoolCount,
        })

        const recallId = await ctx.db.insert('recallEvents', {
          batchId: batch._id,
          stage: 'LOCAL_HOLD',
          triggerType: escalation.triggerType,
          triggerReason: escalation.reason,
          affectedSchoolsCount: anomalySchoolCount,
          triggeredAt: now,
          isSandbox: batch.isSandbox,
        })

        await recordAuditEvent(ctx, {
          entityType: 'recallEvents',
          entityId: recallId,
          eventType: 'LOCAL_HOLD_TRIGGERED',
          actorRole: 'school_pic',
          payload: {
            batchCode: batch.batchCode,
            schoolNpsn: school.npsn,
            distinctAnomalySchools: anomalySchoolCount,
            requiredQuorum: escalation.requiredQuorum,
          },
          isSandbox: batch.isSandbox,
          createdAt: now,
        })
      } else {
        await ctx.db.patch(batch._id, { anomalySchoolCount })
      }
    }

    return {
      precheckId,
      mode: 'PASSPORT' as const,
      pciScore: pci.score,
      pciBand: pci.band,
      decision: args.decision,
      batchStatus: nextBatchStatus,
      deliveryStatus: nextDeliveryStatus,
      holdStage,
      requiredQuorum,
      anomalySchoolCount,
    }
  },
})

const HOLD_ALERT_BATCH_STATUSES = new Set([
  'LOCAL_HOLD',
  'PRECAUTIONARY_HOLD',
  'AUTO_HOLD_EXPIRED',
  'OFFICIAL_RECALL_CLASS_I',
])

/**
 * Confirms that the recipient school has secured all meal trays (`SECURED_ACK`)
 * during an active hold/recall, appending `OMPRENG_SECURED_ACK` to `auditLogs`.
 */
export const confirmOmprengSecured = mutation({
  args: {
    sessionToken: v.string(),
    deliveryId: v.id('batchDeliveries'),
  },
  returns: v.object({
    deliveryId: v.id('batchDeliveries'),
    deliveryStatus: v.literal('SECURED_ACK'),
    securedAckAt: v.number(),
  }),
  handler: async (ctx, args) => {
    const user = await requireRole(ctx, args.sessionToken, ['school_pic'])
    if (!user.schoolId) {
      fail('FORBIDDEN', 'Akun PIC sekolah belum terhubung ke satuan pendidikan.', 403)
    }
    const schoolId = user.schoolId
    requireSchoolOwnership(user, schoolId)

    const delivery = await ctx.db.get(args.deliveryId)
    if (!delivery) {
      fail('NOT_FOUND', 'Data pengiriman sekolah tidak ditemukan.', 404)
    }
    requirePartitionMatch(user, delivery.isSandbox)

    const batch = await ctx.db.get(delivery.batchId)
    if (!batch) {
      fail('NOT_FOUND', 'Data batch pangan tidak ditemukan.', 404)
    }

    const verified = await requireBatchRecipient(ctx, batch._id, schoolId)
    if (verified._id !== delivery._id) {
      fail(
        'FORBIDDEN_NOT_BATCH_RECIPIENT',
        'Sekolah ini bukan penerima sah pengiriman tersebut.',
        403,
      )
    }

    if (delivery.deliveryStatus === 'SECURED_ACK' && delivery.securedAckAt) {
      return {
        deliveryId: delivery._id,
        deliveryStatus: 'SECURED_ACK' as const,
        securedAckAt: delivery.securedAckAt,
      }
    }

    if (
      !HOLD_ALERT_BATCH_STATUSES.has(batch.status) &&
      delivery.deliveryStatus !== 'HOLD_LOCKED' &&
      delivery.deliveryStatus !== 'ANOMALY_REPORTED'
    ) {
      fail(
        'BATCH_NOT_IN_HOLD',
        'Konfirmasi pengamanan ompreng hanya berlaku saat status penundaan aktif.',
        409,
      )
    }

    const now = Date.now()
    const school = await ctx.db.get(schoolId)

    await ctx.db.patch(delivery._id, {
      deliveryStatus: 'SECURED_ACK',
      securedAckAt: now,
    })

    await recordAuditEvent(ctx, {
      entityType: 'batchDeliveries',
      entityId: delivery._id,
      eventType: 'OMPRENG_SECURED_ACK',
      actorRole: 'school_pic',
      payload: {
        batchCode: batch.batchCode,
        schoolNpsn: school?.npsn ?? user.entityCode,
        deliveryId: delivery._id,
        securedAckAt: now,
      },
      isSandbox: delivery.isSandbox,
      createdAt: now,
    })

    return {
      deliveryId: delivery._id,
      deliveryStatus: 'SECURED_ACK' as const,
      securedAckAt: now,
    }
  },
})

/**
 * Reactive WebSocket subscription for school PIC devices (<2s broadcast).
 * Emits `PRECAUTIONARY_HOLD` / `AUTO_HOLD_EXPIRED` / `OFFICIAL_RECALL_CLASS_I`
 * for full-screen Hold Overlay and `LOCAL_HOLD` for silent internal inspection prompt.
 */
export const getSchoolActiveAlerts = query({
  args: {
    sessionToken: v.string(),
  },
  returns: v.array(
    v.object({
      deliveryId: v.id('batchDeliveries'),
      batchId: v.id('foodBatches'),
      batchCode: v.string(),
      menuName: v.string(),
      kitchenCode: v.string(),
      kitchenName: v.string(),
      stage: v.union(
        v.literal('LOCAL_HOLD'),
        v.literal('PRECAUTIONARY_HOLD'),
        v.literal('AUTO_HOLD_EXPIRED'),
        v.literal('OFFICIAL_RECALL_CLASS_I'),
      ),
      deliveryStatus: v.string(),
      triggerReason: v.string(),
      affectedSchoolsCount: v.number(),
      triggeredAt: v.number(),
      securedAckAt: v.union(v.number(), v.null()),
    }),
  ),
  handler: async (ctx, args) => {
    const user = await requireRole(ctx, args.sessionToken, ['school_pic'])
    if (!user.schoolId) return []
    const schoolId = user.schoolId
    requireSchoolOwnership(user, schoolId)

    const deliveries = await ctx.db
      .query('batchDeliveries')
      .withIndex('by_school_sandbox', (q) =>
        q.eq('schoolId', schoolId).eq('isSandbox', user.isSandbox),
      )
      .order('desc')
      .take(30)

    const alerts = []
    for (const delivery of deliveries) {
      const batch = await ctx.db.get(delivery.batchId)
      if (!batch || !HOLD_ALERT_BATCH_STATUSES.has(batch.status)) continue

      const [kitchen, latestRecall] = await Promise.all([
        ctx.db.get(batch.kitchenId),
        ctx.db
          .query('recallEvents')
          .withIndex('by_batch', (q) => q.eq('batchId', batch._id))
          .order('desc')
          .first(),
      ])

      const stage = batch.status as
        | 'LOCAL_HOLD'
        | 'PRECAUTIONARY_HOLD'
        | 'AUTO_HOLD_EXPIRED'
        | 'OFFICIAL_RECALL_CLASS_I'

      const defaultReason =
        stage === 'AUTO_HOLD_EXPIRED'
          ? 'Batas waktu aman konsumsi HACCP telah terlampaui.'
          : stage === 'LOCAL_HOLD'
            ? 'Terdapat catatan pemeriksaan pada sekolah serumpun; lakukan SajiCheck prioritas.'
            : 'Penundaan distribusi sementara diaktifkan untuk verifikasi sampel pangan.'

      alerts.push({
        deliveryId: delivery._id,
        batchId: batch._id,
        batchCode: batch.batchCode,
        menuName: batch.menuName,
        kitchenCode: kitchen?.kitchenCode ?? '-',
        kitchenName: kitchen?.name ?? 'Dapur SPPG',
        stage,
        deliveryStatus: delivery.deliveryStatus,
        triggerReason: latestRecall?.triggerReason ?? defaultReason,
        affectedSchoolsCount: latestRecall?.affectedSchoolsCount ?? batch.recipientCount,
        triggeredAt: latestRecall?.triggeredAt ?? batch.cookingFinishedAt,
        securedAckAt: delivery.securedAckAt ?? null,
      })
    }

    return alerts
  },
})
