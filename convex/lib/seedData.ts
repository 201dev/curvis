import { v } from 'convex/values'
import type { Id } from '../_generated/dataModel'
import type { MutationCtx } from '../_generated/server'
import {
  BGN_BUDGET_TIERS,
  HOLDING_WINDOWS,
  computeBatchExpiryMs,
  type PortionTier,
} from '../../src/lib/haccp'
import { canonicalizePayload } from '../../src/lib/hashChain'
import { DEFAULT_PCI_INPUT, computePci, type PciInput } from '../../src/lib/pci'
import { recordAuditEvent } from './audit'
import { hashPassword, hashToken } from './tokens'

const DAY_MS = 24 * 60 * 60_000
const MINUTE_MS = 60_000

export const seedCountsValidator = v.object({
  kitchens: v.number(),
  schools: v.number(),
  users: v.number(),
  batches: v.number(),
  deliveries: v.number(),
  prechecks: v.number(),
  recallEvents: v.number(),
  publicReports: v.number(),
  clarifications: v.number(),
  auditLogs: v.number(),
})

export type SeedCounts = {
  kitchens: number
  schools: number
  users: number
  batches: number
  deliveries: number
  prechecks: number
  recallEvents: number
  publicReports: number
  clarifications: number
  auditLogs: number
}

type KitchenSeedDef = {
  readonly key: string
  readonly codeSuffix: string
  readonly name: string
  readonly district: string
  readonly lat: number
  readonly lng: number
  readonly slhsStatus: 'VALID' | 'SUSPENDED' | 'EXPIRED'
  readonly slhsNumberSuffix: string
  readonly slhsOffsetDays: number
  readonly dailyCapacity: number
  readonly iklChecklist: {
    readonly kitchenHygiene: boolean
    readonly rawCookedSeparation: boolean
    readonly tempControlReady: boolean
    readonly cleanWaterVerified: boolean
    readonly handlerCertified: boolean
  }
  readonly slhsAuditReason?: string
}

type SchoolSeedDef = {
  readonly key: string
  readonly kitchenKey: string
  readonly npsnSuffix: string
  readonly name: string
  readonly educationTier: PortionTier
  readonly district: string
  readonly studentCount: number
  readonly lat: number
  readonly lng: number
  readonly picPin: string
  readonly roleLabel: 'PIC_MBG' | 'GURU_UKS'
}

/**
 * Curated Kota & Kabupaten Semarang simulation dataset (Issue #5).
 * Institutional entity codes only (Putusan MK 105/2024 - Zero-Individual-Naming).
 * Covers 6 districts: Tembalang, Banyumanik, Pedurungan, Semarang Tengah, Gunungpati, Ungaran.
 */
const SEMARANG_KITCHENS: readonly KitchenSeedDef[] = [
  {
    key: 'tembalang',
    codeSuffix: 'SMG-01',
    name: 'SPPG Tembalang 01',
    district: 'Kec. Tembalang, Kota Semarang',
    lat: -7.0528,
    lng: 110.4392,
    slhsStatus: 'VALID',
    slhsNumberSuffix: 'SMG-2026-001',
    slhsOffsetDays: 240,
    dailyCapacity: 1200,
    iklChecklist: {
      kitchenHygiene: true,
      rawCookedSeparation: true,
      tempControlReady: true,
      cleanWaterVerified: true,
      handlerCertified: true,
    },
  },
  {
    key: 'banyumanik',
    codeSuffix: 'SMG-02',
    name: 'SPPG Banyumanik 02',
    district: 'Kec. Banyumanik, Kota Semarang',
    lat: -7.0684,
    lng: 110.4158,
    slhsStatus: 'VALID',
    slhsNumberSuffix: 'SMG-2026-002',
    slhsOffsetDays: 195,
    dailyCapacity: 1050,
    iklChecklist: {
      kitchenHygiene: true,
      rawCookedSeparation: true,
      tempControlReady: true,
      cleanWaterVerified: true,
      handlerCertified: true,
    },
  },
  {
    key: 'pedurungan',
    codeSuffix: 'SMG-03',
    name: 'SPPG Pedurungan 03',
    district: 'Kec. Pedurungan, Kota Semarang',
    lat: -7.0076,
    lng: 110.4718,
    slhsStatus: 'VALID',
    slhsNumberSuffix: 'SMG-2026-003',
    slhsOffsetDays: 150,
    dailyCapacity: 1100,
    iklChecklist: {
      kitchenHygiene: true,
      rawCookedSeparation: true,
      tempControlReady: true,
      cleanWaterVerified: true,
      handlerCertified: true,
    },
  },
  {
    key: 'semarang_tengah',
    codeSuffix: 'SMG-04',
    name: 'SPPG Semarang Tengah 04',
    district: 'Kec. Semarang Tengah, Kota Semarang',
    lat: -6.9825,
    lng: 110.4165,
    slhsStatus: 'VALID',
    slhsNumberSuffix: 'SMG-2026-004',
    slhsOffsetDays: 180,
    dailyCapacity: 950,
    iklChecklist: {
      kitchenHygiene: true,
      rawCookedSeparation: true,
      tempControlReady: true,
      cleanWaterVerified: true,
      handlerCertified: true,
    },
  },
  {
    key: 'gunungpati',
    codeSuffix: 'SMG-05',
    name: 'SPPG Gunungpati 05',
    district: 'Kec. Gunungpati, Kota Semarang',
    lat: -7.1052,
    lng: 110.391,
    slhsStatus: 'SUSPENDED',
    slhsNumberSuffix: 'SMG-2026-005',
    slhsOffsetDays: 90,
    dailyCapacity: 850,
    iklChecklist: {
      kitchenHygiene: true,
      rawCookedSeparation: true,
      tempControlReady: false,
      cleanWaterVerified: true,
      handlerCertified: true,
    },
    slhsAuditReason:
      'Penangguhan sementara menunggu verifikasi ulang peralatan pemanas >60°C dan sanitasi dapur.',
  },
  {
    key: 'ungaran',
    codeSuffix: 'KSMG-06',
    name: 'SPPG Ungaran 06',
    district: 'Kec. Ungaran Barat, Kab. Semarang',
    lat: -7.1398,
    lng: 110.405,
    slhsStatus: 'EXPIRED',
    slhsNumberSuffix: 'KSMG-2025-006',
    slhsOffsetDays: -21,
    dailyCapacity: 900,
    iklChecklist: {
      kitchenHygiene: true,
      rawCookedSeparation: true,
      tempControlReady: true,
      cleanWaterVerified: true,
      handlerCertified: false,
    },
    slhsAuditReason:
      'Masa berlaku sertifikat SLHS telah berakhir; penerbitan batch dihentikan hingga perpanjangan Dinkes.',
  },
]

