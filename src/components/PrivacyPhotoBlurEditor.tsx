import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { CheckCircle2, Eraser, RotateCcw, ShieldCheck } from 'lucide-react'
import { ModalDrawer, TouchButton } from '@/components/ui'
import { sanitizeCanvasToWebp, type SanitizedPhotoResult } from '@/lib/imagePrivacy'
import { cn } from '@/lib/utils'

const BRUSH_SIZES = [
  { label: 'Kecil', radius: 18 },
  { label: 'Sedang', radius: 30 },
  { label: 'Besar', radius: 46 },
] as const

const MAX_EDITOR_EDGE = 960

function applyMosaicBlurCircle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
) {
  const x0 = Math.max(0, Math.floor(cx - radius))
  const y0 = Math.max(0, Math.floor(cy - radius))
  const x1 = Math.min(ctx.canvas.width, Math.ceil(cx + radius))
  const y1 = Math.min(ctx.canvas.height, Math.ceil(cy + radius))
  const w = x1 - x0
  const h = y1 - y0
  if (w <= 0 || h <= 0) return

  const blockSize = Math.max(8, Math.round(radius / 2.6))
  const imgData = ctx.getImageData(x0, y0, w, h)
  const { data } = imgData

  for (let by = 0; by < h; by += blockSize) {
    for (let bx = 0; bx < w; bx += blockSize) {
      const sampleX = x0 + bx + blockSize / 2
      const sampleY = y0 + by + blockSize / 2
      const dx = sampleX - cx
      const dy = sampleY - cy
      if (dx * dx + dy * dy > radius * radius) continue

      let r = 0
      let g = 0
      let b = 0
      let count = 0

      for (let py = by; py < Math.min(h, by + blockSize); py += 1) {
        for (let px = bx; px < Math.min(w, bx + blockSize); px += 1) {
          const idx = (py * w + px) * 4
          r += data[idx]!
          g += data[idx + 1]!
          b += data[idx + 2]!
          count += 1
        }
      }

      if (count === 0) continue
      const avgR = Math.round(r / count)
      const avgG = Math.round(g / count)
      const avgB = Math.round(b / count)

      for (let py = by; py < Math.min(h, by + blockSize); py += 1) {
        for (let px = bx; px < Math.min(w, bx + blockSize); px += 1) {
          const idx = (py * w + px) * 4
          data[idx] = avgR
          data[idx + 1] = avgG
          data[idx + 2] = avgB
        }
      }
    }
  }

  ctx.putImageData(imgData, x0, y0)
}

