import { ArrowRight, FileText, LocateFixed, Map, Plus, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router'

import { ROUTES } from '@/app/navigation'
import { DashboardSection } from '@/components/dashboard/dashboard-section'
import { useT } from '@/lib/account/account-context'
import { cn } from '@/lib/utils'

interface ActionCardProps {
  icon: LucideIcon
  title: string
  body: string
  /** The main action is drawn on the forest surface. */
  primary?: boolean
}

const cardClasses = (primary: boolean) =>
  cn(
    'group flex h-full w-full flex-col rounded-xl border p-4 text-left outline-none transition-[border-color,box-shadow,background-color] duration-200 sm:p-5',
    'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
    primary
      ? 'border-forest-800 bg-forest-800 text-sand-50 hover:bg-forest-700'
      : 'bg-card text-foreground shadow-card hover:border-forest-300 hover:shadow-raised',
  )

function ActionCardBody({ icon: Icon, title, body, primary = false }: ActionCardProps) {
  return (
    <>
      <span
        className={cn(
          'flex size-11 items-center justify-center rounded-full',
          primary ? 'bg-forest-700 text-sand-50' : 'bg-forest-100 text-forest-700',
        )}
      >
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <span className="mt-4 flex items-start justify-between gap-2 text-subheading">
        {title}
        <ArrowRight
          className={cn(
            'mt-1 size-4 shrink-0 transition-transform duration-200 group-hover:translate-x-1',
            primary ? 'text-forest-200' : 'text-sand-500',
          )}
          aria-hidden="true"
        />
      </span>
      <span className={cn('mt-1.5 text-sm leading-relaxed', primary ? 'text-forest-200' : 'text-muted-foreground')}>
        {body}
      </span>
    </>
  )
}

/** The four things a farmer most often comes here to do. */
export function QuickActions() {
  const t = useT()

  return (
    <DashboardSection title={t('sec.actions')}>
      <ul className="grid gap-3 xs:grid-cols-2 xl:grid-cols-4">
        <li>
          <Link to={ROUTES.analyze} className={cardClasses(true)}>
            <ActionCardBody
              primary
              icon={LocateFixed}
              title={t('act.analyze')}
              body="Check a spot before you drill there."
            />
          </Link>
        </li>
        <li>
          <Link to={ROUTES.borewellNew} className={cardClasses(false)}>
            <ActionCardBody icon={Plus} title={t('act.register')} body="Add a borewell you already own." />
          </Link>
        </li>
        <li>
          <Link to={ROUTES.map} className={cardClasses(false)}>
            <ActionCardBody icon={Map} title={t('act.map')} body="See high, moderate and low zones." />
          </Link>
        </li>
        <li>
          <Link to={ROUTES.reports} className={cardClasses(false)}>
            <ActionCardBody icon={FileText} title={t('act.report')} body="Which borewells need attention." />
          </Link>
        </li>
      </ul>
    </DashboardSection>
  )
}
