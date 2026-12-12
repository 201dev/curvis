import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { Check, Copy, Download, ExternalLink, Printer } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatIdr, formatWib } from '@/lib/utils'

export interface BatchQrCardProps {
  qrToken: string
  schoolName: string
  npsn: string
  portionCount: number
  batchCode: string
  menuName: string
  budgetTotalIdr: number
  cookingFinishedAt: number
  expiresAt: number
  dispatchTempC: number
  allergens: string[]
  deliveryStatus: string
}

const DELIVERY_STATUS_LABELS: Record<string, string> = {
  IN_TRANSIT: 'Dalam Pengiriman',
  CLEARED_SERVED: 'Lolos & Disajikan',
  ANOMALY_REPORTED: 'Laporan Anomali',
  HOLD_LOCKED: 'Distribusi Ditahan',
  SECURED_ACK: 'Sampel Diamankan',
}

export function BatchQrCard({
  qrToken,
  schoolName,
  npsn,
  portionCount,
  batchCode,
  menuName,
  budgetTotalIdr,
  cookingFinishedAt,
  expiresAt,
  dispatchTempC,
  allergens,
  deliveryStatus,
}: BatchQrCardProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const scanPath = `/scan/${qrToken}`
  const scanUrl =
    typeof window !== 'undefined' ? `${window.location.origin}${scanPath}` : scanPath

  useEffect(() => {
    let active = true
    QRCode.toDataURL(scanUrl, {
      width: 240,
      margin: 1,
      color: {
        dark: '#0f2942',
        light: '#ffffff',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setQrDataUrl(url)
      })
      .catch(() => {
        if (active) setQrDataUrl(null)
      })

    return () => {
      active = false
    }
  }, [scanUrl])

  async function handleCopyToken() {
    try {
      await navigator.clipboard.writeText(qrToken)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  }

  function handleDownloadPng() {
    if (!qrDataUrl) return
    const img = new Image()
    img.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = 560
      canvas.height = 680
      const ctx = canvas.getContext('2d')
      if (!ctx) return

      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)

      ctx.fillStyle = '#0f2942'
      ctx.fillRect(0, 0, canvas.width, 84)

      ctx.fillStyle = '#ffffff'
      ctx.font = 'bold 24px sans-serif'
      ctx.fillText('CURVIS · PASSPORT BATCH MBG', 28, 38)
      ctx.font = '15px monospace'
      ctx.fillText(batchCode, 28, 64)

      ctx.drawImage(img, 160, 108, 240, 240)

      ctx.fillStyle = '#111827'
      ctx.font = 'bold 20px sans-serif'
      ctx.fillText(schoolName.slice(0, 38), 28, 388)

      ctx.fillStyle = '#374151'
      ctx.font = '15px monospace'
      ctx.fillText(`NPSN ${npsn} · ${portionCount} Porsi · ${formatIdr(budgetTotalIdr)}`, 28, 418)

      ctx.font = '15px sans-serif'
      ctx.fillText(`Menu: ${menuName.slice(0, 48)}`, 28, 454)
      ctx.fillText(`Masak Selesai: ${formatWib(cookingFinishedAt)}`, 28, 486)
      ctx.fillText(`Batas Konsumsi: ${formatWib(expiresAt)}`, 28, 514)
      ctx.fillText(`Suhu Keluar: ${dispatchTempC.toFixed(1)} °C · Bank Sampel 2x24 Jam`, 28, 542)
      ctx.fillText(
        `Alergen: ${allergens.length > 0 ? allergens.join(', ') : 'Tidak ada alergen umum'}`,
        28,
        570,
      )

      ctx.fillStyle = '#0e7c5b'
      ctx.font = 'bold 14px monospace'
      ctx.fillText(`Token: ${qrToken}`, 28, 624)

      const link = document.createElement('a')
      link.download = `QR-${batchCode}-${npsn}.png`
      link.href = canvas.toDataURL('image/png')
      link.click()
    }
    img.src = qrDataUrl
  }

  return (
    <article className="print-card flex flex-col justify-between rounded-2xl border border-border bg-card p-4">
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="tabular-data text-[11px] font-semibold text-muted-foreground">
              NPSN {npsn} · {portionCount} porsi
            </p>
            <h4 className="mt-0.5 truncate text-sm font-bold text-primary">{schoolName}</h4>
          </div>
          <span className="shrink-0 rounded-full border border-border bg-secondary px-2 py-0.5 text-[10px] font-semibold text-primary">
            {DELIVERY_STATUS_LABELS[deliveryStatus] ?? deliveryStatus}
          </span>
        </div>

        <div className="mt-3 flex flex-col items-center rounded-xl border border-border bg-white p-3">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`Kode QR Batch ${batchCode} untuk ${schoolName}`}
              className="h-36 w-36"
            />
          ) : (
            <div className="flex h-36 w-36 items-center justify-center text-xs text-muted-foreground">
              Menyiapkan QR...
            </div>
          )}
          <p className="tabular-data mt-2 text-center text-[11px] font-semibold text-primary">
            {qrToken}
          </p>
        </div>

        <dl className="mt-3 space-y-1 text-xs text-muted-foreground">
          <div className="flex justify-between gap-2">
            <dt>Pagu:</dt>
            <dd className="tabular-data font-semibold text-foreground">
              {formatIdr(budgetTotalIdr)}
            </dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt>Suhu Keluar:</dt>
            <dd className="tabular-data font-semibold text-foreground">
              {dispatchTempC.toFixed(1)} °C
            </dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt>Batas Aman:</dt>
            <dd className="tabular-data font-semibold text-foreground">{formatWib(expiresAt)}</dd>
          </div>
        </dl>

        {allergens.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1">
            {allergens.map((allergen) => (
              <span
                key={allergen}
                className="rounded-md border border-caution-border bg-caution-bg px-1.5 py-0.5 text-[10px] font-semibold text-caution"
              >
                Alergen: {allergen}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="no-print mt-3 space-y-1.5">
        <Link
          to={scanPath}
          className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground transition hover:opacity-95"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          <span>Buka Paspor Sekolah</span>
        </Link>
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={handleDownloadPng}
            disabled={!qrDataUrl}
            className="inline-flex min-h-10 items-center justify-center gap-1 rounded-lg border border-border bg-secondary px-2 text-xs font-semibold text-primary hover:bg-background disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Unduh</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-10 items-center justify-center gap-1 rounded-lg border border-border bg-secondary px-2 text-xs font-semibold text-primary hover:bg-background"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Cetak</span>
          </button>
          <button
            type="button"
            onClick={() => void handleCopyToken()}
            className="inline-flex min-h-10 items-center justify-center gap-1 rounded-lg border border-border bg-secondary px-2 text-xs font-semibold text-primary hover:bg-background"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-safe" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Disalin' : 'Salin'}</span>
          </button>
        </div>
      </div>
    </article>
  )
}