/**
 * 18 simulated schools (3 schools per SPPG) across PAUD, TK, SD, SMP, SMA
 * in Kota & Kabupaten Semarang. Simulated NPSNs use reserved 90xxxxxx / 99xxxxxx range.
 */
const SEMARANG_SCHOOLS: readonly SchoolSeedDef[] = [
  // SPPG-01 Tembalang (VALID) - active 3-school Kill-Switch target batch
  {
    key: 'sch_01',
    kitchenKey: 'tembalang',
    npsnSuffix: '330101',
    name: 'TK Negeri Pembina Tembalang (Simulasi)',
    educationTier: 'SMALL_13K',
    district: 'Kec. Tembalang, Kota Semarang',
    studentCount: 120,
    lat: -7.0548,
    lng: 110.4431,
    picPin: '202601',
    roleLabel: 'PIC_MBG',
  },
  {
    key: 'sch_02',
    kitchenKey: 'tembalang',
    npsnSuffix: '330102',
    name: 'SDN Bulusan 01 Tembalang (Simulasi)',
    educationTier: 'LARGE_15K',
    district: 'Kec. Tembalang, Kota Semarang',
    studentCount: 360,
    lat: -7.0582,
    lng: 110.4465,
    picPin: '202602',
    roleLabel: 'GURU_UKS',
  },
  {
    key: 'sch_03',
    kitchenKey: 'tembalang',
    npsnSuffix: '330103',
    name: 'SMPN 27 Tembalang (Simulasi)',
    educationTier: 'LARGE_15K',
    district: 'Kec. Tembalang, Kota Semarang',
    studentCount: 540,
    lat: -7.0491,
    lng: 110.4328,
    picPin: '202603',
    roleLabel: 'PIC_MBG',
  },

  // SPPG-02 Banyumanik (VALID) - SMALL_13K compliant batch
  {
    key: 'sch_04',
    kitchenKey: 'banyumanik',
    npsnSuffix: '330201',
    name: 'PAUD Tunas Bangsa Banyumanik (Simulasi)',
    educationTier: 'SMALL_13K',
    district: 'Kec. Banyumanik, Kota Semarang',
    studentCount: 95,
    lat: -7.071,
    lng: 110.4192,
    picPin: '202604',
    roleLabel: 'PIC_MBG',
  },
  {
    key: 'sch_05',
    kitchenKey: 'banyumanik',
    npsnSuffix: '330202',
    name: 'SDN Srondol Wetan 02 (Simulasi)',
    educationTier: 'SMALL_13K',
    district: 'Kec. Banyumanik, Kota Semarang',
    studentCount: 280,
    lat: -7.0642,
    lng: 110.4126,
    picPin: '202605',
    roleLabel: 'GURU_UKS',
  },
  {
    key: 'sch_06',
    kitchenKey: 'banyumanik',
    npsnSuffix: '330203',
    name: 'SMAN 4 Banyumanik (Simulasi)',
    educationTier: 'LARGE_15K',
    district: 'Kec. Banyumanik, Kota Semarang',
    studentCount: 620,
    lat: -7.0749,
    lng: 110.4114,
    picPin: '202606',
    roleLabel: 'PIC_MBG',
  },

  // SPPG-03 Pedurungan (VALID) - Janji vs Saji PCI deviation + Hak Jawab demo
  {
    key: 'sch_07',
    kitchenKey: 'pedurungan',
    npsnSuffix: '330301',
    name: 'SDN Tlogomulyo 01 Pedurungan (Simulasi)',
    educationTier: 'SMALL_13K',
    district: 'Kec. Pedurungan, Kota Semarang',
    studentCount: 310,
    lat: -7.0112,
    lng: 110.4785,
    picPin: '202607',
    roleLabel: 'PIC_MBG',
  },
  {
    key: 'sch_08',
    kitchenKey: 'pedurungan',
    npsnSuffix: '330302',
    name: 'SMPN 15 Pedurungan (Simulasi)',
    educationTier: 'LARGE_15K',
    district: 'Kec. Pedurungan, Kota Semarang',
    studentCount: 480,
    lat: -7.0038,
    lng: 110.4662,
    picPin: '202608',
    roleLabel: 'GURU_UKS',
  },
  {
    key: 'sch_09',
    kitchenKey: 'pedurungan',
    npsnSuffix: '330303',
    name: 'SMAN 2 Pedurungan (Simulasi)',
    educationTier: 'LARGE_15K',
    district: 'Kec. Pedurungan, Kota Semarang',
    studentCount: 590,
    lat: -7.0094,
    lng: 110.4619,
    picPin: '202609',
    roleLabel: 'PIC_MBG',
  },

  // SPPG-04 Semarang Tengah (VALID) - historical RESOLVED_CLEARED hold demo
  {
    key: 'sch_10',
    kitchenKey: 'semarang_tengah',
    npsnSuffix: '330401',
    name: 'TK Pertiwi Sekayu (Simulasi)',
    educationTier: 'SMALL_13K',
    district: 'Kec. Semarang Tengah, Kota Semarang',
    studentCount: 110,
    lat: -6.9802,
    lng: 110.4128,
    picPin: '202610',
    roleLabel: 'PIC_MBG',
  },
  {
    key: 'sch_11',
    kitchenKey: 'semarang_tengah',
    npsnSuffix: '330402',
    name: 'SDN Miroto 01 Semarang Tengah (Simulasi)',
    educationTier: 'LARGE_15K',
    district: 'Kec. Semarang Tengah, Kota Semarang',
    studentCount: 340,
    lat: -6.9854,
    lng: 110.4201,
    picPin: '202611',
    roleLabel: 'GURU_UKS',
  },
  {
    key: 'sch_12',
    kitchenKey: 'semarang_tengah',
    npsnSuffix: '330403',
    name: 'SMAN 3 Semarang Tengah (Simulasi)',
    educationTier: 'LARGE_15K',
    district: 'Kec. Semarang Tengah, Kota Semarang',
    studentCount: 610,
    lat: -6.9793,
    lng: 110.4234,
    picPin: '202612',
    roleLabel: 'PIC_MBG',
  },

  // SPPG-05 Gunungpati (SUSPENDED) - Binary SLHS Gate block demo
  {
    key: 'sch_13',
    kitchenKey: 'gunungpati',
    npsnSuffix: '330501',
    name: 'PAUD Mekar Sari Gunungpati (Simulasi)',
    educationTier: 'SMALL_13K',
    district: 'Kec. Gunungpati, Kota Semarang',
    studentCount: 85,
    lat: -7.1088,
    lng: 110.3944,
    picPin: '202613',
    roleLabel: 'PIC_MBG',
  },
  {
    key: 'sch_14',
    kitchenKey: 'gunungpati',
    npsnSuffix: '330502',
    name: 'SDN Sekaran 01 Gunungpati (Simulasi)',
    educationTier: 'SMALL_13K',
    district: 'Kec. Gunungpati, Kota Semarang',
    studentCount: 260,
    lat: -7.0512,
    lng: 110.3924,
    picPin: '202614',
    roleLabel: 'GURU_UKS',
  },
  {
    key: 'sch_15',
    kitchenKey: 'gunungpati',
    npsnSuffix: '330503',
    name: 'SMPN 22 Gunungpati (Simulasi)',
    educationTier: 'LARGE_15K',
    district: 'Kec. Gunungpati, Kota Semarang',
    studentCount: 410,
    lat: -7.1016,
    lng: 110.3879,
    picPin: '202615',
    roleLabel: 'PIC_MBG',
  },

  // SPPG-06 Ungaran, Kab. Semarang (EXPIRED) - Binary SLHS Gate expiry block demo
  {
    key: 'sch_16',
    kitchenKey: 'ungaran',
    npsnSuffix: '330601',
    name: 'TK Kartika Ungaran (Simulasi)',
    educationTier: 'SMALL_13K',
    district: 'Kec. Ungaran Barat, Kab. Semarang',
    studentCount: 105,
    lat: -7.1362,
    lng: 110.4021,
    picPin: '202616',
    roleLabel: 'PIC_MBG',
  },
  {
    key: 'sch_17',
    kitchenKey: 'ungaran',
    npsnSuffix: '330602',
    name: 'SDN Ungaran 01 Kab. Semarang (Simulasi)',
    educationTier: 'LARGE_15K',
    district: 'Kec. Ungaran Barat, Kab. Semarang',
    studentCount: 390,
    lat: -7.1419,
    lng: 110.4078,
    picPin: '202617',
    roleLabel: 'GURU_UKS',
  },
  {
    key: 'sch_18',
    kitchenKey: 'ungaran',
    npsnSuffix: '330603',
    name: 'SMAN 1 Ungaran Kab. Semarang (Simulasi)',
    educationTier: 'LARGE_15K',
    district: 'Kec. Ungaran Barat, Kab. Semarang',
    studentCount: 575,
    lat: -7.1451,
    lng: 110.4036,
    picPin: '202618',
    roleLabel: 'PIC_MBG',
  },
]

