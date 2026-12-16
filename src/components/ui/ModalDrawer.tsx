import type { ReactNode } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'

export function ModalDrawer({
  open,
  onOpenChange,
  trigger,
  title,
  description,
  children,
  className,
  headerDecoration,
  overlayClassName,
}: {
  open?: boolean
  onOpenChange?: (open: boolean) => void
  trigger?: ReactNode
  title: string
  description?: string
  children: ReactNode
  className?: string
  headerDecoration?: ReactNode
  overlayClassName?: string
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>}
      <Dialog.Portal>
        <Dialog.Overlay className={cn('fixed inset-0 z-50 bg-primary/60 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0', overlayClassName)} />
        <Dialog.Content
          className={cn(
            'portal-dialog fixed inset-x-0 bottom-0 z-50 max-h-[88svh] overflow-y-auto overscroll-contain rounded-t-3xl border border-border bg-card p-5 shadow-xl focus:outline-none sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-full sm:max-w-lg sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl sm:p-6',
            className,
          )}
        >
          <div data-slot="drawer-header" className="flex items-start justify-between gap-3">
            {headerDecoration}
            <div className="min-w-0 flex-1">
              <Dialog.Title className="text-xl font-extrabold tracking-tight text-primary">{title}</Dialog.Title>
              {description && (
                <Dialog.Description className="mt-1 text-sm text-muted-foreground">
                  {description}
                </Dialog.Description>
              )}
            </div>
            <Dialog.Close
              aria-label="Tutup dialog"
              className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-border bg-background text-muted-foreground hover:bg-secondary hover:text-primary"
            >
              <X className="h-5 w-5" />
            </Dialog.Close>
          </div>
          <div data-slot="drawer-body" className="mt-4">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
