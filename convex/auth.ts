import { ConvexError, v } from 'convex/values'
import { HOUR, RateLimiter } from '@convex-dev/rate-limiter'
import type { Doc } from './_generated/dataModel'
import { action, internalMutation, mutation, query, type MutationCtx, type QueryCtx } from './_generated/server'
import { components, internal } from './_generated/api'
import { resolveAuth } from './lib/guards'
import {
  SESSION_TTL_MS,
  generateSessionToken,
  hashPassword,
  hashToken,
  isModernPasswordHash,
  verifyPassword,
} from './lib/tokens'

const userRoleValidator = v.union(
  v.literal('sppg_operator'),
  v.literal('school_pic'),
  v.literal('regulator_auditor'),
)

const safeUserValidator = v.object({
  userId: v.id('users'),
  email: v.string(),
  role: userRoleValidator,
  entityCode: v.string(),
  kitchenId: v.optional(v.id('sppgKitchens')),
  kitchenName: v.optional(v.string()),
  schoolId: v.optional(v.id('schools')),
  schoolName: v.optional(v.string()),
  isSandbox: v.boolean(),
})

const authSessionValidator = v.object({
  sessionToken: v.string(),
  expiresAt: v.number(),
  user: safeUserValidator,
})

async function buildSafeUser(ctx: QueryCtx | MutationCtx, user: Doc<'users'>) {
  let kitchenName: string | undefined
  let schoolName: string | undefined

  if (user.kitchenId) {
    const kitchen = await ctx.db.get(user.kitchenId)
    kitchenName = kitchen?.name
  }
  if (user.schoolId) {
    const school = await ctx.db.get(user.schoolId)
    schoolName = school?.name
  }

  return {
    userId: user._id,
    email: user.email,
    role: user.role,
    entityCode: user.entityCode,
    kitchenId: user.kitchenId,
    kitchenName,
    schoolId: user.schoolId,
    schoolName,
    isSandbox: user.isSandbox,
  }
}

async function issueSession(ctx: MutationCtx, user: Doc<'users'>) {
  const now = Date.now()
  const sessionToken = generateSessionToken()
  const expiresAt = now + SESSION_TTL_MS

  await ctx.db.insert('sessions', {
    userId: user._id,
    tokenHash: hashToken(sessionToken),
    expiresAt,
    createdAt: now,
  })

  return {
    sessionToken,
    expiresAt,
    user: await buildSafeUser(ctx, user),
  }
}

const authLimiter = new RateLimiter(components.rateLimiter, {
  emailLogin: { kind: 'token bucket', rate: 10, period: HOUR, capacity: 10 },
  schoolPin: { kind: 'token bucket', rate: 5, period: HOUR, capacity: 5 },
})

export const consumeEmailLoginAttempt = internalMutation({
  args: { emailKey: v.string() },
  returns: v.boolean(),
  handler: async (ctx, args) =>
    (await authLimiter.limit(ctx, 'emailLogin', { key: args.emailKey })).ok,
})

const loginInternalResultValidator = v.union(
  v.object({
    ok: v.literal(true),
    session: authSessionValidator,
  }),
  v.object({
    ok: v.literal(false),
    code: v.string(),
    status: v.number(),
    message: v.string(),
  }),
)

/**
 * Multi-role email + password login for `sppg_operator` and `regulator_auditor`
 * with server-side rate limiting.
 */
export const login = action({
  args: {
    email: v.string(),
    password: v.string(),
    expectedRole: v.optional(userRoleValidator),
  },
  returns: authSessionValidator,
  handler: async (
    ctx,
    args,
  ): Promise<{ sessionToken: string; expiresAt: number; user: Awaited<ReturnType<typeof buildSafeUser>> }> => {
    const emailKey = args.email.trim().toLowerCase()
    const allowed: boolean = await ctx.runMutation(internal.auth.consumeEmailLoginAttempt, {
      emailKey,
    })
    if (!allowed) {
      throw new ConvexError({
        code: 'RATE_LIMITED',
        status: 429,
        message: 'Terlalu banyak percobaan masuk. Silakan coba lagi nanti.',
      })
    }
    const result:
      | { ok: true; session: { sessionToken: string; expiresAt: number; user: Awaited<ReturnType<typeof buildSafeUser>> } }
      | { ok: false; code: string; status: number; message: string } = await ctx.runMutation(
      internal.auth.loginInternal,
      args,
    )
    if (!result.ok) {
      throw new ConvexError({
        code: result.code,
        status: result.status,
        message: result.message,
      })
    }
    return result.session
  },
})

