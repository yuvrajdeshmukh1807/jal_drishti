import type { ComponentProps } from 'react'

import { cn } from '@/lib/utils'

/** Placeholder block shown while content loads. */
export function Skeleton({ className, ...props }: ComponentProps<'div'>) {
  return <div aria-hidden="true" className={cn('animate-pulse rounded-md bg-sand-200', className)} {...props} />
}
