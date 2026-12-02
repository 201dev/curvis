import { ConvexError } from 'convex/values'
import type { Doc, Id } from '../_generated/dataModel'
import type { MutationCtx, QueryCtx } from '../_generated/server'
import { hashToken } from './tokens'

export type AuthCtx = QueryCtx | MutationCtx
export type AuthedUser = Doc<'users'>
export type UserRole = AuthedUser['role']

const SESSION_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/

function fail(code: string, message: string, status: number): never {
  throw new ConvexError({ code, message, status })
}

export async function resolveAuth(
  ctx: AuthCtx,
  sessionToken: string | undefined,
): Promise<AuthedUser | null> {
  if (!sessionToken || !SESSION_TOKEN_PATTERN.test(sessionToken)) return null

  const tokenHash = hashToken(sessionToken)
  const session = await ctx.db
    .query('sessions')
    .withIndex('by_token_hash', (q) => q.eq('tokenHash', tokenHash))
    .unique()

  if (!session || session.expiresAt <= Date.now()) return null
  const user = await ctx.db.get(session.userId)
  if (!user || user.status === 'suspended') return null
  return user
}

export async function requireAuth(
  ctx: AuthCtx,
  sessionToken: string | undefined,
): Promise<AuthedUser> {
  if (!sessionToken || !SESSION_TOKEN_PATTERN.test(sessionToken)) {
    fail('AUTH_REQUIRED', 'Sesi tidak tersedia. Silakan masuk terlebih dahulu.', 401)
  }

  const tokenHash = hashToken(sessionToken)
  const session = await ctx.db
    .query('sessions')
    .withIndex('by_token_hash', (q) => q.eq('tokenHash', tokenHash))
    .unique()

  if (!session) fail('AUTH_REQUIRED', 'Sesi tidak ditemukan.', 401)
  if (session.expiresAt <= Date.now()) {
    fail('SESSION_EXPIRED', 'Sesi telah berakhir. Silakan masuk kembali.', 401)
  }

  const user = await ctx.db.get(session.userId)
  if (!user) fail('AUTH_REQUIRED', 'Akun tidak ditemukan.', 401)
  if (user.status === 'suspended') {
    fail('ACCOUNT_SUSPENDED', 'Akun ini sedang ditangguhkan.', 403)
  }

  return user
}

export async function requireRole(
  ctx: AuthCtx,
  sessionToken: string | undefined,
  allowedRoles: readonly UserRole[],
): Promise<AuthedUser> {
  const user = await requireAuth(ctx, sessionToken)
  if (!allowedRoles.includes(user.role)) {
    fail('FORBIDDEN', 'Peran akun ini tidak memiliki izin untuk aksi tersebut.', 403)
  }
  return user
}

/**
 * Ownership check: binds an `sppg_operator` strictly to their own `kitchenId`.
 */
export function requireKitchenOwnership(
  user: AuthedUser,
  kitchenId: Id<'sppgKitchens'>,
): void {
  if (user.role !== 'sppg_operator' || user.kitchenId !== kitchenId) {
    fail(
      'FORBIDDEN',
      'Akun operator SPPG hanya dapat mengakses dan mengelola dapurnya sendiri.',
      403,
    )
  }
}

/**
 * Ownership check: binds a `school_pic` strictly to their own `schoolId`.
 */
export function requireSchoolOwnership(
  user: AuthedUser,
  schoolId: Id<'schools'>,
): void {
  if (user.role !== 'school_pic' || user.schoolId !== schoolId) {
    fail(
      'FORBIDDEN',
      'Akun PIC sekolah hanya dapat mengirim pemeriksaan untuk sekolahnya sendiri.',
      403,
    )
  }
}

/**
 * Partition guard: prevents cross-isolation actions between sandbox and production data.
 */
export function requirePartitionMatch(user: AuthedUser, targetIsSandbox: boolean): void {
  if (user.isSandbox !== targetIsSandbox) {
    fail(
      'FORBIDDEN',
      'Aksi lintas partisi (Sandbox vs Utama) ditolak demi isolasi data.',
      403,
    )
  }
}

/**
 * F1 Binary SLHS Compliance Gate: hard server lock (HTTP 403 semantics) against non-VALID kitchens.
 */
export async function requireValidSlhs(
  ctx: AuthCtx,
  kitchenId: Id<'sppgKitchens'>,
): Promise<Doc<'sppgKitchens'>> {
  const kitchen = await ctx.db.get(kitchenId)
  if (!kitchen) fail('NOT_FOUND', 'Profil dapur SPPG tidak ditemukan.', 404)
  if (kitchen.slhsStatus !== 'VALID' || kitchen.slhsExpiresAt <= Date.now()) {
    fail(
      'SLHS_NOT_VALID',
      'Penerbitan Batch QR diblokir: status SLHS dapur tidak valid atau kedaluwarsa.',
      403,
    )
  }
  return kitchen
}

export const assertSppgSlhsValid = requireValidSlhs

/**
 * SPS-3 Dispatch Lock: ensures only the recipient school for this batch can submit reports.
 */
export async function requireBatchRecipient(
  ctx: AuthCtx,
  batchId: Id<'foodBatches'>,
  schoolId: Id<'schools'>,
): Promise<Doc<'batchDeliveries'>> {
  const delivery = await ctx.db
    .query('batchDeliveries')
    .withIndex('by_batch_school', (q) => q.eq('batchId', batchId).eq('schoolId', schoolId))
    .unique()

  if (!delivery) {
    fail(
      'FORBIDDEN_NOT_BATCH_RECIPIENT',
      'Sekolah ini tidak tercatat sebagai penerima sah batch tersebut.',
      403,
    )
  }
  return delivery
}
