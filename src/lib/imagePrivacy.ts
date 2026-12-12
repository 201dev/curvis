import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex } from '@noble/hashes/utils.js'

const MAX_EDGE_PX = 1280
const MIN_EDGE_PX = 480
export const MAX_COMPRESSED_BYTES = 300_000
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
 * Exports an edited HTML5 <canvas> (e.g. after privacy blur brush strokes) to a
 * WebP <= 300 KB blob with 100% EXIF stripped and SHA-256 computed client-side.
 */
export async function sanitizeCanvasToWebp(
  sourceCanvas: HTMLCanvasElement,
  originalWidth = sourceCanvas.width,
  originalHeight = sourceCanvas.height,
): Promise<SanitizedPhotoResult> {
  const initialScale = Math.min(1, MAX_EDGE_PX / Math.max(sourceCanvas.width, sourceCanvas.height))
  let width = Math.max(1, Math.round(sourceCanvas.width * initialScale))
  let height = Math.max(1, Math.round(sourceCanvas.height * initialScale))

  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Kanvas browser tidak tersedia untuk sanitasi foto.')

  let blob: Blob | null = null

  for (let pass = 0; pass < 3; pass += 1) {
    canvas.width = width
    canvas.height = height
    ctx.clearRect(0, 0, width, height)
    ctx.drawImage(sourceCanvas, 0, 0, width, height)

    for (const quality of QUALITY_STEPS) {
      blob = await canvasToWebpBlob(canvas, quality)
      if (blob.size <= MAX_COMPRESSED_BYTES) break
    }

    if (blob && blob.size <= MAX_COMPRESSED_BYTES) break
    if (Math.max(width, height) <= MIN_EDGE_PX) break

    width = Math.max(MIN_EDGE_PX, Math.round(width * 0.75))
    height = Math.max(1, Math.round((sourceCanvas.height / sourceCanvas.width) * width))
  }

  if (!blob) throw new Error('Gagal mengompresi foto bukti.')
  if (blob.size > MAX_COMPRESSED_BYTES) {
    throw new Error(
      'Ukuran foto masih melebihi 300 KB setelah kompresi. Ambil ulang foto lebih dekat.',
    )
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
}

/**
 * Re-encodes any uploaded photo through an HTML5 <canvas> to strip 100% of EXIF
 * metadata (GPS, device serial, raw timestamps) and compress <= 300 KB
 * before uploading to Convex File Storage (UU PDP compliance).
 */
export async function stripExifAndCompressPhoto(file: File): Promise<SanitizedPhotoResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Berkas harus berupa gambar (JPEG, PNG, atau WebP).')
  }

  const bitmap = await createImageBitmap(file)
  try {
    const originalWidth = bitmap.width
    const originalHeight = bitmap.height
    const initialScale = Math.min(1, MAX_EDGE_PX / Math.max(originalWidth, originalHeight))
    let width = Math.max(1, Math.round(originalWidth * initialScale))
    let height = Math.max(1, Math.round(originalHeight * initialScale))

    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Kanvas browser tidak tersedia untuk sanitasi foto.')

    let blob: Blob | null = null

    // Step down quality first, then downscale dimensions if still > 300 KB
    for (let pass = 0; pass < 3; pass += 1) {
      canvas.width = width
      canvas.height = height
      ctx.clearRect(0, 0, width, height)
      ctx.drawImage(bitmap, 0, 0, width, height)

      for (const quality of QUALITY_STEPS) {
        blob = await canvasToWebpBlob(canvas, quality)
        if (blob.size <= MAX_COMPRESSED_BYTES) break
      }

      if (blob && blob.size <= MAX_COMPRESSED_BYTES) break
      if (Math.max(width, height) <= MIN_EDGE_PX) break

      width = Math.max(MIN_EDGE_PX, Math.round(width * 0.75))
      height = Math.max(1, Math.round((originalHeight / originalWidth) * width))
    }

    if (!blob) throw new Error('Gagal mengompresi foto bukti.')
    if (blob.size > MAX_COMPRESSED_BYTES) {
      throw new Error('Ukuran foto masih melebihi 300 KB setelah kompresi. Ambil ulang foto lebih dekat.')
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
