import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js'
import { ConvexError, v } from 'convex/values'
import schema from './schema'
import { internal } from './_generated/api'
import type { Id } from './_generated/dataModel'
import { internalMutation, mutation, query, type MutationCtx } from './_generated/server'
import {
  BGN_BUDGET_TIERS,
  computeBatchExpiryMs,
  getHoldingWindow,
  isValidDispatchTemperature,
  MIN_HOT_DISPATCH_TEMP_C,
} from '../src/lib/haccp'
import { canonicalizePayload } from '../src/lib/hashChain'
import { getEffectiveSlhsStatus } from '../src/lib/slhs'
import { recordAuditEvent } from './lib/audit'
import {
  requireKitchenOwnership,
  requirePartitionMatch,
  requireRole,
  requireValidSlhs,
  resolveAuth,
} from './lib/guards'
import { generateFourDigitNonce, NONCE_TTL_MS } from './lib/tokens'
import { assertValidSha256Hex, validateStoredPhoto } from './media'

const portionTierValidator = v.union(v.literal('SMALL_13K'), v.literal('LARGE_15K'))

const holdingMethodValidator = v.union(
  v.literal('AMBIENT'),
  v.literal('AMBIENT_HOT_32C'),
  v.literal('THERMAL_HOT_HOLD'),
)

const plannedComponentsValidator = v.object({
  stapleCarb: v.string(),
  animalProtein: v.string(),
  plantProtein: v.string(),
  vegetable: v.string(),
  freshFruit: v.string(),
})

const recipientInputValidator = v.object({
  schoolId: v.id('schools'),
  portionCount: v.number(),
})

function formatWibServiceDate(epochMs: number): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(epochMs))
}

function generateQrToken(npsn: string): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8))
  const randHex = bytesToHex(bytes).toUpperCase()
  const npsnTail = npsn.slice(-4).padStart(4, '0')
  return `CURVIS-${npsnTail}-${randHex}`
}

async function generateUniqueQrToken(ctx: MutationCtx, npsn: string): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const candidate = generateQrToken(npsn)
    const collision = await ctx.db
      .query('batchDeliveries')
      .withIndex('by_qr_token', (q) => q.eq('qrToken', candidate))
      .first()
    if (!collision) return candidate
  }
  throw new ConvexError({
    code: 'QR_TOKEN_GENERATION_FAILED',
    message: 'Gagal membuat token QR unik. Silakan coba lagi.',
    status: 500,
  })
}

function requireNonEmptyText(value: string, fieldLabel: string): string {
  const trimmed = value.trim()
  if (!trimmed) {
    throw new ConvexError({
      code: 'VALIDATION_ERROR',
      message: `${fieldLabel} wajib diisi.`,
      status: 400,
    })
  }
  return trimmed
}

/**
 * Issues a single-use 4-digit session nonce (3-minute TTL) for live kitchen batch sealing.
 * Blocked automatically if the kitchen's SLHS is not VALID.
 */
export const issueBatchNonce = mutation({
  args: {
    sessionToken: v.string(),
    kitchenId: v.id('sppgKitchens'),
  },
  returns: v.object({
    nonce: v.string(),
    expiresAt: v.number(),
  }),
  handler: async (ctx, args) => {
    const user = await requireRole(ctx, args.sessionToken, ['sppg_operator'])
    requireKitchenOwnership(user, args.kitchenId)
    const kitchen = await requireValidSlhs(ctx, args.kitchenId)
    requirePartitionMatch(user, kitchen.isSandbox)

    const now = Date.now()
    const nonce = generateFourDigitNonce()
    const expiresAt = now + NONCE_TTL_MS

    await ctx.db.insert('batchNonces', {
      kitchenId: args.kitchenId,
      nonce,
      expiresAt,
      isSandbox: kitchen.isSandbox,
    })

    return { nonce, expiresAt }
  },
})

/**
 * Creates a server-time-locked Food Batch Passport + per-school SPS-3 delivery QR tokens,
 * schedules HACCP auto-expiry via `ctx.scheduler.runAt`, and appends `BATCH_SEALED` to `auditLogs`.
 */
