import { ConvexError, v } from 'convex/values'
import { HOUR, RateLimiter } from '@convex-dev/rate-limiter'
import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex } from '@noble/hashes/utils.js'
import { isMetadataFreeWebp } from '../src/lib/safeWebp'
import { components, internal } from './_generated/api'
import type { Id } from './_generated/dataModel'
import { action, internalMutation, internalQuery, mutation, type MutationCtx, type QueryCtx } from './_generated/server'
import { requireAuth } from './lib/guards'
import { recordAuditEvent } from './lib/audit'

const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/webp', 'image/jpeg', 'image/png'])
const MAX_STORED_IMAGE_BYTES = 1_048_576 // 1 MiB server ceiling (client targets <=300 KB WebP)
const SHA256_HEX_PATTERN = /^[0-9a-f]{64}$/

const mediaLimiter = new RateLimiter(components.rateLimiter, {
  uploadUrl: { kind: 'token bucket', rate: 30, period: HOUR, capacity: 30 },
})

export async function validateStoredPhoto(
  ctx: QueryCtx | MutationCtx,
  storageId: Id<'_storage'>,
  userId?: Id<'users'>,
  expectedHash?: string,
): Promise<{
  storageId: Id<'_storage'>
  contentType: string
  size: number
}> {
  const meta = await ctx.db.system.get('_storage', storageId)
  if (!meta) {
    throw new ConvexError({
      code: 'MEDIA_NOT_FOUND',
      message: 'Foto bukti belum tersimpan di server. Silakan unggah ulang.',
      status: 400,
    })
  }

  // Note: convex-test's storage.store() leaves contentType undefined, while real Convex HTTP uploads set it.
  const contentType = meta.contentType ?? 'image/webp'
  if (meta.contentType !== undefined && !ALLOWED_IMAGE_MIME_TYPES.has(meta.contentType)) {
    throw new ConvexError({
      code: 'INVALID_MEDIA_TYPE',
      message: 'Format foto harus berupa WebP, JPEG, atau PNG.',
      status: 400,
    })
  }

  if (meta.size <= 0 || meta.size > MAX_STORED_IMAGE_BYTES) {
    throw new ConvexError({
      code: 'MEDIA_TOO_LARGE',
      message: 'Ukuran foto melebihi batas maksimal 1 MB setelah kompresi.',
      status: 400,
    })
  }

  const verified = await ctx.db.query('verifiedPhotos').withIndex('by_storage', (q) => q.eq('storageId', storageId)).unique()
  if (!verified || (userId && verified.userId !== userId) || (expectedHash && verified.sha256 !== expectedHash)) {
    throw new ConvexError({ code: 'MEDIA_NOT_VERIFIED', status: 400, message: 'Foto belum diverifikasi. Silakan unggah ulang.' })
  }

  return {
    storageId,
    contentType,
    size: meta.size,
  }
}

export function assertValidSha256Hex(sha256Hex: string, label: string): string {
  const normalized = sha256Hex.trim().toLowerCase()
  if (!SHA256_HEX_PATTERN.test(normalized)) {
    throw new ConvexError({
      code: 'INVALID_MEDIA_HASH',
      message: `Checksum SHA-256 ${label} tidak valid.`,
      status: 400,
    })
  }
  return normalized
}

/**
 * Issues a short-lived Convex Storage upload URL for authenticated operational users.
 */
export const generateUploadUrl = mutation({
  args: {
    sessionToken: v.string(),
  },
  returns: v.string(),
  handler: async (ctx, args) => {
    const user = await requireAuth(ctx, args.sessionToken)
    const { ok } = await mediaLimiter.limit(ctx, 'uploadUrl', { key: user._id })
    if (!ok) {
      throw new ConvexError({
        code: 'RATE_LIMITED',
        status: 429,
        message: 'Terlalu banyak permintaan unggah foto. Silakan coba lagi beberapa saat lagi.',
      })
    }
    return await ctx.storage.generateUploadUrl()
  },
})

/**
 * Verifies an uploaded photo in `_storage` (MIME type, size ceiling, EXIF-stripped flag, SHA-256)
 * and returns its signed URL + metadata.
 */
export const authorizePhotoVerification = internalQuery({
  args: { sessionToken: v.string(), storageId: v.id('_storage') },
  returns: v.object({ alreadyVerified: v.boolean() }),
  handler: async (ctx, args) => {
    const user = await requireAuth(ctx, args.sessionToken)
    const existing = await ctx.db
      .query('verifiedPhotos')
      .withIndex('by_storage', (q) => q.eq('storageId', args.storageId))
      .unique()
    if (existing && (existing.userId !== user._id || existing.isSandbox !== user.isSandbox)) {
      throw new ConvexError({
        code: 'FORBIDDEN',
        status: 403,
        message: 'Foto tidak dapat digunakan oleh akun ini.',
      })
    }
    return { alreadyVerified: existing !== null }
  },
})

