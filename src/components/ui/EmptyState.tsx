import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode
  title: string
  description?: string
  action?: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-background px-5 py-8 text-center',
        className,
      )}
    >
      {icon && (
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-secondary text-primary">
          {icon}
        </div>
      )}
      <p className="text-sm font-bold text-primary">{title}</p>
      {description && (
        <p className="mt-1 max-w-md text-xs text-muted-foreground">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function SkeletonBlock({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn('animate-pulse rounded-lg bg-secondary', className)}
    />
  )
}

export function SkeletonCard({
  lines = 3,
  className,
}: {
  lines?: number
  className?: string
}) {
  return (
    <div
      role="status"
      aria-label="Memuat data"
      className={cn('space-y-3 rounded-2xl border border-border bg-card p-5', className)}
    >
      <SkeletonBlock className="h-4 w-32" />
      <SkeletonBlock className="h-6 w-2/3" />
      {Array.from({ length: lines }).map((_, idx) => (
        <SkeletonBlock
          key={idx}
          className={cn('h-3.5', idx === lines - 1 ? 'w-1/2' : 'w-full')}
        />
      ))}
    </div>
  )
}