const ALL_PASS_SAFETY = {
  withinTimeWindow: true,
  containerIntactClean: true,
  colorNormal: true,
  odorFresh: true,
  textureCookedNormal: true,
  tasteCheckPassed: true,
}

const DEVIATION_PCI_INPUT: PciInput = {
  ...DEFAULT_PCI_INPUT,
  animalProtein: 'MINIMAL',
  fruit: 'UPF_SUBSTITUTED',
  menuMatchesPlan: false,
}

function getWibServiceDate(nowMs: number): string {
  return new Date(nowMs + 7 * 60 * MINUTE_MS).toISOString().slice(0, 10)
}

function digestObj(data: Record<string, unknown>): string {
  return hashToken(canonicalizePayload(data))
}

// Deletes only rows in the selected partition (never crosses isSandbox boundary).
export async function wipePartition(ctx: MutationCtx, isSandbox: boolean): Promise<number> {
  let deleted = 0

  for await (const user of ctx.db
    .query('users')
    .withIndex('by_sandbox', (q) => q.eq('isSandbox', isSandbox))) {
    for await (const session of ctx.db
      .query('sessions')
      .withIndex('by_user', (q) => q.eq('userId', user._id))) {
      await ctx.db.delete(session._id)
      deleted += 1
    }
    await ctx.db.delete(user._id)
    deleted += 1
  }

  const bySandboxTables = [
    'verifiedPhotos',
    'reporterIdentities',
    'batchNonces',
    'schoolPrechecks',
    'batchDeliveries',
    'recallEvents',
    'publicReports',
    'sppgClarifications',
    'schools',
  ] as const

  for (const table of bySandboxTables) {
    for await (const row of ctx.db
      .query(table)
      .withIndex('by_sandbox', (q) => q.eq('isSandbox', isSandbox))) {
      await ctx.db.delete(row._id)
      deleted += 1
    }
  }

  for await (const batch of ctx.db
    .query('foodBatches')
    .withIndex('by_sandbox_status', (q) => q.eq('isSandbox', isSandbox))) {
    await ctx.db.delete(batch._id)
    deleted += 1
  }

  for await (const kitchen of ctx.db
    .query('sppgKitchens')
    .withIndex('by_sandbox_status', (q) => q.eq('isSandbox', isSandbox))) {
    await ctx.db.delete(kitchen._id)
    deleted += 1
  }

  for await (const log of ctx.db
    .query('auditLogs')
    .withIndex('by_sandbox_created', (q) => q.eq('isSandbox', isSandbox))) {
    await ctx.db.delete(log._id)
    deleted += 1
  }

  return deleted
}

export async function wipeSandboxPartition(ctx: MutationCtx): Promise<number> {
  return wipePartition(ctx, true)
}

/**
 * Inserts the curated Kota & Kabupaten Semarang dataset into the specified
 * partition (`isSandbox: false` for main showcase or `isSandbox: true` for Judge Sandbox)
 * in a single atomic transaction with an unbroken SHA-256 `auditLogs` chain.
 */