export const loginInternal = internalMutation({
  args: {
    email: v.string(),
    password: v.string(),
    expectedRole: v.optional(userRoleValidator),
  },
  returns: loginInternalResultValidator,
  handler: async (ctx, args) => {
    const normalizedEmail = args.email.trim().toLowerCase()
    const user = await ctx.db
      .query('users')
      .withIndex('by_email', (q) => q.eq('email', normalizedEmail))
      .unique()

    if (!user || !(await verifyPassword(args.password, user.passwordHash))) {
      return {
        ok: false as const,
        code: 'INVALID_CREDENTIALS',
        status: 401,
        message: 'Email atau kata sandi tidak valid.',
      }
    }

    if (user.status === 'suspended') {
      return {
        ok: false as const,
        code: 'ACCOUNT_SUSPENDED',
        status: 403,
        message: 'Akun ini sedang ditangguhkan oleh regulator.',
      }
    }

    if (args.expectedRole && user.role !== args.expectedRole) {
      return {
        ok: false as const,
        code: 'FORBIDDEN',
        status: 403,
        message: 'Akun ini tidak cocok dengan tab peran yang dipilih.',
      }
    }

    if (!isModernPasswordHash(user.passwordHash)) {
      await ctx.db.patch(user._id, {
        passwordHash: await hashPassword(args.password),
      })
    }

    return {
      ok: true as const,
      session: await issueSession(ctx, user),
    }
  },
})

/**
 * Lightweight school_pic login bound to a school (NPSN) + hashed PIN (Issue #11 & #13).
 */
export const consumeSchoolLoginAttempt = internalMutation({
  args: { schoolId: v.id('schools') },
  returns: v.boolean(),
  handler: async (ctx, args) => (await authLimiter.limit(ctx, 'schoolPin', { key: args.schoolId })).ok,
})

export const loginSchoolPic = action({
  args: { schoolId: v.id('schools'), pin: v.string() },
  returns: authSessionValidator,
  handler: async (ctx, args): Promise<{ sessionToken: string; expiresAt: number; user: Awaited<ReturnType<typeof buildSafeUser>> }> => {
    const allowed: boolean = await ctx.runMutation(internal.auth.consumeSchoolLoginAttempt, { schoolId: args.schoolId })
    if (!allowed) throw new ConvexError({ code: 'RATE_LIMITED', status: 429, message: 'Terlalu banyak percobaan. Silakan coba lagi nanti.' })
    const session: { sessionToken: string; expiresAt: number; user: Awaited<ReturnType<typeof buildSafeUser>> } | null = await ctx.runMutation(internal.auth.loginSchoolPicInternal, args)
    if (!session) throw new ConvexError({ code: 'INVALID_CREDENTIALS', status: 401, message: 'PIN PIC Sekolah tidak cocok untuk sekolah yang dipilih.' })
    return session
  },
})

export const loginSchoolPicInternal = internalMutation({
  args: {
    schoolId: v.id('schools'),
    pin: v.string(),
  },
  returns: v.union(authSessionValidator, v.null()),
  handler: async (ctx, args) => {
    const cleanedPin = args.pin.trim()
    const identities = await ctx.db
      .query('reporterIdentities')
      .withIndex('by_school', (q) => q.eq('schoolId', args.schoolId))
      .take(10)

    let matchedUser: Doc<'users'> | null = null
    for (const identity of identities) {
      const candidate = await ctx.db.get(identity.userId)
      if (!candidate || candidate.role !== 'school_pic' || candidate.schoolId !== args.schoolId) {
        continue
      }
      if (await verifyPassword(cleanedPin, candidate.passwordHash)) {
        matchedUser = candidate
        break
      }
    }

    if (!matchedUser || matchedUser.status === 'suspended') return null

    if (!isModernPasswordHash(matchedUser.passwordHash)) {
      await ctx.db.patch(matchedUser._id, {
        passwordHash: await hashPassword(cleanedPin),
      })
    }

    return await issueSession(ctx, matchedUser)
  },
})

