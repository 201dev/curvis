import { ConvexError, v } from 'convex/values'
import { HOUR, RateLimiter } from '@convex-dev/rate-limiter'
import { components } from './_generated/api'
import type { Doc } from './_generated/dataModel'
import { mutation, query } from './_generated/server'
import { computePci } from '../src/lib/pci'
import { countIklScore, getEffectiveSlhsStatus } from '../src/lib/slhs'
import {
  ALLOWED_PUBLIC_NOTE_CODES,
  computePublicBoardReadBudget,
  mapBatchStatusForPublic,
  PUBLIC_BOARD_QUERY_LIMITS,
} from '../src/lib/transparency'
import { recordAuditEvent } from './lib/audit'
import {
  requireKitchenOwnership,
  requirePartitionMatch,
  requireRole,
} from './lib/guards'
import { validateStoredPhoto } from './media'

const publicReportLimiter = new RateLimiter(components.rateLimiter, {
  publicReport: { kind: 'token bucket', rate: 10, period: HOUR, capacity: 10 },
})

const slhsStatusValidator = v.union(
  v.literal('VALID'),
  v.literal('EXPIRED'),
  v.literal('SUSPENDED'),
  v.literal('UNVERIFIED'),
)

const portionTierValidator = v.union(v.literal('SMALL_13K'), v.literal('LARGE_15K'))

const publicReportCategoryValidator = v.union(
  v.literal('PORTION_MISMATCH'),
  v.literal('SENSORY_CONCERN'),
  v.literal('POST_MEAL_SYMPTOM_NOTE'),
)

const publicReportStatusValidator = v.union(
  v.literal('DILAPORKAN'),
  v.literal('DIVERIFIKASI'),
  v.literal('DITINDAKLANJUTI'),
)

const publicBatchStatusValidator = v.union(
  v.literal('SERVED_OR_ACTIVE'),
  v.literal('HOLD_VERIFICATION'),
  v.literal('HOLD_EXPIRED'),
  v.literal('OFFICIAL_RECALL'),
  v.literal('RESOLVED_CLEARED'),
)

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

function fail(code: string, message: string, status = 400): never {
  throw new ConvexError({ code, message, status })
}

function parseLatestAuditReason(payloadJson: string): string | null {
  try {
    const parsed = JSON.parse(payloadJson) as Record<string, unknown>
    return typeof parsed.reason === 'string' ? parsed.reason : null
  } catch {
    return null
  }
}

/**
 * F5 Public Transparency Board query (`Zero-Login`, `Zero-PII`, `Zero-Individual-Naming`).
 * NEVER accesses `users`, `sessions`, or `reporterIdentities`.
 * Maps internal `LOCAL_HOLD` strictly to neutral public status (Putusan MK 115/2024).
 */
