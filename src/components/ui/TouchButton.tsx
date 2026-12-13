import type { ButtonHTMLAttributes } from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const touchButtonVariants = cva(
  'inline-flex min-h-12 min-w-12 items-center justify-center gap-2 rounded-[14px] px-4 py-2 text-sm font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50',
  {
    variants: {
      variant: {
        primary: 'btn-tactile-primary btn-tactile-sheen',
        tactilePrimary: 'btn-tactile-primary btn-tactile-sheen',
        tactileSecondary: 'btn-tactile-secondary',
        secondary: 'btn-tactile-secondary',
        outline: 'border border-curvis-secondary-lip bg-card text-primary hover:bg-secondary',
        safe: 'bg-safe text-white shadow-[0_4px_0_#07563f] hover:brightness-95 active:translate-y-0.5 active:shadow-none',
        critical: 'bg-critical text-white shadow-[0_4px_0_#861818] hover:brightness-95 active:translate-y-0.5 active:shadow-none',
        ghost: 'text-muted-foreground hover:bg-secondary hover:text-primary',
      },
      size: {
        default: 'min-h-12 px-5',
        icon: 'h-12 w-12 p-0',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'default',
    },
  },
)

export interface TouchButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof touchButtonVariants> {
  asChild?: boolean
}

export function TouchButton({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: TouchButtonProps) {
  const Comp = asChild ? Slot : 'button'
  return (
    <Comp
      className={cn(touchButtonVariants({ variant, size }), className)}
      {...props}
    />
  )
}
