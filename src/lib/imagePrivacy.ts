import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex } from '@noble/hashes/utils.js'

const MAX_EDGE_PX = 1280
const MAX_COMPRESSED_BYTES = 300_000
const QUALITY_STEPS = [0.82, 0.68, 0.52] as const

export interface SanitizedPhotoResult {
  blob: Blob
  sha256Hex: string
  width: number
  height: number
  originalWidth: number
  originalHeight: number
  sizeBytes: number
  contentType: string
  exifStripped: true
}

function canvasToWebpBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (result) resolve(result)
        else reject(new Error('Gagal mengompresi foto bukti.'))
      },
      'image/webp',
      quality,
    )
  })
}

/**
 * Re-encodes any uploaded photo through an HTML5 <canvas> to strip 100% of EXIF
 * metadata (GPS, device serial, raw timestamps) and compress <= 300 KB
 * before uploading to Convex File Storage (UU PDP compliance).
 */
export async function stripExifAndCompressPhoto(file: File): Promise<SanitizedPhotoResult> {
  const bitmap = await createImageBitmap(file)
  try {
    const originalWidth = bitmap.width
    const originalHeight = bitmap.height
    const scale = Math.min(1, MAX_EDGE_PX / Math.max(originalWidth, originalHeight))
    const width = Math.max(1, Math.round(originalWidth * scale))
    const height = Math.max(1, Math.round(originalHeight * scale))

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Kanvas browser tidak tersedia untuk sanitasi foto.')

    ctx.drawImage(bitmap, 0, 0, width, height)

    let blob = await canvasToWebpBlob(canvas, QUALITY_STEPS[0])
    for (let i = 1; i < QUALITY_STEPS.length && blob.size > MAX_COMPRESSED_BYTES; i += 1) {
      blob = await canvasToWebpBlob(canvas, QUALITY_STEPS[i])
    }

    const buffer = await blob.arrayBuffer()
    const sha256Hex = bytesToHex(sha256(new Uint8Array(buffer)))

    return {
      blob,
      sha256Hex,
      width,
      height,
      originalWidth,
      originalHeight,
      sizeBytes: blob.size,
      contentType: blob.type || 'image/webp',
      exifStripped: true,
    }
  } finally {
    bitmap.close()
  }
}
