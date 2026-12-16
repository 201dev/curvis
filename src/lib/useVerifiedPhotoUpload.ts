import { useCallback } from 'react'
import { useAction, useMutation } from 'convex/react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { stripExifAndCompressPhoto, type SanitizedPhotoResult } from '@/lib/imagePrivacy'

export interface VerifiedUploadedPhoto {
  storageId: Id<'_storage'>
  previewUrl: string
  meta: SanitizedPhotoResult
}

export function useVerifiedPhotoUpload() {
  const generateUploadUrl = useMutation(api.media.generateUploadUrl)
  const verifyUploadedPhoto = useAction(api.media.verifyUploadedPhoto)

  const uploadSanitized = useCallback(
    async (meta: SanitizedPhotoResult, sessionToken: string): Promise<VerifiedUploadedPhoto> => {
      const uploadUrl = await generateUploadUrl({ sessionToken })
      const res = await fetch(uploadUrl, {
        method: 'POST',
        headers: { 'Content-Type': meta.contentType },
        body: meta.blob,
      })
      if (!res.ok) {
        throw new Error('Gagal mengunggah foto ke penyimpanan server.')
      }
      const data = (await res.json()) as { storageId?: Id<'_storage'> }
      if (!data.storageId) {
        throw new Error('Server tidak mengembalikan ID berkas foto.')
      }
      await verifyUploadedPhoto({
        sessionToken,
        storageId: data.storageId,
        clientSha256: meta.sha256Hex,
        exifStripped: meta.exifStripped,
        width: meta.width,
        height: meta.height,
      })
      return {
        storageId: data.storageId,
        previewUrl: URL.createObjectURL(meta.blob),
        meta,
      }
    },
    [generateUploadUrl, verifyUploadedPhoto],
  )

  const uploadFile = useCallback(
    async (file: File, sessionToken: string): Promise<VerifiedUploadedPhoto> => {
      const meta = await stripExifAndCompressPhoto(file)
      return await uploadSanitized(meta, sessionToken)
    },
    [uploadSanitized],
  )

  return { uploadFile, uploadSanitized }
}
