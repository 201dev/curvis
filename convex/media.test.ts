/// <reference types="vite/client" />
import { convexTest } from 'convex-test'
import rateLimiterTest from '@convex-dev/rate-limiter/test'
import { ConvexError, type Value } from 'convex/values'
import { describe, expect, it } from 'vitest'
import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex } from '@noble/hashes/utils.js'
import { api, internal } from './_generated/api'
import schema from './schema'
import { testPhoto, testPhotoHash } from './testPhotos.test'
import { validateStoredPhoto } from './media'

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
    let parsed: { code?: string; status?: number; message?: string } = {}
    if (typeof rawData === 'string') {
      try {
        parsed = JSON.parse(rawData) as typeof parsed
      } catch {
        parsed = { code: rawData, message: rawData }
      }
    } else if (rawData && typeof rawData === 'object') {
      parsed = rawData as typeof parsed
    }
    expect(parsed.code).toBe(expectedCode)
    if (expectedStatus !== undefined) {
      expect(parsed.status).toBe(expectedStatus)
    }
  }
}

describe('photo verification', () => {
  it('rejects forged hashes, metadata and unverified files', async () => {
    const t = convexTest(schema, modules)
    rateLimiterTest.register(t)
    await t.mutation(internal.seed.seedProduction, {})
    const user = await t.action(api.auth.login, { email: 'sppg01@curvis.sim', password: 'curvis-sppg01-demo' })
    const store = async (bytes: Uint8Array<ArrayBuffer>) => t.run(async (ctx) => ctx.storage.store(new Blob([bytes], { type: 'image/webp' })))
    const photoId = await store(testPhoto)
    await expect(t.run((ctx) => validateStoredPhoto(ctx, photoId, user.user.userId))).rejects.toThrow()
    const args = { sessionToken: user.sessionToken, storageId: photoId, clientSha256: '0'.repeat(64), exifStripped: true, width: 1, height: 1 }
    await expect(t.action(api.media.verifyUploadedPhoto, args)).rejects.toThrow()
    // Rejected forged-hash blob must be deleted from storage (Issue #89)
    expect(await t.run((ctx) => ctx.storage.get(photoId))).toBeNull()

    const withExif = new Uint8Array(testPhoto.length + 10)
    withExif.set(testPhoto)
    const view = new DataView(withExif.buffer)
    view.setUint32(4, withExif.length - 8, true)
    withExif.set(new TextEncoder().encode('EXIF'), testPhoto.length)
    view.setUint32(testPhoto.length + 4, 2, true)
    const exifId = await store(withExif)
    await expect(t.action(api.media.verifyUploadedPhoto, { ...args, storageId: exifId, clientSha256: bytesToHex(sha256(withExif)) })).rejects.toThrow()
    // Rejected EXIF blob must be deleted from storage (Issue #89)
    expect(await t.run((ctx) => ctx.storage.get(exifId))).toBeNull()

    const validPhotoId = await store(testPhoto)
    await t.action(api.media.verifyUploadedPhoto, { ...args, storageId: validPhotoId, clientSha256: testPhotoHash })
    await expect(t.run((ctx) => validateStoredPhoto(ctx, validPhotoId, user.user.userId, testPhotoHash))).resolves.toBeDefined()
    const other = await t.action(api.auth.login, { email: 'sppg02@curvis.sim', password: 'curvis-sppg02-demo' })
    await expect(t.run((ctx) => validateStoredPhoto(ctx, validPhotoId, other.user.userId, testPhotoHash))).rejects.toThrow()

    // Verified blobs must never be deleted by owner or other accounts via forced validation failures
    const blobExists = async (id: typeof validPhotoId) =>
      await t.run(async (ctx) => (await ctx.storage.get(id)) !== null)

    await expect(
      t.action(api.media.verifyUploadedPhoto, {
        ...args,
        storageId: validPhotoId,
        exifStripped: false,
      }),
    ).rejects.toThrow()
    expect(await blobExists(validPhotoId)).toBe(true)

    await expect(
      t.action(api.media.verifyUploadedPhoto, {
        ...args,
        storageId: validPhotoId,
        clientSha256: '0'.repeat(64),
      }),
    ).rejects.toThrow()
    expect(await blobExists(validPhotoId)).toBe(true)

    await expect(
      t.action(api.media.verifyUploadedPhoto, {
        ...args,
        sessionToken: other.sessionToken,
        storageId: validPhotoId,
        exifStripped: false,
      }),
    ).rejects.toThrow()
    expect(await blobExists(validPhotoId)).toBe(true)

    // Transactional cleanup mutation also refuses to delete any already-verified blob
    expect(
      await t.mutation(internal.media.deleteUnverifiedBlob, { storageId: validPhotoId }),
    ).toBe(false)
    expect(await blobExists(validPhotoId)).toBe(true)
  })

  it('enforces 30/hr per-user rate limit on generateUploadUrl', async () => {
    const t = convexTest(schema, modules)
    rateLimiterTest.register(t)
    await t.mutation(internal.seed.seedProduction, {})

    const user1 = await t.action(api.auth.login, {
      email: 'sppg01@curvis.sim',
      password: 'curvis-sppg01-demo',
    })
    const user2 = await t.action(api.auth.login, {
      email: 'sppg02@curvis.sim',
      password: 'curvis-sppg02-demo',
    })

    for (let i = 0; i < 30; i += 1) {
      const url = await t.mutation(api.media.generateUploadUrl, {
        sessionToken: user1.sessionToken,
      })
      expect(typeof url).toBe('string')
      expect(url.length).toBeGreaterThan(0)
    }

    await expectConvexErrorCode(
      t.mutation(api.media.generateUploadUrl, {
        sessionToken: user1.sessionToken,
      }),
      'RATE_LIMITED',
      429,
    )

    // Another user's quota is isolated
    const otherUrl = await t.mutation(api.media.generateUploadUrl, {
      sessionToken: user2.sessionToken,
    })
    expect(otherUrl.length).toBeGreaterThan(0)
  })
})
