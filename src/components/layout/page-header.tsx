import type { ReactNode } from 'react'

import { Eyebrow, Lead } from '@/components/ui/typography'
import { useDocumentTitle } from '@/hooks/use-document-title'
import { cn } from '@/lib/utils'

interface PageHeaderProps {
  eyebrow?: string
  title: string
  description?: string
  /** Buttons aligned to the right on wide screens, stacked below on phones. */
  actions?: ReactNode
  className?: string
}

/** Title block at the top of every workspace page. */
export function PageHeader({ eyebrow, title, description, actions, className }: PageHeaderProps) {
  useDocumentTitle(title)
  return (
    <header className={cn('flex flex-col gap-4 md:flex-row md:items-end md:justify-between', className)}>
      <div className="min-w-0 max-w-2xl">
        {eyebrow ? <Eyebrow className="mb-3">{eyebrow}</Eyebrow> : null}
        <h1 className="text-title text-foreground">{title}</h1>
        {description ? <Lead className="mt-2">{description}</Lead> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-3">{actions}</div> : null}
    </header>
  )
}

interface SectionProps {
  id?: string
  title: string
  description?: string
  children: ReactNode
  className?: string
}

/** Titled content block inside a page. */
export function Section({ id, title, description, children, className }: SectionProps) {
  return (
    <section id={id} className={cn('scroll-mt-24', className)}>
      <div className="mb-5 max-w-2xl">
        <h2 className="text-heading text-foreground">{title}</h2>
        {description ? (
          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {children}
    </section>
  )
}
