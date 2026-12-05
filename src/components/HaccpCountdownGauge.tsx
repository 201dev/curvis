import { useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, Clock, ShieldAlert } from 'lucide-react'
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
      ? 'Batas Waktu Terlampaui (Auto-Hold)'
      : batchStatus === 'PRECAUTIONARY_HOLD'
        ? 'Penundaan Distribusi Sementara'
        : batchStatus === 'OFFICIAL_RECALL_CLASS_I'
          ? 'Penarikan Resmi Kelas I'
          : batchStatus === 'CLEARED_SERVED'
            ? 'Selesai Disajikan'
            : haccp.zone === 'EXPIRED'
              ? 'Batas Aman Terlampaui'
              : haccp.zone === 'WARNING'
                ? 'Jendela Peringatan'
                : 'Jendela Aman Konsumsi'

  return (
    <div
      className={cn(
        'rounded-xl border p-3.5',
        effectiveTone === 'safe' && 'border-safe-border bg-safe-bg',
        effectiveTone === 'caution' && 'border-caution-border bg-caution-bg',
        effectiveTone === 'critical' && 'border-critical-border bg-critical-bg',
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {effectiveTone === 'safe' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-safe" />
          ) : effectiveTone === 'caution' ? (
            <AlertTriangle className="h-4 w-4 shrink-0 text-caution" />
          ) : (
            <ShieldAlert className="h-4 w-4 shrink-0 text-critical" />
          )}
          <span
            className={cn(
              'text-xs font-bold',
              effectiveTone === 'safe' && 'text-safe',
              effectiveTone === 'caution' && 'text-caution',
              effectiveTone === 'critical' && 'text-critical',
            )}
          >
            {statusLabel}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <Clock className="h-3.5 w-3.5 text-muted-foreground" />
          <span
            aria-label="Sisa waktu aman konsumsi"
            className={cn(
              'tabular-data text-base font-bold',
              effectiveTone === 'safe' && 'text-safe',
              effectiveTone === 'caution' && 'text-caution',
              effectiveTone === 'critical' && 'text-critical',
            )}
          >
            {isTerminalCleared ? '00:00:00' : formatCountdown(haccp.remainingMs)}
          </span>
        </div>
      </div>

      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progressPct}
        aria-label="Progres jendela waktu aman HACCP"
        className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-white/80"
      >
        <div
          className={cn(
            'h-full transition-all duration-500',
            effectiveTone === 'safe' && 'bg-safe',
            effectiveTone === 'caution' && 'bg-caution',
            effectiveTone === 'critical' && 'bg-critical',
          )}
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <div className="tabular-data mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <span>Masak selesai: {formatWib(cookingFinishedAt)}</span>
        <span>Batas konsumsi: {formatWib(expiresAt)}</span>
      </div>
    </div>
  )
}

export const HaccpCountdownTimer = HaccpCountdownGauge
