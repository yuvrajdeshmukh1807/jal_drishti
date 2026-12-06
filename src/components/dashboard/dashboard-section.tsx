import { useId, type ReactNode } from 'react'

import { InfoTip } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

interface DashboardSectionProps {
  title: string
  /** Plain-language explanation shown behind an "i" button. */
  help?: ReactNode
  /** Link or button aligned to the right of the title. */
  action?: ReactNode
  children: ReactNode
  className?: string
}

/** A titled block on the dashboard. Keeps headings, help and actions consistent. */
export function DashboardSection({ title, help, action, children, className }: DashboardSectionProps) {
  const headingId = useId()

  return (
    <section aria-labelledby={headingId} className={cn('min-w-0', className)}>
      <div className="mb-4 flex flex-wrap items-center gap-x-2 gap-y-2">
        <h2 id={headingId} className="text-heading text-foreground">
          {title}
        </h2>
        {help ? <InfoTip label={`About: ${title}`}>{help}</InfoTip> : null}
        {action ? <div className="ml-auto">{action}</div> : null}
      </div>
      {children}
    </section>
  )
}