export const getPublicBoard = query({
  args: {
    isSandbox: v.boolean(),
    district: v.optional(v.string()),
    slhsStatus: v.optional(slhsStatusValidator),
    includeCards: v.optional(v.boolean()),
  },
  returns: v.object({
    summary: v.object({
      totalKitchens: v.number(),
      validSlhsCount: v.number(),
      totalSchools: v.number(),
      avgPciScore: v.union(v.number(), v.null()),
      onTimeRatePct: v.union(v.number(), v.null()),
      totalPublishedBatches: v.number(),
      openReportsCount: v.number(),
      clarificationsCount: v.number(),
    }),
    kitchens: v.array(
      v.object({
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
        iklChecklist: v.object({
          kitchenHygiene: v.boolean(),
          rawCookedSeparation: v.boolean(),
          tempControlReady: v.boolean(),
          cleanWaterVerified: v.boolean(),
          handlerCertified: v.boolean(),
        }),
        iklScore: v.number(),
        assignedSchools: v.array(
          v.object({
            _id: v.id('schools'),
            npsn: v.string(),
            name: v.string(),
            district: v.string(),
            educationTier: portionTierValidator,
            studentCount: v.number(),
            lat: v.number(),
            lng: v.number(),
          }),
        ),
        avgPciScore: v.union(v.number(), v.null()),
        onTimeRatePct: v.union(v.number(), v.null()),
        latestBatchPublicStatus: publicBatchStatusValidator,
        latestBatchPublicLabel: v.string(),
        latestSlhsReason: v.union(v.string(), v.null()),
        batchesCount: v.number(),
        clarificationsCount: v.number(),
        publicReportsCount: v.number(),
      }),
    ),
    janjiVsSajiCards: v.array(
      v.object({
        batchId: v.id('foodBatches'),
        batchCode: v.string(),
        serviceDate: v.string(),
        kitchenId: v.id('sppgKitchens'),
        kitchenCode: v.string(),
        kitchenName: v.string(),
        kitchenDistrict: v.string(),
        kitchenSlhsStatus: slhsStatusValidator,
        menuName: v.string(),
        portionTier: portionTierValidator,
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
        cookingFinishedAt: v.number(),
        expiresAt: v.number(),
        dispatchTempC: v.number(),
        sampleBankStored: v.boolean(),
        publicStatus: publicBatchStatusValidator,
        publicStatusLabel: v.string(),
        publicStatusTone: v.union(
          v.literal('safe'),
          v.literal('caution'),
          v.literal('critical'),
          v.literal('neutral'),
        ),
        referencePhotoUrl: v.union(v.string(), v.null()),
        sampleBankPhotoUrl: v.union(v.string(), v.null()),
        avgPciScore: v.union(v.number(), v.null()),
        precheckCount: v.number(),
        schoolSamples: v.array(
          v.object({
            precheckId: v.id('schoolPrechecks'),
            deliveryId: v.union(v.id('batchDeliveries'), v.null()),
            schoolId: v.id('schools'),
            schoolName: v.string(),
            npsn: v.string(),
            portionCount: v.union(v.number(), v.null()),
            pciScore: v.number(),
            pciBand: v.union(
              v.literal('COMPLIANT'),
              v.literal('NEEDS_REVIEW'),
              v.literal('DEVIATION_FLAG'),
            ),
            pciBreakdown: pciBreakdownValidator,
            decision: v.union(v.literal('PASS'), v.literal('WARN'), v.literal('ANOMALY')),
            actualPhotoUrl: v.union(v.string(), v.null()),
            checkedAt: v.number(),
            withinTimeWindow: v.boolean(),
          }),
        ),
        clarifications: v.array(
          v.object({
            _id: v.id('sppgClarifications'),
            sppgCode: v.string(),
            sppgName: v.string(),
            responseText: v.string(),
            supportingPhotoUrl: v.union(v.string(), v.null()),
            createdAt: v.number(),
          }),
        ),
        publicReportsCount: v.number(),
      }),
    ),
    recentPublicReports: v.array(
      v.object({
        _id: v.id('publicReports'),
        sppgId: v.id('sppgKitchens'),
        kitchenCode: v.string(),
        kitchenName: v.string(),
        schoolId: v.id('schools'),
        schoolName: v.string(),
        deliveryId: v.union(v.id('batchDeliveries'), v.null()),
        category: publicReportCategoryValidator,
        noteCode: v.string(),
        status: publicReportStatusValidator,
        reply: v.union(v.null(), v.object({
          text: v.string(),
          photoUrl: v.union(v.string(), v.null()),
          createdAt: v.number(),
        })),
        createdAt: v.number(),
      }),
    ),
  }),
  handler: async (ctx, args) => {
    const now = Date.now()
    const statusFilter = args.slhsStatus
    const includeCards = args.includeCards ?? true
    const allKitchens = await ctx.db
      .query('sppgKitchens')
      .withIndex('by_sandbox_status', (q) => q.eq('isSandbox', args.isSandbox))
      .take(PUBLIC_BOARD_QUERY_LIMITS.maxKitchens)

    const rawKitchens = statusFilter
      ? allKitchens.filter(
          (k) => getEffectiveSlhsStatus(k.slhsStatus, k.slhsExpiresAt, now) === statusFilter,
        )
      : allKitchens

    const districtNeedle = args.district?.trim().toLowerCase()
    const filteredKitchens = (
      districtNeedle
        ? rawKitchens.filter((k) => k.district.toLowerCase().includes(districtNeedle))
        : rawKitchens
    ).sort((a, b) => a.kitchenCode.localeCompare(b.kitchenCode))

    const kitchenMap = new Map(filteredKitchens.map((k) => [k._id, k]))

    const [allSchools, allPublicReports, allClarifications] = await Promise.all([
      ctx.db
        .query('schools')
        .withIndex('by_sandbox', (q) => q.eq('isSandbox', args.isSandbox))
        .take(PUBLIC_BOARD_QUERY_LIMITS.maxSchools),
      ctx.db
        .query('publicReports')
        .withIndex('by_sandbox', (q) => q.eq('isSandbox', args.isSandbox))
        .order('desc')
        .take(PUBLIC_BOARD_QUERY_LIMITS.maxPublicReports),
      ctx.db
        .query('sppgClarifications')
        .withIndex('by_sandbox', (q) => q.eq('isSandbox', args.isSandbox))
        .order('desc')
        .take(PUBLIC_BOARD_QUERY_LIMITS.maxClarifications),
    ])

    const schoolMap = new Map(allSchools.map((s) => [s._id, s]))

    const schoolsByKitchen = new Map<string, Doc<'schools'>[]>()
    for (const s of allSchools) {
      const list = schoolsByKitchen.get(s.assignedKitchenId) ?? []
      list.push(s)
      schoolsByKitchen.set(s.assignedKitchenId, list)
    }

    const reportsByKitchen = new Map<string, Doc<'publicReports'>[]>()
    for (const r of allPublicReports) {
      const list = reportsByKitchen.get(r.sppgId) ?? []
      list.push(r)
      reportsByKitchen.set(r.sppgId, list)
    }

    const clarificationsByKitchen = new Map<string, Doc<'sppgClarifications'>[]>()
    const clarificationsByBatch = new Map<string, Doc<'sppgClarifications'>[]>()
    for (const c of allClarifications) {
      const kList = clarificationsByKitchen.get(c.sppgId) ?? []
      kList.push(c)
      clarificationsByKitchen.set(c.sppgId, kList)

      const bList = clarificationsByBatch.get(c.targetBatchId) ?? []
      bList.push(c)
      clarificationsByBatch.set(c.targetBatchId, bList)
    }

    const readBudget = computePublicBoardReadBudget(filteredKitchens.length)
    const kitchenBundles = await Promise.all(
      filteredKitchens.map(async (kitchen) => {
        const [kitchenBatches, latestSlhsAudit, kPrechecks] = await Promise.all([
          ctx.db
            .query('foodBatches')
            .withIndex('by_kitchen', (q) => q.eq('kitchenId', kitchen._id))
            .order('desc')
            .take(readBudget.perKitchenBatches),
          ctx.db
            .query('auditLogs')
            .withIndex('by_entity', (q) =>
              q.eq('entityType', 'sppgKitchens').eq('entityId', kitchen._id),
            )
            .order('desc')
            .first(),
          ctx.db
            .query('schoolPrechecks')
            .withIndex('by_kitchen', (q) => q.eq('kitchenId', kitchen._id))
            .order('desc')
            .take(readBudget.perKitchenPrechecks),
        ])
        return { kitchen, kitchenBatches, latestSlhsAudit, kPrechecks }
      }),
    )

    const kitchenSummaries = []
    const candidateBatches: Doc<'foodBatches'>[] = []

    let sumPciAll = 0
    let countPciAll = 0
    let onTimeCountAll = 0
    let totalSchoolsCount = 0

    for (const { kitchen, kitchenBatches, latestSlhsAudit, kPrechecks } of kitchenBundles) {
      const partitionBatches = kitchenBatches.filter((b) => b.isSandbox === args.isSandbox)
      candidateBatches.push(...partitionBatches)

      const avgPciScore =
        kPrechecks.length > 0
          ? Math.round(kPrechecks.reduce((acc, row) => acc + row.pciScore, 0) / kPrechecks.length)
          : null
      const onTimeRatePct =
        kPrechecks.length > 0
          ? Math.round(
              (kPrechecks.filter((row) => row.safetyChecks.withinTimeWindow).length /
                kPrechecks.length) *
                100,
            )
          : null

      for (const p of kPrechecks) {
        sumPciAll += p.pciScore
        countPciAll += 1
        if (p.safetyChecks.withinTimeWindow) onTimeCountAll += 1
      }

      const assigned = (schoolsByKitchen.get(kitchen._id) ?? []).sort((a, b) =>
        a.npsn.localeCompare(b.npsn),
      )
      totalSchoolsCount += assigned.length

      const latestBatch = partitionBatches[0]
      const mappedLatest = mapBatchStatusForPublic(latestBatch?.status ?? 'SEALED_SAFE')

      kitchenSummaries.push({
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
        assignedSchools: assigned.map((s) => ({
          _id: s._id,
          npsn: s.npsn,
          name: s.name,
          district: s.district,
          educationTier: s.educationTier,
          studentCount: s.studentCount,
          lat: s.lat,
          lng: s.lng,
        })),
        avgPciScore,
        onTimeRatePct,
        latestBatchPublicStatus: mappedLatest.status,
        latestBatchPublicLabel: mappedLatest.label,
        latestSlhsReason: latestSlhsAudit ? parseLatestAuditReason(latestSlhsAudit.payloadJson) : null,
        batchesCount: partitionBatches.length,
        clarificationsCount: (clarificationsByKitchen.get(kitchen._id) ?? []).length,
        publicReportsCount: (reportsByKitchen.get(kitchen._id) ?? []).length,
      })
    }

    // Build Janji vs. Saji cards (latest 15 batches across filtered kitchens) when requested
    const recentBatches = includeCards
      ? candidateBatches
          .sort((a, b) => b.cookingFinishedAt - a.cookingFinishedAt)
          .slice(0, PUBLIC_BOARD_QUERY_LIMITS.maxCards)
      : []

    const janjiVsSajiCards = (
      await Promise.all(
        recentBatches.map(async (batch) => {
          const kitchen = kitchenMap.get(batch.kitchenId)
          if (!kitchen) return null

          const [batchPrechecks, batchDeliveries, refUrl, sampleUrl] = await Promise.all([
            ctx.db
              .query('schoolPrechecks')
              .withIndex('by_batch', (q) => q.eq('batchId', batch._id))
              .order('desc')
              .take(25),
            ctx.db
              .query('batchDeliveries')
              .withIndex('by_batch', (q) => q.eq('batchId', batch._id))
              .take(50),
            batch.referencePhotoId
              ? ctx.storage.getUrl(batch.referencePhotoId)
              : Promise.resolve(batch.referencePhotoFallbackUrl ?? null),
            batch.sampleBankPhotoId
              ? ctx.storage.getUrl(batch.sampleBankPhotoId)
              : Promise.resolve(batch.sampleBankPhotoFallbackUrl ?? null),
          ])

          const deliveryMap = new Map(batchDeliveries.map((d) => [d._id, d]))
          const deliveryIdSet = new Set(batchDeliveries.map((d) => d._id))
          const batchClarificationsRaw = clarificationsByBatch.get(batch._id) ?? []
          // Never leak an unverified single-school ANOMALY sample publicly while batch is still in internal LOCAL_HOLD.
          const visibleBatchPrechecks =
            batch.status === 'LOCAL_HOLD'
              ? batchPrechecks.filter((precheck) => precheck.decision !== 'ANOMALY')
              : batchPrechecks

          const [schoolSamples, clarifications] = await Promise.all([
            Promise.all(
              visibleBatchPrechecks.map(async (precheck) => {
                const school = schoolMap.get(precheck.schoolId)
                const delivery = precheck.deliveryId ? deliveryMap.get(precheck.deliveryId) : undefined
                const actualUrl = precheck.actualPhotoId
                  ? await ctx.storage.getUrl(precheck.actualPhotoId)
                  : (precheck.actualPhotoFallbackUrl ?? null)
                const pci = computePci(precheck.pciBreakdown)

                return {
                  precheckId: precheck._id,
                  deliveryId: precheck.deliveryId ?? null,
                  schoolId: precheck.schoolId,
                  schoolName: school?.name ?? 'Sekolah Penerima',
                  npsn: school?.npsn ?? '-',
                  portionCount: delivery?.portionCount ?? null,
                  pciScore: precheck.pciScore,
                  pciBand: pci.band,
                  pciBreakdown: precheck.pciBreakdown,
                  decision: precheck.decision,
                  actualPhotoUrl: actualUrl,
                  checkedAt: precheck.checkedAt,
                  withinTimeWindow: precheck.safetyChecks.withinTimeWindow,
                }
              }),
            ),
            Promise.all(
              batchClarificationsRaw.map(async (item) => {
                const supportingUrl = item.supportingPhotoId
                  ? await ctx.storage.getUrl(item.supportingPhotoId)
                  : null
                return {
                  _id: item._id,
                  sppgCode: kitchen.kitchenCode,
                  sppgName: kitchen.name,
                  responseText: item.responseText,
                  supportingPhotoUrl: supportingUrl,
                  createdAt: item.createdAt,
                }
              }),
            ),
          ])

          const avgPciScore =
            schoolSamples.length > 0
              ? Math.round(
                  schoolSamples.reduce((acc, row) => acc + row.pciScore, 0) / schoolSamples.length,
                )
              : null

          const kitchenReports = reportsByKitchen.get(kitchen._id) ?? []
          const linkedReportsCount = kitchenReports.filter(
            (r) => r.deliveryId && deliveryIdSet.has(r.deliveryId),
          ).length

          const publicMapped = mapBatchStatusForPublic(batch.status)

          return {
            batchId: batch._id,
            batchCode: batch.batchCode,
            serviceDate: batch.serviceDate,
            kitchenId: kitchen._id,
            kitchenCode: kitchen.kitchenCode,
            kitchenName: kitchen.name,
            kitchenDistrict: kitchen.district,
            kitchenSlhsStatus: getEffectiveSlhsStatus(kitchen.slhsStatus, kitchen.slhsExpiresAt, now),
            menuName: batch.menuName,
            portionTier: batch.portionTier,
            budgetTotalIdr: batch.budgetTotalIdr,
            rawFoodBudgetIdr: batch.rawFoodBudgetIdr,
            allergens: batch.allergens,
            plannedComponents: batch.plannedComponents,
            holdingMethod: batch.holdingMethod,
            cookingFinishedAt: batch.cookingFinishedAt,
            expiresAt: batch.expiresAt,
            dispatchTempC: batch.dispatchTempC,
            sampleBankStored: batch.sampleBankStored,
            publicStatus: publicMapped.status,
            publicStatusLabel: publicMapped.label,
            publicStatusTone: publicMapped.tone,
            referencePhotoUrl: refUrl,
            sampleBankPhotoUrl: sampleUrl,
            avgPciScore,
            precheckCount: schoolSamples.length,
            schoolSamples,
            clarifications,
            publicReportsCount: linkedReportsCount,
          }
        }),
      )
    ).filter((card): card is NonNullable<typeof card> => card !== null)

    const filteredReports = await Promise.all(allPublicReports
      .filter((r) => kitchenMap.has(r.sppgId))
      .slice(0, 20)
      .map(async (r) => {
        const kitchen = kitchenMap.get(r.sppgId)
        const school = schoolMap.get(r.schoolId)
        return {
          _id: r._id,
          sppgId: r.sppgId,
          kitchenCode: kitchen?.kitchenCode ?? '-',
          kitchenName: kitchen?.name ?? 'Dapur SPPG',
          schoolId: r.schoolId,
          schoolName: school?.name ?? 'Sekolah Penerima',
          deliveryId: r.deliveryId ?? null,
          category: r.category,
          noteCode: r.noteCode,
          status: r.status,
          reply: r.reply ? {
            text: r.reply.text,
            createdAt: r.reply.createdAt,
            photoUrl: r.reply.photoId ? await ctx.storage.getUrl(r.reply.photoId) : null,
          } : null,
          createdAt: r.createdAt,
        }
      }))

    const filteredClarificationsCount = filteredKitchens.reduce(
      (sum, k) => sum + (clarificationsByKitchen.get(k._id)?.length ?? 0),
      0,
    )
    const openReportsCount = allPublicReports.filter(
      (r) => kitchenMap.has(r.sppgId) && r.status !== 'DITINDAKLANJUTI',
    ).length

    return {
      summary: {
        totalKitchens: filteredKitchens.length,
        validSlhsCount: filteredKitchens.filter(
          (k) => getEffectiveSlhsStatus(k.slhsStatus, k.slhsExpiresAt, now) === 'VALID',
        ).length,
        totalSchools: totalSchoolsCount,
        avgPciScore: countPciAll > 0 ? Math.round(sumPciAll / countPciAll) : null,
        onTimeRatePct: countPciAll > 0 ? Math.round((onTimeCountAll / countPciAll) * 100) : null,
        totalPublishedBatches: candidateBatches.length,
        openReportsCount,
        clarificationsCount: filteredClarificationsCount,
      },
      kitchens: kitchenSummaries,
      janjiVsSajiCards,
      recentPublicReports: filteredReports,
    }
  },
})

