import { ConvexError, v } from 'convex/values'
import { countIklScore, getEffectiveSlhsStatus } from '../src/lib/slhs'
import type { Doc } from './_generated/dataModel'
import { mutation, query, type QueryCtx } from './_generated/server'
import { recordAuditEvent } from './lib/audit'
import {
  assertSppgSlhsValid,
  requireKitchenOwnership,
  requirePartitionMatch,
  requireRole,
  resolveAuth,
} from './lib/guards'

const slhsStatusValidator = v.union(
  v.literal('VALID'),
  v.literal('EXPIRED'),
  v.literal('SUSPENDED'),
  v.literal('UNVERIFIED'),
)

const iklChecklistValidator = v.object({
  kitchenHygiene: v.boolean(),
  rawCookedSeparation: v.boolean(),
  tempControlReady: v.boolean(),
  cleanWaterVerified: v.boolean(),
  handlerCertified: v.boolean(),
})

const schoolSummaryValidator = v.object({
  _id: v.id('schools'),
  npsn: v.string(),
  name: v.string(),
  educationTier: v.union(v.literal('SMALL_13K'), v.literal('LARGE_15K')),
  district: v.string(),
  studentCount: v.number(),
  lat: v.number(),
  lng: v.number(),
})

const kitchenListItemValidator = v.object({
  _id: v.id('sppgKitchens'),
  kitchenCode: v.string(),
  name: v.string(),
  district: v.string(),
  lat: v.number(),
  lng: v.number(),
  slhsStatus: slhsStatusValidator,
  slhsNumber: v.string(),
  slhsExpiresAt: v.number(),
  dailyCapacity: v.number(),
  iklChecklist: iklChecklistValidator,
  iklScore: v.number(),
  assignedSchoolCount: v.number(),
  latestSlhsReason: v.union(v.string(), v.null()),
  latestSlhsUpdatedAt: v.union(v.number(), v.null()),
  isSandbox: v.boolean(),
})

const slhsAuditEntryValidator = v.object({
  _id: v.id('auditLogs'),
  eventType: v.string(),
  actorRole: v.string(),
  reason: v.union(v.string(), v.null()),
  previousStatus: v.union(v.string(), v.null()),
  nextStatus: v.union(v.string(), v.null()),
  sha256Hash: v.string(),
  createdAt: v.number(),
})

function parseSlhsAuditPayload(payloadJson: string): {
  reason: string | null
  previousStatus: string | null
  nextStatus: string | null
} {
  try {
    const parsed = JSON.parse(payloadJson) as Record<string, unknown>
    return {
      reason: typeof parsed.reason === 'string' ? parsed.reason : null,
      previousStatus: typeof parsed.previousStatus === 'string' ? parsed.previousStatus : null,
      nextStatus:
        typeof parsed.nextStatus === 'string'
          ? parsed.nextStatus
          : typeof parsed.slhsStatus === 'string'
            ? parsed.slhsStatus
            : null,
    }
  } catch {
    return { reason: null, previousStatus: null, nextStatus: null }
  }
}

async function getLatestSlhsAudit(ctx: QueryCtx, kitchenId: Doc<'sppgKitchens'>['_id']) {
  const latest = await ctx.db
    .query('auditLogs')
    .withIndex('by_entity', (q) => q.eq('entityType', 'sppgKitchens').eq('entityId', kitchenId))
    .order('desc')
    .first()

  if (!latest) return { reason: null, createdAt: null, sha256Hash: null }
  const parsed = parseSlhsAuditPayload(latest.payloadJson)
  return {
    reason: parsed.reason,
    createdAt: latest.createdAt,
    sha256Hash: latest.sha256Hash,
  }
}

/**
 * Public Zero-Login SPPG Registry query (Issue #12 & F1).
 * Institutional entity codes only (Zero-Individual-Naming, Putusan MK 105/2024).
 */
