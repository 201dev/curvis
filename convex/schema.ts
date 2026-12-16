import { defineSchema, defineTable } from 'convex/server'
import { v } from 'convex/values'

const userRoleValidator = v.union(
  v.literal('sppg_operator'),
  v.literal('school_pic'),
  v.literal('regulator_auditor'),
)

const slhsStatusValidator = v.union(
  v.literal('VALID'),
  v.literal('EXPIRED'),
  v.literal('SUSPENDED'),
  v.literal('UNVERIFIED'),
)

const portionTierValidator = v.union(v.literal('SMALL_13K'), v.literal('LARGE_15K'))

const holdingMethodValidator = v.union(
  v.literal('AMBIENT'),
  v.literal('AMBIENT_HOT_32C'),
  v.literal('THERMAL_HOT_HOLD'),
)

const batchStatusValidator = v.union(
  v.literal('SEALED_SAFE'),
  v.literal('WARNING_WINDOW'),
  v.literal('LOCAL_HOLD'),
  v.literal('PRECAUTIONARY_HOLD'),
  v.literal('AUTO_HOLD_EXPIRED'),
  v.literal('CLEARED_SERVED'),
  v.literal('OFFICIAL_RECALL_CLASS_I'),
  v.literal('RESOLVED_CLEARED'),
)

