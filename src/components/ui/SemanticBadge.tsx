import type { ReactNode } from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const semanticBadgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold leading-none',
  {
    variants: {
      tone: {
        safe: 'border-safe-border bg-safe-bg text-safe',
        caution: 'border-caution-border bg-caution-bg text-caution',
        critical: 'border-critical-border bg-critical-bg text-critical',
        primary: 'border-primary/20 bg-primary text-primary-foreground',
        neutral: 'border-border bg-secondary text-muted-foreground',
      },
    },
    defaultVariants: {
      tone: 'neutral',
    },
  },
)

export type SemanticTone = NonNullable<VariantProps<typeof semanticBadgeVariants>['tone']>

export function SemanticBadge({
  tone,
  className,
  children,
}: {
  tone?: SemanticTone
  className?: string
  children: ReactNode
}) {
  return <span className={cn(semanticBadgeVariants({ tone }), className)}>{children}</span>
}

const PULSE_DOT_CLASS: Record<SemanticTone, string> = {
  safe: 'bg-safe',
  caution: 'bg-caution',
  critical: 'bg-critical',
  primary: 'bg-primary',
  neutral: 'bg-muted-foreground',
}

export function LivePulseIndicator({
  tone = 'safe',
  label,
  className,
}: {
  tone?: SemanticTone
  label?: string
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 text-xs font-semibold text-foreground',
        className,
      )}
    >
      <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
        <span
          className={cn(
            'absolute inline-flex h-full w-full animate-ping rounded-full opacity-60',
            PULSE_DOT_CLASS[tone],
          )}
        />
        <span
          className={cn('relative inline-flex h-2.5 w-2.5 rounded-full', PULSE_DOT_CLASS[tone])}
        />
      </span>
      {label && <span>{label}</span>}
    </span>
  )
}
