import type { ReactNode } from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const editorialCardVariants = cva('rounded-2xl border p-5 sm:p-6', {
  variants: {
    tone: {
      default: 'border-border bg-card text-card-foreground',
      subtle: 'border-border bg-background text-foreground',
      safe: 'border-safe-border bg-safe-bg text-foreground',
      caution: 'border-caution-border bg-caution-bg text-foreground',
      critical: 'border-critical-border bg-critical-bg text-foreground',
    },
  },
  defaultVariants: {
    tone: 'default',
  },
})

export function EditorialCard({
  tone,
  eyebrow,
  title,
  description,
  action,
  className,
  children,
}: VariantProps<typeof editorialCardVariants> & {
  eyebrow?: string
  title?: string
  description?: string
  action?: ReactNode
  className?: string
  children?: ReactNode
}) {
  return (
    <section className={cn(editorialCardVariants({ tone }), className)}>
      {(eyebrow || title || description || action) && (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            {eyebrow && (
              <p className="text-xs font-semibold uppercase tracking-widest text-safe">
                {eyebrow}
              </p>
            )}
            {title && (
              <h2 className="mt-1 text-lg font-bold tracking-tight text-primary sm:text-xl">
                {title}
              </h2>
            )}
            {description && (
              <p className="mt-1 text-sm text-muted-foreground">{description}</p>
            )}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      {children}
    </section>
  )
}
