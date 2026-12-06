import { cva, type VariantProps } from 'class-variance-authority'
import type { ComponentProps } from 'react'

import { cn } from '@/lib/utils'
import type { HealthStatus } from '@/types'

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs leading-none font-medium whitespace-nowrap',
  {
    variants: {
      variant: {
        neutral: 'bg-sand-200 text-sand-800',
        success: 'bg-forest-100 text-forest-700',
        warning: 'bg-clay-100 text-clay-700',
        danger: 'bg-[#f6e1dc] text-destructive',
        info: 'bg-water-100 text-water-700',
        outline: 'border bg-transparent text-muted-foreground',
      },
    },
    defaultVariants: { variant: 'neutral' },
  },
)

export interface BadgeProps extends ComponentProps<'span'>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />
}

const statusConfig: Record<HealthStatus, { label: string; variant: BadgeProps['variant']; dot: string }> = {
  healthy: { label: 'Healthy', variant: 'success', dot: 'bg-forest-500' },
  watch: { label: 'Watch', variant: 'warning', dot: 'bg-clay-500' },
  'at-risk': { label: 'At risk', variant: 'danger', dot: 'bg-destructive' },
  'needs-reading': { label: 'Needs a reading', variant: 'info', dot: 'bg-water-500' },
  offline: { label: 'Offline', variant: 'neutral', dot: 'bg-sand-500' },
  'no-data': { label: 'No readings yet', variant: 'neutral', dot: 'bg-sand-500' },
}

/** Borewell / prediction health. Always pairs colour with a text label. */
export function StatusBadge({ status, className }: { status: HealthStatus; className?: string }) {
  const config = statusConfig[status]

  return (
    <Badge variant={config.variant} className={className}>
      <span className={cn('size-1.5 rounded-full', config.dot)} aria-hidden="true" />
      {config.label}
    </Badge>
  )
}
