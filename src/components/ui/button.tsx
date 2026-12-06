import { cva, type VariantProps } from 'class-variance-authority'
import { LoaderCircle } from 'lucide-react'
import { Slot } from 'radix-ui'
import type { ComponentProps } from 'react'

import { cn } from '@/lib/utils'

const buttonVariants = cva(
  [
    'inline-flex shrink-0 items-center justify-center gap-2 rounded-md font-medium whitespace-nowrap',
    'transition-colors outline-none select-none',
    'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
    'disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50',
    '[&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
  ],
  {
    variants: {
      variant: {
        /** Main call to action. One per view. */
        primary: 'bg-primary text-primary-foreground hover:bg-forest-700 active:bg-forest-900',
        /** Supporting action on light surfaces. */
        secondary: 'bg-secondary text-secondary-foreground hover:bg-sand-300',
        /** Low-emphasis action with a visible boundary. */
        outline: 'border border-input bg-card text-foreground hover:bg-muted',
        /** Toolbar and inline actions. */
        ghost: 'text-foreground hover:bg-sand-200/70',
        /** Water-related actions (run a prediction, view an aquifer). */
        water: 'bg-water-600 text-white hover:bg-water-700 active:bg-water-800',
        /** Irreversible or dangerous actions. */
        destructive: 'bg-destructive text-white hover:bg-destructive/90',
        /** For use on the dark forest surface. */
        inverse: 'bg-sand-50 text-forest-900 hover:bg-sand-200',
        link: "relative h-auto rounded-sm px-0 text-forest-700 underline-offset-4 after:absolute after:-inset-x-1.5 after:-inset-y-3 after:content-[''] hover:underline",
      },
      size: {
        sm: 'h-9 px-3 text-sm',
        md: 'h-10 px-4 text-sm',
        lg: 'h-12 px-5 text-[0.9375rem]',
        icon: 'size-10',
      },
      block: {
        true: 'w-full',
      },
    },
    compoundVariants: [{ variant: 'link', className: 'h-auto px-0' }],
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  },
)

export interface ButtonProps extends ComponentProps<'button'>, VariantProps<typeof buttonVariants> {
  /** Render the child element (e.g. a router Link) with button styling. */
  asChild?: boolean
  /** Show a spinner and block interaction while an action is in flight. */
  loading?: boolean
}

export function Button({
  className,
  variant,
  size,
  block,
  asChild = false,
  loading = false,
  disabled,
  children,
  type,
  ...props
}: ButtonProps) {
  const classes = cn(buttonVariants({ variant, size, block }), className)

  if (asChild) {
    return (
      <Slot.Root className={classes} {...props}>
        {children}
      </Slot.Root>
    )
  }

  return (
    <button
      type={type ?? 'button'}
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : null}
      {children}
    </button>
  )
}
