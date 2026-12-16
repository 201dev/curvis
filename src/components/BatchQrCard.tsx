import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { AlertTriangle, Check, CheckCircle2, Copy, Download, ExternalLink, Printer, ShieldAlert, Truck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cn, formatIdr, formatWib } from '@/lib/utils'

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

const DELIVERY_STATUS_META: Record<
  string,
  { label: string; className: string; icon: typeof Truck }
> = {
  IN_TRANSIT: {
    label: 'Dalam pengiriman',
    className: 'bg-[#e9f4ff] text-[#216fc5]',
    icon: Truck,
  },
  CLEARED_SERVED: {
    label: 'Lolos & disajikan',
    className: 'bg-[#eaf8f0] text-[#147a55]',
    icon: CheckCircle2,
  },
  ANOMALY_REPORTED: {
    label: 'Laporan anomali',
    className: 'bg-[#fff5e4] text-[#b45309]',
    icon: AlertTriangle,
  },
  HOLD_LOCKED: {
    label: 'Distribusi ditahan',
    className: 'bg-[#fef0f0] text-[#c93636]',
    icon: ShieldAlert,
  },
  SECURED_ACK: {
    label: 'Ompreng diamankan',
    className: 'bg-[#fef0f0] text-[#c93636]',
    icon: ShieldAlert,
  },
}

function formatWibClock(ms: number) {
  return `${new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Jakarta',
  })
    .format(new Date(ms))
    .replace(':', '.')} WIB`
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
      ctx.fillText(`Suhu Keluar: ${dispatchTempC.toFixed(1).replace('.', ',')} °C · Bank Sampel 2x24 Jam`, 28, 542)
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

  const statusMeta = DELIVERY_STATUS_META[deliveryStatus] ?? {
    label: deliveryStatus,
    className: 'bg-[#e9f4ff] text-[#216fc5]',
    icon: Truck,
  }
  const StatusIcon = statusMeta.icon

  return (
    <article className="print-card portal-panel flex flex-col justify-between p-5 sm:p-6">
      <div>
        <div className="flex flex-wrap items-start justify-between gap-2.5 border-b border-dashed border-[#d8e6f3] pb-4">
          <div className="min-w-0">
            <h4 className="text-base font-extrabold tracking-tight text-curvis-ink">{schoolName}</h4>
            <p className="tabular-data mt-0.5 text-xs font-medium text-[#647a91]">
              NPSN {npsn}
            </p>
          </div>
          <span
            className={cn(
              'inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold',
              statusMeta.className,
            )}
          >
            <StatusIcon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{statusMeta.label}</span>
          </span>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-[10.5rem_minmax(0,1fr)] sm:items-center">
          <div className="mx-auto flex h-40 w-40 shrink-0 items-center justify-center rounded-2xl border border-[#d6e6f5] bg-white p-2.5 sm:mx-0">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`Kode QR Batch ${batchCode} untuk ${schoolName}`}
                className="h-full w-full object-contain"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-xs text-muted-foreground">
                Menyiapkan QR...
              </div>
            )}
          </div>

          <div className="min-w-0 space-y-3">
            <dl className="space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="font-medium text-[#647a91]">Jumlah porsi</dt>
                <dd className="tabular-data text-sm font-extrabold text-curvis-ink">
                  {portionCount.toLocaleString('id-ID')} porsi
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 border-b border-[#edf3f9] pb-2">
                <dt className="font-medium text-[#647a91]">Batas konsumsi</dt>
                <dd className="tabular-data text-sm font-extrabold text-curvis-ink" title={formatWib(expiresAt)}>
                  {formatWibClock(expiresAt)}
                </dd>
              </div>
            </dl>

            <div>
              <p className="text-[11px] font-semibold text-[#647a91]">Kode paspor</p>
              <div className="mt-1.5 flex items-center justify-between gap-2 rounded-xl bg-[#f1f7fd] px-3 py-2">
                <span className="tabular-data truncate font-mono text-xs font-bold text-curvis-ink">
                  {qrToken}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyToken()}
                  className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-bold text-[#216fc5] transition-colors hover:bg-[#e1f0fe]"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-[#147a55]" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied ? 'Disalin' : 'Salin'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="no-print mt-5 flex flex-wrap items-center gap-2.5">
        <Link
          to={scanPath}
          className="btn-tactile-primary min-h-11 flex-1 px-4 text-xs sm:text-sm"
        >
          <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Buka paspor sekolah</span>
        </Link>
        <button
          type="button"
          onClick={handleDownloadPng}
          disabled={!qrDataUrl}
          className="btn-tactile-secondary min-h-11 px-3.5 text-xs font-bold text-curvis-ink disabled:opacity-50 sm:text-sm"
        >
          <Download className="h-4 w-4 shrink-0 text-[#4e647d]" aria-hidden="true" />
          <span>Unduh</span>
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          className="btn-tactile-secondary min-h-11 px-3.5 text-xs font-bold text-curvis-ink sm:text-sm"
        >
          <Printer className="h-4 w-4 shrink-0 text-[#4e647d]" aria-hidden="true" />
          <span>Cetak</span>
        </button>
      </div>
    </article>
  )
}
