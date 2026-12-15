import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex } from '@noble/hashes/utils.js'
import { readFileSync } from 'node:fs'
import { convexTest } from 'convex-test'
import { describe, expect, it } from 'vitest'
import { isMetadataFreeWebp } from '../src/lib/safeWebp'
import { api } from './_generated/api'
import type { Id } from './_generated/dataModel'

export const testPhoto = new Uint8Array(readFileSync('public/illustrations/cta-school-scene.webp'))
export const testPhotoHash = bytesToHex(sha256(testPhoto))

describe('photo fixture', () => {
  it('is a metadata-free WebP image', () => expect(isMetadataFreeWebp(testPhoto)).toBe(true))
})

export async function verifyTestPhoto(t: ReturnType<typeof convexTest>, sessionToken: string, storageId: Id<'_storage'>) {
  await t.action(api.media.verifyUploadedPhoto, { sessionToken, storageId, clientSha256: testPhotoHash, exifStripped: true, width: 1, height: 1 })
}