export const createBatch = mutation({
  args: {
    sessionToken: v.string(),
    kitchenId: v.id('sppgKitchens'),
    nonce: v.string(),
    portionTier: portionTierValidator,
    expectedBudgetTotalIdr: v.optional(v.number()),
    menuName: v.string(),
    allergens: v.array(v.string()),
    plannedComponents: plannedComponentsValidator,
    referencePhotoId: v.id('_storage'),
    referencePhotoSha256: v.string(),
    holdingMethod: holdingMethodValidator,
    dispatchTempC: v.number(),
    sampleBankStored: v.boolean(),
    sampleBankPhotoId: v.id('_storage'),
    recipients: v.array(recipientInputValidator),
  },
  returns: v.object({
    batchId: v.id('foodBatches'),
    batchCode: v.string(),
    serviceDate: v.string(),
    cookingFinishedAt: v.number(),
    expiresAt: v.number(),
    maxSafeMinutes: v.number(),
    budgetTotalIdr: v.number(),
    rawFoodBudgetIdr: v.number(),
    deliveries: v.array(
      v.object({
        deliveryId: v.id('batchDeliveries'),
        schoolId: v.id('schools'),
        schoolName: v.string(),
        npsn: v.string(),
        qrToken: v.string(),
        portionCount: v.number(),
      }),
    ),
  }),
  handler: async (ctx, args) => {
    const user = await requireRole(ctx, args.sessionToken, ['sppg_operator'])
    requireKitchenOwnership(user, args.kitchenId)
    const kitchen = await requireValidSlhs(ctx, args.kitchenId)
    requirePartitionMatch(user, kitchen.isSandbox)

    const now = Date.now()

    // 1. Validate and consume 4-digit session nonce
    const trimmedNonce = args.nonce.trim()
    const nonceCandidates = await ctx.db
      .query('batchNonces')
      .withIndex('by_kitchen_nonce', (q) =>
        q.eq('kitchenId', args.kitchenId).eq('nonce', trimmedNonce),
      )
      .take(10)

    const validNonce = nonceCandidates.find(
      (n) =>
        n.isSandbox === kitchen.isSandbox &&
        n.consumedAt === undefined &&
        n.expiresAt > now,
    )
    if (!validNonce) {
      throw new ConvexError({
        code: 'INVALID_NONCE',
        message:
          'Kode verifikasi sesi dapur (4 digit) tidak valid atau telah kedaluwarsa. Silakan buat kode baru.',
        status: 400,
      })
    }

    // 2. Enforce official BGN budget tier rules
    const bgnTier = BGN_BUDGET_TIERS[args.portionTier]
    if (
      args.expectedBudgetTotalIdr !== undefined &&
      args.expectedBudgetTotalIdr !== bgnTier.budgetTotalIdr
    ) {
      throw new ConvexError({
        code: 'INVALID_BGN_BUDGET',
        message: 'Nominal pagu tidak sesuai standar resmi BGN (Rp13.000 atau Rp15.000).',
        status: 400,
      })
    }

    // 3. Enforce >=60°C dispatch temperature
    if (!isValidDispatchTemperature(args.dispatchTempC, args.holdingMethod)) {
      throw new ConvexError({
        code: 'INVALID_DISPATCH_TEMP',
        message: `Suhu keluar dapur wajib minimal ${MIN_HOT_DISPATCH_TEMP_C}°C untuk mencegah zona bahaya bakteri.`,
        status: 400,
      })
    }
    const roundedTempC = Math.round(args.dispatchTempC * 10) / 10

    // 4. Enforce mandatory Bank Sampel 2x24 jam
    if (!args.sampleBankStored) {
      throw new ConvexError({
        code: 'SAMPLE_BANK_REQUIRED',
        message: 'Konfirmasi penyimpanan Bank Sampel 2×24 jam (<5°C) wajib dicentang.',
        status: 400,
      })
    }

    // 5. Validate uploaded photos in Convex Storage + SHA-256
    const referencePhotoSha256 = assertValidSha256Hex(args.referencePhotoSha256, 'menu acuan')
    await validateStoredPhoto(ctx, args.referencePhotoId, user._id, referencePhotoSha256)
    await validateStoredPhoto(ctx, args.sampleBankPhotoId, user._id)

    // 6. Validate menu & 5 Isi Piringku components
    const menuName = requireNonEmptyText(args.menuName, 'Nama menu')
    const plannedComponents = {
      stapleCarb: requireNonEmptyText(args.plannedComponents.stapleCarb, 'Makanan pokok'),
      animalProtein: requireNonEmptyText(args.plannedComponents.animalProtein, 'Lauk hewani'),
      plantProtein: requireNonEmptyText(args.plannedComponents.plantProtein, 'Lauk nabati'),
      vegetable: requireNonEmptyText(args.plannedComponents.vegetable, 'Sayur'),
      freshFruit: requireNonEmptyText(args.plannedComponents.freshFruit, 'Buah segar'),
    }
    const allergens = Array.from(
      new Set(args.allergens.map((item) => item.trim()).filter(Boolean)),
    )

    // 7. Validate recipient schools (SPS-3 Dispatch Lock)
    if (args.recipients.length === 0) {
      throw new ConvexError({
        code: 'RECIPIENTS_REQUIRED',
        message: 'Pilih minimal satu sekolah penerima untuk pengiriman batch.',
        status: 400,
      })
    }

    const seenSchools = new Set<Id<'schools'>>()
    const resolvedRecipients: Array<{
      schoolId: Id<'schools'>
      schoolName: string
      npsn: string
      portionCount: number
    }> = []

    for (const item of args.recipients) {
      if (seenSchools.has(item.schoolId)) {
        throw new ConvexError({
          code: 'DUPLICATE_RECIPIENT',
          message: 'Daftar sekolah penerima tidak boleh duplikat.',
          status: 400,
        })
      }
      seenSchools.add(item.schoolId)

      if (!Number.isInteger(item.portionCount) || item.portionCount <= 0) {
        throw new ConvexError({
          code: 'INVALID_PORTION_COUNT',
          message: 'Jumlah porsi per sekolah harus bilangan bulat lebih dari 0.',
          status: 400,
        })
      }

      const school = await ctx.db.get(item.schoolId)
      if (!school || school.isSandbox !== kitchen.isSandbox) {
        throw new ConvexError({
          code: 'SCHOOL_NOT_FOUND',
          message: 'Sekolah penerima tidak ditemukan pada partisi dapur ini.',
          status: 404,
        })
      }

      if (school.assignedKitchenId !== args.kitchenId) {
        throw new ConvexError({
          code: 'FORBIDDEN_SCHOOL_ASSIGNMENT',
          message: `Sekolah ${school.name} tidak terdaftar sebagai penerima dapur ini.`,
          status: 403,
        })
      }

      resolvedRecipients.push({
        schoolId: school._id,
        schoolName: school.name,
        npsn: school.npsn,
        portionCount: item.portionCount,
      })
    }

    // Consume nonce only after all validations succeed
    await ctx.db.patch(validNonce._id, { consumedAt: now })

    // 8. Lock server timestamps & HACCP Golden-Hour expiry
    const cookingFinishedAt = now
    const serviceDate = formatWibServiceDate(cookingFinishedAt)
    const { maxSafeMinutes } = getHoldingWindow(args.holdingMethod)
    const expiresAt = computeBatchExpiryMs(cookingFinishedAt, args.holdingMethod)

    const compactDate = serviceDate.replace(/-/g, '')
    const baseCode = `B-${kitchen.kitchenCode}-${compactDate}-${trimmedNonce}`
    const existingCode = await ctx.db
      .query('foodBatches')
      .withIndex('by_code', (q) => q.eq('batchCode', baseCode))
      .first()
    const batchCode = existingCode ? `${baseCode}-${String(cookingFinishedAt).slice(-4)}` : baseCode

    const initialSha256 = bytesToHex(
      sha256(
        utf8ToBytes(
          canonicalizePayload({
            batchCode,
            kitchenCode: kitchen.kitchenCode,
            cookingFinishedAt,
            expiresAt,
            dispatchTempC: roundedTempC,
            referencePhotoSha256,
            portionTier: args.portionTier,
          }),
        ),
      ),
    )

    const batchId = await ctx.db.insert('foodBatches', {
      batchCode,
      kitchenId: args.kitchenId,
      serviceDate,
      portionTier: args.portionTier,
      budgetTotalIdr: bgnTier.budgetTotalIdr,
      rawFoodBudgetIdr: bgnTier.rawFoodBudgetIdr,
      menuName,
      allergens,
      plannedComponents,
      referencePhotoId: args.referencePhotoId,
      referencePhotoSha256,
      holdingMethod: args.holdingMethod,
      maxSafeMinutes,
      cookingFinishedAt,
      expiresAt,
      nonceUsed: trimmedNonce,
      dispatchTempC: roundedTempC,
      sampleBankStored: true,
      sampleBankPhotoId: args.sampleBankPhotoId,
      status: 'SEALED_SAFE',
      recipientCount: resolvedRecipients.length,
      anomalySchoolCount: 0,
      initialSha256,
      isSandbox: kitchen.isSandbox,
    })

    // 9. Schedule HACCP auto-hold job
    const scheduledExpiryJobId = await ctx.scheduler.runAt(
      expiresAt,
      internal.killswitch.autoExpireBatch,
      { batchId },
    )
    await ctx.db.patch(batchId, { scheduledExpiryJobId })

    // 10. Create unique QR delivery tokens per school (SPS-3 Lock)
    const deliveries: Array<{
      deliveryId: Id<'batchDeliveries'>
      schoolId: Id<'schools'>
      schoolName: string
      npsn: string
      qrToken: string
      portionCount: number
    }> = []

    for (const recipient of resolvedRecipients) {
      const qrToken = await generateUniqueQrToken(ctx, recipient.npsn)
      const deliveryId = await ctx.db.insert('batchDeliveries', {
        batchId,
        schoolId: recipient.schoolId,
        serviceDate,
        qrToken,
        portionCount: recipient.portionCount,
        deliveryStatus: 'IN_TRANSIT',
        dispatchedAt: cookingFinishedAt,
        isSandbox: kitchen.isSandbox,
      })
      deliveries.push({
        deliveryId,
        schoolId: recipient.schoolId,
        schoolName: recipient.schoolName,
        npsn: recipient.npsn,
        qrToken,
        portionCount: recipient.portionCount,
      })
    }

    // 11. Append BATCH_SEALED entry to SHA-256 audit chain in SAME transaction
    await recordAuditEvent(ctx, {
      entityType: 'foodBatches',
      entityId: batchId,
      eventType: 'BATCH_SEALED',
      actorRole: user.role,
      payload: {
        batchCode,
        kitchenCode: kitchen.kitchenCode,
        portionTier: args.portionTier,
        budgetTotalIdr: bgnTier.budgetTotalIdr,
        rawFoodBudgetIdr: bgnTier.rawFoodBudgetIdr,
        holdingMethod: args.holdingMethod,
        dispatchTempC: roundedTempC,
        sampleBankStored: true,
        recipients: resolvedRecipients.length,
        expiresAt,
      },
      isSandbox: kitchen.isSandbox,
      createdAt: cookingFinishedAt,
    })

    return {
      batchId,
      batchCode,
      serviceDate,
      cookingFinishedAt,
      expiresAt,
      maxSafeMinutes,
      budgetTotalIdr: bgnTier.budgetTotalIdr,
      rawFoodBudgetIdr: bgnTier.rawFoodBudgetIdr,
      deliveries,
    }
  },
})