export const listKitchens = query({
  args: {
    isSandbox: v.boolean(),
    slhsStatus: v.optional(slhsStatusValidator),
    district: v.optional(v.string()),
  },
  returns: v.array(kitchenListItemValidator),
  handler: async (ctx, args) => {
    const now = Date.now()
    const statusFilter = args.slhsStatus
    const allRows = await ctx.db
      .query('sppgKitchens')
      .withIndex('by_sandbox_status', (q) => q.eq('isSandbox', args.isSandbox))
      .take(500)

    const rows = statusFilter
      ? allRows.filter(
          (k) => getEffectiveSlhsStatus(k.slhsStatus, k.slhsExpiresAt, now) === statusFilter,
        )
      : allRows

    const districtNeedle = args.district?.trim().toLowerCase()
    const filtered = districtNeedle
      ? rows.filter((k) => k.district.toLowerCase().includes(districtNeedle))
      : rows

    const sorted = [...filtered].sort((a, b) => a.kitchenCode.localeCompare(b.kitchenCode))

    const results = []
    for (const kitchen of sorted) {
      const assignedSchools = await ctx.db
        .query('schools')
        .withIndex('by_kitchen', (q) => q.eq('assignedKitchenId', kitchen._id))
        .take(50)
      const latestAudit = await getLatestSlhsAudit(ctx, kitchen._id)

      results.push({
        _id: kitchen._id,
        kitchenCode: kitchen.kitchenCode,
        name: kitchen.name,
        district: kitchen.district,
        lat: kitchen.lat,
        lng: kitchen.lng,
        slhsStatus: getEffectiveSlhsStatus(kitchen.slhsStatus, kitchen.slhsExpiresAt, now),
        slhsNumber: kitchen.slhsNumber,
        slhsExpiresAt: kitchen.slhsExpiresAt,
        dailyCapacity: kitchen.dailyCapacity,
        iklChecklist: kitchen.iklChecklist,
        iklScore: countIklScore(kitchen.iklChecklist),
        assignedSchoolCount: assignedSchools.length,
        latestSlhsReason: latestAudit.reason,
        latestSlhsUpdatedAt: latestAudit.createdAt,
        isSandbox: kitchen.isSandbox,
      })
    }

    return results
  },
})

/**
 * Public Zero-Login SPPG detail query with 5-item IKL checklist, assigned schools,
 * and SHA-256 SLHS audit history.
 */
export const getKitchenDetail = query({
  args: {
    kitchenId: v.id('sppgKitchens'),
    sessionToken: v.optional(v.string()),
  },
  returns: v.union(
    v.object({
      kitchen: kitchenListItemValidator,
      assignedSchools: v.array(schoolSummaryValidator),
      slhsAuditHistory: v.array(slhsAuditEntryValidator),
    }),
    v.null(),
  ),
  handler: async (ctx, args) => {
    const now = Date.now()
    const [kitchen, authedUser] = await Promise.all([
      ctx.db.get(args.kitchenId),
      resolveAuth(ctx, args.sessionToken),
    ])
    if (!kitchen) return null
    if (kitchen.isSandbox && (!authedUser || !authedUser.isSandbox)) {
      return null
    }

    const canSeeAuditHistory =
      authedUser !== null &&
      authedUser.role === 'regulator_auditor' &&
      authedUser.isSandbox === kitchen.isSandbox

    const [assignedSchools, auditRows] = await Promise.all([
      ctx.db
        .query('schools')
        .withIndex('by_kitchen', (q) => q.eq('assignedKitchenId', kitchen._id))
        .take(50),
      ctx.db
        .query('auditLogs')
        .withIndex('by_entity', (q) =>
          q.eq('entityType', 'sppgKitchens').eq('entityId', kitchen._id),
        )
        .order('desc')
        .take(canSeeAuditHistory ? 10 : 1),
    ])

    const parsedHistory = auditRows.map((entry) => {
      const parsed = parseSlhsAuditPayload(entry.payloadJson)
      return {
        _id: entry._id,
        eventType: entry.eventType,
        actorRole: entry.actorRole,
        reason: parsed.reason,
        previousStatus: parsed.previousStatus,
        nextStatus: parsed.nextStatus,
        sha256Hash: entry.sha256Hash,
        createdAt: entry.createdAt,
      }
    })

    const latest = parsedHistory[0]
    const slhsAuditHistory = canSeeAuditHistory ? parsedHistory : []

    return {
      kitchen: {
        _id: kitchen._id,
        kitchenCode: kitchen.kitchenCode,
        name: kitchen.name,
        district: kitchen.district,
        lat: kitchen.lat,
        lng: kitchen.lng,
        slhsStatus: getEffectiveSlhsStatus(kitchen.slhsStatus, kitchen.slhsExpiresAt, now),
        slhsNumber: kitchen.slhsNumber,
        slhsExpiresAt: kitchen.slhsExpiresAt,
        dailyCapacity: kitchen.dailyCapacity,
        iklChecklist: kitchen.iklChecklist,
        iklScore: countIklScore(kitchen.iklChecklist),
        assignedSchoolCount: assignedSchools.length,
        latestSlhsReason: latest?.reason ?? null,
        latestSlhsUpdatedAt: latest?.createdAt ?? null,
        isSandbox: kitchen.isSandbox,
      },
      assignedSchools: assignedSchools.map((s) => ({
        _id: s._id,
        npsn: s.npsn,
        name: s.name,
        educationTier: s.educationTier,
        district: s.district,
        studentCount: s.studentCount,
        lat: s.lat,
        lng: s.lng,
      })),
      slhsAuditHistory,
    }
  },
})

