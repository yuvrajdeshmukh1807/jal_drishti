import { Menu } from 'lucide-react'
import { NavLink } from 'react-router'

import { mobileTabs, ROUTES } from '@/app/navigation'
import { unreadCount, useAccount, useT } from '@/lib/account/account-context'
import { cn } from '@/lib/utils'

const tabClasses =
  'relative flex min-h-14 flex-col items-center justify-center gap-1 px-1 text-[0.6875rem] leading-tight font-medium outline-none transition-colors focus-visible:bg-muted'

/** Phone navigation: the four most-used destinations plus the full menu. */
export function MobileTabBar({ onOpenMenu }: { onOpenMenu: () => void }) {
  const t = useT()
  const { alerts } = useAccount()
  const unread = unreadCount(alerts) > 0

  return (
    <nav
      aria-label={t('nav.menu')}
      className="fixed inset-x-0 bottom-0 z-30 border-t bg-card pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden"
    >
      <ul className="grid grid-cols-5">
        {mobileTabs.map((item) => (
          <li key={item.to}>
            <NavLink
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  tabClasses,
                  isActive
                    ? 'text-forest-800 before:absolute before:inset-x-4 before:top-0 before:h-0.5 before:rounded-full before:bg-forest-700'
                    : 'text-muted-foreground',
                )
              }
            >
              <span className="relative">
                <item.icon className="size-5" aria-hidden="true" />
                {item.to === ROUTES.alerts && unread ? (
                  <span className="absolute -top-0.5 -right-1 size-2.5 rounded-full bg-destructive ring-2 ring-card">
                    <span className="sr-only">New alerts</span>
                  </span>
                ) : null}
              </span>
              <span className="max-w-full truncate">{t(item.labelKey).split(' ').slice(-1)[0]}</span>
            </NavLink>
          </li>
        ))}
        <li>
          <button type="button" onClick={onOpenMenu} className={cn(tabClasses, 'w-full text-muted-foreground')}>
            <Menu className="size-5" aria-hidden="true" />
            <span>{t('nav.more')}</span>
          </button>
        </li>
      </ul>
    </nav>
  )
}