/**
 * Lists recent batches for the authenticated SPPG operator's kitchen along with
 * per-school QR delivery tokens and resolved photo URLs.
 */
export const listMyKitchenBatches = query({
  args: {
    sessionToken: v.string(),
    kitchenId: v.id('sppgKitchens'),
  },
  returns: v.array(
    v.object({
      _id: v.id('foodBatches'),
      batchCode: v.string(),
      serviceDate: v.string(),
      portionTier: portionTierValidator,
      budgetTotalIdr: v.number(),
      rawFoodBudgetIdr: v.number(),
      menuName: v.string(),
      allergens: v.array(v.string()),
      holdingMethod: holdingMethodValidator,
      maxSafeMinutes: v.number(),
      cookingFinishedAt: v.number(),
      expiresAt: v.number(),
      dispatchTempC: v.number(),
      sampleBankStored: v.boolean(),
      status: v.string(),
      recipientCount: v.number(),
      referencePhotoUrl: v.union(v.string(), v.null()),
      sampleBankPhotoUrl: v.union(v.string(), v.null()),
      deliveries: v.array(
        v.object({
          _id: v.id('batchDeliveries'),
          schoolId: v.id('schools'),
          schoolName: v.string(),
          npsn: v.string(),
          qrToken: v.string(),
          portionCount: v.number(),
          deliveryStatus: v.string(),
          dispatchedAt: v.number(),
        }),
      ),
    }),
  ),
  handler: async (ctx, args) => {
    const user = await requireRole(ctx, args.sessionToken, ['sppg_operator'])
    requireKitchenOwnership(user, args.kitchenId)

    const batches = await ctx.db
      .query('foodBatches')
      .withIndex('by_kitchen', (q) => q.eq('kitchenId', args.kitchenId))
      .order('desc')
      .take(15)

    const deliveriesPerBatch = await Promise.all(
      batches.map((batch) =>
        ctx.db
          .query('batchDeliveries')
          .withIndex('by_batch', (q) => q.eq('batchId', batch._id))
          .take(50),
      ),
    )

    const uniqueSchoolIds = Array.from(
      new Set(deliveriesPerBatch.flatMap((list) => list.map((d) => d.schoolId))),
    )
    const [schoolDocs, photoUrls] = await Promise.all([
      Promise.all(uniqueSchoolIds.map((id) => ctx.db.get(id))),
      Promise.all(
        batches.map(async (batch) => {
          const [refUrl, sampleUrl] = await Promise.all([
            batch.referencePhotoId
              ? ctx.storage.getUrl(batch.referencePhotoId)
              : Promise.resolve(batch.referencePhotoFallbackUrl ?? null),
            batch.sampleBankPhotoId
              ? ctx.storage.getUrl(batch.sampleBankPhotoId)
              : Promise.resolve(batch.sampleBankPhotoFallbackUrl ?? null),
          ])
          return { refUrl, sampleUrl }
        }),
      ),
    ])

    const schoolMap = new Map(uniqueSchoolIds.map((id, idx) => [id, schoolDocs[idx] ?? null]))

    const results = batches.map((batch, idx) => {
      const deliveries = deliveriesPerBatch[idx] ?? []
      const { refUrl, sampleUrl } = photoUrls[idx]!
      const enrichedDeliveries = deliveries.map((delivery) => {
        const school = schoolMap.get(delivery.schoolId)
        return {
          _id: delivery._id,
          schoolId: delivery.schoolId,
          schoolName: school?.name ?? 'Sekolah Penerima',
          npsn: school?.npsn ?? '-',
          qrToken: delivery.qrToken,
          portionCount: delivery.portionCount,
          deliveryStatus: delivery.deliveryStatus,
          dispatchedAt: delivery.dispatchedAt,
        }
      })

      return {
        _id: batch._id,
        batchCode: batch.batchCode,
        serviceDate: batch.serviceDate,
        portionTier: batch.portionTier,
        budgetTotalIdr: batch.budgetTotalIdr,
        rawFoodBudgetIdr: batch.rawFoodBudgetIdr,
        menuName: batch.menuName,
        allergens: batch.allergens,
        holdingMethod: batch.holdingMethod,
        maxSafeMinutes: batch.maxSafeMinutes,
        cookingFinishedAt: batch.cookingFinishedAt,
        expiresAt: batch.expiresAt,
        dispatchTempC: batch.dispatchTempC,
        sampleBankStored: batch.sampleBankStored,
        status: batch.status,
        recipientCount: batch.recipientCount,
        referencePhotoUrl: refUrl,
        sampleBankPhotoUrl: sampleUrl,
        deliveries: enrichedDeliveries,
      }
    })

    return results
  },
})