export default defineSchema({
  users: defineTable({
    email: v.string(),
    passwordHash: v.string(),
    role: userRoleValidator,
    entityCode: v.string(),
    kitchenId: v.optional(v.id('sppgKitchens')),
    schoolId: v.optional(v.id('schools')),
    status: v.union(v.literal('active'), v.literal('suspended')),
    isSandbox: v.boolean(),
    createdAt: v.number(),
  })
    .index('by_email', ['email'])
    .index('by_sandbox', ['isSandbox'])
    .index('by_role_sandbox', ['role', 'isSandbox']),

  sessions: defineTable({
    userId: v.id('users'),
    tokenHash: v.string(),
    expiresAt: v.number(),
    createdAt: v.number(),
  })
    .index('by_token_hash', ['tokenHash'])
    .index('by_user', ['userId'])
    .index('by_expires_at', ['expiresAt']),

  verifiedPhotos: defineTable({
    storageId: v.id('_storage'),
    userId: v.id('users'),
    sha256: v.string(),
    isSandbox: v.boolean(),
  }).index('by_storage', ['storageId']).index('by_sandbox', ['isSandbox']),

  // INTERNAL ONLY (UU PDP): never joined or returned in public or SPPG queries
  reporterIdentities: defineTable({
    userId: v.id('users'),
    schoolId: v.id('schools'),
    npsn: v.string(),
    roleLabel: v.union(v.literal('PIC_MBG'), v.literal('GURU_UKS'), v.literal('KEPALA_SEKOLAH'), v.literal('PUSKESMAS')),
    reliabilityScore: v.number(),
    requiresCosign: v.boolean(),
    isSandbox: v.boolean(),
  })
    .index('by_user', ['userId'])
    .index('by_school', ['schoolId'])
    .index('by_sandbox', ['isSandbox']),

  // Zero-Individual-Naming (Putusan MK 105/2024): institutional codes only
  sppgKitchens: defineTable({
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
    isSandbox: v.boolean(),
  })
    .index('by_code', ['kitchenCode'])
    .index('by_sandbox_status', ['isSandbox', 'slhsStatus']),

  schools: defineTable({
    npsn: v.string(),
    name: v.string(),
    educationTier: portionTierValidator,
    district: v.string(),
    studentCount: v.number(),
    lat: v.number(),
    lng: v.number(),
    assignedKitchenId: v.id('sppgKitchens'),
    isSandbox: v.boolean(),
  })
    .index('by_npsn', ['npsn'])
    .index('by_kitchen', ['assignedKitchenId'])
    .index('by_sandbox', ['isSandbox']),

  batchNonces: defineTable({
    kitchenId: v.id('sppgKitchens'),
    nonce: v.string(),
    expiresAt: v.number(),
    consumedAt: v.optional(v.number()),
    isSandbox: v.boolean(),
  })
    .index('by_kitchen_nonce', ['kitchenId', 'nonce'])
    .index('by_sandbox', ['isSandbox'])
    .index('by_expires_at', ['expiresAt']),

  foodBatches: defineTable({
    batchCode: v.string(),
    kitchenId: v.id('sppgKitchens'),
    serviceDate: v.string(),
    portionTier: portionTierValidator,
    budgetTotalIdr: v.number(),
    rawFoodBudgetIdr: v.number(),
    menuName: v.string(),
    allergens: v.array(v.string()),
    plannedComponents: v.object({
      stapleCarb: v.string(),
      animalProtein: v.string(),
      plantProtein: v.string(),
      vegetable: v.string(),
      freshFruit: v.string(),
    }),
    referencePhotoId: v.optional(v.id('_storage')),
    referencePhotoFallbackUrl: v.optional(v.string()),
    referencePhotoSha256: v.string(),
    holdingMethod: holdingMethodValidator,
    maxSafeMinutes: v.number(),
    cookingFinishedAt: v.number(),
    expiresAt: v.number(),
    nonceUsed: v.string(),
    dispatchTempC: v.number(),
    sampleBankStored: v.boolean(),
    sampleBankPhotoId: v.optional(v.id('_storage')),
    sampleBankPhotoFallbackUrl: v.optional(v.string()),
    status: batchStatusValidator,
    recipientCount: v.number(),
    anomalySchoolCount: v.number(),
    scheduledExpiryJobId: v.optional(v.id('_scheduled_functions')),
    initialSha256: v.string(),
    isSandbox: v.boolean(),
  })
    .index('by_code', ['batchCode'])
    .index('by_kitchen', ['kitchenId'])
    .index('by_sandbox_status', ['isSandbox', 'status'])
    .index('by_sandbox_cooked', ['isSandbox', 'cookingFinishedAt']),

  // SPS-3 Dispatch Lock: binds each batch strictly to recipient schools
  batchDeliveries: defineTable({
    batchId: v.id('foodBatches'),
    schoolId: v.id('schools'),
    serviceDate: v.string(),
    qrToken: v.string(),
    portionCount: v.number(),
    deliveryStatus: v.union(
      v.literal('IN_TRANSIT'),
      v.literal('CLEARED_SERVED'),
      v.literal('ANOMALY_REPORTED'),
      v.literal('HOLD_LOCKED'),
      v.literal('SECURED_ACK'),
    ),
    dispatchedAt: v.number(),
    securedAckAt: v.optional(v.number()),
    isSandbox: v.boolean(),
  })
    .index('by_batch', ['batchId'])
    .index('by_qr_token', ['qrToken'])
    .index('by_batch_school', ['batchId', 'schoolId'])
    .index('by_school_sandbox', ['schoolId', 'isSandbox'])
    .index('by_sandbox', ['isSandbox']),

  // Zero-Child-PII: aggregate affectedCount only; EXIF-stripped photo only
  schoolPrechecks: defineTable({
    deliveryId: v.optional(v.id('batchDeliveries')),
    batchId: v.optional(v.id('foodBatches')),
    kitchenId: v.id('sppgKitchens'),
    schoolId: v.id('schools'),
    mode: v.union(v.literal('PASSPORT'), v.literal('UNILATERAL')),
    safetyChecks: v.object({
      withinTimeWindow: v.boolean(),
      containerIntactClean: v.boolean(),
      colorNormal: v.boolean(),
      odorFresh: v.boolean(),
      textureCookedNormal: v.boolean(),
      tasteCheckPassed: v.boolean(),
    }),
    pciBreakdown: v.object({
      animalProtein: v.union(
        v.literal('FULL'),
        v.literal('MINIMAL'),
        v.literal('MISSING'),
        v.literal('UPF_SUBSTITUTED'),
      ),
      staple: v.union(v.literal('FULL'), v.literal('MINIMAL'), v.literal('MISSING')),
      vegetable: v.union(v.literal('FULL'), v.literal('MINIMAL'), v.literal('MISSING')),
      plantProtein: v.union(v.literal('FULL'), v.literal('MINIMAL'), v.literal('MISSING')),
      fruit: v.union(
        v.literal('FULL'),
        v.literal('MISSING'),
        v.literal('UPF_SUBSTITUTED'),
      ),
      menuMatchesPlan: v.boolean(),
      quotaAndLabelComplete: v.boolean(),
    }),
    pciScore: v.number(),
    decision: v.union(v.literal('PASS'), v.literal('WARN'), v.literal('ANOMALY')),
    reportType: v.union(v.literal('ORGANOLEPTIC'), v.literal('SYMPTOMATIC')),
    affectedCount: v.optional(v.number()),
    actualPhotoId: v.optional(v.id('_storage')),
    actualPhotoFallbackUrl: v.optional(v.string()),
    photoSha256: v.optional(v.string()),
    sampleSecured: v.boolean(),
    cosignedByRole: v.optional(v.union(v.literal('KEPALA_SEKOLAH'), v.literal('PUSKESMAS'))),
    legalAttestedAt: v.number(),
    checkedAt: v.number(),
    isSandbox: v.boolean(),
  })
    .index('by_delivery', ['deliveryId'])
    .index('by_batch', ['batchId'])
    .index('by_school', ['schoolId'])
    .index('by_kitchen', ['kitchenId'])
    .index('by_sandbox', ['isSandbox']),

  recallEvents: defineTable({
    batchId: v.id('foodBatches'),
    stage: v.union(
      v.literal('LOCAL_HOLD'),
      v.literal('PRECAUTIONARY_HOLD'),
      v.literal('OFFICIAL_RECALL_CLASS_I'),
      v.literal('RESOLVED_CLEARED'),
    ),
    triggerType: v.string(),
    triggerReason: v.string(),
    affectedSchoolsCount: v.number(),
    clearanceNote: v.optional(v.string()),
    triggeredAt: v.number(),
    resolvedAt: v.optional(v.number()),
    isSandbox: v.boolean(),
  })
    .index('by_batch', ['batchId'])
    .index('by_sandbox', ['isSandbox']),

  // Zero-PII Public Reports: no name, email, phone, NIK, or IP columns
  publicReports: defineTable({
    deliveryId: v.optional(v.id('batchDeliveries')),
    sppgId: v.id('sppgKitchens'),
    schoolId: v.id('schools'),
    category: v.union(
      v.literal('PORTION_MISMATCH'),
      v.literal('SENSORY_CONCERN'),
      v.literal('POST_MEAL_SYMPTOM_NOTE'),
    ),
    noteCode: v.string(),
    reply: v.optional(v.object({
      text: v.string(),
      photoId: v.optional(v.id('_storage')),
      createdAt: v.number(),
    })),
    photoId: v.optional(v.id('_storage')),
    status: v.union(
      v.literal('DILAPORKAN'),
      v.literal('DIVERIFIKASI'),
      v.literal('DITINDAKLANJUTI'),
    ),
    createdAt: v.number(),
    isSandbox: v.boolean(),
  })
    .index('by_sppg', ['sppgId'])
    .index('by_sandbox', ['isSandbox']),

  // Mandatory Right-of-Reply (Hak Jawab Terbuka SPPG)
  sppgClarifications: defineTable({
    sppgId: v.id('sppgKitchens'),
    targetBatchId: v.id('foodBatches'),
    responseText: v.string(),
    supportingPhotoId: v.optional(v.id('_storage')),
    createdAt: v.number(),
    isSandbox: v.boolean(),
  })
    .index('by_sppg', ['sppgId'])
    .index('by_target_batch', ['targetBatchId'])
    .index('by_sandbox', ['isSandbox']),

  // Strictly append-only SHA-256 hash-chained audit trail
  auditLogs: defineTable({
    entityType: v.string(),
    entityId: v.string(),
    eventType: v.string(),
    actorRole: v.string(),
    payloadJson: v.string(),
    prevHash: v.string(),
    sha256Hash: v.string(),
    createdAt: v.number(),
    isSandbox: v.boolean(),
  })
    .index('by_entity', ['entityType', 'entityId'])
    .index('by_sandbox_created', ['isSandbox', 'createdAt']),
})
