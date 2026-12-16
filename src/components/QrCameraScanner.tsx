import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import type { Html5Qrcode } from 'html5-qrcode'
import { Camera, CameraOff, Link2 } from 'lucide-react'
import { extractQrToken } from '@/lib/qrToken'

function QrViewfinderGraphic() {
  return (
    <div className="relative mx-auto mb-4 flex h-24 w-24 items-center justify-center">
      <svg
        viewBox="0 0 96 96"
        fill="none"
        className="h-24 w-24"
        aria-hidden="true"
      >
        {/* Soft corner sparkles */}
        <path
          d="M11 33L12.6 36.4L16 38L12.6 39.6L11 43L9.4 39.6L6 38L9.4 36.4L11 33Z"
          fill="#6EB8F6"
        />
        <path
          d="M84 52L85.1 54.4L87.5 55.5L85.1 56.6L84 59L82.9 56.6L80.5 55.5L82.9 54.4L84 52Z"
          fill="#F5A623"
        />
        <circle cx="84" cy="28" r="2.2" fill="#8CC9F8" />
        {/* White card backing */}
        <rect x="20" y="20" width="56" height="56" rx="14" fill="#FFFFFF" />
        {/* Four rounded sky brackets */}
        <path
          d="M22 33V26C22 23.7909 23.7909 22 26 22H33"
          stroke="#4BA3F0"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <path
          d="M63 22H70C72.2091 22 74 23.7909 74 26V33"
          stroke="#4BA3F0"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <path
          d="M74 63V70C74 72.2091 72.2091 74 70 74H63"
          stroke="#4BA3F0"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <path
          d="M33 74H26C23.7909 74 22 72.2091 22 70V63"
          stroke="#4BA3F0"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        {/* QR matrix blocks */}
        <rect x="31" y="31" width="13" height="13" rx="3" stroke="#152942" strokeWidth="2.8" />
        <rect x="35.5" y="35.5" width="4" height="4" rx="1" fill="#152942" />
        <rect x="52" y="31" width="13" height="13" rx="3" stroke="#152942" strokeWidth="2.8" />
        <rect x="56.5" y="35.5" width="4" height="4" rx="1" fill="#152942" />
        <rect x="31" y="52" width="13" height="13" rx="3" stroke="#152942" strokeWidth="2.8" />
        <rect x="35.5" y="56.5" width="4" height="4" rx="1" fill="#152942" />
        <rect x="52" y="52" width="5" height="5" rx="1.2" fill="#152942" />
        <rect x="60" y="52" width="5" height="5" rx="1.2" fill="#152942" />
        <rect x="56" y="59" width="9" height="6" rx="1.5" fill="#152942" />
        {/* Green scan beam */}
        <rect x="14" y="46.5" width="68" height="3.5" rx="1.75" fill="#22B07D" />
      </svg>
    </div>
  )
}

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
    <div className="space-y-4">
      <div className="rounded-2xl bg-[#edf7ff] px-5 py-6 text-center">
        {!cameraActive && !startingCamera && <QrViewfinderGraphic />}
        <h2 className="text-lg font-extrabold tracking-tight text-curvis-ink">
          Pindai paspor pengiriman
        </h2>
        <p className="mx-auto mt-1 max-w-[16rem] text-xs leading-relaxed font-medium text-[#5c748d] sm:text-sm">
          Arahkan kamera ke kode QR pada wadah.
        </p>

        <div
          id={regionId}
          className={cameraActive ? 'mt-4 w-full overflow-hidden rounded-xl bg-black' : 'mt-2'}
        />

        {cameraError && (
          <p
            role="alert"
            className="mt-3 rounded-xl border border-[#f4deb1] bg-[#fff8eb] p-3 text-xs font-medium text-[#9a550c]"
          >
            {cameraError}
          </p>
        )}
      </div>

      {cameraActive ? (
        <button
          type="button"
          onClick={() => void stopScanner()}
          className="btn-tactile-secondary min-h-12 w-full px-5 text-sm font-bold text-curvis-ink"
        >
          <CameraOff className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Matikan kamera</span>
        </button>
      ) : (
        <button
          type="button"
          disabled={startingCamera}
          onClick={() => void handleStartCamera()}
          className="btn-tactile-primary min-h-12 w-full px-5 text-sm disabled:opacity-50"
        >
          <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{startingCamera ? 'Membuka kamera…' : 'Buka kamera'}</span>
        </button>
      )}

      <form onSubmit={handleManualSubmit} className="pt-1">
        <label htmlFor="manual-qr-input" className="block text-xs font-extrabold text-curvis-ink">
          Kode atau tautan paspor
        </label>
        <div className="mt-2 flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Link2
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#748ba3]"
              aria-hidden="true"
            />
            <input
              id="manual-qr-input"
              type="text"
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              placeholder="Ketik atau tempel di sini"
              className="min-h-12 w-full pr-3 pl-10 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={!manualInput.trim()}
            className="btn-tactile-secondary min-h-12 shrink-0 px-5 text-sm font-bold text-[#216fc5] disabled:opacity-50"
          >
            Buka
          </button>
        </div>
      </form>
    </div>
  )
}
