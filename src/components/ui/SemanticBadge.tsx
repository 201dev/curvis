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
