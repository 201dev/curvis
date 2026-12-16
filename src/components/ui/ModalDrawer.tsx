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
  headerArtSrc,
  headerArtAlt = '',
  compactArt = false,
  headerIcon,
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
  headerArtSrc?: string
  headerArtAlt?: string
  /** Keeps wide header art clear of the title on phones. */
  compactArt?: boolean
  /** Tinted title bar with an icon, for detail dialogs. */
  headerIcon?: ReactNode
  children: ReactNode
  className?: string
  headerDecoration?: ReactNode
  overlayClassName?: string
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>}
      <Dialog.Portal>
        <Dialog.Overlay className={cn('fixed inset-0 z-50 bg-[#152942]/55 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0', overlayClassName)} />
        <Dialog.Content
          className={cn(
            'portal-dialog fixed inset-x-0 bottom-0 z-50 max-h-[90svh] overflow-y-auto overscroll-contain rounded-t-[1.75rem] border border-[#d6e6f5] bg-white shadow-[0_6px_0_rgba(181,216,245,0.55),0_26px_64px_rgba(21,41,66,0.22)] focus:outline-none sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-full sm:max-w-[41rem] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[1.75rem]',
            headerArtSrc || headerIcon ? 'p-0' : 'p-5 sm:p-6',
            className,
          )}
        >
          {headerArtSrc ? (
            <>
              <div className="relative overflow-hidden bg-[#e6f5ff] px-5 pt-6 pb-5 sm:min-h-[8.75rem] sm:px-8 sm:pt-7 sm:pb-6">
                <img
                  src={headerArtSrc}
                  alt={headerArtAlt}
                  aria-hidden={!headerArtAlt}
                  className={cn(
                    'pointer-events-none absolute inset-0 size-full object-cover object-right-bottom select-none',
                    compactArt && 'max-sm:top-auto max-sm:h-auto',
                  )}
                />
                <div className="relative z-10 flex items-start justify-between gap-3">
                  <div
                    className={cn(
                      'max-w-[20.5rem] min-w-0 flex-1 pr-2',
                      compactArt && 'max-sm:max-w-[12.5rem]',
                    )}
                  >
                    <Dialog.Title className="text-[1.4375rem] leading-[1.18] font-extrabold tracking-[-0.025em] text-curvis-ink sm:text-[1.75rem]">
                      {title}
                    </Dialog.Title>
                    {description && (
                      <Dialog.Description className="mt-1.5 text-[0.8125rem] leading-[1.45] font-medium text-[#506984] sm:text-[0.9375rem]">
                        {description}
                      </Dialog.Description>
                    )}
                  </div>
                  <Dialog.Close
                    aria-label="Tutup dialog"
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/95 text-[#506984] shadow-[0_2px_8px_rgba(21,41,66,0.1)] transition hover:bg-white hover:text-curvis-ink"
                  >
                    <X className="h-5 w-5" />
                  </Dialog.Close>
                </div>
              </div>
              <div className="px-5 pt-5 pb-6 sm:px-8 sm:pt-6 sm:pb-7">{children}</div>
            </>
          ) : headerIcon ? (
            <>
              <div className="flex items-center gap-3 bg-[#e6f5ff] px-5 py-4 sm:px-6">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white text-[#216fc5]">
                  {headerIcon}
                </span>
                <div className="min-w-0 flex-1">
                  <Dialog.Title className="text-xl font-extrabold tracking-tight text-curvis-ink">
                    {title}
                  </Dialog.Title>
                  {description && (
                    <Dialog.Description className="text-xs text-[#506984]">
                      {description}
                    </Dialog.Description>
                  )}
                </div>
                <Dialog.Close
                  aria-label="Tutup dialog"
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-[#506984] hover:text-curvis-ink"
                >
                  <X className="h-5 w-5" />
                </Dialog.Close>
              </div>
              <div className="px-5 pt-5 pb-6 sm:px-6">{children}</div>
            </>
          ) : (
            <>
              <div data-slot="drawer-header" className="flex items-start justify-between gap-3">
                {headerDecoration}
                <div className="min-w-0 flex-1">
                  <Dialog.Title className="text-xl font-extrabold tracking-tight text-curvis-ink">
                    {title}
                  </Dialog.Title>
                  {description && (
                    <Dialog.Description className="mt-1 text-sm text-[#506984]">
                      {description}
                    </Dialog.Description>
                  )}
                </div>
                <Dialog.Close
                  aria-label="Tutup dialog"
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#d6e6f5] bg-[#f4faff] text-[#506984] hover:bg-[#e7f4fe] hover:text-curvis-ink"
                >
                  <X className="h-5 w-5" />
                </Dialog.Close>
              </div>
              <div data-slot="drawer-body" className="mt-4">{children}</div>
            </>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
