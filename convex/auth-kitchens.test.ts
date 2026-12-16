/// <reference types="vite/client" />
import { convexTest } from 'convex-test'
import rateLimiterTest from '@convex-dev/rate-limiter/test'
import { ConvexError, type Value } from 'convex/values'
import { describe, expect, it, vi } from 'vitest'
import { api, internal } from './_generated/api'
import schema from './schema'
import { verifyAuditChain } from '../src/lib/hashChain'

const modules = import.meta.glob(['./**/*.ts', '!./**/*.test.ts'])

async function expectConvexErrorCode(
  promise: Promise<unknown>,
  expectedCode: string,
  expectedStatus?: number,
) {
  try {
    await promise
    expect.unreachable(`Expected ConvexError(${expectedCode})`)
  } catch (err) {
    expect(err).toBeInstanceOf(ConvexError)
    const rawData = (err as ConvexError<Value>).data
    const data = (
      typeof rawData === 'string' ? JSON.parse(rawData) : rawData
    ) as { code: string; status?: number; message: string }
    expect(data.code).toBe(expectedCode)
    if (expectedStatus !== undefined) {
      expect(data.status).toBe(expectedStatus)
    }
  }
}

describe('S1-E3 Multi-Role Auth, RBAC Enforcement & Binary SLHS Gate (Issues #11-#12)', () => {
  it('limits repeated school PIN guesses even when login fails', async () => {
    const t = convexTest(schema, modules)
    rateLimiterTest.register(t)
    await t.mutation(internal.seed.seedProduction, {})
    const schools = await t.query(api.auth.listLoginSchools, { isSandbox: false })
    const school = schools.find((s) => s.npsn === '90330101')!
    for (let i = 0; i < 5; i++) {
      await expectConvexErrorCode(t.action(api.auth.loginSchoolPic, { schoolId: school._id, pin: '000000' }), 'INVALID_CREDENTIALS', 401)
    }
    await expectConvexErrorCode(t.action(api.auth.loginSchoolPic, { schoolId: school._id, pin: '202601' }), 'RATE_LIMITED', 429)
  })

  it('finds a school beyond the initial list by NPSN without crossing partitions', async () => {
    const t = convexTest(schema, modules)
    rateLimiterTest.register(t)
    await t.mutation(internal.seed.seedProduction, {})
    await t.run(async (ctx) => {
      const school = (await ctx.db.query('schools').first())!
      for (let i = 0; i < 51; i++) {
        const { _id, _creationTime, ...data } = school
        void _id
        void _creationTime
        await ctx.db.insert('schools', { ...data, npsn: `extra-${i}` })
      }
    })
    const results = await t.query(api.auth.listLoginSchools, { isSandbox: false, npsn: 'extra-50' })
    expect(results).toHaveLength(1)
    expect(results[0].npsn).toBe('extra-50')
    expect(await t.query(api.auth.listLoginSchools, { isSandbox: true, npsn: 'extra-50' })).toHaveLength(0)
  })

  it('authenticates all 3 operational roles with PBKDF2 hashes, keeps public queries unauthenticated, and isolates sandbox role switch', async () => {
    const t = convexTest(schema, modules)
    rateLimiterTest.register(t)
    await t.mutation(internal.seed.seedAll, {})

    // Public endpoints work without any auth token
    const publicKitchens = await t.query(api.kitchens.listKitchens, { isSandbox: false })
    expect(publicKitchens).toHaveLength(6)
    const publicSchools = await t.query(api.auth.listLoginSchools, { isSandbox: false })
    expect(publicSchools).toHaveLength(18)

    // 1. sppg_operator email + password login
    const sppgSession = await t.action(api.auth.login, {
      email: 'sppg01@curvis.sim',
      password: 'curvis-sppg01-demo',
      expectedRole: 'sppg_operator',
    })
    expect(sppgSession.user.role).toBe('sppg_operator')
    expect(sppgSession.user.isSandbox).toBe(false)
    expect(sppgSession.user.kitchenId).toBeDefined()
    expect('passwordHash' in sppgSession.user).toBe(false)

    // Mismatched role tab rejected with 403 FORBIDDEN
    await expectConvexErrorCode(
      t.action(api.auth.login, {
        email: 'sppg01@curvis.sim',
        password: 'curvis-sppg01-demo',
        expectedRole: 'regulator_auditor',
      }),
      'FORBIDDEN',
      403,
    )

    // Wrong password rejected with 401 INVALID_CREDENTIALS
    await expectConvexErrorCode(
      t.action(api.auth.login, {
        email: 'sppg01@curvis.sim',
        password: 'wrong-password',
      }),
      'INVALID_CREDENTIALS',
      401,
    )

    // 2. school_pic login with school selector + hashed PIN
    const firstSchool = publicSchools.find((s) => s.npsn === '90330101')!
    const picSession = await t.action(api.auth.loginSchoolPic, {
      schoolId: firstSchool._id,
      pin: '202601',
    })
    expect(picSession.user.role).toBe('school_pic')
    expect(picSession.user.schoolId).toBe(firstSchool._id)

    await expectConvexErrorCode(
      t.action(api.auth.loginSchoolPic, {
        schoolId: firstSchool._id,
        pin: '999999',
      }),
      'INVALID_CREDENTIALS',
      401,
    )

    // 3. regulator_auditor login + logout revokes session
    const regSession = await t.action(api.auth.login, {
      email: 'auditor@curvis.sim',
      password: 'curvis-auditor-demo-2026',
      expectedRole: 'regulator_auditor',
    })
    expect(regSession.user.role).toBe('regulator_auditor')

    const resolved = await t.query(api.auth.currentUser, {
      sessionToken: regSession.sessionToken,
    })
    expect(resolved?.entityCode).toBe('REG-SMG-01')

    const logoutRes = await t.mutation(api.auth.logout, {
      sessionToken: regSession.sessionToken,
    })
    expect(logoutRes.revoked).toBe(true)

    const afterLogout = await t.query(api.auth.currentUser, {
      sessionToken: regSession.sessionToken,
    })
    expect(afterLogout).toBeNull()

    // 4. Sandbox role switcher strictly stays within isSandbox === true
    const sbxReg = await t.mutation(internal.auth.switchSandboxRole, {
      role: 'regulator_auditor',
    })
    expect(sbxReg.user.isSandbox).toBe(true)
    expect(sbxReg.user.role).toBe('regulator_auditor')
  })

  it('enforces server-side RBAC, kitchen ownership, partition isolation, and HTTP 403 SLHS hard-lock with SHA-256 audit logging', async () => {
    const t = convexTest(schema, modules)
    rateLimiterTest.register(t)
    await t.mutation(internal.seed.seedAll, {})

    const kitchens = await t.query(api.kitchens.listKitchens, { isSandbox: false })
    const tembalang = kitchens.find((k) => k.kitchenCode === 'SPPG-SMG-01')!
    const banyumanik = kitchens.find((k) => k.kitchenCode === 'SPPG-SMG-02')!
    const gunungpati = kitchens.find((k) => k.kitchenCode === 'SPPG-SMG-05')!
    const ungaran = kitchens.find((k) => k.kitchenCode === 'SPPG-KSMG-06')!

    const regSession = await t.action(api.auth.login, {
      email: 'auditor@curvis.sim',
      password: 'curvis-auditor-demo-2026',
    })
    const sppg1Session = await t.action(api.auth.login, {
      email: 'sppg01@curvis.sim',
      password: 'curvis-sppg01-demo',
    })
    const sppg5Session = await t.action(api.auth.login, {
      email: 'sppg05@curvis.sim',
      password: 'curvis-sppg05-demo',
    })
    const sppg6Session = await t.action(api.auth.login, {
      email: 'sppg06@curvis.sim',
      password: 'curvis-sppg06-demo',
    })

    // Cross-role attack: sppg_operator cannot mutate SLHS status (403 FORBIDDEN)
    await expectConvexErrorCode(
      t.mutation(api.kitchens.updateSlhsStatus, {
        sessionToken: sppg1Session.sessionToken,
        kitchenId: tembalang._id,
        slhsStatus: 'SUSPENDED',
        reason: 'Percobaan ubah status lintas peran oleh operator',
      }),
      'FORBIDDEN',
      403,
    )

    // Unauthenticated call rejected with 401 AUTH_REQUIRED
    await expectConvexErrorCode(
      t.mutation(api.kitchens.updateSlhsStatus, {
        sessionToken: 'invalid-token',
        kitchenId: tembalang._id,
        slhsStatus: 'SUSPENDED',
        reason: 'Percobaan tanpa sesi valid',
      }),
      'AUTH_REQUIRED',
      401,
    )

    // Cross-partition attack: Sandbox regulator cannot mutate production kitchen (403 FORBIDDEN)
    const sbxRegSession = await t.mutation(internal.auth.switchSandboxRole, {
      role: 'regulator_auditor',
    })
    await expectConvexErrorCode(
      t.mutation(api.kitchens.updateSlhsStatus, {
        sessionToken: sbxRegSession.sessionToken,
        kitchenId: tembalang._id,
        slhsStatus: 'SUSPENDED',
        reason: 'Percobaan lintas partisi sandbox ke produksi',
      }),
      'FORBIDDEN',
      403,
    )

    // Cross-kitchen ownership attack: SPPG-01 operator cannot check gate for SPPG-02 (403 FORBIDDEN)
    await expectConvexErrorCode(
      t.mutation(api.kitchens.checkBatchCreationGate, {
        sessionToken: sppg1Session.sessionToken,
        kitchenId: banyumanik._id,
      }),
      'FORBIDDEN',
      403,
    )

    // Baseline F1 Binary SLHS Gate: VALID passes, SUSPENDED & EXPIRED fail with HTTP 403 SLHS_NOT_VALID
    const allowed = await t.mutation(api.kitchens.checkBatchCreationGate, {
      sessionToken: sppg1Session.sessionToken,
      kitchenId: tembalang._id,
    })
    expect(allowed.allowed).toBe(true)

    await expectConvexErrorCode(
      t.mutation(api.kitchens.checkBatchCreationGate, {
        sessionToken: sppg5Session.sessionToken,
        kitchenId: gunungpati._id,
      }),
      'SLHS_NOT_VALID',
      403,
    )

    await expectConvexErrorCode(
      t.mutation(api.kitchens.checkBatchCreationGate, {
        sessionToken: sppg6Session.sessionToken,
        kitchenId: ungaran._id,
      }),
      'SLHS_NOT_VALID',
      403,
    )

    // Regulator suspends SPPG-01 & updates IKL -> immediately hard-locks SPPG-01 and logs SHA-256 audit
    const suspendReason =
      'Inspeksi mendadak menemukan kegagalan penahan suhu panas >60°C di ruang pengemasan.'
    const updateRes = await t.mutation(api.kitchens.updateSlhsStatus, {
      sessionToken: regSession.sessionToken,
      kitchenId: tembalang._id,
      slhsStatus: 'SUSPENDED',
      iklChecklist: {
        kitchenHygiene: true,
        rawCookedSeparation: true,
        tempControlReady: false,
        cleanWaterVerified: true,
        handlerCertified: true,
      },
      reason: suspendReason,
    })
    expect(updateRes.slhsStatus).toBe('SUSPENDED')

    // SPPG-01 batch gate is now hard-blocked with 403 SLHS_NOT_VALID
    await expectConvexErrorCode(
      t.mutation(api.kitchens.checkBatchCreationGate, {
        sessionToken: sppg1Session.sessionToken,
        kitchenId: tembalang._id,
      }),
      'SLHS_NOT_VALID',
      403,
    )

    // Live operator gate query and public detail query immediately reflect SUSPENDED + reason + IKL 4/5
    const myGate = await t.query(api.kitchens.getMyKitchenGateStatus, {
      sessionToken: sppg1Session.sessionToken,
    })
    expect(myGate.kitchen.slhsStatus).toBe('SUSPENDED')
    expect(myGate.kitchen.iklScore).toBe(4)
    expect(myGate.kitchen.latestSlhsReason).toBe(suspendReason)

    const publicDetail = await t.query(api.kitchens.getKitchenDetail, {
      kitchenId: tembalang._id,
    })
    expect(publicDetail?.kitchen.slhsStatus).toBe('SUSPENDED')
    expect(publicDetail?.slhsAuditHistory).toEqual([])

    const regulatorDetail = await t.query(api.kitchens.getKitchenDetail, {
      kitchenId: tembalang._id,
      sessionToken: regSession.sessionToken,
    })
    expect(regulatorDetail?.slhsAuditHistory[0]?.reason).toBe(suspendReason)

    // Unauthenticated callers cannot read sandbox kitchen details by ID
    const sandboxKitchens = await t.query(api.kitchens.listKitchens, { isSandbox: true })
    expect(sandboxKitchens.length).toBeGreaterThan(0)
    const blockedSandboxDetail = await t.query(api.kitchens.getKitchenDetail, {
      kitchenId: sandboxKitchens[0]!._id,
    })
    expect(blockedSandboxDetail).toBeNull()

    // Even if status is set to VALID, an expired slhsExpiresAt timestamp STILL blocks with 403 SLHS_NOT_VALID
    await t.mutation(api.kitchens.updateSlhsStatus, {
      sessionToken: regSession.sessionToken,
      kitchenId: tembalang._id,
      slhsStatus: 'VALID',
      slhsExpiresAt: Date.now() - 60_000,
      reason: 'Uji tepi: status VALID tetapi tanggal kedaluwarsa sudah lewat.',
    })

    await expectConvexErrorCode(
      t.mutation(api.kitchens.checkBatchCreationGate, {
        sessionToken: sppg1Session.sessionToken,
        kitchenId: tembalang._id,
      }),
      'SLHS_NOT_VALID',
      403,
    )

    // Entire SHA-256 hash-chain remains unbroken after multiple SLHS_UPDATED mutations
    await t.run(async (ctx) => {
      const logs = await ctx.db
        .query('auditLogs')
        .withIndex('by_sandbox_created', (q) => q.eq('isSandbox', false))
        .order('asc')
        .collect()
      const check = verifyAuditChain(
        logs.map((row) => ({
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
      expect(check).toEqual({
        valid: true,
        checkedCount: logs.length,
        brokenIndex: null,
        reason: null,
      })
    })
  })

  it('treats VALID kitchens past slhsExpiresAt as EXPIRED in listKitchens and purges expired sessions', async () => {
    const t = convexTest(schema, modules)
    rateLimiterTest.register(t)
    await t.mutation(internal.seed.seedProduction, {})

    const kitchens = await t.query(api.kitchens.listKitchens, { isSandbox: false })
    const sppg01 = kitchens.find((k) => k.kitchenCode === 'SPPG-SMG-01')!
    await t.run(async (ctx) => {
      await ctx.db.patch(sppg01._id, {
        slhsStatus: 'VALID',
        slhsExpiresAt: Date.now() - 60_000,
      })
    })

    const validOnly = await t.query(api.kitchens.listKitchens, {
      isSandbox: false,
      slhsStatus: 'VALID',
    })
    expect(validOnly.some((k) => k._id === sppg01._id)).toBe(false)

    const expiredOnly = await t.query(api.kitchens.listKitchens, {
      isSandbox: false,
      slhsStatus: 'EXPIRED',
    })
    const expiredMatch = expiredOnly.find((k) => k._id === sppg01._id)
    expect(expiredMatch).toBeDefined()
    expect(expiredMatch!.slhsStatus).toBe('EXPIRED')

    // Expired sessions are purged while active sessions survive
    const session = await t.action(api.auth.login, {
      email: 'sppg01@curvis.sim',
      password: 'curvis-sppg01-demo',
    })
    await t.run(async (ctx) => {
      await ctx.db.insert('sessions', {
        userId: session.user.userId,
        tokenHash: 'expired-token-hash-test',
        expiresAt: Date.now() - 10_000,
        createdAt: Date.now() - 20_000,
      })
    })
    const purged = await t.mutation(internal.auth.purgeExpiredSessions, {})
    expect(purged).toBe(1)

    const me = await t.query(api.auth.currentUser, { sessionToken: session.sessionToken })
    expect(me?.userId).toBe(session.user.userId)
  })

  it('returns EXPIRED effective SLHS in getKitchenDetail and getMyKitchenGateStatus when VALID kitchen is past slhsExpiresAt', async () => {
    const t = convexTest(schema, modules)
    rateLimiterTest.register(t)
    await t.mutation(internal.seed.seedProduction, {})

    const kitchens = await t.query(api.kitchens.listKitchens, { isSandbox: false })
    const sppg01 = kitchens.find((k) => k.kitchenCode === 'SPPG-SMG-01')!
    const sppg02 = kitchens.find((k) => k.kitchenCode === 'SPPG-SMG-02')!

    const sppg1Session = await t.action(api.auth.login, {
      email: 'sppg01@curvis.sim',
      password: 'curvis-sppg01-demo',
      expectedRole: 'sppg_operator',
    })

    // Baseline before expiry: both detail and operator gate report VALID
    const beforeDetail = await t.query(api.kitchens.getKitchenDetail, {
      kitchenId: sppg01._id,
    })
    expect(beforeDetail?.kitchen.slhsStatus).toBe('VALID')
    const beforeGate = await t.query(api.kitchens.getMyKitchenGateStatus, {
      sessionToken: sppg1Session.sessionToken,
    })
    expect(beforeGate.kitchen.slhsStatus).toBe('VALID')

    // Patch raw status to VALID with a past slhsExpiresAt timestamp
    const expiredAt = Date.now() - 60_000
    await t.run(async (ctx) => {
      await ctx.db.patch(sppg01._id, {
        slhsStatus: 'VALID',
        slhsExpiresAt: expiredAt,
      })
    })

    // Both queries must compute effective SLHS as EXPIRED, matching server-side batch gate block
    const afterDetail = await t.query(api.kitchens.getKitchenDetail, {
      kitchenId: sppg01._id,
    })
    expect(afterDetail?.kitchen.slhsStatus).toBe('EXPIRED')
    expect(afterDetail?.kitchen.slhsExpiresAt).toBe(expiredAt)

    const afterGate = await t.query(api.kitchens.getMyKitchenGateStatus, {
      sessionToken: sppg1Session.sessionToken,
    })
    expect(afterGate.kitchen.slhsStatus).toBe('EXPIRED')
    expect(afterGate.kitchen.slhsExpiresAt).toBe(expiredAt)

    await expectConvexErrorCode(
      t.mutation(api.kitchens.checkBatchCreationGate, {
        sessionToken: sppg1Session.sessionToken,
        kitchenId: sppg01._id,
      }),
      'SLHS_NOT_VALID',
      403,
    )

    // Non-expired VALID kitchen remains VALID
    const unaffectedDetail = await t.query(api.kitchens.getKitchenDetail, {
      kitchenId: sppg02._id,
    })
    expect(unaffectedDetail?.kitchen.slhsStatus).toBe('VALID')
  })

  it('drains a backlog of >200 expired sessions via self-rescheduling while preserving active sessions', async () => {
    const t = convexTest(schema, modules)
    rateLimiterTest.register(t)
    await t.mutation(internal.seed.seedProduction, {})

    const activeSession = await t.action(api.auth.login, {
      email: 'sppg01@curvis.sim',
      password: 'curvis-sppg01-demo',
      expectedRole: 'sppg_operator',
    })

    const now = Date.now()
    const expiredCount = 210
    await t.run(async (ctx) => {
      for (let i = 0; i < expiredCount; i++) {
        await ctx.db.insert('sessions', {
          userId: activeSession.user.userId,
          tokenHash: `expired-backlog-hash-${i}`,
          expiresAt: now - 10_000 - i,
          createdAt: now - 20_000 - i,
        })
      }
    })

    vi.useFakeTimers()
    try {
      const firstBatchPurged = await t.mutation(internal.auth.purgeExpiredSessions, {})
      expect(firstBatchPurged).toBe(200)

      // Before scheduled continuation runs, 10 expired + 1 active session remain
      const remainingBeforeDrain = await t.run(async (ctx) => {
        return await ctx.db.query('sessions').collect()
      })
      expect(remainingBeforeDrain).toHaveLength(11)

      // Scheduled continuation drains the remaining expired backlog completely
      await t.finishAllScheduledFunctions(vi.runAllTimers)
    } finally {
      vi.useRealTimers()
    }

    const remainingAfterDrain = await t.run(async (ctx) => {
      return await ctx.db.query('sessions').collect()
    })
    expect(remainingAfterDrain).toHaveLength(1)
    expect(remainingAfterDrain[0].expiresAt).toBeGreaterThan(Date.now())

    const me = await t.query(api.auth.currentUser, {
      sessionToken: activeSession.sessionToken,
    })
    expect(me?.userId).toBe(activeSession.user.userId)
  })
})