export async function populateSemarangPartition(
  ctx: MutationCtx,
  isSandbox: boolean,
): Promise<SeedCounts> {
  const now = Date.now()
  const serviceDate = getWibServiceDate(now)
  const codePrefix = isSandbox ? 'SBX-' : ''
  const emailPrefix = isSandbox ? 'sandbox-' : ''
  const npsnPrefix = isSandbox ? '99' : '90'
  const batchPrefix = isSandbox ? 'B-SBX' : 'B-SMG'
  const qrPrefix = isSandbox ? 'QR-SBX' : 'QR-SMG'
  const tag = isSandbox ? 'Mode Simulasi Sandbox' : 'Data Simulasi Demonstrasi'

  const kitchenIds: Record<string, Id<'sppgKitchens'>> = {}
  const schoolIds: Record<string, Id<'schools'>> = {}

  let usersCount = 0
  let auditLogsCount = 0

  // 1. Regulator / Auditor demo account
  await ctx.db.insert('users', {
    email: `${emailPrefix}auditor@curvis.sim`,
    passwordHash: await hashPassword('curvis-auditor-demo-2026'),
    role: 'regulator_auditor',
    entityCode: `${codePrefix}REG-SMG-01`,
    status: 'active',
    isSandbox,
    createdAt: now - 240 * MINUTE_MS,
  })
  usersCount += 1

  // 2. SPPG Kitchens (6 kitchens: 4 VALID, 1 SUSPENDED, 1 EXPIRED) + operator accounts
  for (let i = 0; i < SEMARANG_KITCHENS.length; i += 1) {
    const def = SEMARANG_KITCHENS[i]
    const kitchenCode = `${codePrefix}SPPG-${def.codeSuffix}`
    const slhsNumber = `SLHS-SIM-${codePrefix}${def.slhsNumberSuffix}`
    const slhsExpiresAt = now + def.slhsOffsetDays * DAY_MS

    const kitchenId = await ctx.db.insert('sppgKitchens', {
      kitchenCode,
      name: def.name,
      district: def.district,
      lat: def.lat,
      lng: def.lng,
      slhsStatus: def.slhsStatus,
      slhsNumber,
      slhsExpiresAt,
      dailyCapacity: def.dailyCapacity,
      iklChecklist: { ...def.iklChecklist },
      isSandbox,
    })
    kitchenIds[def.key] = kitchenId

    await ctx.db.insert('users', {
      email: `${emailPrefix}sppg0${i + 1}@curvis.sim`,
      passwordHash: await hashPassword(`curvis-sppg0${i + 1}-demo`),
      role: 'sppg_operator',
      entityCode: kitchenCode,
      kitchenId,
      status: 'active',
      isSandbox,
      createdAt: now - 235 * MINUTE_MS,
    })
    usersCount += 1

    if (def.slhsStatus !== 'VALID') {
      await recordAuditEvent(ctx, {
        entityType: 'sppgKitchens',
        entityId: kitchenId,
        eventType: 'SLHS_UPDATED',
        actorRole: 'regulator_auditor',
        payload: {
          kitchenCode,
          slhsStatus: def.slhsStatus,
          slhsNumber,
          reason: def.slhsAuditReason ?? tag,
        },
        isSandbox,
        createdAt: now - (230 - i * 2) * MINUTE_MS,
      })
      auditLogsCount += 1
    }
  }

  // 3. Schools (18 schools, 3 per SPPG) + PIC & cosigner accounts + isolated reporterIdentities
  const kepalaSekolahHash = await hashPassword('202699')
  const puskesmasHash = await hashPassword('202688')

  for (let i = 0; i < SEMARANG_SCHOOLS.length; i += 1) {
    const def = SEMARANG_SCHOOLS[i]
    const assignedKitchenId = kitchenIds[def.kitchenKey]
    const npsn = `${npsnPrefix}${def.npsnSuffix}`

    const schoolId = await ctx.db.insert('schools', {
      npsn,
      name: def.name.replace(' (Simulasi)', ''),
      educationTier: def.educationTier,
      district: def.district,
      studentCount: def.studentCount,
      lat: def.lat,
      lng: def.lng,
      assignedKitchenId,
      isSandbox,
    })
    schoolIds[def.key] = schoolId

    const userId = await ctx.db.insert('users', {
      email: `${emailPrefix}pic-${def.key.replace('_', '')}@curvis.sim`,
      passwordHash: await hashPassword(def.picPin),
      role: 'school_pic',
      entityCode: npsn,
      schoolId,
      status: 'active',
      isSandbox,
      createdAt: now - 220 * MINUTE_MS,
    })
    usersCount += 1

    await ctx.db.insert('reporterIdentities', {
      userId,
      schoolId,
      npsn,
      roleLabel: def.roleLabel,
      reliabilityScore: 0.96,
      requiresCosign: false,
      isSandbox,
    })

    for (const cosigner of [
      { prefix: 'kepsek', hash: kepalaSekolahHash, roleLabel: 'KEPALA_SEKOLAH' as const },
      { prefix: 'puskesmas', hash: puskesmasHash, roleLabel: 'PUSKESMAS' as const },
    ]) {
      const cosignerUserId = await ctx.db.insert('users', {
        email: `${emailPrefix}${cosigner.prefix}-${def.key.replace('_', '')}@curvis.sim`,
        passwordHash: cosigner.hash,
        role: 'school_pic',
        entityCode: npsn,
        schoolId,
        status: 'active',
        isSandbox,
        createdAt: now - 220 * MINUTE_MS,
      })
      usersCount += 1

      await ctx.db.insert('reporterIdentities', {
        userId: cosignerUserId,
        schoolId,
        npsn,
        roleLabel: cosigner.roleLabel,
        reliabilityScore: 1,
        requiresCosign: false,
        isSandbox,
      })
    }
  }

  let batchesCount = 0
  let deliveriesCount = 0
  let prechecksCount = 0
  let recallEventsCount = 0
  let publicReportsCount = 0
  let clarificationsCount = 0

  const compliantPci = computePci(DEFAULT_PCI_INPUT)
  const deviationPci = computePci(DEVIATION_PCI_INPUT)

  // 4. Batch 4 (Historical RESOLVED_CLEARED on SPPG-04 Semarang Tengah - earliest in timeline)
  const b4CookedAt = now - 220 * MINUTE_MS
  const b4Code = `${batchPrefix}-04-RESOLVED`
  const b4Id = await ctx.db.insert('foodBatches', {
    batchCode: b4Code,
    kitchenId: kitchenIds.semarang_tengah,
    serviceDate,
    portionTier: 'LARGE_15K',
    budgetTotalIdr: BGN_BUDGET_TIERS.LARGE_15K.budgetTotalIdr,
    rawFoodBudgetIdr: BGN_BUDGET_TIERS.LARGE_15K.rawFoodBudgetIdr,
    menuName: 'Nasi Putih, Semur Daging Sapi, Tumis Labu Siam, Tempe Goreng, Semangka',
    allergens: ['Kedelai'],
    plannedComponents: {
      stapleCarb: 'Nasi Putih 150g',
      animalProtein: 'Semur Daging Sapi 70g',
      plantProtein: 'Tempe Goreng 45g',
      vegetable: 'Tumis Labu Siam Wortel 90g',
      freshFruit: 'Semangka Segar 100g',
    },
    referencePhotoFallbackUrl: '/demo/foto-semur.webp',
    referencePhotoSha256: '0e6cbdb1adbca604dbd16e1f7a1e91bcc41aafd8c8721a51f861c39791176f3c',
    holdingMethod: 'AMBIENT',
    maxSafeMinutes: HOLDING_WINDOWS.AMBIENT.maxSafeMinutes,
    cookingFinishedAt: b4CookedAt,
    expiresAt: computeBatchExpiryMs(b4CookedAt, 'AMBIENT'),
    nonceUsed: '7319',
    dispatchTempC: 65.2,
    sampleBankStored: true,
    sampleBankPhotoFallbackUrl: '/demo/bank-semur.webp',
    status: 'RESOLVED_CLEARED',
    recipientCount: 3,
    anomalySchoolCount: 2,
    initialSha256: digestObj({ batchCode: b4Code, cookedAt: b4CookedAt, tempC: 65.2 }),
    isSandbox,
  })
  batchesCount += 1

  await recordAuditEvent(ctx, {
    entityType: 'foodBatches',
    entityId: b4Id,
    eventType: 'BATCH_SEALED',
    actorRole: 'sppg_operator',
    payload: { batchCode: b4Code, portionTier: 'LARGE_15K', dispatchTempC: 65.2, recipients: 3 },
    isSandbox,
    createdAt: b4CookedAt,
  })
  auditLogsCount += 1

  const b4Schools = ['sch_10', 'sch_11', 'sch_12'] as const
  const b4DeliveryIds: Id<'batchDeliveries'>[] = []
  for (let i = 0; i < b4Schools.length; i += 1) {
    const sKey = b4Schools[i]
    const deliveryId = await ctx.db.insert('batchDeliveries', {
      batchId: b4Id,
      schoolId: schoolIds[sKey],
      serviceDate,
      qrToken: `${qrPrefix}-04-SCH${10 + i}`,
      portionCount: 220 + i * 80,
      deliveryStatus: 'SECURED_ACK',
      dispatchedAt: b4CookedAt + 20 * MINUTE_MS,
      securedAckAt: b4CookedAt + (72 + i * 2) * MINUTE_MS,
      isSandbox,
    })
    b4DeliveryIds.push(deliveryId)
    deliveriesCount += 1
  }

  // Two schools reported organoleptic anomaly -> triggered PRECAUTIONARY_HOLD -> later cleared
  for (let i = 0; i < 2; i += 1) {
    const checkedAt = b4CookedAt + (30 + i * 4) * MINUTE_MS
    const precheckId = await ctx.db.insert('schoolPrechecks', {
      deliveryId: b4DeliveryIds[i],
      batchId: b4Id,
      kitchenId: kitchenIds.semarang_tengah,
      schoolId: schoolIds[b4Schools[i]],
      mode: 'PASSPORT',
      safetyChecks: { ...ALL_PASS_SAFETY, odorFresh: false, tasteCheckPassed: false },
      pciBreakdown: { ...DEFAULT_PCI_INPUT },
      pciScore: compliantPci.score,
      decision: 'ANOMALY',
      reportType: 'ORGANOLEPTIC',
      actualPhotoFallbackUrl: '/demo/saji-semur.webp',
      photoSha256: 'ab8f981da504d30287061403e005f795eec7d5f825667649b901113a8baa8376',
      sampleSecured: true,
      legalAttestedAt: checkedAt,
      checkedAt,
      isSandbox,
    })
    prechecksCount += 1

    await recordAuditEvent(ctx, {
      entityType: 'schoolPrechecks',
      entityId: precheckId,
      eventType: 'PRECHECK_SUBMITTED',
      actorRole: 'school_pic',
      payload: { batchCode: b4Code, decision: 'ANOMALY', pciScore: compliantPci.score },
      isSandbox,
      createdAt: checkedAt,
    })
    auditLogsCount += 1
  }

  const recallId = await ctx.db.insert('recallEvents', {
    batchId: b4Id,
    stage: 'RESOLVED_CLEARED',
    triggerType: 'QUORUM_REACHED',
    triggerReason:
      'Indikasi anomali aroma pada 2 sekolah penerima (kuorum Q(3)=2); verifikasi Bank Sampel 2×24 jam menyatakan bahan aman, penundaan dinyatakan selesai.',
    affectedSchoolsCount: 3,
    clearanceNote:
      'Pemeriksaan organoleptik ulang & Bank Sampel 4°C oleh petugas Dinkes tidak menemukan kontaminasi; aroma berasal dari bumbu rempah semur yang pekat.',
    triggeredAt: b4CookedAt + 35 * MINUTE_MS,
    resolvedAt: b4CookedAt + 65 * MINUTE_MS,
    isSandbox,
  })
  recallEventsCount += 1

  await recordAuditEvent(ctx, {
    entityType: 'recallEvents',
    entityId: recallId,
    eventType: 'PRECAUTIONARY_HOLD_TRIGGERED',
    actorRole: 'school_pic',
    payload: { batchCode: b4Code, triggerType: 'QUORUM_REACHED', affectedSchoolsCount: 3 },
    isSandbox,
    createdAt: b4CookedAt + 35 * MINUTE_MS,
  })
  auditLogsCount += 1

  await recordAuditEvent(ctx, {
    entityType: 'foodBatches',
    entityId: b4Id,
    eventType: 'BATCH_CLEARED',
    actorRole: 'regulator_auditor',
    payload: { batchCode: b4Code, status: 'RESOLVED_CLEARED' },
    isSandbox,
    createdAt: b4CookedAt + 65 * MINUTE_MS,
  })
  auditLogsCount += 1

  const b4ClarId = await ctx.db.insert('sppgClarifications', {
    sppgId: kitchenIds.semarang_tengah,
    targetBatchId: b4Id,
    responseText:
      'SPPG Semarang Tengah 04 telah menyerahkan Bank Sampel 2×24 jam ke Dinkes untuk verifikasi. Hasil pemeriksaan menyatakan seluruh sampel layak; takaran bumbu rempah akan disesuaikan pada jadwal berikutnya.',
    createdAt: b4CookedAt + 70 * MINUTE_MS,
    isSandbox,
  })
  clarificationsCount += 1

  await recordAuditEvent(ctx, {
    entityType: 'sppgClarifications',
    entityId: b4ClarId,
    eventType: 'SPPG_CLARIFIED',
    actorRole: 'sppg_operator',
    payload: { batchCode: b4Code, sppgCode: `${codePrefix}SPPG-SMG-04` },
    isSandbox,
    createdAt: b4CookedAt + 70 * MINUTE_MS,
  })
  auditLogsCount += 1

  // Zero-PII public report linked to Batch 4
  await ctx.db.insert('publicReports', {
    deliveryId: b4DeliveryIds[0],
    sppgId: kitchenIds.semarang_tengah,
    schoolId: schoolIds.sch_10,
    category: 'SENSORY_CONCERN',
    noteCode: 'AROMA_UNUSUAL_REPORTED',
    status: 'DITINDAKLANJUTI',
    createdAt: b4CookedAt + 42 * MINUTE_MS,
    isSandbox,
  })
  publicReportsCount += 1

  // 5. Batch 2 (SMALL_13K Compliant Batch on SPPG-02 Banyumanik)
  const b2CookedAt = now - 140 * MINUTE_MS
  const b2Code = `${batchPrefix}-02-SMALL13K`
  const b2Id = await ctx.db.insert('foodBatches', {
    batchCode: b2Code,
    kitchenId: kitchenIds.banyumanik,
    serviceDate,
    portionTier: 'SMALL_13K',
    budgetTotalIdr: BGN_BUDGET_TIERS.SMALL_13K.budgetTotalIdr,
    rawFoodBudgetIdr: BGN_BUDGET_TIERS.SMALL_13K.rawFoodBudgetIdr,
    menuName: 'Nasi Pulen, Telur Semur, Sayur Bening Bayam, Tahu Kukus, Jeruk Lokal',
    allergens: ['Telur', 'Kedelai'],
    plannedComponents: {
      stapleCarb: 'Nasi Pulen 110g',
      animalProtein: 'Telur Ayam Semur 1 butir',
      plantProtein: 'Tahu Kukus 40g',
      vegetable: 'Sayur Bening Bayam Jagung 75g',
      freshFruit: 'Jeruk Lokal Segar 1 buah',
    },
    referencePhotoFallbackUrl: '/demo/foto-telur.webp',
    referencePhotoSha256: '5cd26f394c90ddc137e289f8c9a7c5e2dc5113b1ad4133614bb229dcc66fa157',
    holdingMethod: 'AMBIENT',
    maxSafeMinutes: HOLDING_WINDOWS.AMBIENT.maxSafeMinutes,
    cookingFinishedAt: b2CookedAt,
    expiresAt: computeBatchExpiryMs(b2CookedAt, 'AMBIENT'),
    nonceUsed: '2940',
    dispatchTempC: 64.8,
    sampleBankStored: true,
    sampleBankPhotoFallbackUrl: '/demo/bank-telur.webp',
    status: 'CLEARED_SERVED',
    recipientCount: 3,
    anomalySchoolCount: 0,
    initialSha256: digestObj({ batchCode: b2Code, cookedAt: b2CookedAt, tempC: 64.8 }),
    isSandbox,
  })
  batchesCount += 1

  await recordAuditEvent(ctx, {
    entityType: 'foodBatches',
    entityId: b2Id,
    eventType: 'BATCH_SEALED',
    actorRole: 'sppg_operator',
    payload: { batchCode: b2Code, portionTier: 'SMALL_13K', dispatchTempC: 64.8, recipients: 3 },
    isSandbox,
    createdAt: b2CookedAt,
  })
  auditLogsCount += 1

  const b2Schools = ['sch_04', 'sch_05', 'sch_06'] as const
  for (let i = 0; i < b2Schools.length; i += 1) {
    const sKey = b2Schools[i]
    const deliveryId = await ctx.db.insert('batchDeliveries', {
      batchId: b2Id,
      schoolId: schoolIds[sKey],
      serviceDate,
      qrToken: `${qrPrefix}-02-SCH0${4 + i}`,
      portionCount: 150 + i * 90,
      deliveryStatus: 'CLEARED_SERVED',
      dispatchedAt: b2CookedAt + 18 * MINUTE_MS,
      isSandbox,
    })
    deliveriesCount += 1

    const checkedAt = b2CookedAt + (42 + i * 4) * MINUTE_MS
    const precheckId = await ctx.db.insert('schoolPrechecks', {
      deliveryId,
      batchId: b2Id,
      kitchenId: kitchenIds.banyumanik,
      schoolId: schoolIds[sKey],
      mode: 'PASSPORT',
      safetyChecks: { ...ALL_PASS_SAFETY },
      pciBreakdown: { ...DEFAULT_PCI_INPUT },
      pciScore: compliantPci.score,
      decision: 'PASS',
      reportType: 'ORGANOLEPTIC',
      actualPhotoFallbackUrl: '/demo/saji-telur.webp',
      photoSha256: '09a42504e51747413c5fdeb1b6ec0a6e83b22c975ed7850890cc2c81ae8ee760',
      sampleSecured: false,
      legalAttestedAt: checkedAt,
      checkedAt,
      isSandbox,
    })
    prechecksCount += 1

    await recordAuditEvent(ctx, {
      entityType: 'schoolPrechecks',
      entityId: precheckId,
      eventType: 'PRECHECK_SUBMITTED',
      actorRole: 'school_pic',
      payload: { batchCode: b2Code, decision: 'PASS', pciScore: compliantPci.score },
      isSandbox,
      createdAt: checkedAt,
    })
    auditLogsCount += 1
  }

  // 6. Batch 3 (LARGE_15K with Janji-vs-Saji PCI Deviation + Zero-PII Citizen Report + Hak Jawab)
  const b3CookedAt = now - 95 * MINUTE_MS
  const b3Code = `${batchPrefix}-03-PCIDEMO`
  const b3Id = await ctx.db.insert('foodBatches', {
    batchCode: b3Code,
    kitchenId: kitchenIds.pedurungan,
    serviceDate,
    portionTier: 'LARGE_15K',
    budgetTotalIdr: BGN_BUDGET_TIERS.LARGE_15K.budgetTotalIdr,
    rawFoodBudgetIdr: BGN_BUDGET_TIERS.LARGE_15K.rawFoodBudgetIdr,
    menuName: 'Nasi Putih, Ikan Kembung Balado, Capcay Sayur, Tahu Goreng, Pepaya Potong',
    allergens: ['Ikan', 'Kedelai'],
    plannedComponents: {
      stapleCarb: 'Nasi Putih 150g',
      animalProtein: 'Ikan Kembung Balado 75g',
      plantProtein: 'Tahu Goreng 45g',
      vegetable: 'Capcay Sayur Segar 90g',
      freshFruit: 'Pepaya Potong 100g',
    },
    referencePhotoFallbackUrl: '/demo/foto-ikan.webp',
    referencePhotoSha256: '6a400b8feca953eb91c1e4d4eec73a2850835480f590158ac2cfda18294eb145',
    holdingMethod: 'AMBIENT',
    maxSafeMinutes: HOLDING_WINDOWS.AMBIENT.maxSafeMinutes,
    cookingFinishedAt: b3CookedAt,
    expiresAt: computeBatchExpiryMs(b3CookedAt, 'AMBIENT'),
    nonceUsed: '5194',
    dispatchTempC: 63.5,
    sampleBankStored: true,
    sampleBankPhotoFallbackUrl: '/demo/bank-ikan.webp',
    status: 'CLEARED_SERVED',
    recipientCount: 3,
    anomalySchoolCount: 0,
    initialSha256: digestObj({ batchCode: b3Code, cookedAt: b3CookedAt, tempC: 63.5 }),
    isSandbox,
  })
  batchesCount += 1

  await recordAuditEvent(ctx, {
    entityType: 'foodBatches',
    entityId: b3Id,
    eventType: 'BATCH_SEALED',
    actorRole: 'sppg_operator',
    payload: { batchCode: b3Code, portionTier: 'LARGE_15K', dispatchTempC: 63.5, recipients: 3 },
    isSandbox,
    createdAt: b3CookedAt,
  })
  auditLogsCount += 1

  const b3Schools = ['sch_07', 'sch_08', 'sch_09'] as const
  let b3DeviationDeliveryId: Id<'batchDeliveries'> | undefined
  for (let i = 0; i < b3Schools.length; i += 1) {
    const sKey = b3Schools[i]
    const isDeviationSample = i === 1
    const deliveryId = await ctx.db.insert('batchDeliveries', {
      batchId: b3Id,
      schoolId: schoolIds[sKey],
      serviceDate,
      qrToken: `${qrPrefix}-03-SCH0${7 + i}`,
      portionCount: 300 + i * 70,
      deliveryStatus: 'CLEARED_SERVED',
      dispatchedAt: b3CookedAt + 15 * MINUTE_MS,
      isSandbox,
    })
    deliveriesCount += 1

    if (isDeviationSample) {
      b3DeviationDeliveryId = deliveryId
    }

    if (i < 2) {
      const checkedAt = b3CookedAt + (38 + i * 6) * MINUTE_MS
      const pciBreakdown = isDeviationSample ? { ...DEVIATION_PCI_INPUT } : { ...DEFAULT_PCI_INPUT }
      const pciScore = isDeviationSample ? deviationPci.score : compliantPci.score
      const decision = isDeviationSample ? 'WARN' : 'PASS'

      const precheckId = await ctx.db.insert('schoolPrechecks', {
        deliveryId,
        batchId: b3Id,
        kitchenId: kitchenIds.pedurungan,
        schoolId: schoolIds[sKey],
        mode: 'PASSPORT',
        safetyChecks: { ...ALL_PASS_SAFETY },
        pciBreakdown,
        pciScore,
        decision,
        reportType: 'ORGANOLEPTIC',
        actualPhotoFallbackUrl: isDeviationSample
          ? '/demo/saji-ikan-deviasi.webp'
          : '/demo/saji-ikan.webp',
        photoSha256: isDeviationSample ? 'ff111f942b0b8e9f089ccd41cb6d29e034e9da7e66084f250a143d0db12a69f8' : '2bc8ccd6f359c93339c352aba280506b1079bd8a68e2584edc69f5096efc5db0',
        sampleSecured: false,
        legalAttestedAt: checkedAt,
        checkedAt,
        isSandbox,
      })
      prechecksCount += 1

      await recordAuditEvent(ctx, {
        entityType: 'schoolPrechecks',
        entityId: precheckId,
        eventType: 'PRECHECK_SUBMITTED',
        actorRole: 'school_pic',
        payload: { batchCode: b3Code, decision, pciScore },
        isSandbox,
        createdAt: checkedAt,
      })
      auditLogsCount += 1
    }
  }

  // Zero-PII public citizen report for Batch 3 deviation (strictly no name/email/phone/NIK/IP)
  await ctx.db.insert('publicReports', {
    deliveryId: b3DeviationDeliveryId,
    sppgId: kitchenIds.pedurungan,
    schoolId: schoolIds.sch_08,
    category: 'PORTION_MISMATCH',
    noteCode: 'PORTION_BELOW_REFERENCE',
    status: 'DIVERIFIKASI',
    createdAt: b3CookedAt + 55 * MINUTE_MS,
    isSandbox,
  })
  publicReportsCount += 1

  const b3ClarId = await ctx.db.insert('sppgClarifications', {
    sppgId: kitchenIds.pedurungan,
    targetBatchId: b3Id,
    responseText:
      'SPPG Pedurungan 03 mencatat kendala pasokan buah segar pagi ini untuk sebagian kloter pengiriman. Selisih komponen buah akan dikompensasi dengan porsi buah potong ganda pada pengiriman hari kerja berikutnya.',
    createdAt: b3CookedAt + 68 * MINUTE_MS,
    isSandbox,
  })
  clarificationsCount += 1

  await recordAuditEvent(ctx, {
    entityType: 'sppgClarifications',
    entityId: b3ClarId,
    eventType: 'SPPG_CLARIFIED',
    actorRole: 'sppg_operator',
    payload: { batchCode: b3Code, sppgCode: `${codePrefix}SPPG-SMG-03` },
    isSandbox,
    createdAt: b3CookedAt + 68 * MINUTE_MS,
  })
  auditLogsCount += 1

  // 7. Batch 1 (ACTIVE SEALED_SAFE Kill-Switch Simulation Batch: SPPG-01 Tembalang -> 3 Schools IN_TRANSIT)
  const b1CookedAt = now - 35 * MINUTE_MS
  const b1Code = `${batchPrefix}-01-ACTIVE`
  const b1Id = await ctx.db.insert('foodBatches', {
    batchCode: b1Code,
    kitchenId: kitchenIds.tembalang,
    serviceDate,
    portionTier: 'LARGE_15K',
    budgetTotalIdr: BGN_BUDGET_TIERS.LARGE_15K.budgetTotalIdr,
    rawFoodBudgetIdr: BGN_BUDGET_TIERS.LARGE_15K.rawFoodBudgetIdr,
    menuName: 'Nasi Putih, Ayam Bakar Kecap, Tumis Buncis Wortel, Tempe Bacem, Pisang Cavendish',
    allergens: ['Kedelai'],
    plannedComponents: {
      stapleCarb: 'Nasi Putih 150g',
      animalProtein: 'Ayam Bakar Kecap 80g',
      plantProtein: 'Tempe Bacem 45g',
      vegetable: 'Tumis Buncis Wortel 90g',
      freshFruit: 'Pisang Cavendish 1 buah',
    },
    referencePhotoFallbackUrl: '/demo/foto-ayam-kecap.webp',
    referencePhotoSha256: '92ecb361f9ec4e56647b77901e23b8ba9fcf3a58877b2c0a96f11e5e5bbd8c54',
    holdingMethod: 'AMBIENT',
    maxSafeMinutes: HOLDING_WINDOWS.AMBIENT.maxSafeMinutes,
    cookingFinishedAt: b1CookedAt,
    expiresAt: computeBatchExpiryMs(b1CookedAt, 'AMBIENT'),
    nonceUsed: '4821',
    dispatchTempC: 66.4,
    sampleBankStored: true,
    sampleBankPhotoFallbackUrl: '/demo/bank-ayam.webp',
    status: 'SEALED_SAFE',
    recipientCount: 3,
    anomalySchoolCount: 0,
    initialSha256: digestObj({ batchCode: b1Code, cookedAt: b1CookedAt, tempC: 66.4 }),
    isSandbox,
  })
  batchesCount += 1

  const b1Schools = ['sch_01', 'sch_02', 'sch_03'] as const
  const b1Portions = [120, 360, 540] as const
  for (let i = 0; i < b1Schools.length; i += 1) {
    await ctx.db.insert('batchDeliveries', {
      batchId: b1Id,
      schoolId: schoolIds[b1Schools[i]],
      serviceDate,
      qrToken: `${qrPrefix}-01-SCH0${i + 1}`,
      portionCount: b1Portions[i],
      deliveryStatus: 'IN_TRANSIT',
      dispatchedAt: b1CookedAt + 12 * MINUTE_MS,
      isSandbox,
    })
    deliveriesCount += 1
  }

  await recordAuditEvent(ctx, {
    entityType: 'foodBatches',
    entityId: b1Id,
    eventType: 'BATCH_SEALED',
    actorRole: 'sppg_operator',
    payload: {
      batchCode: b1Code,
      portionTier: 'LARGE_15K',
      dispatchTempC: 66.4,
      recipients: 3,
      killSwitchReady: true,
    },
    isSandbox,
    createdAt: b1CookedAt,
  })
  auditLogsCount += 1

  return {
    kitchens: SEMARANG_KITCHENS.length,
    schools: SEMARANG_SCHOOLS.length,
    users: usersCount,
    batches: batchesCount,
    deliveries: deliveriesCount,
    prechecks: prechecksCount,
    recallEvents: recallEventsCount,
    publicReports: publicReportsCount,
    clarifications: clarificationsCount,
    auditLogs: auditLogsCount,
  }
}

