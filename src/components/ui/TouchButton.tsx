import type { ButtonHTMLAttributes } from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const touchButtonVariants = cva(
  'inline-flex min-h-12 min-w-12 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50',
  {
    variants: {
      variant: {
        primary: 'bg-primary text-primary-foreground hover:opacity-95',
        tactilePrimary:
          'btn-tactile-primary rounded-[14px] border-0 shadow-[inset_0_2px_0_rgba(255,255,255,0.28),0_4px_0_#2e7dc9] hover:bg-[#49a1ee]',
        tactileSecondary:
          'btn-tactile-secondary rounded-[14px] border-[1.5px] border-[#d6e3f0] bg-white text-[#152942] shadow-[0_4px_0_#d6e3f0] hover:bg-[#f4faff]',
        secondary: 'border border-border bg-secondary text-primary hover:bg-background',
        outline: 'border border-primary bg-card text-primary hover:bg-secondary',
        safe: 'bg-safe text-white hover:opacity-95',
        critical: 'bg-critical text-white hover:opacity-95',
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