/**
 * F5 Zero-Login, Zero-PII Citizen Corroboration Report (UU PDP & KUHP Baru 433(3)).
 * - Never accepts or stores name, email, phone, NIK, or IP.
 * - Accepts only structured neutral `noteCode` values (anti-defamation).
 * - NEVER mutates `foodBatches.status` (cannot unilaterally trigger a recall).
 */
export const submitPublicReport = mutation({
  args: {
    sppgId: v.id('sppgKitchens'),
    schoolId: v.id('schools'),
    deliveryId: v.optional(v.id('batchDeliveries')),
    category: publicReportCategoryValidator,
    noteCode: v.string(),
    isSandbox: v.boolean(),
  },
  returns: v.object({
    reportId: v.id('publicReports'),
    status: v.literal('DILAPORKAN'),
    createdAt: v.number(),
  }),
  handler: async (ctx, args) => {
    const allowed = await publicReportLimiter.limit(ctx, 'publicReport', { key: args.schoolId })
    if (!allowed.ok) {
      fail('RATE_LIMITED', 'Terlalu banyak laporan dalam waktu singkat. Coba lagi nanti.', 429)
    }

    const noteCode = args.noteCode.trim()
    if (!ALLOWED_PUBLIC_NOTE_CODES.has(noteCode)) {
      fail(
        'INVALID_NOTE_CODE',
        'Pilih salah satu kategori catatan observasi objektif yang tersedia.',
        400,
      )
    }

    const [kitchen, school] = await Promise.all([
      ctx.db.get(args.sppgId),
      ctx.db.get(args.schoolId),
    ])

    if (!kitchen || kitchen.isSandbox !== args.isSandbox) {
      fail('NOT_FOUND', 'Entitas dapur SPPG tidak ditemukan.', 404)
    }
    if (!school || school.isSandbox !== args.isSandbox) {
      fail('NOT_FOUND', 'Satuan pendidikan tidak ditemukan.', 404)
    }
    if (school.assignedKitchenId !== kitchen._id) {
      fail(
        'SCHOOL_KITCHEN_MISMATCH',
        'Sekolah yang dipilih bukan merupakan penerima layanan dari dapur SPPG tersebut.',
        400,
      )
    }

    if (args.deliveryId !== undefined) {
      const delivery = await ctx.db.get(args.deliveryId)
      if (
        !delivery ||
        delivery.isSandbox !== args.isSandbox ||
        delivery.schoolId !== school._id
      ) {
        fail('INVALID_DELIVERY', 'Data pengiriman tidak sesuai dengan sekolah yang dipilih.', 400)
      }
    }

    const now = Date.now()
    const reportId = await ctx.db.insert('publicReports', {
      deliveryId: args.deliveryId,
      sppgId: kitchen._id,
      schoolId: school._id,
      category: args.category,
      noteCode,
      status: 'DILAPORKAN',
      createdAt: now,
      isSandbox: args.isSandbox,
    })

    await recordAuditEvent(ctx, {
      entityType: 'publicReports',
      entityId: reportId,
      eventType: 'PUBLIC_REPORT_SUBMITTED',
      actorRole: 'public_citizen',
      payload: {
        kitchenCode: kitchen.kitchenCode,
        schoolNpsn: school.npsn,
        category: args.category,
        noteCode,
        status: 'DILAPORKAN',
      },
      isSandbox: args.isSandbox,
      createdAt: now,
    })

    return {
      reportId,
      status: 'DILAPORKAN' as const,
      createdAt: now,
    }
  },
})