/**
 * Upgrades any legacy unsalted demo hashes (`*.curvis.sim`) created prior to
 * PBKDF2-SHA256 hardening so seeded demo accounts work seamlessly across dev environments.
 */
export async function upgradeLegacyDemoPasswords(
  ctx: MutationCtx,
  isSandbox: boolean,
): Promise<number> {
  const emailPrefix = isSandbox ? 'sandbox-' : ''
  const expectedSecrets: Record<string, string> = {
    [`${emailPrefix}auditor@curvis.sim`]: 'curvis-auditor-demo-2026',
  }
  for (let i = 0; i < SEMARANG_KITCHENS.length; i += 1) {
    expectedSecrets[`${emailPrefix}sppg0${i + 1}@curvis.sim`] = `curvis-sppg0${i + 1}-demo`
  }
  for (const def of SEMARANG_SCHOOLS) {
    expectedSecrets[`${emailPrefix}pic-${def.key.replace('_', '')}@curvis.sim`] = def.picPin
  }

  let upgraded = 0
  for await (const user of ctx.db
    .query('users')
    .withIndex('by_sandbox', (q) => q.eq('isSandbox', isSandbox))) {
    const secret = expectedSecrets[user.email]
    if (secret && !user.passwordHash.startsWith('pbkdf2-sha256$')) {
      await ctx.db.patch(user._id, {
        passwordHash: await hashPassword(secret),
      })
      upgraded += 1
    }
  }

  // Strip legacy parenthetical simulation suffixes from existing dev display names.
  for await (const kitchen of ctx.db
    .query('sppgKitchens')
    .withIndex('by_sandbox_status', (q) => q.eq('isSandbox', isSandbox))) {
    const cleanName = kitchen.name
      .replace(' (Data Simulasi)', '')
      .replace(' (Sandbox Simulasi)', '')
    if (cleanName !== kitchen.name) {
      await ctx.db.patch(kitchen._id, { name: cleanName })
    }
  }

  for await (const school of ctx.db
    .query('schools')
    .withIndex('by_sandbox', (q) => q.eq('isSandbox', isSandbox))) {
    const cleanName = school.name.replace(' (Simulasi)', '').replace(' (Sandbox)', '')
    if (cleanName !== school.name) {
      await ctx.db.patch(school._id, { name: cleanName })
    }
  }

  return upgraded
}
