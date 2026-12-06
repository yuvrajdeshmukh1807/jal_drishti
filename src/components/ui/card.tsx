import type { ComponentProps } from 'react'

import { cn } from '@/lib/utils'

interface CardProps extends ComponentProps<'div'> {
  /** 'flat' sits on the page, 'raised' lifts key content, 'sunken' groups secondary content. */
  tone?: 'flat' | 'raised' | 'sunken'
}

export function Card({ className, tone = 'flat', ...props }: CardProps) {
  return (
    <div
      className={cn(
        'rounded-xl border text-card-foreground',
        tone === 'flat' && 'bg-card shadow-card',
        tone === 'raised' && 'bg-card shadow-raised',
        tone === 'sunken' && 'border-transparent bg-muted',
        className,
      )}
      {...props}
    />
  )
}

export function CardHeader({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex flex-col gap-1 p-4 pb-0 sm:p-5 sm:pb-0', className)} {...props} />
}

export function CardTitle({ className, ...props }: ComponentProps<'h3'>) {
  return <h3 className={cn('text-subheading text-foreground', className)} {...props} />
}

export function CardDescription({ className, ...props }: ComponentProps<'p'>) {
  return <p className={cn('text-sm leading-relaxed text-muted-foreground', className)} {...props} />
}

export function CardContent({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('p-4 sm:p-5', className)} {...props} />
}

export function CardFooter({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn('flex flex-wrap items-center gap-3 border-t px-4 py-3 sm:px-5', className)}
      {...props}
    />
  )
}