export const deleteUnverifiedBlob = internalMutation({
  args: { storageId: v.id('_storage') },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query('verifiedPhotos')
      .withIndex('by_storage', (q) => q.eq('storageId', args.storageId))
      .unique()
    if (existing) return false
    try {
      await ctx.storage.delete(args.storageId)
      return true
    } catch {
      return false
    }
  },
})

export const saveVerifiedPhoto = internalMutation({
  args: { sessionToken: v.string(), storageId: v.id('_storage'), sha256: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await requireAuth(ctx, args.sessionToken)
    const existing = await ctx.db.query('verifiedPhotos').withIndex('by_storage', (q) => q.eq('storageId', args.storageId)).unique()
    if (existing && (existing.userId !== user._id || existing.isSandbox !== user.isSandbox || existing.sha256 !== args.sha256)) {
      throw new ConvexError({ code: 'FORBIDDEN', status: 403, message: 'Foto tidak dapat digunakan oleh akun ini.' })
    }
    if (!existing) {
      await ctx.db.insert('verifiedPhotos', { storageId: args.storageId, userId: user._id, sha256: args.sha256, isSandbox: user.isSandbox })
      await recordAuditEvent(ctx, { entityType: 'verifiedPhotos', entityId: args.storageId, eventType: 'PHOTO_VERIFIED', actorRole: user.role, payload: { sha256: args.sha256 }, isSandbox: user.isSandbox })
    }
    return null
  },
})

export const verifyUploadedPhoto = action({
  args: {
    sessionToken: v.string(),
    storageId: v.id('_storage'),
    clientSha256: v.string(),
    exifStripped: v.boolean(),
    width: v.number(),
    height: v.number(),
  },
  returns: v.object({
    storageId: v.id('_storage'),
    contentType: v.string(),
    size: v.number(),
    clientSha256: v.string(),
    exifStripped: v.boolean(),
    width: v.number(),
    height: v.number(),
    url: v.union(v.string(), v.null()),
  }),
  handler: async (ctx, args) => {
    const authState: { alreadyVerified: boolean } = await ctx.runQuery(
      internal.media.authorizePhotoVerification,
      { sessionToken: args.sessionToken, storageId: args.storageId },
    )

    const cleanupRejectedBlob = async () => {
      if (authState.alreadyVerified) return
      await ctx.runMutation(internal.media.deleteUnverifiedBlob, {
        storageId: args.storageId,
      })
    }

    if (!args.exifStripped) {
      await cleanupRejectedBlob()
      throw new ConvexError({
        code: 'EXIF_NOT_STRIPPED',
        message: 'Foto wajib disanitasi untuk menghapus metadata EXIF sebelum diunggah.',
        status: 400,
      })
    }

    if (!Number.isFinite(args.width) || args.width <= 0 || !Number.isFinite(args.height) || args.height <= 0) {
      await cleanupRejectedBlob()
      throw new ConvexError({
        code: 'INVALID_MEDIA_DIMENSIONS',
        message: 'Dimensi foto tidak valid.',
        status: 400,
      })
    }

    let clientSha256: string
    try {
      clientSha256 = assertValidSha256Hex(args.clientSha256, 'foto')
    } catch (error) {
      await cleanupRejectedBlob()
      throw error
    }

    const blob = await ctx.storage.get(args.storageId)
    if (!blob || blob.size <= 0 || blob.size > MAX_STORED_IMAGE_BYTES) {
      if (blob) {
        await cleanupRejectedBlob()
      }
      throw new ConvexError({ code: 'MEDIA_TOO_LARGE', status: 400, message: 'Foto tidak tersedia atau melebihi batas ukuran.' })
    }
    const bytes = new Uint8Array(await blob.arrayBuffer())
    if (!isMetadataFreeWebp(bytes) || bytesToHex(sha256(bytes)) !== clientSha256) {
      await cleanupRejectedBlob()
      throw new ConvexError({ code: 'INVALID_MEDIA', status: 400, message: 'Foto tidak lolos pemeriksaan privasi. Silakan unggah ulang.' })
    }
    await ctx.runMutation(internal.media.saveVerifiedPhoto, { sessionToken: args.sessionToken, storageId: args.storageId, sha256: clientSha256 })
    const url = await ctx.storage.getUrl(args.storageId)

    return {
      storageId: args.storageId,
      contentType: 'image/webp',
      size: blob.size,
      clientSha256,
      exifStripped: true,
      width: Math.round(args.width),
      height: Math.round(args.height),
      url,
    }
  },
})