export function PrivacyPhotoBlurEditor({
  file,
  open,
  onOpenChange,
  onConfirmSanitized,
}: {
  file: File | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirmSanitized: (result: SanitizedPhotoResult) => Promise<void>
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const originalDimsRef = useRef<{ width: number; height: number }>({ width: 0, height: 0 })
  const bitmapRef = useRef<ImageBitmap | null>(null)
  const drawingRef = useRef(false)

  const [brushRadius, setBrushRadius] = useState<number>(BRUSH_SIZES[1].radius)
  const [strokeCount, setStrokeCount] = useState(0)
  const [exporting, setExporting] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    if (!open || !file) return
    let cancelled = false

    void createImageBitmap(file)
      .then((bitmap) => {
        if (cancelled) {
          bitmap.close()
          return
        }
        bitmapRef.current?.close()
        bitmapRef.current = bitmap
        originalDimsRef.current = { width: bitmap.width, height: bitmap.height }

        const canvas = canvasRef.current
        if (!canvas) return
        const scale = Math.min(1, MAX_EDITOR_EDGE / Math.max(bitmap.width, bitmap.height))
        canvas.width = Math.max(1, Math.round(bitmap.width * scale))
        canvas.height = Math.max(1, Math.round(bitmap.height * scale))
        const ctx = canvas.getContext('2d', { willReadFrequently: true })
        ctx?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
        setLoadError(null)
        setStrokeCount(0)
      })
      .catch(() => {
        if (!cancelled) {
          setLoadError('Foto tidak dapat dimuat ke kanvas privasi. Pilih gambar lain.')
        }
      })

    return () => {
      cancelled = true
      bitmapRef.current?.close()
      bitmapRef.current = null
    }
  }, [file, open])

  function blurAtPointer(event: PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return

    const rect = canvas.getBoundingClientRect()
    const scaleX = canvas.width / rect.width
    const scaleY = canvas.height / rect.height
    const x = (event.clientX - rect.left) * scaleX
    const y = (event.clientY - rect.top) * scaleY
    applyMosaicBlurCircle(ctx, x, y, brushRadius * Math.max(scaleX, scaleY))
  }

  function handlePointerDown(event: PointerEvent<HTMLCanvasElement>) {
    event.currentTarget.setPointerCapture(event.pointerId)
    drawingRef.current = true
    setStrokeCount((prev) => prev + 1)
    blurAtPointer(event)
  }

  function handlePointerMove(event: PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return
    blurAtPointer(event)
  }

  function handlePointerUp(event: PointerEvent<HTMLCanvasElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    drawingRef.current = false
  }

  function handleResetImage() {
    const canvas = canvasRef.current
    const bitmap = bitmapRef.current
    if (!canvas || !bitmap) return
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    setStrokeCount(0)
  }

  async function handleConfirm() {
    const canvas = canvasRef.current
    if (!canvas) return
    setExporting(true)
    setLoadError(null)
    try {
      const sanitized = await sanitizeCanvasToWebp(
        canvas,
        originalDimsRef.current.width || canvas.width,
        originalDimsRef.current.height || canvas.height,
      )
      await onConfirmSanitized(sanitized)
      onOpenChange(false)
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Gagal memproses foto bebas EXIF untuk diunggah.',
      )
    } finally {
      setExporting(false)
    }
  }

  return (
    <ModalDrawer
      open={open}
      onOpenChange={(nextOpen) => {
        if (!exporting) onOpenChange(nextOpen)
      }}
      title="Kuas Blur Privasi & Sanitasi Foto"
      description="Usap bagian wajah siswa atau nama seragam yang tidak sengaja masuk bingkai sebelum foto dikompresi WebP ≤300 KB dan dihapus EXIF-nya."
      className="sm:max-w-2xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-safe-border bg-safe-bg px-3 py-2 text-xs text-safe">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>Perlindungan Privasi Anak (UU PDP) · EXIF 100% Dihapus</span>
          </span>
          <span className="tabular-data text-[11px]">
            {strokeCount > 0 ? `${strokeCount} sapuan blur` : 'Opsional — langsung unggah jika aman'}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-xs font-bold text-primary">
              <Eraser className="h-3.5 w-3.5" />
              <span>Ukuran Kuas:</span>
            </span>
            {BRUSH_SIZES.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => setBrushRadius(item.radius)}
                className={cn(
                  'min-h-9 rounded-lg border px-2.5 text-xs font-semibold transition',
                  brushRadius === item.radius
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-background text-primary hover:bg-secondary',
                )}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={strokeCount === 0 || exporting}
            onClick={handleResetImage}
            className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-border bg-background px-2.5 text-xs font-semibold text-primary hover:bg-secondary disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Asli</span>
          </button>
        </div>

        <div className="overflow-hidden rounded-xl border border-border bg-secondary/50 p-2">
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            aria-label="Kanvas kuas blur privasi foto ompreng"
            className="mx-auto max-h-[46svh] w-auto max-w-full cursor-crosshair touch-none rounded-lg"
          />
        </div>

        {loadError && (
          <p
            role="alert"
            className="rounded-xl border border-critical-border bg-critical-bg px-3 py-2 text-xs font-medium text-critical"
          >
            {loadError}
          </p>
        )}

        <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-3">
          <TouchButton
            type="button"
            variant="secondary"
            disabled={exporting}
            onClick={() => onOpenChange(false)}
          >
            Batal
          </TouchButton>
          <TouchButton
            type="button"
            variant="primary"
            disabled={exporting || !file}
            onClick={() => void handleConfirm()}
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>
              {exporting ? 'Mengompresi & Mengunggah...' : 'Simpan & Unggah WebP Bebas EXIF'}
            </span>
          </TouchButton>
        </div>
      </div>
    </ModalDrawer>
  )
}