/**
 * Reactive subscription for the logged-in SPPG operator's own kitchen & Binary SLHS Gate.
 * Updates instantaneously via Convex WebSocket when a regulator modifies SLHS status.
 */
export const getMyKitchenGateStatus = query({
  args: {
    sessionToken: v.string(),
  },
  returns: v.object({
    kitchen: kitchenListItemValidator,
    assignedSchools: v.array(schoolSummaryValidator),
    latestAuditHash: v.union(v.string(), v.null()),
  }),
  handler: async (ctx, args) => {
    const operator = await requireRole(ctx, args.sessionToken, ['sppg_operator'])
    if (!operator.kitchenId) {
      throw new ConvexError({
        code: 'FORBIDDEN',
        status: 403,
        message: 'Akun operator belum terikat ke entitas dapur SPPG.',
      })
    }
    requireKitchenOwnership(operator, operator.kitchenId)

    const kitchen = await ctx.db.get(operator.kitchenId)
    if (!kitchen) {
      throw new ConvexError({
        code: 'NOT_FOUND',
        status: 404,
        message: 'Profil dapur SPPG tidak ditemukan.',
      })
    }
    requirePartitionMatch(operator, kitchen.isSandbox)

    const assignedSchools = await ctx.db
      .query('schools')
      .withIndex('by_kitchen', (q) => q.eq('assignedKitchenId', kitchen._id))
      .take(50)
    const latestAudit = await getLatestSlhsAudit(ctx, kitchen._id)
    const now = Date.now()

    return {
      kitchen: {
        _id: kitchen._id,
        kitchenCode: kitchen.kitchenCode,
        name: kitchen.name,
        district: kitchen.district,
        lat: kitchen.lat,
        lng: kitchen.lng,
        slhsStatus: getEffectiveSlhsStatus(kitchen.slhsStatus, kitchen.slhsExpiresAt, now),
        slhsNumber: kitchen.slhsNumber,
        slhsExpiresAt: kitchen.slhsExpiresAt,
        dailyCapacity: kitchen.dailyCapacity,
        iklChecklist: kitchen.iklChecklist,
        iklScore: countIklScore(kitchen.iklChecklist),
        assignedSchoolCount: assignedSchools.length,
        latestSlhsReason: latestAudit.reason,
        latestSlhsUpdatedAt: latestAudit.createdAt,
        isSandbox: kitchen.isSandbox,
      },
      assignedSchools: assignedSchools.map((s) => ({
        _id: s._id,
        npsn: s.npsn,
        name: s.name,
        educationTier: s.educationTier,
        district: s.district,
        studentCount: s.studentCount,
        lat: s.lat,
        lng: s.lng,
      })),
      latestAuditHash: latestAudit.sha256Hash,
    }
  },
})

/**
 * Regulator-only SLHS status & 5-item IKL update (Issue #12).
 * Enforces `regulator_auditor` RBAC, partition isolation, and writes an append-only
 * SHA-256 `SLHS_UPDATED` audit entry in the same Convex transaction.
 */
