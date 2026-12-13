import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

const tones = {
  blue: 'bg-curvis-sky-end text-curvis-blue-deep',
  green: 'bg-safe-bg text-safe',
  amber: 'bg-caution-bg text-caution',
  red: 'bg-critical-bg text-critical',
}

type Metric = {
  label: string
  value: string | number
  icon: LucideIcon
  tone: keyof typeof tones
}

export function RegionSummary({ metrics }: { metrics: Metric[] }) {
  return (
    <dl className="portal-panel grid grid-cols-2 gap-y-3 py-4 lg:grid-cols-4 lg:py-6">
      {metrics.map(({ label, value, icon: Icon, tone }) => (
        <div
          key={label}
          className="flex items-center gap-2 px-4 even:border-l sm:gap-4 sm:px-6 lg:not-first:border-l"
        >
          <dt className="contents">
            <span
              className={cn('hidden size-12 place-items-center rounded-2xl sm:grid', tones[tone])}
            >
              <Icon size={24} aria-hidden="true" />
            </span>
            <span className="sr-only">{label}</span>
          </dt>
          <dd className="flex flex-col gap-1">
            <span className="tabular-data text-xl font-bold leading-tight sm:text-2xl">
              {value}
            </span>
            <span
              aria-hidden="true"
              className="text-xs font-semibold text-muted-foreground sm:text-sm"
            >
              {label}
            </span>
          </dd>
        </div>
      ))}
    </dl>
  )
}
