import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import type { Html5Qrcode } from 'html5-qrcode'
import { Camera, CameraOff, QrCode, Search } from 'lucide-react'
import { extractQrToken } from '@/lib/qrToken'

export function QrCameraScanner({
  onTokenDetected,
}: {
  onTokenDetected: (qrToken: string) => void
}) {
  const rawId = useId()
  const regionId = `curvis-qr-reader-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`
  const scannerRef = useRef<Html5Qrcode | null>(null)
  const detectedRef = useRef(false)

  const [cameraActive, setCameraActive] = useState(false)
  const [startingCamera, setStartingCamera] = useState(false)
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [manualInput, setManualInput] = useState('')

  async function stopScanner() {
    const instance = scannerRef.current
    scannerRef.current = null
    setCameraActive(false)
    if (!instance) return
    try {
      if (instance.isScanning) {
        await instance.stop()
      }
      instance.clear()
    } catch {
      // Ignore cleanup race when camera already closed
    }
  }

  useEffect(() => {
    return () => {
      void stopScanner()
    }
  }, [])

  async function handleStartCamera() {
    setCameraError(null)
    setStartingCamera(true)
    detectedRef.current = false

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error(
          'Kamera browser tidak tersedia pada perangkat ini. Gunakan input kode QR manual di bawah.',
        )
      }

      const { Html5Qrcode } = await import('html5-qrcode')
      const scanner = new Html5Qrcode(regionId)
      scannerRef.current = scanner

      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          if (detectedRef.current) return
          const token = extractQrToken(decodedText)
          if (!token) return
          detectedRef.current = true
          void stopScanner().then(() => onTokenDetected(token))
        },
        () => {
          // Ignore per-frame decode misses while scanning
        },
      )

      setCameraActive(true)
    } catch (err) {
      await stopScanner()
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Izin kamera ditolak atau kamera tidak ditemukan. Gunakan input manual di bawah.'
      setCameraError(message)
    } finally {
      setStartingCamera(false)
    }
  }

  function handleManualSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const token = extractQrToken(manualInput)
    if (!token) return
    onTokenDetected(token)
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-border bg-background p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-primary">Pemindai QR Kamera</p>
            <p className="text-xs text-muted-foreground">
              Arahkan kamera ke Kartu Passport Pangan yang ditempel pada wadah pengiriman.
            </p>
          </div>
          {cameraActive ? (
            <button
              type="button"
              onClick={() => void stopScanner()}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-critical-border bg-critical-bg px-4 text-xs font-semibold text-critical"
            >
              <CameraOff className="h-4 w-4" />
              <span>Matikan Kamera</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={startingCamera}
              onClick={() => void handleStartCamera()}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground hover:opacity-95 disabled:opacity-50"
            >
              <Camera className="h-4 w-4" />
              <span>{startingCamera ? 'Membuka Kamera...' : 'Buka Kamera QR'}</span>
            </button>
          )}
        </div>

        <div
          id={regionId}
          className={
            cameraActive
              ? 'mt-3 overflow-hidden rounded-xl border border-border bg-black'
              : 'sr-only'
          }
        />

        {cameraError && (
          <p
            role="alert"
            className="mt-3 rounded-xl border border-caution-border bg-caution-bg px-3.5 py-2.5 text-xs text-caution"
          >
            {cameraError}
          </p>
        )}
      </div>

      <form
        onSubmit={handleManualSubmit}
        className="rounded-2xl border border-border bg-background p-4"
      >
        <label htmlFor="manual-qr-input" className="flex items-center gap-1.5 text-xs font-bold text-primary">
          <QrCode className="h-4 w-4" />
          <span>Fallback Input Kode QR Manual</span>
        </label>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Masukkan kode QR (mis. <code className="tabular-data">CURVIS-1001-...</code> atau{' '}
          <code className="tabular-data">QR-SMG-01-SCH01</code>) atau tempel tautan paspor
          pengiriman jika kamera sedang tidak dapat digunakan.
        </p>
        <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
          <input
            id="manual-qr-input"
            type="text"
            value={manualInput}
            onChange={(e) => setManualInput(e.target.value)}
            placeholder="Tempel kode QR atau tautan /scan/..."
            className="tabular-data min-h-11 flex-1 rounded-xl border border-border bg-card px-3.5 text-sm text-foreground"
          />
          <button
            type="submit"
            disabled={!manualInput.trim()}
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground hover:opacity-95 disabled:opacity-50"
          >
            <Search className="h-4 w-4" />
            <span>Buka Paspor</span>
          </button>
        </div>
      </form>
    </div>
  )
}