export const updateSlhsStatus = mutation({
  args: {
    sessionToken: v.string(),
    kitchenId: v.id('sppgKitchens'),
    slhsStatus: slhsStatusValidator,
    slhsNumber: v.optional(v.string()),
    slhsExpiresAt: v.optional(v.number()),
    iklChecklist: v.optional(iklChecklistValidator),
    reason: v.string(),
  },
  returns: v.object({
    kitchenId: v.id('sppgKitchens'),
    slhsStatus: slhsStatusValidator,
    slhsNumber: v.string(),
    slhsExpiresAt: v.number(),
    auditLogId: v.id('auditLogs'),
  }),
  handler: async (ctx, args) => {
    const actor = await requireRole(ctx, args.sessionToken, ['regulator_auditor'])

    const reason = args.reason.trim()
    if (reason.length < 5) {
      throw new ConvexError({
        code: 'VALIDATION_ERROR',
        status: 400,
        message: 'Alasan perubahan status SLHS wajib diisi minimal 5 karakter.',
      })
    }

    const kitchen = await ctx.db.get(args.kitchenId)
    if (!kitchen) {
      throw new ConvexError({
        code: 'NOT_FOUND',
        status: 404,
        message: 'Profil dapur SPPG tidak ditemukan.',
      })
    }
    requirePartitionMatch(actor, kitchen.isSandbox)

    const nextSlhsNumber = args.slhsNumber?.trim() || kitchen.slhsNumber
    const nextSlhsExpiresAt = args.slhsExpiresAt ?? kitchen.slhsExpiresAt
    const nextIklChecklist = args.iklChecklist ?? kitchen.iklChecklist

    if (!Number.isFinite(nextSlhsExpiresAt) || nextSlhsExpiresAt <= 0) {
      throw new ConvexError({
        code: 'VALIDATION_ERROR',
        status: 400,
        message: 'Tanggal masa berlaku SLHS tidak valid.',
      })
    }

    await ctx.db.patch(kitchen._id, {
      slhsStatus: args.slhsStatus,
      slhsNumber: nextSlhsNumber,
      slhsExpiresAt: nextSlhsExpiresAt,
      iklChecklist: nextIklChecklist,
    })

    const auditLogId = await recordAuditEvent(ctx, {
      entityType: 'sppgKitchens',
      entityId: kitchen._id,
      eventType: 'SLHS_UPDATED',
      actorRole: actor.role,
      payload: {
        kitchenCode: kitchen.kitchenCode,
        previousStatus: kitchen.slhsStatus,
        nextStatus: args.slhsStatus,
        slhsNumber: nextSlhsNumber,
        slhsExpiresAt: nextSlhsExpiresAt,
        iklScore: countIklScore(nextIklChecklist),
        reason,
      },
      isSandbox: kitchen.isSandbox,
    })

    return {
      kitchenId: kitchen._id,
      slhsStatus: args.slhsStatus,
      slhsNumber: nextSlhsNumber,
      slhsExpiresAt: nextSlhsExpiresAt,
      auditLogId,
    }
  },
})

/**
 * Server-side F1 Binary SLHS Gate check for batch issuance (Issue #12).
 * Enforces `sppg_operator` role, kitchen ownership, partition isolation, and
 * rejects any non-VALID or expired kitchen with HTTP 403 `SLHS_NOT_VALID`.
 */
export const checkBatchCreationGate = mutation({
  args: {
    sessionToken: v.string(),
    kitchenId: v.id('sppgKitchens'),
  },
  returns: v.object({
    allowed: v.literal(true),
    kitchenCode: v.string(),
    slhsNumber: v.string(),
    slhsExpiresAt: v.number(),
    checkedAt: v.number(),
  }),
  handler: async (ctx, args) => {
    const operator = await requireRole(ctx, args.sessionToken, ['sppg_operator'])
    requireKitchenOwnership(operator, args.kitchenId)
    const kitchen = await assertSppgSlhsValid(ctx, args.kitchenId)
    requirePartitionMatch(operator, kitchen.isSandbox)

    return {
      allowed: true as const,
      kitchenCode: kitchen.kitchenCode,
      slhsNumber: kitchen.slhsNumber,
      slhsExpiresAt: kitchen.slhsExpiresAt,
      checkedAt: Date.now(),
    }
  },
})