/**
 * Transitions a citizen observation report through verification and follow-up.
 * Restricted to `regulator_auditor` or the `school_pic` bound to that report's school.
 */
export const updatePublicReportStatus = mutation({
  args: {
    sessionToken: v.string(),
    reportId: v.id('publicReports'),
    status: v.union(v.literal('DIVERIFIKASI'), v.literal('DITINDAKLANJUTI')),
  },
  returns: v.object({
    reportId: v.id('publicReports'),
    status: v.union(v.literal('DIVERIFIKASI'), v.literal('DITINDAKLANJUTI')),
    auditLogId: v.id('auditLogs'),
  }),
  handler: async (ctx, args) => {
    const user = await requireRole(ctx, args.sessionToken, ['regulator_auditor', 'school_pic'])
    const report = await ctx.db.get(args.reportId)
    if (!report) {
      fail('NOT_FOUND', 'Laporan warga tidak ditemukan.', 404)
    }
    requirePartitionMatch(user, report.isSandbox)

    if (user.role === 'school_pic' && user.schoolId !== report.schoolId) {
      fail('FORBIDDEN', 'PIC sekolah hanya dapat menindaklanjuti laporan untuk sekolahnya sendiri.', 403)
    }

    if (report.status === 'DITINDAKLANJUTI') {
      fail('INVALID_STATE_TRANSITION', 'Laporan ini sudah berstatus ditindaklanjuti.', 409)
    }

    await ctx.db.patch(report._id, { status: args.status })

    const [kitchen, school] = await Promise.all([
      ctx.db.get(report.sppgId),
      ctx.db.get(report.schoolId),
    ])

    const auditLogId = await recordAuditEvent(ctx, {
      entityType: 'publicReports',
      entityId: report._id,
      eventType: 'PUBLIC_REPORT_UPDATED',
      actorRole: user.role,
      payload: {
        kitchenCode: kitchen?.kitchenCode ?? '-',
        schoolNpsn: school?.npsn ?? '-',
        previousStatus: report.status,
        nextStatus: args.status,
      },
      isSandbox: report.isSandbox,
    })

    return {
      reportId: report._id,
      status: args.status,
      auditLogId,
    }
  },
})

