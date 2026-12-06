import { ShieldCheck } from 'lucide-react'
import { Link, NavLink } from 'react-router'

import { appNav, ROUTES } from '@/app/navigation'
import { Logo } from '@/components/brand/logo'
import { unreadCount, useAccount, useT } from '@/lib/account/account-context'
import { cn } from '@/lib/utils'

interface SidebarNavProps {
  /** Called after a link is chosen — lets the mobile sheet close itself. */
  onNavigate?: () => void
  className?: string
}

const linkClasses = ({ isActive }: { isActive: boolean }) =>
  cn(
    'relative flex min-h-12 items-center gap-3 rounded-md px-3 text-[0.9375rem] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-water-300',
    isActive
      ? 'bg-forest-800 text-sand-50 before:absolute before:inset-y-2.5 before:left-0 before:w-0.5 before:rounded-full before:bg-water-300'
      : 'text-forest-200 hover:bg-forest-800/60 hover:text-sand-50',
  )

/** Dashboard navigation. Shared by the desktop sidebar and the mobile sheet. */
export function SidebarNav({ onNavigate, className }: SidebarNavProps) {
  const t = useT()
  const { alerts, user } = useAccount()
  const unread = unreadCount(alerts)

  return (
    <div className={cn('flex h-full flex-col bg-forest-900 text-sand-100', className)}>
      <div className="flex h-16 shrink-0 items-center px-5">
        <Link
          to={ROUTES.app}
          onClick={onNavigate}
          className="rounded-md outline-none focus-visible:ring-2 focus-visible:ring-water-300"
        >
          <Logo tone="light" />
        </Link>
      </div>

      <nav aria-label={t('nav.menu')} className="flex-1 overflow-y-auto px-3 py-3">
        <ul className="grid gap-1">
          {appNav.map((item) => (
            <li key={item.to}>
              <NavLink to={item.to} end={item.end} onClick={onNavigate} className={linkClasses}>
                <item.icon className="size-5 shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1">{t(item.labelKey)}</span>
                {item.to === ROUTES.alerts && unread > 0 ? (
                  <span className="numeric flex h-5 min-w-5 items-center justify-center rounded-full bg-clay-400 px-1.5 text-xs font-bold text-forest-950">
                    {unread}
                    <span className="sr-only"> new</span>
                  </span>
                ) : null}
              </NavLink>
            </li>
          ))}
        </ul>

        {user?.role === 'admin' ? (
          <div className="mt-4 border-t border-forest-800 pt-4">
            <NavLink to={ROUTES.admin} onClick={onNavigate} className={linkClasses}>
              <ShieldCheck className="size-5 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1">Administration</span>
            </NavLink>
          </div>
        ) : null}
      </nav>

      {user ? (
        <p className="shrink-0 truncate border-t border-forest-800 px-5 py-4 text-xs text-forest-300" title={user.email}>
          {user.email}
        </p>
      ) : null}
    </div>
  )
}
