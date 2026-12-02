import {
  CheckCircle2,
  ClockAlert,
  HelpCircle,
  ShieldBan,
  XCircle,
} from 'lucide-react'
import {
  IKL_ITEMS,
  getEffectiveSlhsStatus,
  type IklChecklist,
  type SlhsStatus,
} from '@/lib/slhs'
import { cn } from '@/lib/utils'

export function SlhsStatusBadge({
  status,
  expiresAt,
  nowMs,
}: {
  status: SlhsStatus
  expiresAt: number
  nowMs: number
}) {
  const effective = getEffectiveSlhsStatus(status, expiresAt, nowMs)

  if (effective === 'VALID') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-safe-border bg-safe-bg px-2.5 py-1 text-xs font-bold text-safe">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        <span>SLHS VALID</span>
      </span>
    )
  }

  if (effective === 'SUSPENDED') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-critical-border bg-critical-bg px-2.5 py-1 text-xs font-bold text-critical">
        <ShieldBan className="h-3.5 w-3.5 shrink-0" />
        <span>SLHS DITANGGUHKAN</span>
      </span>
    )
  }

  if (effective === 'EXPIRED') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-critical-border bg-critical-bg px-2.5 py-1 text-xs font-bold text-critical">
        <ClockAlert className="h-3.5 w-3.5 shrink-0" />
        <span>SLHS KEDALUWARSA</span>
      </span>
    )
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-caution-border bg-caution-bg px-2.5 py-1 text-xs font-bold text-caution">
      <HelpCircle className="h-3.5 w-3.5 shrink-0" />
      <span>BELUM TERVERIFIKASI</span>
    </span>
  )
}

export function IklChecklistGrid({
  checklist,
  interactive = false,
  onToggle,
}: {
  checklist: IklChecklist
  interactive?: boolean
  onToggle?: (key: keyof IklChecklist, nextValue: boolean) => void
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {IKL_ITEMS.map((item) => {
        const passed = checklist[item.key]
        const cardClass = cn(
          'flex min-h-14 items-start gap-2.5 rounded-xl border p-3 text-left transition',
          passed
            ? 'border-safe-border bg-safe-bg/60'
            : 'border-critical-border bg-critical-bg/60',
          interactive && 'cursor-pointer hover:opacity-90',
        )

        const content = (
          <>
            {passed ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-safe" />
            ) : (
              <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-critical" />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-primary">{item.label}</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">{item.detail}</p>
            </div>
            <span
              className={cn(
                'tabular-data shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold',
                passed ? 'bg-safe text-white' : 'bg-critical text-white',
              )}
            >
              {passed ? 'LULUS' : 'PERLU CEK'}
            </span>
          </>
        )

        if (interactive && onToggle) {
          return (
            <button
              key={item.key}
              type="button"
              role="checkbox"
              aria-checked={passed}
              onClick={() => onToggle(item.key, !passed)}
              className={cardClass}
            >
              {content}
            </button>
          )
        }

        return (
          <div key={item.key} className={cardClass}>
            {content}
          </div>
        )
      })}
    </div>
  )
}
