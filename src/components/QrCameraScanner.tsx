import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import type { Html5Qrcode } from 'html5-qrcode'
import { Camera, CameraOff, ScanLine, Search } from 'lucide-react'
import { TouchButton } from '@/components/ui'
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

      if (scannerRef.current !== scanner) {
        if (scanner.isScanning) await scanner.stop()
        return
      }
      setCameraActive(true)
    } catch {
      await stopScanner()
      setCameraError('Kamera belum bisa dibuka. Periksa izin kamera atau masukkan kode di bawah.')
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
    <div className="space-y-5">
      <div className="rounded-2xl bg-[#e9f5ff] p-4 text-center sm:p-6">
        {!cameraActive && !startingCamera && (
          <ScanLine size={52} strokeWidth={1.6} className="mx-auto mb-3 text-[#1665aa]" />
        )}
        <h2 className="text-lg font-extrabold">Pindai paspor pengiriman</h2>
        <p className="mx-auto mt-1 max-w-xs text-sm text-muted-foreground">
          Arahkan kamera ke kode QR pada wadah pengiriman.
        </p>
        <div id={regionId} className="mt-4 w-full overflow-hidden rounded-xl bg-black" />
        {cameraActive ? (
          <TouchButton
            type="button"
            variant="secondary"
            className="mt-3"
            onClick={() => void stopScanner()}
          >
            <CameraOff size={18} /> Matikan kamera
          </TouchButton>
        ) : (
          <TouchButton
            type="button"
            disabled={startingCamera}
            onClick={() => void handleStartCamera()}
          >
            <Camera size={18} /> {startingCamera ? 'Membuka kamera…' : 'Buka kamera'}
          </TouchButton>
        )}
        {cameraError && (
          <p
            role="alert"
            className="mt-4 rounded-xl border border-caution-border bg-caution-bg p-3 text-sm text-caution"
          >
            {cameraError}
          </p>
        )}
      </div>
      <form onSubmit={handleManualSubmit}>
        <label htmlFor="manual-qr-input" className="text-sm font-bold">
          Atau masukkan kode QR atau tautan paspor
        </label>
        <div className="mt-2 flex gap-2">
          <input
            id="manual-qr-input"
            type="text"
            value={manualInput}
            onChange={(e) => setManualInput(e.target.value)}
            placeholder="Kode atau tautan"
            className="flex-1 px-3.5 text-sm"
          />
          <TouchButton
            type="submit"
            variant="secondary"
            disabled={!manualInput.trim()}
            className="px-3"
          >
            <Search size={17} /> Buka
          </TouchButton>
        </div>
      </form>
    </div>
  )
}