/**
 * Instant role switcher strictly scoped to `isSandbox === true` accounts (CLI/internal only).
 * Never issues sessions for `isSandbox === false` accounts.
 */
export const switchSandboxRole = internalMutation({
  args: {
    role: userRoleValidator,
    kitchenId: v.optional(v.id('sppgKitchens')),
    schoolId: v.optional(v.id('schools')),
  },
  returns: authSessionValidator,
  handler: async (ctx, args) => {
    const candidates = await ctx.db
      .query('users')
      .withIndex('by_role_sandbox', (q) =>
        q.eq('role', args.role).eq('isSandbox', true),
      )
      .take(30)

    const target = candidates.find((u) => {
      if (u.status !== 'active') return false
      if (args.role === 'sppg_operator' && args.kitchenId) {
        return u.kitchenId === args.kitchenId
      }
      if (args.role === 'school_pic' && args.schoolId) {
        return u.schoolId === args.schoolId
      }
      return true
    })

    if (!target) {
      throw new ConvexError({
        code: 'NOT_FOUND',
        status: 404,
        message:
          'Akun demo Sandbox tidak ditemukan. Jalankan Reset Sandbox terlebih dahulu.',
      })
    }

    return await issueSession(ctx, target)
  },
})

export const logout = mutation({
  args: {
    sessionToken: v.string(),
  },
  returns: v.object({ revoked: v.boolean() }),
  handler: async (ctx, args) => {
    if (!args.sessionToken) return { revoked: false }
    const session = await ctx.db
      .query('sessions')
      .withIndex('by_token_hash', (q) => q.eq('tokenHash', hashToken(args.sessionToken)))
      .unique()

    if (!session) return { revoked: false }
    await ctx.db.delete(session._id)
    return { revoked: true }
  },
})

/**
 * Resolves the active session profile without exposing passwordHash or reporterIdentities.
 */
export const currentUser = query({
  args: {
    sessionToken: v.optional(v.string()),
  },
  returns: v.union(safeUserValidator, v.null()),
  handler: async (ctx, args) => {
    const user = await resolveAuth(ctx, args.sessionToken)
    if (!user) return null
    return await buildSafeUser(ctx, user)
  },
})

/**
 * Public Zero-PII school directory for the School PIC login selector.
 */
export const listLoginSchools = query({
  args: {
    isSandbox: v.boolean(),
    npsn: v.optional(v.string()),
  },
  returns: v.array(
    v.object({
      _id: v.id('schools'),
      npsn: v.string(),
      name: v.string(),
      district: v.string(),
      educationTier: v.union(v.literal('SMALL_13K'), v.literal('LARGE_15K')),
    }),
  ),
  handler: async (ctx, args) => {
    const npsn = args.npsn?.trim()
    const schools = npsn ? (await ctx.db
      .query('schools')
      .withIndex('by_npsn', (q) => q.eq('npsn', npsn))
      .take(10)).filter((school) => school.isSandbox === args.isSandbox) : await ctx.db
      .query('schools')
      .withIndex('by_sandbox', (q) => q.eq('isSandbox', args.isSandbox))
      .take(50)

    return schools.map((s) => ({
      _id: s._id,
      npsn: s.npsn,
      name: s.name,
      district: s.district,
      educationTier: s.educationTier,
    }))
  },
})

const SESSION_PURGE_BATCH_LIMIT = 200

export const purgeExpiredSessions = internalMutation({
  args: {},
  returns: v.number(),
  handler: async (ctx): Promise<number> => {
    const now = Date.now()
    const expired = await ctx.db
      .query('sessions')
      .withIndex('by_expires_at', (q) => q.lt('expiresAt', now))
      .take(SESSION_PURGE_BATCH_LIMIT)
    for (const session of expired) {
      await ctx.db.delete(session._id)
    }
    if (expired.length === SESSION_PURGE_BATCH_LIMIT) {
      await ctx.scheduler.runAfter(0, internal.auth.purgeExpiredSessions, {})
    }
    return expired.length
  },
})
