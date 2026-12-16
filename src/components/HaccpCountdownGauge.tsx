import { useEffect, useState } from 'react'
import { AlertTriangle, Clock, ShieldAlert } from 'lucide-react'
import { evaluateHaccpWindow, type HoldingMethod } from '@/lib/haccp'
import { cn, formatCountdown, formatWib } from '@/lib/utils'

export function HaccpCountdownGauge({
  cookingFinishedAt,
  expiresAt,
  holdingMethod,
  batchStatus,
}: {
  cookingFinishedAt: number
  expiresAt: number
  holdingMethod: HoldingMethod
  batchStatus: string
}) {
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    const interval = window.setInterval(() => {
      setNowMs(Date.now())
    }, 1_000)
    return () => window.clearInterval(interval)
  }, [])

  const haccp = evaluateHaccpWindow({
    cookingFinishedAtMs: cookingFinishedAt,
    holdingMethod,
    nowMs,
  })

  const isTerminalCleared =
    batchStatus === 'CLEARED_SERVED' || batchStatus === 'RESOLVED_CLEARED'
  const isHold =
    batchStatus === 'PRECAUTIONARY_HOLD' ||
    batchStatus === 'OFFICIAL_RECALL_CLASS_I' ||
    batchStatus === 'AUTO_HOLD_EXPIRED' ||
    batchStatus === 'LOCAL_HOLD'

  const progressPct = Math.min(
    100,
    Math.max(0, Math.round((haccp.elapsedMinutes / haccp.maxSafeMinutes) * 100)),
  )

  const effectiveTone = isHold
    ? 'critical'
    : isTerminalCleared
      ? 'safe'
      : haccp.zone === 'EXPIRED'
        ? 'critical'
        : haccp.zone === 'WARNING'
          ? 'caution'
          : 'safe'

  const statusLabel =
    batchStatus === 'AUTO_HOLD_EXPIRED'
      ? 'Batas waktu terlampaui'
      : batchStatus === 'PRECAUTIONARY_HOLD'
        ? 'Penundaan distribusi sementara'
        : batchStatus === 'OFFICIAL_RECALL_CLASS_I'
          ? 'Penarikan resmi kelas I'
          : batchStatus === 'CLEARED_SERVED'
            ? 'Selesai disajikan'
            : haccp.zone === 'EXPIRED'
              ? 'Batas aman terlampaui'
              : haccp.zone === 'WARNING'
                ? 'Mendekati batas konsumsi'
                : 'Sisa waktu konsumsi'

  const timeOnly = (ms: number) =>
    `${new Intl.DateTimeFormat('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: 'Asia/Jakarta',
    })
      .format(new Date(ms))
      .replace(':', '.')} WIB`

  return (
    <div
      className={cn(
        'rounded-2xl border px-4 py-3.5',
        effectiveTone === 'safe' && 'border-[#cdebd8] bg-[#edf9f2]',
        effectiveTone === 'caution' && 'border-[#f4deb1] bg-[#fff8eb]',
        effectiveTone === 'critical' && 'border-[#f4cccc] bg-[#fef2f2]',
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {effectiveTone === 'safe' ? (
            <Clock className="h-4 w-4 shrink-0 text-[#127a57]" aria-hidden="true" />
          ) : effectiveTone === 'caution' ? (
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#b45309]" aria-hidden="true" />
          ) : (
            <ShieldAlert className="h-4 w-4 shrink-0 text-[#c93636]" aria-hidden="true" />
          )}
          <span
            className={cn(
              'text-xs font-bold',
              effectiveTone === 'safe' && 'text-[#127a57]',
              effectiveTone === 'caution' && 'text-[#b45309]',
              effectiveTone === 'critical' && 'text-[#c93636]',
            )}
          >
            {statusLabel}
          </span>
        </div>

        <span
          aria-label="Sisa waktu aman konsumsi"
          className={cn(
            'tabular-data text-lg font-extrabold tracking-tight',
            effectiveTone === 'safe' && 'text-[#127a57]',
            effectiveTone === 'caution' && 'text-[#b45309]',
            effectiveTone === 'critical' && 'text-[#c93636]',
          )}
        >
          {isTerminalCleared ? '00:00:00' : formatCountdown(haccp.remainingMs)}
        </span>
      </div>

      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progressPct}
        aria-label="Progres jendela waktu aman HACCP"
        className={cn(
          'mt-2.5 h-1.5 w-full overflow-hidden rounded-full',
          effectiveTone === 'safe' && 'bg-[#c9ead7]',
          effectiveTone === 'caution' && 'bg-[#f5dfba]',
          effectiveTone === 'critical' && 'bg-[#f6d0d0]',
        )}
      >
        <div
          className={cn(
            'h-full rounded-full transition-all duration-500',
            effectiveTone === 'safe' && 'bg-[#17986e]',
            effectiveTone === 'caution' && 'bg-[#d97706]',
            effectiveTone === 'critical' && 'bg-[#dc2626]',
          )}
          style={{ width: `${Math.max(4, 100 - progressPct)}%` }}
        />
      </div>

      <div className="mt-3 flex items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-medium text-[#5d748d]">Selesai masak</p>
          <p className="tabular-data text-xs font-extrabold text-curvis-ink" title={formatWib(cookingFinishedAt)}>
            {timeOnly(cookingFinishedAt)}
          </p>
        </div>
        <div className="text-right">
          <p className="text-[11px] font-medium text-[#5d748d]">Batas konsumsi</p>
          <p className="tabular-data text-xs font-extrabold text-curvis-ink" title={formatWib(expiresAt)}>
            {timeOnly(expiresAt)}
          </p>
        </div>
      </div>
    </div>
  )
}

export const HaccpCountdownTimer = HaccpCountdownGauge