/**
 * Looks up a Food Batch Passport and school delivery by unique QR token
 * for F3 15-second pre-check scanner & `/scan/:qrToken`.
 * Zero-PII: exposes institutional kitchen/school data only; never reads `reporterIdentities`.
 */
export const getBatchByQrToken = query({
  args: {
    qrToken: v.string(),
    sessionToken: v.optional(v.string()),
  },
  returns: v.union(
    v.object({
      delivery: v.object({
        _id: v.id('batchDeliveries'),
        qrToken: v.string(),
        serviceDate: v.string(),
        portionCount: v.number(),
        deliveryStatus: v.string(),
        dispatchedAt: v.number(),
        securedAckAt: v.union(v.number(), v.null()),
      }),
      batch: v.object({
        _id: v.id('foodBatches'),
        batchCode: v.string(),
        serviceDate: v.string(),
        portionTier: portionTierValidator,
        budgetTotalIdr: v.number(),
        rawFoodBudgetIdr: v.number(),
        menuName: v.string(),
        allergens: v.array(v.string()),
        plannedComponents: plannedComponentsValidator,
        referencePhotoUrl: v.union(v.string(), v.null()),
        sampleBankPhotoUrl: v.union(v.string(), v.null()),
        holdingMethod: holdingMethodValidator,
        maxSafeMinutes: v.number(),
        cookingFinishedAt: v.number(),
        expiresAt: v.number(),
        dispatchTempC: v.number(),
        sampleBankStored: v.boolean(),
        status: v.string(),
        recipientCount: v.number(),
        anomalySchoolCount: v.number(),
      }),
      kitchen: v.object({
        _id: v.id('sppgKitchens'),
        kitchenCode: v.string(),
        name: v.string(),
        district: v.string(),
        slhsStatus: v.string(),
        slhsNumber: v.string(),
        slhsExpiresAt: v.number(),
      }),
      school: v.object({
        _id: v.id('schools'),
        npsn: v.string(),
        name: v.string(),
        district: v.string(),
        educationTier: portionTierValidator,
        studentCount: v.number(),
      }),
      existingPrecheck: v.union(
        v.object({
          _id: v.id('schoolPrechecks'),
          decision: v.string(),
          inspection: v.optional(schema.doc('schoolPrechecks').pick('safetyChecks', 'reportType')),
          pciScore: v.number(),
          checkedAt: v.number(),
        }),
        v.null(),
      ),
      isAuthorizedRecipient: v.boolean(),
    }),
    v.null(),
  ),
  handler: async (ctx, args) => {
    const token = args.qrToken.trim()
    if (!token) return null

    const delivery = await ctx.db
      .query('batchDeliveries')
      .withIndex('by_qr_token', (q) => q.eq('qrToken', token))
      .unique()

    if (!delivery) return null

    const [batch, school] = await Promise.all([
      ctx.db.get(delivery.batchId),
      ctx.db.get(delivery.schoolId),
    ])
    if (!batch || !school) return null

    const kitchen = await ctx.db.get(batch.kitchenId)
    if (!kitchen) return null

    const [refUrl, sampleUrl, precheck, authedUser] = await Promise.all([
      batch.referencePhotoId
        ? ctx.storage.getUrl(batch.referencePhotoId)
        : Promise.resolve(batch.referencePhotoFallbackUrl ?? null),
      batch.sampleBankPhotoId
        ? ctx.storage.getUrl(batch.sampleBankPhotoId)
        : Promise.resolve(batch.sampleBankPhotoFallbackUrl ?? null),
      ctx.db
        .query('schoolPrechecks')
        .withIndex('by_delivery', (q) => q.eq('deliveryId', delivery._id))
        .first(),
      resolveAuth(ctx, args.sessionToken),
    ])

    const isAuthorizedRecipient =
      authedUser !== null &&
      authedUser.role === 'school_pic' &&
      authedUser.schoolId === delivery.schoolId &&
      authedUser.isSandbox === delivery.isSandbox

    const canSeeInternalStatus =
      isAuthorizedRecipient ||
      (authedUser !== null &&
        authedUser.role === 'regulator_auditor' &&
        authedUser.isSandbox === delivery.isSandbox)

    const maskLocalHold = !canSeeInternalStatus && batch.status === 'LOCAL_HOLD'
    const now = Date.now()

    return {
      delivery: {
        _id: delivery._id,
        qrToken: delivery.qrToken,
        serviceDate: delivery.serviceDate,
        portionCount: delivery.portionCount,
        deliveryStatus:
          maskLocalHold && delivery.deliveryStatus === 'ANOMALY_REPORTED'
            ? 'IN_TRANSIT'
            : delivery.deliveryStatus,
        dispatchedAt: delivery.dispatchedAt,
        securedAckAt: delivery.securedAckAt ?? null,
      },
      batch: {
        _id: batch._id,
        batchCode: batch.batchCode,
        serviceDate: batch.serviceDate,
        portionTier: batch.portionTier,
        budgetTotalIdr: batch.budgetTotalIdr,
        rawFoodBudgetIdr: batch.rawFoodBudgetIdr,
        menuName: batch.menuName,
        allergens: batch.allergens,
        plannedComponents: batch.plannedComponents,
        referencePhotoUrl: refUrl,
        sampleBankPhotoUrl: sampleUrl,
        holdingMethod: batch.holdingMethod,
        maxSafeMinutes: batch.maxSafeMinutes,
        cookingFinishedAt: batch.cookingFinishedAt,
        expiresAt: batch.expiresAt,
        dispatchTempC: batch.dispatchTempC,
        sampleBankStored: batch.sampleBankStored,
        status: maskLocalHold ? 'SEALED_SAFE' : batch.status,
        recipientCount: batch.recipientCount,
        anomalySchoolCount: canSeeInternalStatus ? batch.anomalySchoolCount : 0,
      },
      kitchen: {
        _id: kitchen._id,
        kitchenCode: kitchen.kitchenCode,
        name: kitchen.name,
        district: kitchen.district,
        slhsStatus: getEffectiveSlhsStatus(kitchen.slhsStatus, kitchen.slhsExpiresAt, now),
        slhsNumber: kitchen.slhsNumber,
        slhsExpiresAt: kitchen.slhsExpiresAt,
      },
      school: {
        _id: school._id,
        npsn: school.npsn,
        name: school.name,
        district: school.district,
        educationTier: school.educationTier,
        studentCount: school.studentCount,
      },
      existingPrecheck:
        precheck && !(maskLocalHold && precheck.decision === 'ANOMALY')
          ? {
              _id: precheck._id,
              decision: precheck.decision,
              inspection: isAuthorizedRecipient
                ? { safetyChecks: precheck.safetyChecks, reportType: precheck.reportType }
                : undefined,
              pciScore: precheck.pciScore,
              checkedAt: precheck.checkedAt,
            }
          : null,
      isAuthorizedRecipient,
    }
  },
})

export const purgeExpiredNonces = internalMutation({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    const BATCH_LIMIT = 200
    const now = Date.now()
    const expired = await ctx.db
      .query('batchNonces')
      .withIndex('by_expires_at', (q) => q.lt('expiresAt', now))
      .take(BATCH_LIMIT)
    for (const nonce of expired) {
      await ctx.db.delete(nonce._id)
    }
    if (expired.length === BATCH_LIMIT) {
      await ctx.scheduler.runAfter(0, internal.batches.purgeExpiredNonces, {})
    }
    return expired.length
  },
})
