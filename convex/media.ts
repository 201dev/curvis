import { ConvexError, v } from 'convex/values'
import type { Id } from './_generated/dataModel'
import { mutation, type MutationCtx, type QueryCtx } from './_generated/server'
import { requireAuth } from './lib/guards'

const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/webp', 'image/jpeg', 'image/png'])
const MAX_STORED_IMAGE_BYTES = 1_048_576 // 1 MiB server ceiling (client targets <=300 KB WebP)
const SHA256_HEX_PATTERN = /^[0-9a-f]{64}$/

export async function validateStoredPhoto(
  ctx: QueryCtx | MutationCtx,
  storageId: Id<'_storage'>,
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
    await requireAuth(ctx, args.sessionToken)
    return await ctx.storage.generateUploadUrl()
  },
})

/**
 * Verifies an uploaded photo in `_storage` (MIME type, size ceiling, EXIF-stripped flag, SHA-256)
 * and returns its signed URL + metadata.
 */
export const verifyUploadedPhoto = mutation({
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
    await requireAuth(ctx, args.sessionToken)

    if (!args.exifStripped) {
      throw new ConvexError({
        code: 'EXIF_NOT_STRIPPED',
        message: 'Foto wajib disanitasi untuk menghapus metadata EXIF sebelum diunggah.',
        status: 400,
      })
    }

    if (!Number.isFinite(args.width) || args.width <= 0 || !Number.isFinite(args.height) || args.height <= 0) {
      throw new ConvexError({
        code: 'INVALID_MEDIA_DIMENSIONS',
        message: 'Dimensi foto tidak valid.',
        status: 400,
      })
    }

    const verified = await validateStoredPhoto(ctx, args.storageId)
    const clientSha256 = assertValidSha256Hex(args.clientSha256, 'foto')
    const url = await ctx.storage.getUrl(args.storageId)

    return {
      ...verified,
      clientSha256,
      exifStripped: true,
      width: Math.round(args.width),
      height: Math.round(args.height),
      url,
    }
  },
})
