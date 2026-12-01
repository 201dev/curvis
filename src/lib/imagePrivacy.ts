import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex } from '@noble/hashes/utils.js'

const MAX_EDGE_PX = 1280
const WEBP_QUALITY = 0.82

/**
 * Re-encodes any uploaded photo through an HTML5 <canvas> to strip 100% of EXIF
 * metadata (GPS, device serial, raw timestamps) and compress below ~300KB
 * before uploading to Convex File Storage (UU PDP compliance).
 */
export async function stripExifAndCompressPhoto(file: File): Promise<{
  blob: Blob
  sha256Hex: string
  width: number
  height: number
}> {
  const bitmap = await createImageBitmap(file)
  try {
    const scale = Math.min(1, MAX_EDGE_PX / Math.max(bitmap.width, bitmap.height))
    const width = Math.max(1, Math.round(bitmap.width * scale))
    const height = Math.max(1, Math.round(bitmap.height * scale))

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Kanvas browser tidak tersedia untuk sanitasi foto.')

    ctx.drawImage(bitmap, 0, 0, width, height)

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (result) resolve(result)
          else reject(new Error('Gagal mengompresi foto bukti.'))
        },
        'image/webp',
        WEBP_QUALITY,
      )
    })

    const buffer = await blob.arrayBuffer()
    const sha256Hex = bytesToHex(sha256(new Uint8Array(buffer)))

    return { blob, sha256Hex, width, height }
  } finally {
    bitmap.close()
  }
}