/**
 * F5 Right-of-Reply (`Hak Jawab Terbuka SPPG`, Putusan MK 105/2024 & Pasal 1365 KUHPerdata).
 * Strictly bound to the owning `sppg_operator` and writes `SPPG_CLARIFIED` to `auditLogs`
 * in the same Convex transaction.
 */
export const submitSppgClarification = mutation({
  args: {
    sessionToken: v.string(),
    sppgId: v.id('sppgKitchens'),
    targetBatchId: v.id('foodBatches'),
    responseText: v.string(),
    supportingPhotoId: v.optional(v.id('_storage')),
  },
  returns: v.object({
    clarificationId: v.id('sppgClarifications'),
    createdAt: v.number(),
    auditLogId: v.id('auditLogs'),
  }),
  handler: async (ctx, args) => {
    const user = await requireRole(ctx, args.sessionToken, ['sppg_operator'])
    requireKitchenOwnership(user, args.sppgId)

    const [kitchen, batch] = await Promise.all([
      ctx.db.get(args.sppgId),
      ctx.db.get(args.targetBatchId),
    ])

    if (!kitchen) {
      fail('NOT_FOUND', 'Profil dapur SPPG tidak ditemukan.', 404)
    }
    requirePartitionMatch(user, kitchen.isSandbox)

    if (!batch || batch.isSandbox !== kitchen.isSandbox) {
      fail('NOT_FOUND', 'Data batch pangan tujuan tidak ditemukan.', 404)
    }
    if (batch.kitchenId !== kitchen._id) {
      fail(
        'FORBIDDEN',
        'Operator SPPG hanya dapat mengirim Hak Jawab untuk batch milik dapurnya sendiri.',
        403,
      )
    }

    const responseText = args.responseText.trim()
    if (responseText.length < 15) {
      fail(
        'CLARIFICATION_TOO_SHORT',
        'Klarifikasi Hak Jawab wajib diisi minimal 15 karakter secara objektif.',
        400,
      )
    }
    if (responseText.length > 1200) {
      fail(
        'CLARIFICATION_TOO_LONG',
        'Klarifikasi Hak Jawab maksimal 1.200 karakter.',
        400,
      )
    }

    if (args.supportingPhotoId !== undefined) {
      await validateStoredPhoto(ctx, args.supportingPhotoId, user._id)
    }

    const now = Date.now()
    const clarificationId = await ctx.db.insert('sppgClarifications', {
      sppgId: kitchen._id,
      targetBatchId: batch._id,
      responseText,
      supportingPhotoId: args.supportingPhotoId,
      createdAt: now,
      isSandbox: kitchen.isSandbox,
    })

    const auditLogId = await recordAuditEvent(ctx, {
      entityType: 'sppgClarifications',
      entityId: clarificationId,
      eventType: 'SPPG_CLARIFIED',
      actorRole: 'sppg_operator',
      payload: {
        kitchenCode: kitchen.kitchenCode,
        batchCode: batch.batchCode,
        responseLength: responseText.length,
        hasSupportingPhoto: args.supportingPhotoId !== undefined,
      },
      isSandbox: kitchen.isSandbox,
      createdAt: now,
    })

    return {
      clarificationId,
      createdAt: now,
      auditLogId,
    }
  },
})


