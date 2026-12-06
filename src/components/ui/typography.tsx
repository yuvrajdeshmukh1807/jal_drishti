import type { ComponentProps } from 'react'

import { cn } from '@/lib/utils'

/** Small uppercase label that introduces a section. */
export function Eyebrow({ className, ...props }: ComponentProps<'p'>) {
  return <p className={cn('text-eyebrow text-forest-600 uppercase', className)} {...props} />
}

/** Intro paragraph under a page or section title. */
export function Lead({ className, ...props }: ComponentProps<'p'>) {
  return (
    <p
      className={cn('text-base leading-relaxed text-muted-foreground sm:text-[1.0625rem]', className)}
      {...props}
    />
  )
}
