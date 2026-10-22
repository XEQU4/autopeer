import type { ComponentProps } from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  'inline-flex min-h-control items-center justify-center gap-2 rounded-control px-3 py-1 font-medium transition-[background-color,box-shadow] disabled:cursor-not-allowed [&_svg]:size-[20px] [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:underline active:underline',
        outline: 'border border-input bg-surface text-foreground hover:underline active:underline',
      },
    },
    defaultVariants: { variant: 'default' },
  },
)

export function Button({
  className, variant, asChild = false, ...props
}: ComponentProps<'button'> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : 'button'
  return <Comp data-slot="button" className={cn(buttonVariants({ variant }), className)} {...props} />
}