export const replyToPublicReport = mutation({
  args: {
    sessionToken: v.string(),
    reportId: v.id('publicReports'),
    responseText: v.string(),
    photoId: v.optional(v.id('_storage')),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await requireRole(ctx, args.sessionToken, ['sppg_operator'])
    const report = await ctx.db.get(args.reportId)
    if (!report) fail('NOT_FOUND', 'Laporan tidak ditemukan.', 404)
    requirePartitionMatch(user, report.isSandbox)
    requireKitchenOwnership(user, report.sppgId)
    if (report.reply) fail('ALREADY_REPLIED', 'Laporan ini sudah dibalas.', 409)
    const text = args.responseText.trim()
    if (text.length < 15 || text.length > 1200) {
      fail('INVALID_REPLY', 'Tulis balasan sepanjang 15 hingga 1.200 karakter.')
    }
    if (/@|(?:\d[ .-]*){9}|\b(?:NIK|NISN|nama siswa|tanggal lahir)\b/i.test(text)) {
      fail('PRIVATE_DATA', 'Hapus data pribadi atau kontak dari balasan.')
    }
    if (args.photoId) await validateStoredPhoto(ctx, args.photoId, user._id)
    const createdAt = Date.now()
    await ctx.db.patch(report._id, { reply: { text, photoId: args.photoId, createdAt } })
    await recordAuditEvent(ctx, {
      entityType: 'publicReports',
      entityId: report._id,
      eventType: 'SPPG_CLARIFIED',
      actorRole: user.role,
      payload: {
        reportId: report._id,
        sppgId: report.sppgId,
        responseLength: text.length,
        hasSupportingPhoto: Boolean(args.photoId),
      },
      isSandbox: report.isSandbox,
      createdAt,
    })
    return null
  },
})
