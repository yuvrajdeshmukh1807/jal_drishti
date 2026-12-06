import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

interface SectionHeadingProps {
  eyebrow: string
  title: string
  lead?: ReactNode
  /** 'dark' for use on the forest surface. */
  tone?: 'light' | 'dark'
  className?: string
}

/** Eyebrow + title + lead used at the top of every landing section. */
export function SectionHeading({ eyebrow, title, lead, tone = 'light', className }: SectionHeadingProps) {
  const dark = tone === 'dark'

  return (
    <div className={cn('max-w-2xl', className)}>
      <p className={cn('text-eyebrow uppercase', dark ? 'text-water-300' : 'text-forest-600')}>{eyebrow}</p>
      <h2 className={cn('mt-4 text-title', dark ? 'text-sand-50' : 'text-foreground')}>{title}</h2>
      {lead ? (
        <p
          className={cn(
            'mt-4 text-base leading-relaxed sm:text-[1.0625rem]',
            dark ? 'text-forest-200' : 'text-muted-foreground',
          )}
        >
          {lead}
        </p>
      ) : null}
    </div>
  )
}
